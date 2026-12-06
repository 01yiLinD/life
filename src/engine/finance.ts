import { clampStat } from './conditions';
import { getStudyRegionDef } from './gaokao';
import type { Rng } from './rng';
import type {
  Delta,
  FinanceBreakdown,
  FinanceSnapshot,
  FinanceState,
  LifeState,
  Origin,
  StageId,
} from './types';

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatWan(value: number, options?: { signed?: boolean }): string {
  const rounded = round1(value);
  const abs = Math.abs(rounded);
  const formatted = abs >= 100 ? Math.round(abs).toString() : abs.toFixed(1).replace(/\.0$/, '');
  if (rounded < 0) return `-${formatted}万`;
  if (options?.signed && rounded > 0) return `+${formatted}万`;
  return `${formatted}万`;
}

export function createInitialFinance(origin: Origin, startAge = 18): FinanceState {
  const familyBase: Record<Origin['family'], number> = {
    poor: 0.6,
    normal: 2.5,
    comfortable: 10,
    wealthy: 32,
  };
  const hometownMod: Record<Origin['hometown'], number> = {
    tier1: 2.5,
    tier2: 1.2,
    prefecture: 0,
    county: -0.3,
    village: -0.4,
  };

  const initialCash = round1(Math.max(0.3, familyBase[origin.family] + hometownMod[origin.hometown]));
  const snapshot: FinanceSnapshot = {
    age: startAge,
    cashWan: initialCash,
    debtWan: 0,
    assetWan: 0,
    netWorthWan: initialCash,
    incomeWan: 0,
    expenseWan: 0,
    netCashflowWan: 0,
  };

  return {
    cashWan: initialCash,
    debtWan: 0,
    assetWan: 0,
    netWorthWan: initialCash,
    lastIncomeWan: 0,
    lastExpenseWan: 0,
    lastNetCashflowWan: 0,
    totalEarnedWan: 0,
    totalSpentWan: 0,
    peakNetWorthWan: initialCash,
    lowestCashWan: initialCash,
    breakdown: {
      livingWan: 0,
      mortgageWan: 0,
      childWan: 0,
      medicalWan: 0,
      debtInterestWan: 0,
    },
    history: [snapshot],
  };
}

export function ensureFinanceState(state: Pick<LifeState, 'origin' | 'age' | 'finance' | 'stats'>): FinanceState {
  if (state.finance) return state.finance;
  // Hydrate gracefully for legacy localStorage saves
  const base = createInitialFinance(state.origin, state.age);
  const approxCash = round1(Math.max(0.5, (state.stats.wealth - 15) * 1.4));
  return {
    ...base,
    cashWan: approxCash,
    netWorthWan: approxCash,
    peakNetWorthWan: approxCash,
    lowestCashWan: approxCash,
    history: [{ ...base.history[0], cashWan: approxCash, netWorthWan: approxCash }],
  };
}

export function computeWealthStatFromFinance(finance: FinanceState): number {
  // Liquidity (cash) weighs heavier than illiquid housing equity
  const equityWan = Math.max(0, finance.assetWan - finance.debtWan);
  const effective =
    finance.cashWan +
    equityWan * 0.45 -
    Math.max(0, finance.debtWan - finance.assetWan) * 0.7;

  if (effective <= -25) return 2;
  if (effective < 0) return clampStat(14 + effective * 0.48);
  if (effective <= 10) return clampStat(14 + effective * 1.5); // 0 -> 14, 10万 -> 29
  if (effective <= 35) return clampStat(29 + (effective - 10) * 0.64); // 35万 -> 45
  if (effective <= 85) return clampStat(45 + (effective - 35) * 0.36); // 85万 -> 63
  if (effective <= 180) return clampStat(63 + (effective - 85) * 0.2); // 180万 -> 82
  return clampStat(82 + (effective - 180) * 0.08); // 400万+ -> 98-100
}

