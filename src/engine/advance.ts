import {
  applyDelta,
  evaluateCondition,
  formatTemplate,
  getCalendarYear,
} from './conditions';
import { advanceYearlyFinance } from './finance';
import type { Rng } from './rng';
import type {
  AdvanceResult,
  Delta,
  GameContent,
  LifeEvent,
  LifeState,
  StageDef,
} from './types';

function findStageForAge(stages: StageDef[], age: number): StageDef {
  for (const stage of stages) {
    if (age >= stage.ageRange[0] && age <= stage.ageRange[1]) {
      return stage;
    }
  }
  return stages[stages.length - 1];
}

export function getEligibleMilestones(
  state: LifeState,
  content: GameContent,
): LifeEvent[] {
  return content.events.filter(
    (event) =>
      event.kind === 'milestone' &&
      !state.seenEventIds.includes(event.id) &&
      evaluateCondition(event.when, state),
  );
}

export function isTrackExclusiveEvent(
  event: LifeEvent,
  trackId: string,
): boolean {
  return (
    Array.isArray(event.when.tracks) &&
    event.when.tracks.length === 1 &&
    event.when.tracks[0] === trackId
  );
}

function getEffectiveDilemmaWeight(
  event: LifeEvent,
  state: LifeState,
  stageTrackEventCount: number,
): number {
  let weight = event.weight;
  if (isTrackExclusiveEvent(event, state.track)) {
    if (stageTrackEventCount === 0) {
      weight *= state.cooldown.stageEventCount >= 1 ? 3.0 : 1.9;
    } else if (stageTrackEventCount === 1) {
      weight *= 1.1;
    } else {
      weight *= 0.55;
    }
  }
  return weight;
}

function pickEventForYear(
  state: LifeState,
  content: GameContent,
  rng: Rng,
): LifeEvent | undefined {
  const unseen = content.events.filter((e) => !state.seenEventIds.includes(e.id));

  // 1. Milestones take priority regardless of cooldown
  const milestones = getEligibleMilestones(state, content);
  if (milestones.length > 0) {
    return rng.weightedPick(milestones, (e) => e.weight);
  }

  // 2. Dilemmas respect per-stage cooldown and cap
  const stageDef = findStageForAge(content.stages, state.age);
  const minGap = stageDef.minEventGap ?? 2;
  const maxDilemmas = stageDef.maxDilemmas ?? 3;
  const sinceLast = state.age - state.cooldown.lastEventAge;
  if (sinceLast < minGap || state.cooldown.stageEventCount >= maxDilemmas) {
    return undefined;
  }

  const dilemmas = unseen.filter(
    (e) => e.kind === 'dilemma' && evaluateCondition(e.when, state),
  );
  if (dilemmas.length === 0) return undefined;

  // Probability ramp so early/struggle stages feel dense without clumping
  const triggerChance =
    sinceLast >= minGap + 2 ? 0.9 : sinceLast >= minGap + 1 ? 0.72 : 0.58;
  if (rng.next() > triggerChance) return undefined;

  // Balance track-exclusive career arcs with universal life events per stage
  const eventById = new Map(content.events.map((e) => [e.id, e]));
  let stageTrackEventCount = 0;
  for (const decision of state.decisions) {
    if (decision.stage !== state.stage) continue;
    const prevEvent = eventById.get(decision.eventId);
    if (
      prevEvent &&
      prevEvent.kind === 'dilemma' &&
      prevEvent.when.tracks?.length === 1
    ) {
      stageTrackEventCount += 1;
    }
  }

  return rng.weightedPick(dilemmas, (e) =>
    getEffectiveDilemmaWeight(e, state, stageTrackEventCount),
  );
}

function pickFlavorEntry(
  state: LifeState,
  content: GameContent,
  rng: Rng,
): { id: string; text: string } | undefined {
  const track = content.tracks.find((t) => t.id === state.track);
  const poolName = track?.flavorPool;

  const matched = content.flavors.filter((f) => {
    if (f.pool && f.pool !== poolName) return false;
    return evaluateCondition(f.when, state);
  });

  if (matched.length === 0) return undefined;

  const seenSet = new Set(state.seenFlavorIds ?? []);
  const unseen = matched.filter((f) => !seenSet.has(f.id));
  const candidates = unseen.length > 0 ? unseen : matched;

  // Prefer pool-specific flavors slightly over generic ones
  const chosen = rng.weightedPick(candidates, (f) => (f.pool ? 2.5 : 1));
  return {
    id: chosen.id,
    text: formatTemplate(chosen.text, state, content),
  };
}

