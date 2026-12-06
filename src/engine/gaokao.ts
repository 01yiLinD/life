import type {
  Delta,
  MajorCategoryId,
  Origin,
  StudyRegionId,
  UniversityTierId,
} from './types';

export interface UniversityTierDef {
  id: UniversityTierId;
  label: string;
  shortLabel: string;
  baseScore: number;
  delta: Delta;
  addTags: string[];
  description: string;
}

export interface StudyRegionDef {
  id: StudyRegionId;
  label: string;
  scoreOffset: number;
  collegeLivingWan: number;
  delta: Delta;
  addTags: string[];
  description: string;
}

export interface MajorCategoryDef {
  id: MajorCategoryId;
  label: string;
  scoreOffset: number;
  delta: Delta;
  addTags: string[];
  description: string;
}

export const UNIVERSITY_TIERS: readonly UniversityTierDef[] = [
  {
    id: 'c9_985',
    label: '顶尖 985 / C9',
    shortLabel: '顶尖 985',
    baseScore: 655,
    delta: { ability: 8, mood: 2 },
    addTags: ['edu_985', 'edu_c9'],
    description: '校招与深造通行证最硬，同辈压力也最集中',
  },
  {
    id: 'tier_985',
    label: '中坚 / 特色 985',
    shortLabel: '985',
    baseScore: 615,
    delta: { ability: 5, mood: 1 },
    addTags: ['edu_985'],
    description: '平台口碑扎实，大厂、选调与保研都有明显优势',
  },
  {
    id: 'tier_211',
    label: '211 / 双一流强校',
    shortLabel: '211',
    baseScore: 570,
    delta: { ability: 3 },
    addTags: ['edu_211'],
    description: '性价比高，行业强校在细分赛道极具竞争力',
  },
  {
    id: 'tier_yiben',
    label: '普通一本 / 省属重点',
    shortLabel: '普通一本',
    baseScore: 520,
    delta: { ability: 0 },
    addTags: ['edu_yiben'],
    description: '大多数人的起点，更依赖实习、技能和主动破局',
  },
  {
    id: 'tier_erben',
    label: '普通二本 / 民办本科',
    shortLabel: '普通二本',
    baseScore: 445,
    delta: { ability: -3, mood: -1 },
    addTags: ['edu_erben'],
    description: '校招容易遇到学历初筛，需要更早积累实战或考公考研',
  },
  {
    id: 'tier_vocational',
    label: '高职专科 / 技能院校',
    shortLabel: '高职专科',
    baseScore: 350,
    delta: { ability: -5, health: 1 },
    addTags: ['edu_vocational'],
    description: '偏重实用技能与早入社会，路径选择更看重实操与人脉',
  },
] as const;

export const STUDY_REGIONS: readonly StudyRegionDef[] = [
  {
    id: 'tier1',
    label: '一线城市（北上广深）',
    scoreOffset: 18,
    collegeLivingWan: 2.6,
    delta: { ability: 3, wealth: -2 },
    addTags: ['study_region_tier1', 'left_hometown'],
    description: '分数线溢价最高、开销偏大，但实习与行业视野最广',
  },
  {
    id: 'new_tier1',
    label: '新一线与强省会',
    scoreOffset: 6,
    collegeLivingWan: 2.0,
    delta: { ability: 2 },
    addTags: ['study_region_new_tier1'],
    description: '产业与高校聚集，就业机会和生活成本较为均衡',
  },
  {
    id: 'provincial',
    label: '普通省会 / 区域中心',
    scoreOffset: 0,
    collegeLivingWan: 1.6,
    delta: { mood: 1 },
    addTags: ['study_region_provincial'],
    description: '录取线贴近基准，读书节奏平稳、花费适中',
  },
  {
    id: 'local_or_remote',
    label: '本省地市 / 偏远院校',
    scoreOffset: -15,
    collegeLivingWan: 1.3,
    delta: { wealth: 2, bonds: 1 },
    addTags: ['study_region_remote'],
    description: '经典「用地域换学校档次」，分线门槛低、开销轻',
  },
] as const;

export const MAJOR_CATEGORIES: readonly MajorCategoryDef[] = [
  {
    id: 'cs_ee',
    label: '计算机 / 电子信息',
    scoreOffset: 14,
    delta: { ability: 3 },
    addTags: ['practical_major', 'major_cs_ee'],
    description: '最热门高薪方向，分数线溢价高、课程与竞争强度大',
  },
  {
    id: 'finance_econ',
    label: '经管 / 金融 / 法学',
    scoreOffset: 8,
    delta: { ability: 2, bonds: 1 },
    addTags: ['practical_major', 'major_finance_law'],
    description: '看重学校牌子、地域资源与考证实习积累',
  },
  {
    id: 'engineering',
    label: '传统工科（机电/土木/材料等）',
    scoreOffset: 0,
    delta: { ability: 2, health: 1 },
    addTags: ['major_engineering'],
    description: '分数友好、基础扎实，行业周期分化明显',
  },
  {
    id: 'medicine_normal',
    label: '医学 / 师范 / 体制对口',
    scoreOffset: 4,
    delta: { ability: 1, bonds: 2 },
    addTags: ['major_med_edu'],
    description: '培养周期偏长或偏稳健，对口考编与专业壁垒强',
  },
  {
    id: 'humanities_pure',
    label: '基础理科 / 人文社科 / 艺术',
    scoreOffset: -10,
    delta: { mood: 3, ability: 1 },
    addTags: ['interest_major', 'major_humanities'],
    description: '分数线相对友好，就业面较窄但深耕与跨界空间独特',
  },
] as const;

