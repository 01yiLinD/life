import {
  STAT_KEYS,
  applyDelta,
  evaluateCondition,
  formatTemplate,
  getCalendarYear,
} from './conditions';
import { applyDecisionFinance, ensureFinanceState } from './finance';
import type { Rng } from './rng';
import type {
  Choice,
  Delta,
  GameContent,
  KanshanMood,
  LeanAxis,
  LifeEvent,
  LifeState,
  Outcome,
  StatKey,
} from './types';
import { pickChoiceEcho } from './whispers';

export interface ChoiceOddsEstimate {
  successPct: number;
  failurePct: number;
  keyStats: StatKey[];
  dragFactors: string[];
}

export interface ResolvedChoiceView {
  choice: Choice;
  locked: boolean;
  requiresHint?: string;
  odds?: ChoiceOddsEstimate;
}

export type OutcomeValence = 'success' | 'mixed' | 'failure';

function computeOutcomeScore(outcome: Outcome): number {
  const d = outcome.delta;
  const boughtHome = Boolean(outcome.addTags?.includes('homeowner'));
  let score =
    (d.health ?? 0) +
    (d.wealth ?? 0) +
    (d.ability ?? 0) +
    (d.mood ?? 0) * 1.4 +
    (d.bonds ?? 0);

  if (outcome.cashDeltaWan) {
    score += Math.max(-10, Math.min(10, outcome.cashDeltaWan * 0.15));
  }
  if (boughtHome) score += 6;
  if (outcome.addTags?.includes('layoff_risk')) score -= 5;
  if (outcome.setTrack === 'gap' && (d.mood ?? 0) < 0) score -= 7;
  if (outcome.setTrack === 'bigtech' || outcome.setTrack === 'civil_service' || outcome.setTrack === 'grad_school') {
    score += 3;
  }
  return score;
}

export function classifyOutcomeValence(
  outcome: Outcome,
  peers?: readonly Outcome[],
): OutcomeValence {
  const d = outcome.delta;
  const boughtHome = Boolean(outcome.addTags?.includes('homeowner'));
  const net =
    (d.health ?? 0) +
    (d.wealth ?? 0) +
    (d.ability ?? 0) +
    (d.mood ?? 0) +
    (d.bonds ?? 0);

  // Relative classification when comparing multiple eligible outcomes of the same choice
  if (peers && peers.length >= 2) {
    const scores = peers.map(computeOutcomeScore);
    const bestScore = Math.max(...scores);
    const worstScore = Math.min(...scores);
    const myScore = computeOutcomeScore(outcome);
    const spread = bestScore - worstScore;

    if (spread >= 3) {
      if (myScore >= bestScore - 1.5) return 'success';
      if (
        myScore <= worstScore + 1.5 ||
        (d.mood ?? 0) <= -3 ||
        outcome.addTags?.includes('layoff_risk') ||
        (outcome.setTrack === 'gap' && (d.mood ?? 0) < 0)
      ) {
        return 'failure';
      }
      return 'mixed';
    }
  }

  const severeMoodHit = (d.mood ?? 0) <= -4;
  const severeWealthHit =
    !boughtHome &&
    ((d.wealth ?? 0) <= -6 || (outcome.cashDeltaWan ?? 0) <= -15);
  const severeHealthHit = (d.health ?? 0) <= -8;
  const forcedGap = outcome.setTrack === 'gap' && (d.mood ?? 0) < 0;

  if (severeMoodHit || severeWealthHit || severeHealthHit || forcedGap || net <= 0) {
    return 'failure';
  }
  if (net >= 4 && (d.mood ?? 0) >= -1) {
    return 'success';
  }
  return 'mixed';
}

export function getActiveDragFactors(state: LifeState): string[] {
  const factors: string[] = [];
  const fin = ensureFinanceState(state);
  if (state.stats.health < 35) factors.push('健康偏低');
  else if (state.tags.includes('overworked')) factors.push('过劳透支');
  if (state.stats.mood < 35) factors.push('心态低迷');
  if (fin.cashWan < 0 || state.tags.includes('cash_crisis')) factors.push('现金流紧张');
  if (
    state.age >= 35 &&
    state.tags.includes('layoff_risk') &&
    state.stats.ability < 72 &&
    !state.tags.includes('bt_ai_wave') &&
    !state.tags.includes('craft_master')
  ) {
    factors.push('年龄与岗位承压');
  }
  if (
    state.age <= 27 &&
    (state.tags.includes('edu_erben') || state.tags.includes('edu_vocational')) &&
    state.stats.ability < 64
  ) {
    factors.push('学历初筛门槛');
  }
  return factors;
}

