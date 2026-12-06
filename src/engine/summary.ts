import { getWealthTierLabel } from './conditions';
import { ensureFinanceState, formatWan } from './finance';
import {
  getMajorCategoryDef,
  getStudyRegionDef,
  getUniversityTierDef,
} from './gaokao';
import { pickBestSourcesForDecision } from './sources';
import { computeTexture } from './texture';
import type {
  GameContent,
  KanshanMood,
  LifeState,
  SourceRef,
  StageId,
} from './types';
import { getRichKanshanWhisper } from './whispers';

export interface StageReviewPayload {
  stage: StageId;
  stageName: string;
  originSummary: string;
  trackName: string;
  decisions: Array<{
    age: number;
    title: string;
    choice: string;
    unchosen?: string[];
    outcome: string;
  }>;
  statChanges: string;
  keyLogs: string[];
  previousReply?: string;
  stageChats?: Array<{ age: number; userText: string }>;
}

export interface MemoirPayload {
  name: string;
  originSummary: string;
  trackName?: string;
  ended: { age: number; reason: 'retire' | 'health' };
  texture: { code: string; name: string };
  stageReviews: Array<{
    stage: StageId;
    title: string;
    playerReply?: string;
    kanshanReply?: string;
  }>;
  decisions: Array<{
    eventId?: string;
    age: number;
    stage: StageId;
    title: string;
    choice: string;
    unchosen?: string[];
    outcome: string;
    topicId: string;
  }>;
  actionHighlights?: string[];
  chatHighlights?: Array<{ age: number; userText: string }>;
  sources: Array<{
    index: number;
    topicId: string;
    matchedEventId?: string;
    source: SourceRef;
  }>;
}

export function formatOriginSummary(state: LifeState, content: GameContent): string {
  const hometown =
    content.origins.hometowns.find((h) => h.id === state.origin.hometown)?.label ??
    state.origin.hometown;
  const family =
    content.origins.families.find((f) => f.id === state.origin.family)?.label ??
    state.origin.family;
  const familyTag =
    content.origins.familyTags.find((t) => t.id === state.origin.familyTag)?.label ??
    state.origin.familyTag;
  const gender =
    content.origins.genders.find((g) => g.id === state.origin.gender)?.label ??
    state.origin.gender;
  const uni = getUniversityTierDef(state.origin.universityTier)?.shortLabel;
  const studyRegion = getStudyRegionDef(state.origin.studyRegion)?.label;
  const major = getMajorCategoryDef(state.origin.majorCategory)?.label;
  const eduPart =
    state.origin.gaokaoScore && uni && studyRegion && major
      ? `、高考 ${state.origin.gaokaoScore} 分（${studyRegion}·${uni}·${major}）`
      : '';
  return `${state.origin.cohort} 届、${hometown}、${family}家庭（${familyTag}）、${gender}${eduPart}`;
}

export function buildStageReviewPayload(
  state: LifeState,
  stageId: StageId,
  content: GameContent,
): StageReviewPayload {
  const stageDef = content.stages.find((s) => s.id === stageId);
  const [startAge, endAge] = stageDef?.ageRange ?? [18, 22];

  const stageDecisions = state.decisions
    .filter((d) => d.stage === stageId)
    .map((d) => {
      const ev = content.events.find((e) => e.id === d.eventId);
      const fallbackUnchosen = ev
        ? ev.choices.filter((c) => c.id !== d.choiceId).map((c) => c.label)
        : [];
      return {
        age: d.age,
        title: d.eventTitle,
        choice: d.choiceLabel,
        unchosen: (d.unchosenLabels ?? fallbackUnchosen).slice(0, 3),
        outcome: d.outcomeLog,
      };
    });

  const startSnap =
    state.yearly.find((y) => y.age >= startAge) ?? state.yearly[0];
  const endSnap =
    [...state.yearly].reverse().find((y) => y.age <= endAge) ??
    state.yearly[state.yearly.length - 1];

  const finance = ensureFinanceState(state);
  const statChanges =
    startSnap && endSnap
      ? [
          `健康 ${startSnap.stats.health}→${endSnap.stats.health}`,
          `物质 ${getWealthTierLabel(startSnap.stats.wealth, content)}→${getWealthTierLabel(endSnap.stats.wealth, content)}（当前现金 ${formatWan(finance.cashWan)}，净资产 ${formatWan(finance.netWorthWan)}${finance.debtWan > 0 ? `，负债 ${formatWan(finance.debtWan)}` : ''}）`,
          `能力 ${startSnap.stats.ability}→${endSnap.stats.ability}`,
          `心态 ${startSnap.stats.mood}→${endSnap.stats.mood}`,
          `羁绊 ${startSnap.stats.bonds}→${endSnap.stats.bonds}`,
        ].join('；')
      : '';

  const stageLogs = state.log.filter(
    (l) => l.age >= startAge && l.age <= endAge,
  );
  const notable = stageLogs
    .filter((l) => l.starred || l.actionId)
    .map((l) => `${l.age}岁：${l.text}`);
  const keyLogs =
    notable.length > 0
      ? notable.slice(-5)
      : stageLogs.slice(-3).map((l) => `${l.age}岁：${l.text}`);

  const lastReview = [...state.reviews].reverse().find((r) => r.playerReply);
  const trackName =
    content.tracks.find((t) => t.id === state.track)?.name ?? state.track;
  const stageChats = (state.chats ?? [])
    .filter((c) => c.stage === stageId)
    .slice(-3)
    .map((c) => ({ age: c.age, userText: c.userText }));

  return {
    stage: stageId,
    stageName: stageDef?.name ?? stageId,
    originSummary: formatOriginSummary(state, content),
    trackName,
    decisions: stageDecisions,
    statChanges,
    keyLogs,
    previousReply: lastReview?.playerReply,
    stageChats: stageChats.length > 0 ? stageChats : undefined,
  };
}

