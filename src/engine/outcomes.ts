import {
  STAT_KEYS,
  applyDelta,
  evaluateCondition,
  formatTemplate,
  getCalendarYear,
} from './conditions';
import type { Rng } from './rng';
import type {
  Choice,
  GameContent,
  LeanAxis,
  LifeEvent,
  LifeState,
  Outcome,
} from './types';

export interface ResolvedChoiceView {
  choice: Choice;
  locked: boolean;
  requiresHint?: string;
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
      };
    });
}

export function computeOutcomeWeight(outcome: Outcome, state: LifeState): number {
  let weight = outcome.weight;
  if (outcome.weightBy) {
    for (const key of STAT_KEYS) {
      const factor = outcome.weightBy[key];
      if (factor !== undefined) {
        weight += state.stats[key] * factor;
      }
    }
  }
  return Math.max(0.1, weight);
}

export function resolveChoice(
  state: LifeState,
  event: LifeEvent,
  choiceId: string,
  content: GameContent,
  rng: Rng,
): { state: LifeState; outcomeIndex: number; outcomeLog: string } {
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

  const picked = rng.weightedPick(pool, ({ outcome }) =>
    computeOutcomeWeight(outcome, state),
  );
  const { outcome, index: outcomeIndex } = picked;

  const nextStats = applyDelta(state.stats, outcome.delta);
  const tagSet = new Set(state.tags);
  if (outcome.addTags) {
    for (const t of outcome.addTags) tagSet.add(t);
  }
  if (outcome.removeTags) {
    for (const t of outcome.removeTags) tagSet.delete(t);
  }

  const nextLean = { ...state.lean };
  if (choice.lean) {
    for (const axis of ['risk', 'others', 'away', 'ideal'] as LeanAxis[]) {
      nextLean[axis] += choice.lean[axis] ?? 0;
    }
  }

  const year = getCalendarYear(state.origin, state.age);
  const outcomeLog = formatTemplate(outcome.log, state, content);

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
        choiceLabel: choice.label,
        outcomeIndex,
        outcomeLog,
        topicId: event.topicId,
      },
    ],
    yearly: nextYearly,
    ended: nextEnded,
  };

  return { state: nextState, outcomeIndex, outcomeLog };
}
