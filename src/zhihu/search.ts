import { rankSourcesForContext } from '@/engine/sources';
import type { SourceRankContext } from '@/engine/sources';
import type { SourceRef, Topic } from '@/engine/types';

interface CacheEntry {
  expiresAt: number;
  sources: SourceRef[];
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 200;
const cache = new Map<string, CacheEntry>();

function getCached(key: string): SourceRef[] | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return undefined;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry.sources;
}

function setCached(key: string, sources: SourceRef[]) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, sources });
}

function stripEmTags(text: string): string {
  return text.replace(/<\/?em>/gi, '').trim();
}

function cleanZhihuTitle(raw: string): string {
  return stripEmTags(raw).replace(/\s*-\s*知乎\s*$/, '').trim();
}

function cleanExcerptBoundary(raw: string, maxLen = 240): string {
  const cleaned = stripEmTags(raw);
  if (cleaned.length <= maxLen) return cleaned;
  const sub = cleaned.slice(0, maxLen);
  const lastSentenceEnd = Math.max(
    sub.lastIndexOf('。'),
    sub.lastIndexOf('！'),
    sub.lastIndexOf('？'),
    sub.lastIndexOf('\n'),
  );
  if (lastSentenceEnd >= 90) {
    return sub.slice(0, lastSentenceEnd + 1).trim();
  }
  return `${sub.trim()}…`;
}

interface ZhihuSearchResult {
  sources: SourceRef[];
  rateLimited: boolean;
}

/**
 * Calls official Zhihu Open Platform zhihu_search API:
 * GET https://developer.zhihu.com/api/v1/content/zhihu_search?Query=...&Count=5
 * Headers: Authorization: Bearer <Access Secret>, X-Request-Timestamp: <unix_seconds>
 */
async function queryZhihuApi(
  query: string,
  timeoutMs: number,
): Promise<ZhihuSearchResult> {
  const secret = process.env.ZHIHU_ACCESS_SECRET;
  if (!secret) {
    return { sources: [], rateLimited: false };
  }

  const cached = getCached(query);
  if (cached) {
    return { sources: cached, rateLimited: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const url = new URL('https://developer.zhihu.com/api/v1/content/zhihu_search');
    url.searchParams.set('Query', query);
    url.searchParams.set('Count', '5');

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secret}`,
        'X-Request-Timestamp': timestamp,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return { sources: [], rateLimited: res.status === 429 };
    }

    const json = (await res.json()) as {
      Code?: number | string;
      code?: number | string;
      Data?: {
        Items?: Array<Record<string, unknown>>;
      };
      data?: {
        items?: Array<Record<string, unknown>>;
      };
    };

    // Error code 30001 indicates rate limit / quota exhausted: degrade immediately without retry
    const code = json.Code ?? json.code;
    if (String(code) === '30001') {
      return { sources: [], rateLimited: true };
    }
    if (code !== undefined && Number(code) !== 0) {
      return { sources: [], rateLimited: false };
    }

    const items = json.Data?.Items ?? json.data?.items ?? [];
    const nowIso = new Date().toISOString();
    const mapped: SourceRef[] = [];

    for (const item of items) {
      const urlVal = String(item.Url ?? item.url ?? '').trim();
      const rawExcerpt = String(item.ContentText ?? item.content_text ?? '');
      const excerptVal = cleanExcerptBoundary(rawExcerpt, 240);
      const titleVal = cleanZhihuTitle(String(item.Title ?? item.title ?? ''));
      if (!urlVal || !excerptVal || !titleVal) continue;

      const rawAuthor = String(item.AuthorName ?? item.author_name ?? '').trim();
      const authorName =
        !rawAuthor || rawAuthor === '匿名用户' ? '知乎用户' : rawAuthor;
      const voteUpCount =
        Number(item.VoteUpCount ?? item.vote_up_count ?? 0) || 0;
      const id = String(
        item.ContentID ?? item.content_id ?? `rt_${mapped.length + 1}`,
      );

      mapped.push({
        id,
        questionTitle: titleVal,
        authorName,
        voteUpCount,
        url: urlVal,
        excerpt: excerptVal,
        fetchedAt: nowIso,
      });
    }

    setCached(query, mapped);
    return { sources: mapped, rateLimited: false };
  } catch {
    return { sources: [], rateLimited: false };
  } finally {
    clearTimeout(timer);
  }
}

export interface SearchWithFallbackResult {
  sources: SourceRef[];
  tier: 'realtime_specific' | 'realtime_broad' | 'offline' | 'empty';
}

export async function searchZhihuByQuery(
  query: string,
  timeoutMs = 2600,
): Promise<SourceRef[]> {
  if (!process.env.ZHIHU_ACCESS_SECRET || !query.trim()) {
    return [];
  }
  const res = await queryZhihuApi(query.trim(), timeoutMs);
  return res.sources;
}

/**
 * 4-tier fallback search:
 * 1. Context-specific query (user's event/track/choice or {hometown}) against zhihu_search
 * 2. Broad topic query (only if 0 results and not rate-limited 30001)
 * 3. Relevance-ranked offline curated sources from content/topics.json
 * 4. Honest empty result (never fabricate)
 */
export async function searchTopicWithFallback(params: {
  topic: Topic;
  hometownLabel: string;
  customQuery?: string;
  rankContext?: SourceRankContext;
}): Promise<SearchWithFallbackResult> {
  const { topic, hometownLabel, customQuery, rankContext } = params;
  const startedAt = Date.now();
  const TOTAL_BUDGET_MS = 3000;

  if (process.env.ZHIHU_ACCESS_SECRET) {
    // Tier 1: Context-specific query (prefer custom event/choice/track query, else {hometown} template)
    const specificTemplate =
      topic.queries.find((q) => q.includes('{hometown}')) ?? topic.queries[0];
    const templateQuery = specificTemplate
      .replaceAll('{hometown}', hometownLabel)
      .trim();
    const specificQuery = customQuery?.trim() || templateQuery;

    const first = await queryZhihuApi(specificQuery, TOTAL_BUDGET_MS);
    if (first.sources.length > 0) {
      const ranked = rankSourcesForContext(first.sources, rankContext);
      return { sources: ranked.slice(0, 4), tier: 'realtime_specific' };
    }

    // Tier 2: Broad fallback query if not rate-limited and time remains
    const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    const broadQuery = topic.queries[0].replaceAll('{hometown}', '').trim();
    if (!first.rateLimited && remaining > 500 && broadQuery !== specificQuery) {
      const second = await queryZhihuApi(broadQuery, remaining);
      if (second.sources.length > 0) {
        const ranked = rankSourcesForContext(second.sources, rankContext);
        return { sources: ranked.slice(0, 4), tier: 'realtime_broad' };
      }
    }
  }

  // Tier 3: Offline curated sources ranked to match the player's current context/choice
  if (topic.sources.length > 0) {
    const rankedOffline = rankContext
      ? rankSourcesForContext(topic.sources, rankContext)
      : topic.sources;
    return { sources: rankedOffline, tier: 'offline' };
  }

  // Tier 4: Honest empty
  return { sources: [], tier: 'empty' };
}
