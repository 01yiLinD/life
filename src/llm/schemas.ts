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
        text: z.string().min(10).max(420),
        cite: z.array(z.number().int().positive()).optional(),
      }),
    )
    .min(1),
  parallelNote: z
    .object({
      text: z.string().min(8).max(340),
      cite: z.array(z.number().int().positive()).optional(),
    })
    .optional(),
  textureLine: z.string().min(4).max(120),
  farewell: z.string().min(4).max(180),
});

export const askLlmOutputSchema = z.object({
  text: z.string().min(6).max(360),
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
        unchosen: z.array(z.string().max(120)).max(4).optional(),
        outcome: z.string().max(240),
      }),
    )
    .max(10),
  statChanges: z.string().max(240),
  keyLogs: z.array(z.string().max(220)).max(6),
  previousReply: z.string().max(60).optional(),
  stageChats: z
    .array(
      z.object({
        age: z.number().int(),
        userText: z.string().max(60),
      }),
    )
    .max(5)
    .optional(),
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
  originSummary: z.string().min(1).max(200),
  trackName: z.string().max(40).optional(),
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
        kanshanReply: z.string().max(240).optional(),
      }),
    )
    .max(6),
  decisions: z
    .array(
      z.object({
        eventId: z.string().max(60).optional(),
        age: z.number().int(),
        stage: stageIdSchema,
        title: z.string().max(80),
        choice: z.string().max(120),
        unchosen: z.array(z.string().max(120)).max(4).optional(),
        outcome: z.string().max(240),
        topicId: z.string().max(60),
      }),
    )
    .max(30),
  actionHighlights: z.array(z.string().max(260)).max(8).optional(),
  chatHighlights: z
    .array(
      z.object({
        age: z.number().int(),
        userText: z.string().max(60),
      }),
    )
    .max(8)
    .optional(),
  sources: z
    .array(
      z.object({
        index: z.number().int().positive(),
        topicId: z.string().max(60),
        matchedEventId: z.string().max(60).optional(),
        source: sourceRefInputSchema,
      }),
    )
    .max(10),
});

export const askRequestSchema = z.object({
  topicId: z.string().min(1).max(60),
  hometownLabel: z.string().min(1).max(32),
  originSummary: z.string().min(1).max(200),
  age: z.number().int().min(18).max(60),
  eventTitle: z.string().min(1).max(80),
  trackName: z.string().max(40).optional(),
  majorLabel: z.string().max(40).optional(),
  universityLabel: z.string().max(40).optional(),
  choices: z.array(z.string().max(120)).max(5).optional(),
  statSummary: z.string().max(220).optional(),
});

export const chatRequestSchema = z.object({
  age: z.number().int().min(18).max(60),
  stageName: z.string().min(1).max(32),
  trackName: z.string().min(1).max(40),
  originSummary: z.string().min(1).max(160),
  statSummary: z.string().min(1).max(220),
  recentLogs: z.array(z.string().max(200)).max(5),
  userMessage: z.string().trim().min(1).max(60),
  mode: z.enum(['free_chat', 'review_reply']).optional(),
  reviewQuestion: z.string().max(140).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'kanshan']),
        text: z.string().max(240),
      }),
    )
    .max(6)
    .optional(),
});

export const chatLlmOutputSchema = z.object({
  reply: z.string().min(6).max(240),
  mood: kanshanMoodSchema,
});
