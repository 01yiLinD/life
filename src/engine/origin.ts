import { applyDelta, getCalendarYear } from './conditions';
import { createInitialFinance } from './finance';
import {
  MAJOR_CATEGORIES,
  STUDY_REGIONS,
  getMajorCategoryDef,
  getOriginEducationEffects,
  getStudyRegionDef,
  getUniversityTierDef,
  pickBestEligibleUniversityTier,
} from './gaokao';
import type { Rng } from './rng';
import type {
  Delta,
  GameContent,
  LifeState,
  Origin,
  OriginConfig,
  StatKey,
  Stats,
} from './types';

export function rollOrigin(config: OriginConfig, rng: Rng): Origin {
  const hometown = rng.weightedPick(config.hometowns, (o) => o.weight).id;
  const family = rng.weightedPick(config.families, (o) => o.weight).id;
  const familyTag = rng.weightedPick(config.familyTags, (o) => o.weight).id;
  const cohort = rng.weightedPick(config.cohorts, (o) => o.weight).id;
  const gender = rng.weightedPick(config.genders, (o) => o.weight).id;

  const regionBonus =
    hometown === 'tier1'
      ? 14
      : hometown === 'tier2'
        ? 8
        : hometown === 'county'
          ? -4
          : hometown === 'village'
            ? -8
            : 0;
  const rawScore = Math.round(
    (rng.int(410, 685) + rng.int(450, 670)) / 2 + regionBonus,
  );
  const gaokaoScore = Math.max(360, Math.min(705, rawScore));
  const studyRegion = rng.pick([...STUDY_REGIONS]).id;
  const majorCategory = rng.pick([...MAJOR_CATEGORIES]).id;
  const universityTier = pickBestEligibleUniversityTier(
    gaokaoScore,
    studyRegion,
    majorCategory,
  );

  return {
    hometown,
    family,
    familyTag,
    cohort,
    gender,
    gaokaoScore,
    universityTier,
    studyRegion,
    majorCategory,
  };
}

export function computeOriginBase(
  origin: Origin,
  config: OriginConfig,
): { stats: Stats; tags: string[] } {
  let stats: Stats = { ...config.baseStats };
  const tags = new Set<string>();

  const parts = [
    config.hometowns.find((h) => h.id === origin.hometown),
    config.families.find((f) => f.id === origin.family),
    config.familyTags.find((t) => t.id === origin.familyTag),
    config.cohorts.find((c) => c.id === origin.cohort),
    config.genders.find((g) => g.id === origin.gender),
  ];

  for (const part of parts) {
    if (!part) continue;
    stats = applyDelta(stats, part.delta);
    if (part.addTags) {
      for (const tag of part.addTags) tags.add(tag);
    }
  }

  const edu = getOriginEducationEffects(origin);
  stats = applyDelta(stats, edu.delta);
  for (const tag of edu.addTags) tags.add(tag);

  return { stats, tags: Array.from(tags) };
}

export function validateAllocation(
  allocation: Partial<Record<StatKey, number>>,
  config: OriginConfig,
): { valid: boolean; reason?: string; total: number } {
  let total = 0;
  for (const [k, rawVal] of Object.entries(allocation)) {
    const key = k as StatKey;
    const val = rawVal ?? 0;
    if (!Number.isInteger(val) || val < 0) {
      return { valid: false, reason: '加点必须为非负整数', total };
    }
    if (val > 0 && !config.allocatableStats.includes(key)) {
      return { valid: false, reason: `维度 ${key} 不可自由加点`, total };
    }
    if (val > config.allocationMaxPerStat) {
      return {
        valid: false,
        reason: `单项最多加 ${config.allocationMaxPerStat} 点`,
        total,
      };
    }
    total += val;
  }

  if (total > config.allocationBudget) {
    return {
      valid: false,
      reason: `总加点不能超过 ${config.allocationBudget} 点`,
      total,
    };
  }

  return { valid: true, total };
}

export function createInitialLifeState(params: {
  seed: number;
  name: string;
  origin: Origin;
  allocation: Delta;
  content: GameContent;
}): LifeState {
  const { seed, name, origin, allocation, content } = params;
  const check = validateAllocation(allocation, content.origins);
  if (!check.valid) {
    throw new Error(check.reason ?? 'Invalid allocation');
  }

  const base = computeOriginBase(origin, content.origins);
  const stats = applyDelta(base.stats, allocation);
  const firstStage = content.stages[0];
  const startAge = firstStage.ageRange[0];
  const startYear = getCalendarYear(origin, startAge);
  const hometownLabel =
    content.origins.hometowns.find((h) => h.id === origin.hometown)?.label ??
    origin.hometown;
  const uniDef = getUniversityTierDef(origin.universityTier);
  const regionDef = getStudyRegionDef(origin.studyRegion);
  const majorDef = getMajorCategoryDef(origin.majorCategory);
  const eduSentence =
    origin.gaokaoScore && uniDef && regionDef && majorDef
      ? `凭高考 ${origin.gaokaoScore} 分被${regionDef.label}的${uniDef.label}「${majorDef.label}」方向录取，`
      : '';

  return {
    version: 1,
    seed,
    origin,
    name: name.trim() || '你',
    age: startAge,
    stage: firstStage.id,
    stats,
    finance: createInitialFinance(origin, startAge),
    tags: base.tags,
    track: content.origins.initialTrack,
    focus: 'grow',
    lean: { risk: 0, others: 0, away: 0, ideal: 0 },
    cooldown: { lastEventAge: startAge - 3, stageEventCount: 0 },
    seenEventIds: [],
    seenFlavorIds: [],
    actionCooldowns: {},
    actionHistory: [],
    chats: [],
    log: [
      {
        age: startAge,
        year: startYear,
        text: `${startYear} 年夏天，高考出分。${startAge} 岁的你从${hometownLabel}出发，${eduSentence}站在人生第一个重要分岔口。`,
      },
    ],
    decisions: [],
    yearly: [{ age: startAge, stats: { ...stats } }],
    reviews: [],
  };
}