export function computeOutcomeWeight(
  outcome: Outcome,
  state: LifeState,
  peers?: readonly Outcome[],
): number {
  let weight = outcome.weight;

  // 1. Centered stat modifier: >50 boosts, <50 penalizes
  if (outcome.weightBy) {
    for (const key of STAT_KEYS) {
      const factor = outcome.weightBy[key];
      if (factor !== undefined) {
        weight += (state.stats[key] - 50) * factor * 1.3;
      }
    }
  }

  // 2. Global state friction so low health/mood/cash/overwork genuinely hurts odds
  const valence = classifyOutcomeValence(outcome, peers);
  const fin = ensureFinanceState(state);
  const lowHealth = state.stats.health < 38;
  const criticalHealth = state.stats.health < 24;
  const overworked = state.tags.includes('overworked');
  const lowMood = state.stats.mood < 38;
  const criticalMood = state.stats.mood < 22;
  const cashTight = fin.cashWan < 0 || state.tags.includes('cash_crisis');
  const ageHeadwind =
    state.age >= 35 &&
    state.tags.includes('layoff_risk') &&
    state.stats.ability < 72 &&
    !state.tags.includes('bt_ai_wave') &&
    !state.tags.includes('craft_master');
  const degreeHeadwind =
    state.age <= 27 &&
    (state.tags.includes('edu_erben') || state.tags.includes('edu_vocational')) &&
    state.stats.ability < 64;
  const eliteDegreeBoost =
    state.age <= 28 &&
    (state.tags.includes('edu_985') || state.tags.includes('edu_211'));

  if (valence === 'success') {
    if (criticalHealth) weight *= 0.58;
    else if (lowHealth) weight *= 0.76;
    if (overworked) weight *= 0.84;

    if (criticalMood) weight *= 0.62;
    else if (lowMood) weight *= 0.78;

    if (cashTight) weight *= 0.8;
    if (ageHeadwind) weight *= 0.84;
    if (degreeHeadwind) weight *= 0.82;
    if (eliteDegreeBoost) weight *= 1.06;
  } else if (valence === 'failure') {
    if (criticalHealth) weight *= 1.5;
    else if (lowHealth) weight *= 1.28;
    if (overworked) weight *= 1.2;

    if (criticalMood) weight *= 1.45;
    else if (lowMood) weight *= 1.25;

    if (cashTight) weight *= 1.3;
    if (ageHeadwind) weight *= 1.22;
    if (degreeHeadwind) weight *= 1.2;
  }

  return Math.max(4, weight);
}

export function estimateChoiceOdds(
  state: LifeState,
  choice: Choice,
): ChoiceOddsEstimate | undefined {
  const eligible = choice.outcomes.filter((o) => evaluateCondition(o.when, state));
  const pool = eligible.length > 0 ? eligible : choice.outcomes;
  if (pool.length <= 1) return undefined;

  let totalWeight = 0;
  let successWeight = 0;
  let failureWeight = 0;
  const statSet = new Set<StatKey>();

  for (const outcome of pool) {
    const w = computeOutcomeWeight(outcome, state, pool);
    const valence = classifyOutcomeValence(outcome, pool);
    totalWeight += w;
    if (valence === 'success') {
      successWeight += w;
    } else if (valence === 'failure') {
      failureWeight += w;
    }
    if (outcome.weightBy) {
      for (const key of STAT_KEYS) {
        if ((outcome.weightBy[key] ?? 0) > 0) statSet.add(key);
      }
    }
  }

  if (totalWeight <= 0 || successWeight <= 0 || successWeight >= totalWeight) {
    return undefined;
  }

  const successPct = Math.max(5, Math.min(95, Math.round((successWeight / totalWeight) * 100)));
  const failurePct = Math.max(0, Math.min(95, Math.round((failureWeight / totalWeight) * 100)));

  return {
    successPct,
    failurePct,
    keyStats: Array.from(statSet),
    dragFactors: getActiveDragFactors(state),
  };
}

export function getAvailableChoices(
  state: LifeState,
  event: LifeEvent,
): ResolvedChoiceView[] {
  return event.choices
    .filter((choice) => evaluateCondition(choice.visibleWhen, state))
    .map((choice) => {
      const meetsReq = evaluateCondition(choice.requires, state);
      return {
        choice,
        locked: !meetsReq,
        requiresHint: meetsReq ? undefined : choice.requiresHint ?? '当前条件尚未满足',
        odds: meetsReq ? estimateChoiceOdds(state, choice) : undefined,
      };
    });
}

export interface ResolveChoiceResult {
  state: LifeState;
  choiceLabel: string;
  outcomeIndex: number;
  outcomeValence: OutcomeValence;
  outcomeLog: string;
  delta: Delta;
  cashDeltaWan?: number;
  debtDeltaWan?: number;
  newTrackName?: string;
  kanshanComment: string;
  kanshanMood: KanshanMood;
}

