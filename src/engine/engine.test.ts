import { describe, expect, it } from 'vitest';
import { loadContent } from '@/content';
import {
  advanceYear,
  computeLifeBadges,
  computeTexture,
  createInitialLifeState,
  createRng,
  evaluateCondition,
  getAvailableActions,
  getEligibleMilestones,
  getAvailableChoices,
  getCalendarYear,
  performLifeAction,
  resolveChoice,
  rollOrigin,
  validateAllocation,
} from './index';
import type { Origin } from './types';

describe('content schema & integrity', () => {
  it('loads all content files with valid references', () => {
    const content = loadContent();
    expect(content.stages).toHaveLength(5);
    expect(content.tracks.length).toBeGreaterThanOrEqual(10);
    expect(content.topics.length).toBeGreaterThanOrEqual(15);
    expect(content.events.length).toBeGreaterThanOrEqual(50);
    expect(content.flavors.length).toBeGreaterThanOrEqual(100);
    expect(content.actions.length).toBeGreaterThanOrEqual(10);
    expect(content.badges.length).toBeGreaterThanOrEqual(12);
  });
});

describe('origin & allocation rules', () => {
  const content = loadContent();

  it('offers the major-choice milestone immediately at the 18-year-old starting point', () => {
    const state = createInitialLifeState({
      seed: 42,
      name: '测试',
      origin: {
        hometown: 'county',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2026,
        gender: 'f',
      },
      allocation: { ability: 6, mood: 6 },
      content,
    });

    expect(state.age).toBe(18);
    expect(getEligibleMilestones(state, content).map((event) => event.id)).toContain(
      'study_major',
    );
  });

  it('rejects allocating points to wealth or exceeding budget/cap', () => {
    expect(validateAllocation({ wealth: 1 }, content.origins).valid).toBe(false);
    expect(validateAllocation({ health: 7 }, content.origins).valid).toBe(false);
    expect(
      validateAllocation({ health: 6, ability: 6, mood: 1 }, content.origins)
        .valid,
    ).toBe(false);
    expect(
      validateAllocation({ health: 4, ability: 4, mood: 2, bonds: 2 }, content.origins)
        .valid,
    ).toBe(true);
  });

  it('computes calendar year from cohort and age', () => {
    const origin: Origin = {
      hometown: 'county',
      family: 'normal',
      familyTag: 'only_child',
      cohort: 2026,
      gender: 'm',
    };
    expect(getCalendarYear(origin, 18)).toBe(2022);
    expect(getCalendarYear(origin, 22)).toBe(2026);
    expect(getCalendarYear(origin, 60)).toBe(2064);
  });
});

describe('causal conditions: visibleWhen, requires, outcome.when', () => {
  const content = loadContent();

  it('hides family-specific choices when visibleWhen is not met', () => {
    const majorEvent = content.events.find((e) => e.id === 'study_major')!;
    const normalState = createInitialLifeState({
      seed: 42,
      name: '测试',
      origin: {
        hometown: 'county',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2026,
        gender: 'f',
      },
      allocation: { ability: 6, mood: 6 },
      content,
    });
    const bizState = createInitialLifeState({
      seed: 42,
      name: '测试',
      origin: {
        hometown: 'county',
        family: 'comfortable',
        familyTag: 'parents_business',
        cohort: 2026,
        gender: 'f',
      },
      allocation: { ability: 6, mood: 6 },
      content,
    });

    const normalChoices = getAvailableChoices(normalState, majorEvent);
    const bizChoices = getAvailableChoices(bizState, majorEvent);

    expect(normalChoices.some((c) => c.choice.id === 'family_advice')).toBe(false);
    expect(bizChoices.some((c) => c.choice.id === 'family_advice')).toBe(true);
  });

  it('locks choices when requires is not met', () => {
    const houseEvent = content.events.find((e) => e.id === 'thirties_buy_house')!;
    const poorState = createInitialLifeState({
      seed: 7,
      name: '测试',
      origin: {
        hometown: 'village',
        family: 'poor',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'm',
      },
      allocation: { health: 6, ability: 6 },
      content,
    });
    const choices = getAvailableChoices(poorState, houseEvent);
    const buyChoice = choices.find((c) => c.choice.id === 'buy_now')!;
    expect(buyChoice.locked).toBe(true);
    expect(buyChoice.requiresHint).toBeTruthy();
  });

  it('filters outcomes by outcome.when according to family condition', () => {
    const houseEvent = content.events.find((e) => e.id === 'thirties_buy_house')!;
    const wealthyState = createInitialLifeState({
      seed: 99,
      name: '测试',
      origin: {
        hometown: 'tier1',
        family: 'wealthy',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'm',
      },
      allocation: { health: 4, ability: 4, mood: 4 },
      content,
    });
    const resolved = resolveChoice(
      wealthyState,
      houseEvent,
      'buy_now',
      content,
      createRng(99),
    );
    expect(resolved.outcomeIndex).toBe(0);
    expect(resolved.state.tags).toContain('homeowner');
    expect(resolved.state.tags).toContain('mortgage');
  });
});

