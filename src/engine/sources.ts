import type { DecisionRecord, GameContent, SourceRef } from './types';

export interface SourceRankContext {
  eventTitle?: string;
  choiceLabel?: string;
  outcomeLog?: string;
  trackName?: string;
  majorLabel?: string;
  universityLabel?: string;
  hometownLabel?: string;
  choices?: string[];
  tags?: string[];
  seed?: number;
}

interface IntentCluster {
  querySignals: string[];
  sourceSignals: string[];
  antiSignals?: string[];
}

const INTENT_CLUSTERS: readonly IntentCluster[] = [
  {
    querySignals: ['转专业', '换专业', '热门实战', '原专业'],
    sourceSignals: ['转专业', '经济学', '生物', '专业', '就业'],
  },
  {
    querySignals: ['大厂', '996', '值班', '报警', '通宵', '透支', '大促', '核心模块'],
    sourceSignals: ['大厂', '996', 'oncall', '加班', '高薪', '熬夜', '工作群', '发条'],
  },
  {
    querySignals: ['买房', '首付', '改善盘', '签合同', '房贷', '月供', '借款'],
    sourceSignals: ['上车', '首付', '买房', '房贷', '贷款', '租房和买房'],
    antiSignals: ['一辈子不买房'],
  },
  {
    querySignals: ['继续租房', '不买房', '现金流和选择权', '不背上长债'],
    sourceSignals: ['一辈子不买房', '一直租房', '租房', '自由', '房贷断供'],
  },
  {
    querySignals: ['组建', '小家庭', '领证成家', '婚礼', '新生命', '孩子', '升学', '育儿'],
    sourceSignals: ['婚姻生活', '结婚', '生娃', '娃', '双职工', '大学恋爱', '八年'],
    antiSignals: ['不曾结婚'],
  },
  {
    querySignals: ['不为了凑合', '按自己的节奏', '单身', '独处'],
    sourceSignals: ['不曾结婚', '单身', '一个人', '自律'],
    antiSignals: ['生娃'],
  },
  {
    querySignals: ['回老家', '回到熟悉的小城', '回县城', '回农村', '回地级市', '搬回', '离家更近'],
    sourceSignals: ['回老家', '小城市', '三四线', '五线', '人情味', '大城市回到小城市'],
  },
  {
    querySignals: ['留在大城市', '冲一线', '续签租房', '独居', '一线城市'],
    sourceSignals: ['大城市待了', '北上广', '上海', '一线', '大城市'],
  },
  {
    querySignals: ['创业失败', '折损殆尽', '散伙', '清算', '亏', '负债', '赔'],
    sourceSignals: ['创业失败', '负债', '欠了', '没赚钱', '试错'],
  },
  {
    querySignals: ['自由职业', '独立', '单干', '工作室', '顾问', '接单', '小而美'],
    sourceSignals: ['自由职业', '自己', '手艺', '顾问', '摆摊'],
  },
  {
    querySignals: ['体制内', '考公', '选调', '基层窗口', '综合办', '事业编'],
    sourceSignals: ['体制内', '事业编', '考公', '师父', '提拔'],
  },
  {
    querySignals: ['考研', '读研', '硕士', '读博', '学术', '高校', '科研'],
    sourceSignals: ['考研', '硕士', '研究生', '论文'],
  },
  {
    querySignals: ['裸辞', '休整', '空窗', '倦怠', '不想打开工作软件', '内部活水'],
    sourceSignals: ['裸辞', '不想上班', '精力耗竭', '情绪厌烦', '断缴', '社保'],
  },
  {
    querySignals: ['裁员', '优化', 'N+1', '架构合并', '35', '空窗期拉长', '被卡年龄', '软着陆'],
    sourceSignals: ['失业', '被裁', '40+', '44岁', '35', '内推', '谋生', '边缘 AI'],
  },
  {
    querySignals: ['提前退休', '慢节奏的退休', '彻底交还工牌', '慢日子'],
    sourceSignals: ['提前退休', '尽可能早的退休', '自己的老板', '控制自己的时间'],
  },
  {
    querySignals: ['返聘', '继续干', '顾问工作', '常年顾问'],
    sourceSignals: ['重返职场', '身份认同', '恐慌'],
  },
  {
    querySignals: ['父母', '陪护', '住院', '体检', '独生子女', '护工', '陪诊'],
    sourceSignals: ['父母', '住院', '独生子女', '照顾', '瘫痪', '父亲'],
  },
  {
    querySignals: ['送别', '老屋', '遗物', '后事', '思念'],
    sourceSignals: ['去世', '过世', '离世', '守孝', '走出悲伤'],
  },
];

function extractChineseBigrams(text: string): Set<string> {
  const cleaned = text.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '').toLowerCase();
  const grams = new Set<string>();
  for (let i = 0; i < cleaned.length - 1; i += 1) {
    grams.add(cleaned.slice(i, i + 2));
  }
  return grams;
}

