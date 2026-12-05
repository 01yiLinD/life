import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchTopicWithFallback } from '@/zhihu/search';
import { POST as askPost } from '@/app/api/ask/route';
import { POST as memoirPost } from '@/app/api/memoir/route';
import { POST as reviewPost } from '@/app/api/review/route';
import { loadContent } from '@/content';
import {
  buildMemoirPayload,
  buildStageReviewPayload,
  createInitialLifeState,
} from '@/engine';
import { sanitizeInlineCitations } from './client';

describe('API routes & graceful degradation (zero env vars)', () => {
  beforeEach(() => {
    vi.stubEnv('LLM_API_KEY', '');
    vi.stubEnv('ZHIHU_ACCESS_SECRET', '');
  });
  afterEach(() => vi.unstubAllEnvs());
  const content = loadContent();
  const sampleState = createInitialLifeState({
    seed: 1001,
    name: '阿林',
    origin: {
      hometown: 'county',
      family: 'normal',
      familyTag: 'parents_business',
      cohort: 2026,
      gender: 'm',
    },
    allocation: { health: 3, ability: 3, mood: 3, bonds: 3 },
    content,
  });

  it('keeps empty-source fallback honest independently of curated content', async () => {
    const result = await searchTopicWithFallback({
      topic: { ...content.topics[0], sources: [] }, hometownLabel: '县城',
    });
    expect(result).toEqual({ sources: [], tier: 'empty' });
  });

  it('sanitizes out-of-range inline citations', () => {
    expect(sanitizeInlineCitations('参考 [1] 和 [2] 以及 [9]', 2)).toBe(
      '参考 [1] 和 [2] 以及 ',
    );
    expect(sanitizeInlineCitations('没有来源 [1]', 0)).toBe('没有来源 ');
  });

  it('POST /api/review returns valid fallback StageReview without LLM key', async () => {
    const payload = buildStageReviewPayload(sampleState, 'study', content);
    const req = new Request('http://localhost/api/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const res = await reviewPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      review: { title: string; review: string; question: string };
      source: string;
    };
    expect(data.review.title.length).toBeGreaterThan(0);
    expect(data.review.review.length).toBeGreaterThan(20);
    expect(data.review.question.length).toBeGreaterThan(0);
  });

  it('POST /api/memoir returns valid fallback Memoir without LLM key', async () => {
    const payload = buildMemoirPayload(sampleState, content);
    const req = new Request('http://localhost/api/memoir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const res = await memoirPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      memoir: { title: string; chapters: unknown[]; farewell: string };
    };
    expect(data.memoir.title).toContain('阿林');
    expect(data.memoir.chapters.length).toBeGreaterThan(0);
    expect(data.memoir.farewell.length).toBeGreaterThan(0);
  });

  it('POST /api/ask returns exact curated sources without credentials', async () => {
    const req = new Request('http://localhost/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicId: 'kaoyan_or_job',
        hometownLabel: '县城',
        originSummary: '2026 届、县城、普通家庭（父母做生意）、男',
        age: 22,
        eventTitle: '毕业分岔口',
      }),
    });
    const res = await askPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      text: string;
      sources: unknown[];
      tier: string;
    };
    expect(data.sources).toEqual(content.topics.find((topic) => topic.id === 'kaoyan_or_job')!.sources);
    expect(data.tier).toBe('offline');
  });
});