describe('full life determinism & invariants', () => {
  const content = loadContent();

  function runLife(seed: number) {
    const rng = createRng(seed);
    const origin = rollOrigin(content.origins, rng);
    let state = createInitialLifeState({
      seed,
      name: '旅人',
      origin,
      allocation: { health: 3, ability: 3, mood: 3, bonds: 3 },
      content,
    });

    let guard = 0;
    while (!state.ended && guard < 100) {
      guard += 1;
      const res = advanceYear(state, content, rng);
      state = res.state;
      if (res.happenings.event && !state.ended) {
        const available = getAvailableChoices(state, res.happenings.event).filter(
          (c) => !c.locked,
        );
        const pick = rng.pick(available);
        state = resolveChoice(
          state,
          res.happenings.event,
          pick.choice.id,
          content,
          rng,
        ).state;
      }
    }
    return state;
  }

  it('produces identical final states for the same seed', () => {
    const a = runLife(20261205);
    const b = runLife(20261205);
    expect(a.ended).toBeTruthy();
    expect(a.stats).toEqual(b.stats);
    expect(a.decisions).toEqual(b.decisions);
    expect(computeTexture(a.lean)).toEqual(computeTexture(b.lean));
  });

  it('keeps all stats clamped to 0-100', () => {
    const state = runLife(12345);
    for (const snap of state.yearly) {
      for (const val of Object.values(snap.stats)) {
        expect(val).toBeGreaterThanOrEqual(0);
        expect(val).toBeLessThanOrEqual(100);
      }
    }
  });

  it('evaluates compound conditions accurately', () => {
    const state = createInitialLifeState({
      seed: 1,
      name: '测试',
      origin: {
        hometown: 'tier2',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2026,
        gender: 'f',
      },
      allocation: { ability: 6, health: 6 },
      content,
    });
    expect(
      evaluateCondition(
        { age: [18, 22], tagsAll: ['only_child'], tagsNone: ['married'] },
        state,
      ),
    ).toBe(true);
    expect(evaluateCondition({ tagsAll: ['married'] }, state)).toBe(false);
  });

  it('deduplicates yearly flavor entries across a full life run', () => {
    const state = runLife(20261206);
    const seen = state.seenFlavorIds ?? [];
    expect(seen.length).toBeGreaterThan(20);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('supports voluntary yearly actions with requirements, per-year limit, and cooldowns', () => {
    const poorYouth = createInitialLifeState({
      seed: 88,
      name: '测试',
      origin: {
        hometown: 'village',
        family: 'poor',
        familyTag: 'only_child',
        cohort: 2026,
        gender: 'm',
      },
      allocation: { health: 4, ability: 4, mood: 4 },
      content,
    });

    const initialActions = getAvailableActions(poorYouth, content);
    expect(initialActions.some((a) => a.action.id === 'visit_parents' && !a.locked)).toBe(
      true,
    );

    const acted = performLifeAction(
      poorYouth,
      'visit_parents',
      content,
      createRng(88),
    );
    expect(acted.state.lastActionAge).toBe(poorYouth.age);
    expect(acted.kanshanComment.length).toBeGreaterThan(0);
    expect(acted.state.actionHistory).toHaveLength(1);

    // Cannot act a second time in the exact same year
    expect(() =>
      performLifeAction(acted.state, 'quiet_hobby', content, createRng(89)),
    ).toThrow();

    // Advance 1 year: visit_parents (cooldown 2) should still be on cooldown
    const nextYear = advanceYear(acted.state, content, createRng(90)).state;
    const nextActions = getAvailableActions(nextYear, content);
    const visitView = nextActions.find((a) => a.action.id === 'visit_parents')!;
    expect(visitView.locked).toBe(true);
    expect(visitView.cooldownLeft).toBe(1);
  });

  it('unlocks cross-decade butterfly choices and awards matching life badges', () => {
    const base = createInitialLifeState({
      seed: 314,
      name: '旅人',
      origin: {
        hometown: 'county',
        family: 'poor',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'f',
      },
      allocation: { health: 3, ability: 5, mood: 2, bonds: 2 },
      content,
    });

    const parentEvent = content.events.find(
      (e) => e.id === 'midlife_parent_illness',
    )!;
    expect(
      getAvailableChoices(base, parentEvent).some(
        (c) => c.choice.id === 'early_detected_recovery',
      ),
    ).toBe(false);

    const cherishedState = {
      ...base,
      age: 58,
      stats: { health: 68, wealth: 66, ability: 72, mood: 70, bonds: 82 },
      tags: [...base.tags, 'cherished_parents', 'campus_sweetheart', 'married', 'overworked'],
    };

    expect(
      getAvailableChoices(cherishedState, parentEvent).some(
        (c) => c.choice.id === 'early_detected_recovery',
      ),
    ).toBe(true);

    // Workout voluntary action clears the overworked risk tag
    const afterWorkout = performLifeAction(
      cherishedState,
      'workout_recuperate',
      content,
      createRng(1),
    ).state;
    expect(afterWorkout.tags).not.toContain('overworked');

    const badges = computeLifeBadges(afterWorkout, content);
    const badgeIds = badges.map((b) => b.id);
    expect(badgeIds).toContain('against_the_grain');
    expect(badgeIds).toContain('campus_forever');
    expect(badgeIds).toContain('no_regret_filial');
  });
});
