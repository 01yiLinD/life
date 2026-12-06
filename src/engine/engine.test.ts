import { describe, expect, it } from 'vitest';
import { loadContent } from '@/content';
import {
  advanceYear,
  computeLifeBadges,
  computeTexture,
  createInitialLifeState,
  createRng,
  ensureFinanceState,
  estimateChoiceOdds,
  evaluateAdmission,
  evaluateCondition,
  formatTemplate,
  getAvailableActions,
  getEligibleMilestones,
  getAvailableChoices,
  getCalendarYear,
  isTrackExclusiveEvent,
  performLifeAction,
  resolveChoice,
  rollOrigin,
  validateAllocation,
} from './index';
import type { LifeState, Origin } from './types';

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
      finance: {
        ...base.finance!,
        cashWan: 95,
        netWorthWan: 95,
      },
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

describe('identity/track event packs (bigtech pilot)', () => {
  const content = loadContent();

  function makeBigtechState(overrides?: Partial<ReturnType<typeof createInitialLifeState>>) {
    const base = createInitialLifeState({
      seed: 2026,
      name: '测试',
      origin: {
        hometown: 'tier2',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'm',
      },
      allocation: { health: 3, ability: 5, mood: 2, bonds: 2 },
      content,
    });
    return {
      ...base,
      age: 26,
      stage: 'early_career' as const,
      track: 'bigtech',
      stats: { health: 68, wealth: 52, ability: 64, mood: 58, bonds: 50 },
      ...overrides,
    };
  }

  it('covers all post-study stages with dedicated bigtech arc events', () => {
    const bigtechArcEvents = content.events.filter(
      (e) =>
        e.id.startsWith('bigtech_') ||
        (e.when.tracks?.length === 1 && e.when.tracks[0] === 'bigtech'),
    );
    expect(bigtechArcEvents.length).toBeGreaterThanOrEqual(9);

    const stagesCovered = new Set(bigtechArcEvents.flatMap((e) => e.when.stages ?? []));
    expect(stagesCovered.has('early_career')).toBe(true);
    expect(stagesCovered.has('thirties')).toBe(true);
    expect(stagesCovered.has('midlife')).toBe(true);
    expect(stagesCovered.has('late')).toBe(true);

    // Late-stage bigtech legacy event triggers for soft-landed veterans but not non-bigtech lives
    const lateSecondAct = content.events.find((e) => e.id === 'bigtech_late_second_act')!;
    expect(
      evaluateCondition(
        lateSecondAct.when,
        makeBigtechState({ age: 54, stage: 'late', track: 'regular_corp', tags: ['ever_bigtech'] }),
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        lateSecondAct.when,
        makeBigtechState({ age: 54, stage: 'late', track: 'regular_corp', tags: [] }),
      ),
    ).toBe(false);
  });

  it('unlocks bigtech-exclusive choices inside universal events only for bigtech track', () => {
    const cases: Array<[string, string, 'early_career' | 'thirties' | 'midlife' | 'late', number]> = [
      ['early_quit_or_hop', 'bigtech_internal_water', 'early_career', 26],
      ['thirties_buy_house', 'bigtech_benefit_buy', 'thirties', 32],
      ['thirties_side_hustle', 'bigtech_indie_product', 'thirties', 33],
      ['midlife_layoff', 'bigtech_package_overseas_or_tier2', 'midlife', 40],
      ['late_retire_choice', 'bigtech_angel_mentor', 'late', 56],
    ];

    for (const [eventId, choiceId, stage, age] of cases) {
      const ev = content.events.find((e) => e.id === eventId)!;
      const btState = makeBigtechState({ stage, age, track: 'bigtech' });
      const corpState = makeBigtechState({ stage, age, track: 'regular_corp' });

      expect(getAvailableChoices(btState, ev).some((c) => c.choice.id === choiceId)).toBe(true);
      expect(getAvailableChoices(corpState, ev).some((c) => c.choice.id === choiceId)).toBe(false);
    }
  });

  it('preserves bigtech track when staying in city or quietly job hopping', () => {
    const stayEv = content.events.find((e) => e.id === 'early_stay_or_return')!;
    const hopEv = content.events.find((e) => e.id === 'early_quit_or_hop')!;
    const btState = makeBigtechState();

    for (let seed = 1; seed <= 15; seed += 1) {
      const stayRes = resolveChoice(btState, stayEv, 'stay_city', content, createRng(seed));
      expect(stayRes.state.track).toBe('bigtech');

      const hopRes = resolveChoice(btState, hopEv, 'quiet_hop', content, createRng(seed));
      expect(hopRes.state.track).toBe('bigtech');
    }
  });

  it('unlocks cross-stage bigtech foreshadowing choices and awards bigtech badges', () => {
    const pipEvent = content.events.find((e) => e.id === 'bigtech_performance_pip')!;
    const aiEvent = content.events.find((e) => e.id === 'bigtech_ai_paradigm')!;
    const reorgEvent = content.events.find((e) => e.id === 'bigtech_reorg_squeeze')!;
    const lateEvent = content.events.find((e) => e.id === 'bigtech_late_second_act')!;

    const plainState = makeBigtechState({ age: 35, stage: 'thirties', tags: [] });
    expect(
      getAvailableChoices(plainState, pipEvent).some((c) => c.choice.id === 'leverage_core_work'),
    ).toBe(false);
    expect(
      getAvailableChoices(plainState, aiEvent).some((c) => c.choice.id === 'architect_upgrade'),
    ).toBe(false);

    const veteranState = makeBigtechState({
      age: 54,
      stage: 'late',
      stats: { health: 58, wealth: 68, ability: 74, mood: 66, bonds: 55 },
      tags: ['bt_core_owner', 'bt_principal_ic', 'bt_ai_wave', 'bt_reputation', 'bt_rsus_held', 'bt_soft_landed'],
    });
    expect(
      getAvailableChoices(veteranState, pipEvent).some((c) => c.choice.id === 'leverage_core_work'),
    ).toBe(true);
    expect(
      getAvailableChoices(veteranState, aiEvent).some((c) => c.choice.id === 'architect_upgrade'),
    ).toBe(true);
    expect(
      getAvailableChoices(veteranState, reorgEvent).some((c) => c.choice.id === 'ride_ai_moat'),
    ).toBe(true);
    expect(
      getAvailableChoices(veteranState, reorgEvent).some((c) => c.choice.id === 'team_up_venture'),
    ).toBe(true);
    expect(
      getAvailableChoices(veteranState, lateEvent).some((c) => c.choice.id === 'rsu_dividend_freedom'),
    ).toBe(true);

    const badgeIds = computeLifeBadges(veteranState, content).map((b) => b.id);
    expect(badgeIds).toContain('bigtech_veteran');
    expect(badgeIds).toContain('graceful_landing');
  });

  it('gives every bigtech arc choice and bigtech common choice a real failure or setback outcome', () => {
    const bigtechArcEvents = content.events.filter(
      (e) =>
        e.id.startsWith('bigtech_') ||
        (e.when.tracks?.length === 1 && e.when.tracks[0] === 'bigtech'),
    );
    const bigtechChoices = [
      ...bigtechArcEvents.flatMap((e) => e.choices.map((c) => ({ eventId: e.id, choice: c }))),
      ...content.events.flatMap((e) =>
        e.choices
          .filter((c) => c.id.startsWith('bigtech_'))
          .map((c) => ({ eventId: e.id, choice: c })),
      ),
    ];

    expect(bigtechChoices.length).toBeGreaterThanOrEqual(30);
    for (const { eventId, choice } of bigtechChoices) {
      expect(choice.outcomes.length, `${eventId}.${choice.id}`).toBeGreaterThanOrEqual(2);
      const hasFailureOrSetback = choice.outcomes.some((o) => {
        const net = Object.values(o.delta).reduce((sum, v) => sum + (v ?? 0), 0);
        return net < 0 || (o.delta.mood ?? 0) <= -4 || (o.delta.wealth ?? 0) <= -6;
      });
      expect(hasFailureOrSetback, `${eventId}.${choice.id} should include a setback/failure outcome`).toBe(
        true,
      );
    }
  });
});