export function resolveChoice(
  state: LifeState,
  event: LifeEvent,
  choiceId: string,
  content: GameContent,
  rng: Rng,
): ResolveChoiceResult {
  const choice = event.choices.find((c) => c.id === choiceId);
  if (!choice) {
    throw new Error(`Choice ${choiceId} not found in event ${event.id}`);
  }
  if (!evaluateCondition(choice.visibleWhen, state)) {
    throw new Error(`Choice ${choiceId} is not visible in current state`);
  }
  if (!evaluateCondition(choice.requires, state)) {
    throw new Error(`Choice ${choiceId} requirements not met`);
  }

  // Filter outcomes by hard condition `when`, fallback to all if none match
  const indexed = choice.outcomes.map((outcome, index) => ({ outcome, index }));
  const eligible = indexed.filter(({ outcome }) =>
    evaluateCondition(outcome.when, state),
  );
  const pool = eligible.length > 0 ? eligible : indexed;
  const peerOutcomes = pool.map(({ outcome }) => outcome);

  const picked = rng.weightedPick(pool, ({ outcome }) =>
    computeOutcomeWeight(outcome, state, peerOutcomes),
  );
  const { outcome, index: outcomeIndex } = picked;
  const outcomeValence = classifyOutcomeValence(outcome, peerOutcomes);

  const boughtHome = Boolean(
    outcome.addTags?.includes('homeowner') && !state.tags.includes('homeowner'),
  );
  const soldHome = Boolean(
    outcome.removeTags?.includes('homeowner') && state.tags.includes('homeowner'),
  );

  const finResult = applyDecisionFinance(state, {
    cashDeltaWan: outcome.cashDeltaWan,
    debtDeltaWan: outcome.debtDeltaWan,
    assetDeltaWan: outcome.assetDeltaWan,
    wealthStatDelta: outcome.delta.wealth,
    boughtHome,
    soldHome,
  });

  const rawNextStats = applyDelta(state.stats, outcome.delta);
  const nextStats = {
    ...rawNextStats,
    wealth: finResult.syncedWealthStat,
  };

  const tagSet = new Set(state.tags);
  if (outcome.addTags) {
    for (const t of outcome.addTags) tagSet.add(t);
  }
  if (outcome.removeTags) {
    for (const t of outcome.removeTags) tagSet.delete(t);
  }
  if (finResult.finance.cashWan < 0) {
    tagSet.add('cash_crisis');
  } else {
    tagSet.delete('cash_crisis');
  }

  const nextLean = { ...state.lean };
  if (choice.lean) {
    for (const axis of ['risk', 'others', 'away', 'ideal'] as LeanAxis[]) {
      nextLean[axis] += choice.lean[axis] ?? 0;
    }
  }

  const year = getCalendarYear(state.origin, state.age);
  const outcomeLog = formatTemplate(outcome.log, state, content);
  const formattedChoiceLabel = formatTemplate(choice.label, state, content);
  const unchosenLabels = event.choices
    .filter((c) => c.id !== choice.id && evaluateCondition(c.visibleWhen, state))
    .map((c) => formatTemplate(c.label, state, content));
  const changedTrack = Boolean(outcome.setTrack && outcome.setTrack !== state.track);
  const newTrackName = changedTrack
    ? content.tracks.find((t) => t.id === outcome.setTrack)?.name
    : undefined;
  const echo = pickChoiceEcho({
    age: state.age,
    choice,
    delta: outcome.delta,
    changedTrack,
  });

  const nextEnded =
    nextStats.health <= 0
      ? { age: state.age, reason: 'health' as const }
      : state.ended;

  const nextYearly = state.yearly.map((entry) =>
    entry.age === state.age ? { age: state.age, stats: { ...nextStats } } : entry,
  );

  const nextState: LifeState = {
    ...state,
    stats: nextStats,
    finance: finResult.finance,
    tags: Array.from(tagSet),
    track: outcome.setTrack ?? state.track,
    lean: nextLean,
    cooldown: {
      lastEventAge: state.age,
      stageEventCount: state.cooldown.stageEventCount + 1,
    },
    seenEventIds: state.seenEventIds.includes(event.id)
      ? state.seenEventIds
      : [...state.seenEventIds, event.id],
    log: [
      ...state.log,
      {
        age: state.age,
        year,
        text: outcomeLog,
        eventId: event.id,
        delta: outcome.delta,
        cashDeltaWan: finResult.cashDeltaWan !== 0 ? finResult.cashDeltaWan : undefined,
        kanshanComment: echo.comment,
      },
    ],
    decisions: [
      ...state.decisions,
      {
        age: state.age,
        year,
        stage: state.stage,
        eventId: event.id,
        eventTitle: formatTemplate(event.title, state, content),
        choiceId: choice.id,
        choiceLabel: formattedChoiceLabel,
        unchosenLabels,
        outcomeIndex,
        outcomeLog,
        delta: outcome.delta,
        cashDeltaWan: finResult.cashDeltaWan !== 0 ? finResult.cashDeltaWan : undefined,
        debtDeltaWan: finResult.debtDeltaWan !== 0 ? finResult.debtDeltaWan : undefined,
        kanshanComment: echo.comment,
        topicId: event.topicId,
      },
    ],
    yearly: nextYearly,
    ended: nextEnded,
  };

  return {
    state: nextState,
    choiceLabel: formattedChoiceLabel,
    outcomeIndex,
    outcomeValence,
    outcomeLog,
    delta: outcome.delta,
    cashDeltaWan: finResult.cashDeltaWan !== 0 ? finResult.cashDeltaWan : undefined,
    debtDeltaWan: finResult.debtDeltaWan !== 0 ? finResult.debtDeltaWan : undefined,
    newTrackName,
    kanshanComment: echo.comment,
    kanshanMood: echo.mood,
  };
}
