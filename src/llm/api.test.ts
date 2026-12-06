import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchTopicWithFallback } from '@/zhihu/search';
import { POST as askPost } from '@/app/api/ask/route';
import { POST as chatPost } from '@/app/api/chat/route';
import { POST as memoirPost } from '@/app/api/memoir/route';
import { POST as reviewPost } from '@/app/api/review/route';
import { loadContent } from '@/content';
import {
  buildContextSearchQuery,
  buildMemoirPayload,
  buildStageReviewPayload,
  createInitialLifeState,
  createRng,
  rankSourcesForContext,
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

  it('matches Zhihu sources to the exact choice perspective (married vs single, rent vs buy, return vs stay)', () => {
    const marriageTopic = content.topics.find((t) => t.id === 'marriage_child')!;
    const marriedRanked = rankSourcesForContext(marriageTopic.sources, {
      eventTitle: '三十岁后的亲密与家庭',
      choiceLabel: '定下来，组建自己的小家庭',
      outcomeLog: '你们办了场不算铺张的婚礼，几年后迎来新生命。',
    });
    expect(marriedRanked[0].questionTitle).toContain('婚姻生活');

    const singleRanked = rankSourcesForContext(marriageTopic.sources, {
      eventTitle: '三十岁后的亲密与家庭',
      choiceLabel: '不为了凑合而结婚，按自己的节奏生活',
      outcomeLog: '你把精力留给了工作、朋友和独处。',
    });
    expect(singleRanked[0].questionTitle).toContain('不曾结婚');

    const houseTopic = content.topics.find((t) => t.id === 'buy_house')!;
    const rentRanked = rankSourcesForContext(houseTopic.sources, {
      eventTitle: '要不要咬牙上车买房',
      choiceLabel: '继续租房，把现金流和选择权留在手里',
      outcomeLog: '你没有背上长债，手里的现金让你睡得安稳许多。',
    });
    expect(rentRanked[0].questionTitle).toContain('不买房');

    const buyRanked = rankSourcesForContext(houseTopic.sources, {
      eventTitle: '要不要咬牙上车买房',
      choiceLabel: '凑齐首付签合同，给自己一个落脚处',
      outcomeLog: '拿到钥匙那天，你第一次觉得在这座城市站稳了。',
    });
    expect(buyRanked[0].questionTitle).toContain('买房');

    const q = buildContextSearchQuery({
      eventTitle: '股票解禁与金手铐',
      choiceLabel: '解禁即分批卖出落袋为安',
      trackName: '互联网大厂',
    });
    expect(q).toContain('互联网大厂');
    expect(q).toContain('股票解禁与金手铐');
  });

  it('carries live fetchedSources from decisions into Memoir payload', () => {
    const majorEvent = content.events.find((e) => e.id === 'study_major')!;
    const afterChoice = resolveChoice(
      sampleState,
      majorEvent,
      majorEvent.choices[0].id,
      content,
      createRng(42),
    ).state;
    const liveSource = {
      id: 'live-custom-001',
      questionTitle: '大一转专业到底值不值得？',
      authorName: '实时知乎答主',
      voteUpCount: 1234,
      url: 'https://www.zhihu.com/question/12345/answer/67890',
      excerpt: '大一硬拼绩点成功转专业到热门实战方向，虽然补课很累但毕业出路宽了很多。',
      fetchedAt: '2026-12-06T07:00:00.000Z',
    };
    const stateWithLive = {
      ...afterChoice,
      decisions: afterChoice.decisions.map((d) => ({
        ...d,
        fetchedSources: [liveSource],
      })),
    };
    const payload = buildMemoirPayload(stateWithLive, content);
    expect(payload.sources.some((s) => s.source.id === 'live-custom-001')).toBe(true);
  });
});