describe('wealth accounting, attribute-based odds, and crisis consequences', () => {
  const content = loadContent();

  it('tracks real RMB cash, debt, assets, and recurring mortgage/child expenses across years', () => {
    const base = createInitialLifeState({
      seed: 77,
      name: '账本测试',
      origin: {
        hometown: 'tier2',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'm',
      },
      allocation: { health: 4, ability: 4, mood: 2, bonds: 2 },
      content,
    });

    expect(base.finance).toBeDefined();
    expect(base.finance!.cashWan).toBeGreaterThan(0);

    // Working in bigtech generates positive annual income and updates net worth
    const workingState = {
      ...base,
      age: 31,
      stage: 'thirties' as const,
      track: 'bigtech',
      tags: [...base.tags, 'homeowner', 'mortgage', 'has_kid'],
      finance: {
        ...base.finance!,
        cashWan: 40,
        debtWan: 180,
        assetWan: 260,
        netWorthWan: 120,
      },
    };

    const next = advanceYear(workingState, content, createRng(77)).state;
    const fin = ensureFinanceState(next);
    expect(fin.lastIncomeWan).toBeGreaterThan(20);
    expect(fin.breakdown.mortgageWan).toBeGreaterThan(0);
    expect(fin.breakdown.childWan).toBeGreaterThan(0);
    expect(fin.debtWan).toBeLessThan(180);

    // Going into gap with a mortgage drains cash rapidly
    const gapState = { ...next, track: 'gap' };
    const afterGap = advanceYear(gapState, content, createRng(78)).state;
    expect(ensureFinanceState(afterGap).lastNetCashflowWan).toBeLessThan(-10);
  });

  it('scales decision success probability by current attributes and penalizes burnout/debt', () => {
    const base = createInitialLifeState({
      seed: 101,
      name: '概率测试',
      origin: {
        hometown: 'tier2',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'm',
      },
      allocation: { health: 4, ability: 4, mood: 2, bonds: 2 },
      content,
    });

    const pipEvent = content.events.find((e) => e.id === 'bigtech_performance_pip')!;
    const jumpChoice = pipEvent.choices.find((c) => c.id === 'prep_and_jump')!;

    const strongState = {
      ...base,
      age: 28,
      stage: 'early_career' as const,
      track: 'bigtech',
      stats: { health: 78, wealth: 55, ability: 82, mood: 72, bonds: 60 },
      tags: ['only_child'],
      finance: { ...base.finance!, cashWan: 45, netWorthWan: 45 },
    };

    const weakBurnoutState = {
      ...base,
      age: 28,
      stage: 'early_career' as const,
      track: 'bigtech',
      stats: { health: 24, wealth: 12, ability: 32, mood: 22, bonds: 35 },
      tags: ['only_child', 'overworked', 'cash_crisis'],
      finance: { ...base.finance!, cashWan: -12, netWorthWan: -12 },
    };

    const strongOdds = estimateChoiceOdds(strongState, jumpChoice)!;
    const weakOdds = estimateChoiceOdds(weakBurnoutState, jumpChoice)!;

    expect(strongOdds.successPct).toBeGreaterThan(weakOdds.successPct + 20);
    expect(weakOdds.dragFactors).toContain('健康偏低');
    expect(weakOdds.dragFactors).toContain('心态低迷');
    expect(weakOdds.dragFactors).toContain('现金流紧张');
  });

  it('triggers immediate crisis milestones when cash drops deeply negative or mood collapses', () => {
    const base = createInitialLifeState({
      seed: 202,
      name: '危机测试',
      origin: {
        hometown: 'tier2',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'm',
      },
      allocation: { health: 4, ability: 4, mood: 2, bonds: 2 },
      content,
    });

    const brokeState = {
      ...base,
      age: 34,
      stage: 'thirties' as const,
      track: 'gap',
      finance: { ...base.finance!, cashWan: -10, netWorthWan: -10 },
    };
    expect(getEligibleMilestones(brokeState, content).map((e) => e.id)).toContain(
      'consequence_cash_crunch',
    );

    const burnoutState = {
      ...base,
      age: 34,
      stage: 'thirties' as const,
      track: 'bigtech',
      stats: { ...base.stats, mood: 15 },
    };
    expect(getEligibleMilestones(burnoutState, content).map((e) => e.id)).toContain(
      'consequence_mental_burnout',
    );
  });
});

