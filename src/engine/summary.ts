import { getWealthTierLabel } from './conditions';
import { computeTexture } from './texture';
import type {
  GameContent,
  KanshanMood,
  LifeState,
  SourceRef,
  StageId,
} from './types';

export interface StageReviewPayload {
  stage: StageId;
  stageName: string;
  originSummary: string;
  trackName: string;
  decisions: Array<{ age: number; title: string; choice: string; outcome: string }>;
  statChanges: string;
  keyLogs: string[];
  previousReply?: string;
}

export interface MemoirPayload {
  name: string;
  originSummary: string;
  ended: { age: number; reason: 'retire' | 'health' };
  texture: { code: string; name: string };
  stageReviews: Array<{ stage: StageId; title: string; playerReply?: string }>;
  decisions: Array<{
    age: number;
    stage: StageId;
    title: string;
    choice: string;
    outcome: string;
    topicId: string;
  }>;
  sources: Array<{ index: number; topicId: string; source: SourceRef }>;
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
  return `${state.origin.cohort} 届、${hometown}、${family}家庭（${familyTag}）、${gender}`;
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
    .map((d) => ({
      age: d.age,
      title: d.eventTitle,
      choice: d.choiceLabel,
      outcome: d.outcomeLog,
    }));

  const startSnap =
    state.yearly.find((y) => y.age >= startAge) ?? state.yearly[0];
  const endSnap =
    [...state.yearly].reverse().find((y) => y.age <= endAge) ??
    state.yearly[state.yearly.length - 1];

  const statChanges =
    startSnap && endSnap
      ? [
          `健康 ${startSnap.stats.health}→${endSnap.stats.health}`,
          `物质 ${getWealthTierLabel(startSnap.stats.wealth, content)}→${getWealthTierLabel(endSnap.stats.wealth, content)}`,
          `能力 ${startSnap.stats.ability}→${endSnap.stats.ability}`,
          `心态 ${startSnap.stats.mood}→${endSnap.stats.mood}`,
          `羁绊 ${startSnap.stats.bonds}→${endSnap.stats.bonds}`,
        ].join('；')
      : '';

  const stageLogs = state.log.filter(
    (l) => l.age >= startAge && l.age <= endAge,
  );
  const starred = stageLogs.filter((l) => l.starred).map((l) => `${l.age}岁：${l.text}`);
  const keyLogs =
    starred.length > 0
      ? starred.slice(-4)
      : stageLogs.slice(-3).map((l) => `${l.age}岁：${l.text}`);

  const lastReview = state.reviews[state.reviews.length - 1];
  const trackName =
    content.tracks.find((t) => t.id === state.track)?.name ?? state.track;

  return {
    stage: stageId,
    stageName: stageDef?.name ?? stageId,
    originSummary: formatOriginSummary(state, content),
    trackName,
    decisions: stageDecisions,
    statChanges,
    keyLogs,
    previousReply: lastReview?.playerReply,
  };
}

export function buildMemoirPayload(
  state: LifeState,
  content: GameContent,
): MemoirPayload {
  const texture = computeTexture(state.lean);
  const seenSourceIds = new Set<string>();
  const sources: MemoirPayload['sources'] = [];

  for (const dec of state.decisions) {
    if (sources.length >= 8) break;
    const topic = content.topics.find((t) => t.id === dec.topicId);
    if (!topic) continue;
    for (const src of topic.sources) {
      if (sources.length >= 8) break;
      if (seenSourceIds.has(src.id)) continue;
      seenSourceIds.add(src.id);
      sources.push({
        index: sources.length + 1,
        topicId: topic.id,
        source: src,
      });
    }
  }

  return {
    name: state.name,
    originSummary: formatOriginSummary(state, content),
    ended: state.ended ?? { age: state.age, reason: 'retire' },
    texture: { code: texture.code, name: texture.name },
    stageReviews: state.reviews.map((r) => ({
      stage: r.stage,
      title: r.review.title,
      playerReply: r.playerReply,
    })),
    decisions: state.decisions.map((d) => ({
      age: d.age,
      stage: d.stage,
      title: d.eventTitle,
      choice: d.choiceLabel,
      outcome: d.outcomeLog,
      topicId: d.topicId,
    })),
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