export function estimateCashDeltaFromWealthStat(
  wealthDelta: number,
  stage: StageId,
  track: string,
): number {
  if (wealthDelta === 0) return 0;
  const stageScale: Record<StageId, number> = {
    study: 0.35,
    early_career: 1.4,
    thirties: 2.5,
    midlife: 3.0,
    late: 2.5,
  };
  const trackScale =
    track === 'bigtech' || track === 'overseas'
      ? 1.25
      : track === 'freelance'
        ? 1.15
        : track === 'small_town'
          ? 0.75
          : 1.0;

  return round1(wealthDelta * stageScale[stage] * trackScale);
}

export interface FinanceDeltaInput {
  cashDeltaWan?: number;
  debtDeltaWan?: number;
  assetDeltaWan?: number;
  wealthStatDelta?: number;
  boughtHome?: boolean;
  soldHome?: boolean;
}

export interface AppliedFinanceDelta {
  finance: FinanceState;
  cashDeltaWan: number;
  debtDeltaWan: number;
  assetDeltaWan: number;
  syncedWealthStat: number;
}

export function applyDecisionFinance(
  state: LifeState,
  input: FinanceDeltaInput,
): AppliedFinanceDelta {
  const prev = ensureFinanceState(state);

  let cashDelta =
    input.cashDeltaWan !== undefined
      ? input.cashDeltaWan
      : estimateCashDeltaFromWealthStat(input.wealthStatDelta ?? 0, state.stage, state.track);
  let debtDelta = input.debtDeltaWan ?? 0;
  let assetDelta = input.assetDeltaWan ?? 0;

  // Automatic mortgage & home asset booking when buying a home without explicit asset/debt numbers
  if (input.boughtHome && prev.assetWan <= 0 && assetDelta === 0 && debtDelta === 0) {
    const isBigCity =
      state.tags.includes('left_hometown') ||
      state.track === 'bigtech' ||
      state.track === 'overseas' ||
      state.origin.hometown === 'tier1';
    const homePrice = isBigCity ? 240 : state.track === 'small_town' ? 95 : 145;
    const downPayment = round1(homePrice * 0.3);
    const familyAssist =
      state.origin.family === 'wealthy'
        ? round1(downPayment * 0.65)
        : state.origin.family === 'comfortable'
          ? round1(downPayment * 0.4)
          : state.origin.family === 'normal'
            ? round1(downPayment * 0.15)
            : 0;
    const selfPay = round1(Math.max(8, downPayment - familyAssist));
    cashDelta = -selfPay;
    debtDelta = round1(homePrice - downPayment);
    assetDelta = homePrice;
  }

  // Automatic home liquidation if selling home to stop bleeding
  if (input.soldHome && prev.assetWan > 0 && assetDelta === 0) {
    const saleProceeds = round1(prev.assetWan * 0.92); // urgent sale discount
    const netRecovery = round1(saleProceeds - prev.debtWan);
    cashDelta = round1(cashDelta + netRecovery);
    debtDelta = -prev.debtWan;
    assetDelta = -prev.assetWan;
  }

  const nextCash = round1(prev.cashWan + cashDelta);
  const nextDebt = round1(Math.max(0, prev.debtWan + debtDelta));
  const nextAsset = round1(Math.max(0, prev.assetWan + assetDelta));
  const nextNetWorth = round1(nextCash + nextAsset - nextDebt);

  const nextHistory = prev.history.map((entry) =>
    entry.age === state.age
      ? {
          ...entry,
          cashWan: nextCash,
          debtWan: nextDebt,
          assetWan: nextAsset,
          netWorthWan: nextNetWorth,
        }
      : entry,
  );

  const nextFinance: FinanceState = {
    ...prev,
    cashWan: nextCash,
    debtWan: nextDebt,
    assetWan: nextAsset,
    netWorthWan: nextNetWorth,
    totalEarnedWan: round1(prev.totalEarnedWan + Math.max(0, cashDelta)),
    totalSpentWan: round1(prev.totalSpentWan + Math.max(0, -cashDelta)),
    peakNetWorthWan: Math.max(prev.peakNetWorthWan, nextNetWorth),
    lowestCashWan: Math.min(prev.lowestCashWan, nextCash),
    history: nextHistory,
  };

  // Blend explicit stat delta with real financial standing so stats stay truthful
  const financeScore = computeWealthStatFromFinance(nextFinance);
  const statTarget = clampStat(state.stats.wealth + (input.wealthStatDelta ?? 0));
  const syncedWealthStat =
    nextCash < 0
      ? Math.min(18, Math.round(financeScore * 0.75 + statTarget * 0.25))
      : clampStat(Math.round(statTarget * 0.55 + financeScore * 0.45));

  return {
    finance: nextFinance,
    cashDeltaWan: round1(cashDelta),
    debtDeltaWan: round1(debtDelta),
    assetDeltaWan: round1(assetDelta),
    syncedWealthStat,
  };
}