describe('gaokao score, university tier, study region, and major selection', () => {
  const content = loadContent();

  it('models realistic score-region-major trade-offs across university tiers', () => {
    // At 610 points:
    // - Tier 1 + 985 + CS is locked (615 + 18 + 14 = 647)
    // - Tier 1 + 211 + CS is safe/reach (570 + 18 + 14 = 602 -> safe!)
    // - Local/Remote + 985 + Humanities is safe (615 - 15 - 10 = 590 -> safe!)
    const tier1Cs985 = evaluateAdmission({
      score: 610,
      tierId: 'tier_985',
      regionId: 'tier1',
      majorId: 'cs_ee',
    });
    expect(tier1Cs985.status).toBe('locked');

    const tier1Cs211 = evaluateAdmission({
      score: 610,
      tierId: 'tier_211',
      regionId: 'tier1',
      majorId: 'cs_ee',
    });
    expect(tier1Cs211.status).toBe('safe');

    const remoteHum985 = evaluateAdmission({
      score: 610,
      tierId: 'tier_985',
      regionId: 'local_or_remote',
      majorId: 'humanities_pure',
    });
    expect(remoteHum985.status).toBe('safe');
  });

  it('applies university/region/major effects to stats, tags, templates, and college living costs', () => {
    const eliteTier1 = createInitialLifeState({
      seed: 55,
      name: '小林',
      origin: {
        hometown: 'county',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2026,
        gender: 'm',
        gaokaoScore: 675,
        studyRegion: 'tier1',
        majorCategory: 'cs_ee',
        universityTier: 'c9_985',
      },
      allocation: { health: 3, ability: 3, mood: 3, bonds: 3 },
      content,
    });

    const localErben = createInitialLifeState({
      seed: 55,
      name: '小周',
      origin: {
        hometown: 'county',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2026,
        gender: 'm',
        gaokaoScore: 465,
        studyRegion: 'local_or_remote',
        majorCategory: 'humanities_pure',
        universityTier: 'tier_erben',
      },
      allocation: { health: 3, ability: 3, mood: 3, bonds: 3 },
      content,
    });

    expect(eliteTier1.stats.ability).toBeGreaterThan(localErben.stats.ability + 8);
    expect(eliteTier1.tags).toContain('edu_985');
    expect(eliteTier1.tags).toContain('major_cs_ee');
    expect(eliteTier1.tags).toContain('left_hometown');
    expect(localErben.tags).toContain('edu_erben');
    expect(localErben.tags).toContain('interest_major');

    const majorEvent = content.events.find((e) => e.id === 'study_major')!;
    const renderedBody = formatTemplate(majorEvent.body, eliteTier1, content);
    expect(renderedBody).toContain('675');
    expect(renderedBody).toContain('顶尖 985 / C9');
    expect(renderedBody).toContain('一线城市（北上广深）');
    expect(renderedBody).toContain('计算机 / 电子信息');

    // College living cost in Tier 1 is higher than local/remote
    const nextElite = advanceYear(eliteTier1, content, createRng(55)).state;
    const nextLocal = advanceYear(localErben, content, createRng(55)).state;
    expect(ensureFinanceState(nextElite).breakdown.livingWan).toBeGreaterThan(
      ensureFinanceState(nextLocal).breakdown.livingWan,
    );
  });

  it('provides full-lifecycle exclusive event pools (>= 6 events across all 4 adult stages) for all 7 adult career tracks', () => {
    const adultTracks = [
      'bigtech',
      'civil_service',
      'regular_corp',
      'freelance',
      'small_town',
      'academia',
      'overseas',
    ];
    const adultStages = ['early_career', 'thirties', 'midlife', 'late'] as const;

    for (const trackId of adultTracks) {
      const exclusive = content.events.filter(
        (ev) =>
          isTrackExclusiveEvent(ev, trackId) ||
          (trackId === 'bigtech' && ev.id.startsWith('bigtech_') && ev.when.tracks?.includes('bigtech')),
      );
      expect(exclusive.length).toBeGreaterThanOrEqual(6);
      for (const st of adultStages) {
        const hasStage = exclusive.some((ev) => ev.when.stages?.includes(st));
        expect(hasStage, `Track ${trackId} missing stage ${st}`).toBe(true);
      }
      for (const ev of exclusive) {
        expect(ev.choices.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('links career progression tags to annual finance income and unlocks track-specific common choices', () => {
    const base = createInitialLifeState({
      seed: 901,
      name: '职业账本测试',
      origin: {
        hometown: 'county',
        family: 'normal',
        familyTag: 'only_child',
        cohort: 2018,
        gender: 'm',
      },
      allocation: { health: 3, ability: 3, mood: 3, bonds: 3 },
      content,
    });

    const tagChecks: Array<[string, string, number]> = [
      ['civil_service', 'civil_promoted', 34],
      ['regular_corp', 'corp_backbone', 34],
      ['small_town', 'town_asset', 34],
      ['freelance', 'client_moat', 34],
      ['academia', 'tenure_secured', 36],
      ['overseas', 'pr_settled', 34],
    ];

    for (const [track, tag, age] of tagChecks) {
      const plain = advanceYear(
        { ...base, age, stage: 'thirties', track },
        content,
        createRng(77),
      ).state;
      const promoted = advanceYear(
        { ...base, age, stage: 'thirties', track, tags: [...base.tags, tag] },
        content,
        createRng(77),
      ).state;
      expect(
        ensureFinanceState(promoted).lastIncomeWan,
        `Tag ${tag} on ${track} should boost annual income`,
      ).toBeGreaterThan(ensureFinanceState(plain).lastIncomeWan + 2);
    }

    // Small-town full buy unlocks only on small_town and grants debt-free homeowner
    const buyHouseEvent = content.events.find((e) => e.id === 'thirties_buy_house')!;
    const townBuyer: LifeState = {
      ...base,
      age: 32,
      stage: 'thirties',
      track: 'small_town',
      stats: { ...base.stats, wealth: 52 },
      finance: { ...ensureFinanceState(base), cashWan: 60 },
    };
    const availIds = getAvailableChoices(townBuyer, buyHouseEvent).map((c) => c.choice.id);
    expect(availIds).toContain('small_town_full_buy');
    expect(availIds).not.toContain('bigtech_benefit_buy');

    const bought = resolveChoice(
      townBuyer,
      buyHouseEvent,
      'small_town_full_buy',
      content,
      createRng(12),
    ).state;
    expect(bought.tags).toContain('homeowner');
    expect(bought.tags).not.toContain('mortgage');
    expect(ensureFinanceState(bought).debtWan).toBe(0);
    expect(ensureFinanceState(bought).assetWan).toBeGreaterThanOrEqual(80);
  });
});