export function scoreSourceRelevance(
  source: SourceRef,
  context: SourceRankContext,
): number {
  const queryParts = [
    context.choiceLabel ?? '',
    context.choiceLabel ?? '', // double weight on what user actually chose
    context.outcomeLog ?? '',
    context.eventTitle ?? '',
    context.trackName ?? '',
    context.majorLabel ?? '',
    context.universityLabel ?? '',
    context.hometownLabel ?? '',
    ...(context.choices ?? []),
  ];
  const queryText = queryParts.join(' ');
  if (!queryText.trim()) return 0;

  const sourceText = `${source.questionTitle} ${source.excerpt}`;
  let score = 0;

  // 1. Intent-cluster matching (captures perspective alignment like married vs single, rent vs buy)
  for (const cluster of INTENT_CLUSTERS) {
    const queryHits = cluster.querySignals.filter((sig) => queryText.includes(sig)).length;
    if (queryHits === 0) continue;

    const sourceHits = cluster.sourceSignals.filter((sig) => sourceText.includes(sig)).length;
    if (sourceHits > 0) {
      score += Math.min(3, queryHits) * Math.min(3, sourceHits) * 4;
    }

    if (cluster.antiSignals) {
      const antiHits = cluster.antiSignals.filter((sig) => sourceText.includes(sig)).length;
      if (antiHits > 0) {
        score -= antiHits * 6;
      }
    }
  }

  // 2. Direct bigram overlap between choice/event text and source title/excerpt
  const focusQuery = `${context.choiceLabel ?? ''} ${context.eventTitle ?? ''} ${context.trackName ?? ''}`.trim();
  if (focusQuery.length >= 2) {
    const qGrams = extractChineseBigrams(focusQuery);
    const titleGrams = extractChineseBigrams(source.questionTitle);
    const excerptGrams = extractChineseBigrams(source.excerpt);
    let titleMatches = 0;
    let excerptMatches = 0;
    for (const g of qGrams) {
      if (titleGrams.has(g)) titleMatches += 1;
      if (excerptGrams.has(g)) excerptMatches += 1;
    }
    score += Math.min(8, titleMatches) * 2.5 + Math.min(10, excerptMatches) * 0.8;
  }

  return score;
}

/**
 * Ranks sources by semantic relevance to the user's actual choice/context.
 * Preserves original order when no contextual signal distinguishes candidates.
 */
export function rankSourcesForContext(
  sources: readonly SourceRef[],
  context?: SourceRankContext,
): SourceRef[] {
  if (sources.length <= 1 || !context) return [...sources];

  const scored = sources.map((source, index) => ({
    source,
    index,
    score: scoreSourceRelevance(source, context),
  }));

  const hasSignal = scored.some((s) => s.score !== 0);
  if (!hasSignal) {
    if (context.seed !== undefined && sources.length > 1) {
      const shift = Math.abs(context.seed) % sources.length;
      return [...sources.slice(shift), ...sources.slice(0, shift)];
    }
    return [...sources];
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  });

  return scored.map((s) => s.source);
}

function compactPhrase(raw: string | undefined, maxLen: number): string {
  if (!raw) return '';
  return raw
    .replace(/[「」『』（）()：:，,。！？!?、·✦⚠]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

export function buildContextSearchQuery(params: {
  eventTitle?: string;
  choiceLabel?: string;
  trackName?: string;
  majorLabel?: string;
  universityLabel?: string;
  hometownLabel?: string;
  topicName?: string;
}): string {
  const parts: string[] = [];

  if (params.trackName && params.trackName !== '大学在读') {
    parts.push(compactPhrase(params.trackName, 10));
  } else if (params.universityLabel) {
    parts.push(compactPhrase(params.universityLabel, 8));
  }

  if (params.majorLabel && (params.eventTitle?.includes('专业') || params.eventTitle?.includes('毕业'))) {
    parts.push(compactPhrase(params.majorLabel, 8));
  }

  if (params.eventTitle) {
    parts.push(compactPhrase(params.eventTitle, 14));
  }

  if (params.choiceLabel) {
    parts.push(compactPhrase(params.choiceLabel, 14));
  } else if (params.hometownLabel && parts.length < 3) {
    parts.push(compactPhrase(params.hometownLabel, 8));
  }

  if (parts.length === 0 && params.topicName) {
    parts.push(compactPhrase(params.topicName, 14));
  }

  parts.push('过来人 真实经历');
  return parts.filter(Boolean).join(' ').slice(0, 48).trim();
}

export function pickBestSourcesForDecision(params: {
  decision: Pick<
    DecisionRecord,
    'eventId' | 'eventTitle' | 'choiceLabel' | 'outcomeLog' | 'topicId' | 'fetchedSources'
  >;
  content: GameContent;
  trackName?: string;
  extraSources?: SourceRef[];
  usedSourceIds?: Set<string>;
  limit?: number;
}): SourceRef[] {
  const { decision, content, trackName, extraSources, usedSourceIds, limit = 1 } = params;
  const topic = content.topics.find((t) => t.id === decision.topicId);

  const merged: SourceRef[] = [];
  const seen = new Set<string>();
  const addUnique = (list?: readonly SourceRef[]) => {
    if (!list) return;
    for (const src of list) {
      if (seen.has(src.id)) continue;
      seen.add(src.id);
      merged.push(src);
    }
  };

  // Prefer live/fetched sources first, then curated offline sources
  addUnique(decision.fetchedSources);
  addUnique(extraSources);
  addUnique(topic?.sources);

  if (merged.length === 0) return [];

  const ranked = rankSourcesForContext(merged, {
    eventTitle: decision.eventTitle,
    choiceLabel: decision.choiceLabel,
    outcomeLog: decision.outcomeLog,
    trackName,
  });

  // Prefer sources not already shown on another decision card
  const unused = usedSourceIds
    ? ranked.filter((src) => !usedSourceIds.has(src.id))
    : ranked;
  const chosen = (unused.length >= limit ? unused : [...unused, ...ranked]).slice(0, limit);

  if (usedSourceIds) {
    for (const src of chosen) usedSourceIds.add(src.id);
  }
  return chosen;
}