export function buildMemoirPayload(
  state: LifeState,
  content: GameContent,
): MemoirPayload {
  const texture = computeTexture(state.lean);
  const trackName =
    content.tracks.find((t) => t.id === state.track)?.name ?? state.track;
  const seenSourceIds = new Set<string>();
  const sources: MemoirPayload['sources'] = [];

  // Pass 1: pick the single best choice-matched (or live-fetched) source for each decision
  for (const dec of state.decisions) {
    if (sources.length >= 10) break;
    const picked = pickBestSourcesForDecision({
      decision: dec,
      content,
      trackName,
      usedSourceIds: seenSourceIds,
      limit: 1,
    });
    for (const src of picked) {
      if (sources.length >= 10) break;
      sources.push({
        index: sources.length + 1,
        topicId: dec.topicId,
        matchedEventId: dec.eventId,
        source: src,
      });
    }
  }

  // Pass 2: if still under 10 and there were few decisions, fill with secondary perspective sources
  if (sources.length < 6) {
    for (const dec of state.decisions) {
      if (sources.length >= 10) break;
      const picked = pickBestSourcesForDecision({
        decision: dec,
        content,
        trackName,
        usedSourceIds: seenSourceIds,
        limit: 1,
      });
      for (const src of picked) {
        if (sources.length >= 10) break;
        sources.push({
          index: sources.length + 1,
          topicId: dec.topicId,
          matchedEventId: dec.eventId,
          source: src,
        });
      }
    }
  }

  const actionHighlights = (state.actionHistory ?? [])
    .slice(-6)
    .map((a) => `${a.age}岁（${a.label}）：${a.log}`);

  const chatHighlights = (state.chats ?? [])
    .slice(-5)
    .map((c) => ({ age: c.age, userText: c.userText }));

  return {
    name: state.name,
    originSummary: formatOriginSummary(state, content),
    trackName,
    ended: state.ended ?? { age: state.age, reason: 'retire' },
    texture: { code: texture.code, name: texture.name },
    stageReviews: state.reviews.map((r) => ({
      stage: r.stage,
      title: r.review.title,
      playerReply: r.playerReply,
      kanshanReply: r.kanshanReply,
    })),
    decisions: state.decisions.map((d) => {
      const ev = content.events.find((e) => e.id === d.eventId);
      const fallbackUnchosen = ev
        ? ev.choices.filter((c) => c.id !== d.choiceId).map((c) => c.label)
        : [];
      return {
        eventId: d.eventId,
        age: d.age,
        stage: d.stage,
        title: d.eventTitle,
        choice: d.choiceLabel,
        unchosen: (d.unchosenLabels ?? fallbackUnchosen).slice(0, 3),
        outcome: d.outcomeLog,
        topicId: d.topicId,
      };
    }),
    actionHighlights: actionHighlights.length > 0 ? actionHighlights : undefined,
    chatHighlights: chatHighlights.length > 0 ? chatHighlights : undefined,
    sources,
  };
}

export function getKanshanMoodForState(state: LifeState): KanshanMood {
  if (state.stats.health <= 30) return 'concerned';
  if (state.stats.mood <= 30) return 'warm';
  if (state.stats.mood >= 75 && state.stats.bonds >= 65) return 'wry';
  if (state.age >= 35 && state.stats.ability >= 65) return 'thinking';
  return 'calm';
}

export function getKanshanWhisper(state: LifeState, content: GameContent): string {
  return getRichKanshanWhisper(state, content);
}