export function advanceYear(
  state: LifeState,
  content: GameContent,
  rng: Rng,
): AdvanceResult {
  if (state.ended) {
    return { state, happenings: { ended: state.ended } };
  }

  const maxAge = content.stages[content.stages.length - 1].ageRange[1];
  const nextAge = state.age + 1;
  const prevStage = state.stage;
  const nextStageDef = findStageForAge(content.stages, nextAge);
  const stageChanged = nextStageDef.id !== prevStage;

  // 1. Collect natural delta: age decay + track drift + ageMods + focus + micro noise
  let stats = { ...state.stats };
  const tagSet = new Set(state.tags);

  for (const decay of content.origins.ageDecay) {
    if (nextAge >= decay.from) {
      stats = applyDelta(stats, decay.yearly);
    }
  }

  const track = content.tracks.find((t) => t.id === state.track);
  if (track) {
    stats = applyDelta(stats, track.yearly);
    if (track.ageMods) {
      for (const mod of track.ageMods) {
        if (nextAge >= mod.from) {
          if (mod.yearly) stats = applyDelta(stats, mod.yearly);
          if (mod.addTags) {
            for (const tag of mod.addTags) tagSet.add(tag);
          }
        }
      }
    }
  }

  const focusEffect = content.origins.focusEffects[state.focus];
  if (focusEffect) {
    stats = applyDelta(stats, focusEffect.yearly);
  }

  const microNoise: Delta = {
    mood: rng.int(-1, 1),
    health: rng.int(-1, 1) === -1 && nextAge >= 35 ? -1 : 0,
  };
  stats = applyDelta(stats, microNoise);

  // Persistent consequences of unresolved stress/overwork/burnout/debt
  if (tagSet.has('overworked')) {
    stats = applyDelta(stats, {
      health: -1,
      mood: nextAge % 2 === 0 ? -1 : 0,
    });
  }
  if (tagSet.has('parent_ill') && !tagSet.has('parent_gone')) {
    stats = applyDelta(stats, { mood: -1 });
  }
  if (stats.mood <= 18) {
    stats = applyDelta(stats, { health: -1, ability: -1 });
  }

  // Advance real annual wealth ledger (income, living, mortgage, child, medical, debt interest)
  const financeStep = advanceYearlyFinance(
    state,
    nextAge,
    stats,
    tagSet,
    rng,
  );
  if (financeStep.mortgagePaidOff) {
    tagSet.delete('mortgage');
  }
  if (financeStep.inCashCrisis) {
    tagSet.add('cash_crisis');
    stats = applyDelta(stats, {
      mood: -2,
      health: financeStep.finance.cashWan <= -15 ? -1 : 0,
      bonds: -1,
    });
  } else {
    tagSet.delete('cash_crisis');
  }
  stats = {
    ...stats,
    wealth: financeStep.syncedWealthStat,
  };

  const year = getCalendarYear(state.origin, nextAge);

  const yearDelta: Delta = {
    health: stats.health - state.stats.health,
    wealth: stats.wealth - state.stats.wealth,
    ability: stats.ability - state.stats.ability,
    mood: stats.mood - state.stats.mood,
    bonds: stats.bonds - state.stats.bonds,
  };

  let nextState: LifeState = {
    ...state,
    age: nextAge,
    stage: nextStageDef.id,
    stats,
    finance: financeStep.finance,
    tags: Array.from(tagSet),
    cooldown: stageChanged
      ? { lastEventAge: state.cooldown.lastEventAge, stageEventCount: 0 }
      : { ...state.cooldown },
    yearly: [...state.yearly, { age: nextAge, stats: { ...stats } }],
  };

  // 2. Flavor log for this year (deduplicated across the run)
  const flavorEntry = pickFlavorEntry(nextState, content, rng);
  const flavorText = flavorEntry?.text;
  if (flavorEntry) {
    const prevSeen = nextState.seenFlavorIds ?? [];
    nextState = {
      ...nextState,
      seenFlavorIds: prevSeen.includes(flavorEntry.id)
        ? prevSeen
        : [...prevSeen, flavorEntry.id],
      log: [...nextState.log, { age: nextAge, year, text: flavorEntry.text }],
    };
  }

  // 3. Check early ending or retirement
  if (nextState.stats.health <= 0) {
    const ended = { age: nextAge, reason: 'health' as const };
    nextState = {
      ...nextState,
      ended,
      log: [
        ...nextState.log,
        {
          age: nextAge,
          year,
          text: `${year} 年，这一生停在了 ${nextAge} 岁。`,
        },
      ],
    };
    return {
      state: nextState,
      happenings: { flavorText, yearDelta, ended },
    };
  }

  if (nextAge >= maxAge) {
    const ended = { age: nextAge, reason: 'retire' as const };
    nextState = {
      ...nextState,
      ended,
      log: [
        ...nextState.log,
        {
          age: nextAge,
          year,
          text: `${year} 年，你到了 ${nextAge} 岁，临近退休，回头看这一路，像翻完一本厚厚的旧笔记。`,
        },
      ],
    };
    return {
      state: nextState,
      happenings: { flavorText, yearDelta, ended },
    };
  }

  // 4. Event check (defer dilemma if a stage just ended so review can pause cleanly)
  const event = stageChanged ? undefined : pickEventForYear(nextState, content, rng);

  return {
    state: nextState,
    happenings: {
      stageEnded: stageChanged ? prevStage : undefined,
      event,
      flavorText,
      yearDelta,
    },
  };
}
