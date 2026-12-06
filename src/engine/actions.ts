import {
  applyDelta,
  evaluateCondition,
  formatTemplate,
  getCalendarYear,
} from './conditions';
import { applyActionFinance } from './finance';
import { computeOutcomeWeight } from './outcomes';
import type { Rng } from './rng';
import type {
  Delta,
  GameContent,
  LeanAxis,
  LifeAction,
  LifeState,
} from './types';

export interface ResolvedActionView {
  action: LifeAction;
  locked: boolean;
  cooldownLeft: number;
  hint?: string;
}

export interface PerformActionResult {
  state: LifeState;
  actionId: string;
  actionLabel: string;
  outcomeLog: string;
  delta: Delta;
  kanshanComment: string;
}

export function getAvailableActions(
  state: LifeState,
  content: GameContent,
): ResolvedActionView[] {
  const cooldownMap = state.actionCooldowns ?? {};

  return content.actions
    .filter((action) => evaluateCondition(action.visibleWhen, state))
    .map((action) => {
      const cooldownYears = action.cooldownYears ?? 2;
      const lastUsed = cooldownMap[action.id];
      const cooldownLeft =
        lastUsed !== undefined ? Math.max(0, cooldownYears - (state.age - lastUsed)) : 0;

      if (cooldownLeft > 0) {
        return {
          action,
          locked: true,
          cooldownLeft,
          hint: `再过 ${cooldownLeft} 年可再选`,
        };
      }

      const meetsReq = evaluateCondition(action.requires, state);
      if (!meetsReq) {
        return {
          action,
          locked: true,
          cooldownLeft: 0,
          hint: action.requiresHint ?? '当前条件尚未满足',
        };
      }

      return {
        action,
        locked: false,
        cooldownLeft: 0,
      };
    });
}

export function performLifeAction(
  state: LifeState,
  actionId: string,
  content: GameContent,
  rng: Rng,
): PerformActionResult {
  if (state.ended) {
    throw new Error('Cannot perform action after life has ended');
  }
  if (state.lastActionAge === state.age) {
    throw new Error('Already performed an action this year');
  }

  const action = content.actions.find((a) => a.id === actionId);
  if (!action) {
    throw new Error(`Action ${actionId} not found`);
  }
  if (!evaluateCondition(action.visibleWhen, state)) {
    throw new Error(`Action ${actionId} is not visible in current state`);
  }

  const cooldownYears = action.cooldownYears ?? 2;
  const lastUsed = state.actionCooldowns?.[action.id];
  if (lastUsed !== undefined && state.age - lastUsed < cooldownYears) {
    throw new Error(`Action ${actionId} is still on cooldown`);
  }

  if (!evaluateCondition(action.requires, state)) {
    throw new Error(`Action ${actionId} requirements not met`);
  }

  const eligible = action.outcomes.filter((o) => evaluateCondition(o.when, state));
  const pool = eligible.length > 0 ? eligible : action.outcomes;

  const peerOutcomes = pool.map((o) => ({ ...o, setTrack: undefined }));
  const picked = rng.weightedPick(pool, (o) =>
    computeOutcomeWeight({ ...o, setTrack: undefined }, state, peerOutcomes),
  );

  const finResult = applyActionFinance(state, picked.delta, picked.cashDeltaWan);
  const rawNextStats = applyDelta(state.stats, picked.delta);
  const nextStats = {
    ...rawNextStats,
    wealth: finResult.syncedWealthStat,
  };
  const tagSet = new Set(state.tags);
  if (picked.addTags) {
    for (const t of picked.addTags) tagSet.add(t);
  }
  if (picked.removeTags) {
    for (const t of picked.removeTags) tagSet.delete(t);
  }
  if (finResult.finance.cashWan < 0) {
    tagSet.add('cash_crisis');
  } else {
    tagSet.delete('cash_crisis');
  }

  const nextLean = { ...state.lean };
  if (action.lean) {
    for (const axis of ['risk', 'others', 'away', 'ideal'] as LeanAxis[]) {
      nextLean[axis] += action.lean[axis] ?? 0;
    }
  }

  const year = getCalendarYear(state.origin, state.age);
  const outcomeLog = formatTemplate(picked.log, state, content);
  const kanshanComment = formatTemplate(picked.kanshanComment, state, content);

  const nextYearly = state.yearly.map((entry) =>
    entry.age === state.age ? { age: state.age, stats: { ...nextStats } } : entry,
  );

  const nextEnded =
    nextStats.health <= 0
      ? { age: state.age, reason: 'health' as const }
      : state.ended;

  const nextState: LifeState = {
    ...state,
    stats: nextStats,
    finance: finResult.finance,
    tags: Array.from(tagSet),
    lean: nextLean,
    lastActionAge: state.age,
    actionCooldowns: {
      ...(state.actionCooldowns ?? {}),
      [action.id]: state.age,
    },
    actionHistory: [
      ...(state.actionHistory ?? []),
      {
        age: state.age,
        year,
        actionId: action.id,
        label: action.label,
        log: outcomeLog,
      },
    ],
    log: [
      ...state.log,
      {
        age: state.age,
        year,
        text: outcomeLog,
        actionId: action.id,
        actionLabel: action.label,
        delta: picked.delta,
        cashDeltaWan: finResult.cashDeltaWan !== 0 ? finResult.cashDeltaWan : undefined,
        kanshanComment,
      },
    ],
    yearly: nextYearly,
    ended: nextEnded,
  };

  return {
    state: nextState,
    actionId: action.id,
    actionLabel: action.label,
    outcomeLog,
    delta: picked.delta,
    kanshanComment,
  };
}
