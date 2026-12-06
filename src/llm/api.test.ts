import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchTopicWithFallback } from '@/zhihu/search';
import { POST as askPost } from '@/app/api/ask/route';
import { POST as chatPost } from '@/app/api/chat/route';
import { POST as memoirPost } from '@/app/api/memoir/route';
import { POST as reviewPost } from '@/app/api/review/route';
import { loadContent } from '@/content';
import {
  buildMemoirPayload,
  buildStageReviewPayload,
  createInitialLifeState,
  createRng,
  resolveChoice,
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

  it('POST /api/memoir returns valid fallback Memoir with parallelNote & memory echo', async () => {
    const majorEvent = content.events.find((e) => e.id === 'study_major')!;
    const afterChoice = resolveChoice(
      sampleState,
      majorEvent,
      majorEvent.choices[0].id,
      content,
      createRng(42),
    ).state;
    const stateWithMemory = {
      ...afterChoice,
      chats: [
        {
          age: 20,
          stage: 'study' as const,
          userText: '其实还是有点怕选错专业',
          kanshanReply: '二十岁怕选错很正常。',
        },
      ],
    };

    const payload = buildMemoirPayload(stateWithMemory, content);
    expect(payload.decisions[0].unchosen?.length).toBeGreaterThan(0);

    const req = new Request('http://localhost/api/memoir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const res = await memoirPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      memoir: {
        title: string;
        chapters: Array<{ cite?: number[] }>;
        parallelNote?: { text: string; cite?: number[] };
        farewell: string;
      };
    };
    expect(data.memoir.title).toContain('阿林');
    expect(data.memoir.chapters.length).toBeGreaterThan(0);
    expect(data.memoir.parallelNote?.text.length).toBeGreaterThan(15);
    expect(data.memoir.farewell).toContain('其实还是有点怕选错专业');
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

  it('POST /api/chat returns a grounded fallback reply without credentials', async () => {
    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        age: 26,
        stageName: '初入职场',
        trackName: '互联网大厂',
        originSummary: '2026 届、县城、普通家庭（独生子女）、男',
        statSummary: '健康 62，物质 小有积蓄，能力 58，心态 48，羁绊 52',
        recentLogs: ['26岁：项目如期上线，但体检多了轻度异常。'],
        userMessage: '最近有点累，是不是该歇一歇？',
      }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      reply: string;
      mood: string;
      source: string;
    };
    expect(data.source).toBe('fallback');
    expect(data.reply.length).toBeGreaterThan(10);
    expect(data.mood).toBe('concerned');
  });

  it('POST /api/chat supports review_reply mode and multi-turn history', async () => {
    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        age: 22,
        stageName: '求学',
        trackName: '大学在读',
        originSummary: '2026 届、县城、普通家庭（独生子女）、男',
        statSummary: '健康 72，物质 勉强维持，能力 50，心态 60，羁绊 54',
        recentLogs: ['22岁：毕业季到来。'],
        userMessage: '最想留住宿舍熄灯后的夜谈',
        mode: 'review_reply',
        reviewQuestion: '如果把这几年重新过一遍，你最想留住的是哪一段？',
      }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { reply: string; mood: string };
    expect(data.reply).toContain('最想留住宿舍熄灯后的夜谈');
  });
});
