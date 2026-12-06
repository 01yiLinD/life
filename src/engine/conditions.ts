import {
  getMajorCategoryDef,
  getStudyRegionDef,
  getUniversityTierDef,
} from './gaokao';
import type {
  Condition,
  Delta,
  GameContent,
  LifeState,
  Origin,
  StatKey,
  Stats,
} from './types';

export const STAT_KEYS: readonly StatKey[] = [
  'health',
  'wealth',
  'ability',
  'mood',
  'bonds',
] as const;

export function getCalendarYear(origin: Origin, age: number): number {
  return origin.cohort - 4 + (age - 18);
}

export function clampStat(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function applyDelta(stats: Stats, delta?: Delta): Stats {
  if (!delta) return { ...stats };
  return {
    health: clampStat(stats.health + (delta.health ?? 0)),
    wealth: clampStat(stats.wealth + (delta.wealth ?? 0)),
    ability: clampStat(stats.ability + (delta.ability ?? 0)),
    mood: clampStat(stats.mood + (delta.mood ?? 0)),
    bonds: clampStat(stats.bonds + (delta.bonds ?? 0)),
  };
}

export function evaluateCondition(
  condition: Condition | undefined,
  state: Pick<LifeState, 'age' | 'stage' | 'track' | 'tags' | 'stats' | 'origin' | 'finance'>,
): boolean {
  if (!condition) return true;

  if (condition.age) {
    const [minAge, maxAge] = condition.age;
    if (state.age < minAge || state.age > maxAge) return false;
  }

  if (condition.year) {
    const year = getCalendarYear(state.origin, state.age);
    const [minYear, maxYear] = condition.year;
    if (year < minYear || year > maxYear) return false;
  }

  if (condition.stages && !condition.stages.includes(state.stage)) {
    return false;
  }

  if (condition.tracks && !condition.tracks.includes(state.track)) {
    return false;
  }

  if (condition.tagsAll) {
    for (const tag of condition.tagsAll) {
      if (!state.tags.includes(tag)) return false;
    }
  }

  if (condition.tagsAny && condition.tagsAny.length > 0) {
    const hasAny = condition.tagsAny.some((tag) => state.tags.includes(tag));
    if (!hasAny) return false;
  }

  if (condition.tagsNone) {
    for (const tag of condition.tagsNone) {
      if (state.tags.includes(tag)) return false;
    }
  }

  if (condition.stat) {
    for (const key of STAT_KEYS) {
      const bound = condition.stat[key];
      if (!bound) continue;
      const val = state.stats[key];
      if (bound.min !== undefined && val < bound.min) return false;
      if (bound.max !== undefined && val > bound.max) return false;
    }
  }

  if (condition.finance) {
    const fin = state.finance;
    if (!fin) return false;
    if (condition.finance.cashMin !== undefined && fin.cashWan < condition.finance.cashMin) {
      return false;
    }
    if (condition.finance.cashMax !== undefined && fin.cashWan > condition.finance.cashMax) {
      return false;
    }
    if (condition.finance.debtMin !== undefined && fin.debtWan < condition.finance.debtMin) {
      return false;
    }
    if (
      condition.finance.netWorthMin !== undefined &&
      fin.netWorthWan < condition.finance.netWorthMin
    ) {
      return false;
    }
    if (
      condition.finance.netWorthMax !== undefined &&
      fin.netWorthWan > condition.finance.netWorthMax
    ) {
      return false;
    }
  }

  if (condition.origin) {
    for (const [k, allowed] of Object.entries(condition.origin)) {
      if (!allowed || allowed.length === 0) continue;
      const key = k as keyof Origin;
      if (!(allowed as Array<Origin[typeof key]>).includes(state.origin[key])) {
        return false;
      }
    }
  }

  return true;
}

export function formatTemplate(
  template: string,
  state: Pick<LifeState, 'age' | 'origin' | 'track' | 'name'>,
  content: GameContent,
): string {
  const year = getCalendarYear(state.origin, state.age);
  const hometownLabel =
    content.origins.hometowns.find((h) => h.id === state.origin.hometown)?.label ??
    state.origin.hometown;
  const familyLabel =
    content.origins.families.find((f) => f.id === state.origin.family)?.label ??
    state.origin.family;
  const familyTagLabel =
    content.origins.familyTags.find((t) => t.id === state.origin.familyTag)?.label ??
    state.origin.familyTag;
  const trackLabel =
    content.tracks.find((t) => t.id === state.track)?.name ?? state.track;
  const universityLabel =
    getUniversityTierDef(state.origin.universityTier)?.label ?? '大学院校';
  const studyRegionLabel =
    getStudyRegionDef(state.origin.studyRegion)?.label ?? '求学城市';
  const majorLabel =
    getMajorCategoryDef(state.origin.majorCategory)?.label ?? '所选专业';
  const gaokaoScoreLabel =
    state.origin.gaokaoScore !== undefined ? `${state.origin.gaokaoScore}` : '高考';

  return template
    .replaceAll('{name}', state.name)
    .replaceAll('{age}', String(state.age))
    .replaceAll('{year}', String(year))
    .replaceAll('{cohort}', String(state.origin.cohort))
    .replaceAll('{hometown}', hometownLabel)
    .replaceAll('{family}', familyLabel)
    .replaceAll('{familyTag}', familyTagLabel)
    .replaceAll('{track}', trackLabel)
    .replaceAll('{university}', universityLabel)
    .replaceAll('{studyRegion}', studyRegionLabel)
    .replaceAll('{major}', majorLabel)
    .replaceAll('{gaokaoScore}', gaokaoScoreLabel);
}

export function getWealthTierLabel(wealth: number, content: GameContent): string {
  for (const tier of content.origins.wealthTiers) {
    if (wealth <= tier.max) return tier.label;
  }
  const last = content.origins.wealthTiers[content.origins.wealthTiers.length - 1];
  return last ? last.label : '';
}
