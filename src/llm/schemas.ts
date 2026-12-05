import { z } from 'zod';

export const kanshanMoodSchema = z.enum([
  'calm',
  'thinking',
  'warm',
  'wry',
  'concerned',
]);

export const stageIdSchema = z.enum([
  'study',
  'early_career',
  'thirties',
  'midlife',
  'late',
]);

export const stageReviewSchema = z.object({
  title: z.string().min(1).max(32),
  review: z.string().min(20).max(360),
  aside: z.string().min(4).max(120),
  question: z.string().min(4).max(120),
  mood: kanshanMoodSchema,
});

export const memoirSchema = z.object({
  title: z.string().min(1).max(40),
  epitaph: z.string().min(4).max(120),
  chapters: z
    .array(
      z.object({
        stage: stageIdSchema,
        text: z.string().min(10).max(400),
        cite: z.array(z.number().int().positive()).optional(),
      }),
    )
    .min(1),
  textureLine: z.string().min(4).max(120),
  farewell: z.string().min(4).max(160),
});

export const askLlmOutputSchema = z.object({
  text: z.string().min(6).max(320),
});

export const reviewRequestSchema = z.object({
  stage: stageIdSchema,
  stageName: z.string().min(1).max(32),
  originSummary: z.string().min(1).max(160),
  trackName: z.string().min(1).max(40),
  decisions: z
    .array(
      z.object({
        age: z.number().int(),
        title: z.string().max(80),
        choice: z.string().max(120),
        outcome: z.string().max(240),
      }),
    )
    .max(10),
  statChanges: z.string().max(240),
  keyLogs: z.array(z.string().max(200)).max(6),
  previousReply: z.string().max(60).optional(),
});

export const sourceRefInputSchema = z.object({
  id: z.string().min(1),
  questionTitle: z.string().min(1),
  authorName: z.string().min(1),
  voteUpCount: z.number().int().nonnegative(),
  url: z.string().url(),
  excerpt: z.string().min(1),
  fetchedAt: z.string().min(1),
});

export const memoirRequestSchema = z.object({
  name: z.string().min(1).max(32),
  originSummary: z.string().min(1).max(160),
  ended: z.object({
    age: z.number().int(),
    reason: z.enum(['retire', 'health']),
  }),
  texture: z.object({
    code: z.string().min(1).max(10),
    name: z.string().min(1).max(32),
  }),
  stageReviews: z
    .array(
      z.object({
        stage: stageIdSchema,
        title: z.string().max(60),
        playerReply: z.string().max(60).optional(),
      }),
    )
    .max(6),
  decisions: z
    .array(
      z.object({
        age: z.number().int(),
        stage: stageIdSchema,
        title: z.string().max(80),
        choice: z.string().max(120),
        outcome: z.string().max(240),
        topicId: z.string().max(60),
      }),
    )
    .max(30),
  sources: z
    .array(
      z.object({
        index: z.number().int().positive(),
        topicId: z.string().max(60),
        source: sourceRefInputSchema,
      }),
    )
    .max(8),
});

export const askRequestSchema = z.object({
  topicId: z.string().min(1).max(60),
  hometownLabel: z.string().min(1).max(32),
  originSummary: z.string().min(1).max(160),
  age: z.number().int().min(18).max(60),
  eventTitle: z.string().min(1).max(80),
});