export interface YearlyFinanceResult {
  finance: FinanceState;
  syncedWealthStat: number;
  mortgagePaidOff: boolean;
  inCashCrisis: boolean;
}

export function advanceYearlyFinance(
  state: LifeState,
  nextAge: number,
  nextStats: LifeState['stats'],
  nextTags: Set<string>,
  rng: Rng,
): YearlyFinanceResult {
  const prev = ensureFinanceState(state);
  const abilityMod = (nextStats.ability - 50) / 50; // -1.0 to +1.0
  const bondsMod = (nextStats.bonds - 50) / 50;
  const yearsWorking = Math.max(0, nextAge - 22);
  const seniority = Math.min(1.45, 1 + yearsWorking * 0.035);

  // 1. Annual Post-Tax Income (in 万元)
  let baseIncome = 0;
  switch (state.track) {
    case 'undergrad':
      baseIncome = 1.0 + Math.max(0, abilityMod) * 0.6;
      break;
    case 'grad_school':
      baseIncome = 2.0 + Math.max(0, abilityMod) * 1.0;
      break;
    case 'bigtech': {
      const ageCurve =
        nextAge <= 34
          ? 1 + (nextAge - 22) * 0.036
          : nextAge <= 42
            ? 1.43 - (nextAge - 34) * 0.018
            : Math.max(1.0, 1.28 - (nextAge - 42) * 0.025);
      baseIncome = 19 * (1 + abilityMod * 0.38) * ageCurve;
      if (nextTags.has('bt_manager')) baseIncome += 5.5;
      if (nextTags.has('bt_principal_ic')) baseIncome += 5;
      if (nextTags.has('bt_ai_wave')) baseIncome += 3.5;
      if (nextTags.has('bt_core_owner')) baseIncome += 2;
      break;
    }
    case 'civil_service': {
      baseIncome = 9.5 * (1 + abilityMod * 0.16) * Math.min(1.4, seniority);
      if (nextTags.has('civil_promoted')) baseIncome += 4.2;
      if (nextTags.has('civil_pen')) baseIncome += 1.5;
      if (nextTags.has('civil_second_line')) baseIncome = Math.max(8.5, baseIncome - 0.8);
      break;
    }
    case 'regular_corp': {
      baseIncome = 10 * (1 + abilityMod * 0.3) * Math.min(1.28, seniority);
      if (nextTags.has('corp_backbone')) baseIncome += 4.5;
      if (nextTags.has('corp_client_net')) baseIncome += 3.0;
      if (nextTags.has('corp_steady_craft')) baseIncome += 1.8;
      break;
    }
    case 'small_town': {
      baseIncome = 6.8 * (1 + abilityMod * 0.22) * Math.min(1.2, seniority);
      if (nextTags.has('town_asset')) baseIncome += 5.2;
      if (nextTags.has('town_reputation')) baseIncome += 1.5;
      break;
    }
    case 'freelance': {
      // Moat stabilizes wild income swings; team expansion raises both upside and variance
      const hasMoat = nextTags.has('client_moat');
      const expanded = nextTags.has('biz_expanded');
      const variance = expanded
        ? 0.65 + rng.next() * 0.9
        : hasMoat
          ? 0.85 + rng.next() * 0.52
          : 0.55 + rng.next() * 0.82;
      let core = 12.5 * (1 + abilityMod * 0.45 + bondsMod * 0.22);
      if (hasMoat) core += 4.5;
      if (expanded) core += 7.5;
      if (nextTags.has('biz_debt_scar') && !hasMoat) core = Math.max(6, core - 2.0);
      baseIncome = core * variance;
      if (nextTags.has('craft_master')) baseIncome *= 1.18;
      break;
    }
    case 'overseas': {
      baseIncome = 28 * (1 + abilityMod * 0.34) * Math.min(1.32, seniority);
      if (nextTags.has('pr_settled')) baseIncome += 5.5;
      else if (nextTags.has('visa_secured')) baseIncome += 2.5;
      break;
    }
    case 'academia': {
      const tenured = nextTags.has('tenure_secured') || nextAge >= 39;
      baseIncome = (tenured ? 20.5 : 8.5) * (1 + abilityMod * 0.24);
      if (!tenured && nextTags.has('nsfc_funded')) baseIncome += 3.2;
      if (tenured && nextTags.has('craft_master')) baseIncome += 4.5;
      break;
    }
    case 'gap':
    default:
      baseIncome = 0;
      break;
  }

  // Focus & health productivity modifiers
  if (baseIncome > 0) {
    if (state.focus === 'career') baseIncome *= 1.12;
    else if (state.focus === 'enjoy') baseIncome *= 0.9;
    else if (state.focus === 'health') baseIncome *= 0.94;
    else if (state.focus === 'family') baseIncome *= 0.95;

    if (nextStats.health < 28) baseIncome *= 0.8;
    else if (nextStats.health < 40) baseIncome *= 0.91;
    if (nextStats.mood < 25) baseIncome *= 0.86;

    const marketNoise = 0.92 + rng.next() * 0.14;
    baseIncome *= marketNoise;
  }

  // Modest net deposit/investment yield (~1.5% - 2.4%)
  const passiveIncome =
    prev.cashWan > 10
      ? Math.min(14, prev.cashWan * (nextTags.has('steady_saver') ? 0.024 : 0.014))
      : 0;
  const incomeWan = round1(Math.max(0, baseIncome + passiveIncome));

  // 2. Annual Rigid & Living Expenses (in 万元)
  const isHomeowner = nextTags.has('homeowner') || prev.assetWan > 0;
  const isBigCity =
    nextTags.has('left_hometown') ||
    state.track === 'bigtech' ||
    state.origin.hometown === 'tier1';

  let livingWan = 7.2;
  if (state.track === 'undergrad') {
    livingWan = getStudyRegionDef(state.origin.studyRegion)?.collegeLivingWan ?? 1.6;
  } else if (state.track === 'grad_school') livingWan = 2.3;
  else if (state.track === 'overseas') livingWan = isHomeowner ? 19 : 24;
  else if (state.track === 'small_town') livingWan = isHomeowner ? 4.2 : 5.5;
  else if (state.track === 'gap') livingWan = isBigCity ? (isHomeowner ? 6.2 : 9.4) : isHomeowner ? 4.2 : 6.0;
  else if (isBigCity) livingWan = isHomeowner ? 9.6 : 13.2;
  else livingWan = isHomeowner ? 6.4 : 8.6;

  // Lifestyle & social cost scaling for higher earners
  if (incomeWan > 24) {
    livingWan += (incomeWan - 24) * 0.22;
  }
  if (state.focus === 'enjoy') livingWan *= 1.12;
  if (nextTags.has('steady_saver')) livingWan *= 0.93;
  livingWan = round1(livingWan);

  // Mortgage repayment (amortizes debtWan every year)
  let mortgageWan = 0;
  let nextDebt = prev.debtWan;
  let mortgagePaidOff = false;
  if (prev.debtWan > 0.1) {
    const annualInterest = prev.debtWan * 0.04;
    const principalPay = Math.min(prev.debtWan, Math.max(6.0, prev.debtWan * 0.062));
    mortgageWan = round1(annualInterest + principalPay);
    nextDebt = round1(Math.max(0, prev.debtWan - principalPay));
    if (nextDebt <= 0.1) {
      nextDebt = 0;
      mortgagePaidOff = true;
    }
  } else if (nextTags.has('mortgage')) {
    mortgageWan = isBigCity ? 10 : 6;
  }

  // Child-rearing & education cost
  let childWan = 0;
  if (nextTags.has('has_kid') && nextAge <= 55) {
    if (nextAge <= 36) childWan = 4.5;
    else if (nextAge <= 48) childWan = 6.5;
    else childWan = 3.5;
    if (isBigCity) childWan = round1(childWan * 1.18);
  }

  // Ongoing medical & caregiving costs
  let medicalWan = 0;
  if (nextTags.has('parent_ill') && !nextTags.has('parent_gone')) {
    medicalWan += 4.5;
  }
  if (nextStats.health < 22) medicalWan += 4.5;
  else if (nextStats.health < 36) medicalWan += 2.2;
  medicalWan = round1(medicalWan);

  // Short-term debt / overdraft interest (6%, capped to avoid runaway overflow)
  const debtInterestWan =
    prev.cashWan < 0 ? round1(Math.min(12, Math.abs(prev.cashWan) * 0.06)) : 0;

  const breakdown: FinanceBreakdown = {
    livingWan,
    mortgageWan,
    childWan,
    medicalWan,
    debtInterestWan,
  };
  const expenseWan = round1(
    livingWan + mortgageWan + childWan + medicalWan + debtInterestWan,
  );
  const netCashflowWan = round1(incomeWan - expenseWan);

  // Housing asset mild market drift
  let nextAsset = prev.assetWan;
  if (nextAsset > 0) {
    const drift = 0.985 + rng.next() * 0.035; // -1.5% to +2.0%
    nextAsset = round1(nextAsset * drift);
  }

  const nextCash = round1(prev.cashWan + netCashflowWan);
  const nextNetWorth = round1(nextCash + nextAsset - nextDebt);

  const snapshot: FinanceSnapshot = {
    age: nextAge,
    cashWan: nextCash,
    debtWan: nextDebt,
    assetWan: nextAsset,
    netWorthWan: nextNetWorth,
    incomeWan,
    expenseWan,
    netCashflowWan,
  };

  const nextFinance: FinanceState = {
    cashWan: nextCash,
    debtWan: nextDebt,
    assetWan: nextAsset,
    netWorthWan: nextNetWorth,
    lastIncomeWan: incomeWan,
    lastExpenseWan: expenseWan,
    lastNetCashflowWan: netCashflowWan,
    totalEarnedWan: round1(prev.totalEarnedWan + incomeWan),
    totalSpentWan: round1(prev.totalSpentWan + expenseWan),
    peakNetWorthWan: Math.max(prev.peakNetWorthWan, nextNetWorth),
    lowestCashWan: Math.min(prev.lowestCashWan, nextCash),
    breakdown,
    history: [...prev.history, snapshot],
  };

  const financeScore = computeWealthStatFromFinance(nextFinance);
  const syncedWealthStat =
    nextCash < 0
      ? Math.min(18, Math.round(financeScore * 0.8 + nextStats.wealth * 0.2))
      : clampStat(Math.round(nextStats.wealth * 0.35 + financeScore * 0.65));

  return {
    finance: nextFinance,
    syncedWealthStat,
    mortgagePaidOff,
    inCashCrisis: nextCash < 0,
  };
}

export function applyActionFinance(
  state: LifeState,
  delta: Delta,
  explicitCashDelta?: number,
): { finance: FinanceState; cashDeltaWan: number; syncedWealthStat: number } {
  const actionCashDelta =
    explicitCashDelta !== undefined
      ? explicitCashDelta
      : delta.wealth
        ? round1(delta.wealth * 0.85)
        : 0;
  const applied = applyDecisionFinance(state, {
    cashDeltaWan: actionCashDelta,
    wealthStatDelta: delta.wealth,
  });
  return {
    finance: applied.finance,
    cashDeltaWan: applied.cashDeltaWan,
    syncedWealthStat:
      applied.finance.cashWan < 0
        ? applied.syncedWealthStat
        : clampStat(state.stats.wealth + (delta.wealth ?? 0)),
  };
}