export type AdmissionStatus = 'safe' | 'reach' | 'locked';

export interface AdmissionEvaluation {
  tier: UniversityTierDef;
  requiredScore: number;
  diff: number;
  status: AdmissionStatus;
  hint: string;
}

export function getUniversityTierDef(id?: UniversityTierId): UniversityTierDef | undefined {
  if (!id) return undefined;
  return UNIVERSITY_TIERS.find((t) => t.id === id);
}

export function getStudyRegionDef(id?: StudyRegionId): StudyRegionDef | undefined {
  if (!id) return undefined;
  return STUDY_REGIONS.find((r) => r.id === id);
}

export function getMajorCategoryDef(id?: MajorCategoryId): MajorCategoryDef | undefined {
  if (!id) return undefined;
  return MAJOR_CATEGORIES.find((m) => m.id === id);
}

export function computeRequiredGaokaoScore(
  tierId: UniversityTierId,
  regionId: StudyRegionId,
  majorId: MajorCategoryId,
): number {
  const tier = getUniversityTierDef(tierId) ?? UNIVERSITY_TIERS[3];
  const region = getStudyRegionDef(regionId) ?? STUDY_REGIONS[2];
  const major = getMajorCategoryDef(majorId) ?? MAJOR_CATEGORIES[2];

  // Vocational tier has a fixed floor regardless of region/major
  if (tier.id === 'tier_vocational') {
    return 350;
  }

  return Math.max(360, Math.min(705, tier.baseScore + region.scoreOffset + major.scoreOffset));
}

export function evaluateAdmission(params: {
  score: number;
  tierId: UniversityTierId;
  regionId: StudyRegionId;
  majorId: MajorCategoryId;
}): AdmissionEvaluation {
  const tier = getUniversityTierDef(params.tierId) ?? UNIVERSITY_TIERS[3];
  const requiredScore = computeRequiredGaokaoScore(
    params.tierId,
    params.regionId,
    params.majorId,
  );
  const diff = Math.round(params.score - requiredScore);

  if (tier.id === 'tier_vocational' || diff >= 6) {
    return {
      tier,
      requiredScore,
      diff,
      status: 'safe',
      hint: tier.id === 'tier_vocational' ? '稳录' : `稳录（线约 ${requiredScore}）`,
    };
  }

  if (diff >= -8) {
    return {
      tier,
      requiredScore,
      diff,
      status: 'reach',
      hint: `可冲（线约 ${requiredScore}，有调剂风险）`,
    };
  }

  return {
    tier,
    requiredScore,
    diff,
    status: 'locked',
    hint: `差 ${Math.abs(diff)} 分（线约 ${requiredScore}）`,
  };
}

export function pickBestEligibleUniversityTier(
  score: number,
  regionId: StudyRegionId,
  majorId: MajorCategoryId,
): UniversityTierId {
  for (const tier of UNIVERSITY_TIERS) {
    const evalRes = evaluateAdmission({
      score,
      tierId: tier.id,
      regionId,
      majorId,
    });
    if (evalRes.status === 'safe' || evalRes.status === 'reach') {
      return tier.id;
    }
  }
  return 'tier_vocational';
}

export function getGaokaoScoreLabel(score: number): string {
  if (score >= 665) return '顶尖高分段';
  if (score >= 620) return '高分段';
  if (score >= 575) return '中上分段';
  if (score >= 520) return '一本线上下';
  if (score >= 450) return '本科线区间';
  return '专科及技能线';
}

export function getOriginEducationEffects(origin: Origin): {
  delta: Delta;
  addTags: string[];
  isReach: boolean;
} {
  const tier = getUniversityTierDef(origin.universityTier);
  const region = getStudyRegionDef(origin.studyRegion);
  const major = getMajorCategoryDef(origin.majorCategory);

  const delta: Delta = {};
  const addTags = new Set<string>();

  const parts = [tier, region, major];
  for (const part of parts) {
    if (!part) continue;
    for (const [k, v] of Object.entries(part.delta)) {
      if (v === undefined) continue;
      const key = k as keyof Delta;
      delta[key] = (delta[key] ?? 0) + v;
    }
    for (const tag of part.addTags) {
      // Only mark left_hometown if studying in tier1 while hometown is not tier1
      if (tag === 'left_hometown' && origin.hometown === 'tier1') continue;
      addTags.add(tag);
    }
  }

  let isReach = false;
  if (
    origin.gaokaoScore !== undefined &&
    origin.universityTier &&
    origin.studyRegion &&
    origin.majorCategory
  ) {
    const evalRes = evaluateAdmission({
      score: origin.gaokaoScore,
      tierId: origin.universityTier,
      regionId: origin.studyRegion,
      majorId: origin.majorCategory,
    });
    if (evalRes.status === 'reach') {
      isReach = true;
      addTags.add('gaokao_reach');
    }
  }

  return {
    delta,
    addTags: Array.from(addTags),
    isReach,
  };
}
