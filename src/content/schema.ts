import { z } from 'zod';

const statKeySchema = z.enum(['health', 'wealth', 'ability', 'mood', 'bonds']);
const stageIdSchema = z.enum([
  'study',
  'early_career',
  'thirties',
  'midlife',
  'late',
]);
const focusSchema = z.enum(['grow', 'career', 'family', 'health', 'enjoy']);
const leanAxisSchema = z.enum(['risk', 'others', 'away', 'ideal']);

const deltaSchema = z.record(statKeySchema, z.number()).optional();

const statBoundSchema = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
});

export const conditionSchema = z.object({
  age: z.tuple([z.number(), z.number()]).optional(),
  year: z.tuple([z.number(), z.number()]).optional(),
  stages: z.array(stageIdSchema).optional(),
  tracks: z.array(z.string()).optional(),
  tagsAll: z.array(z.string()).optional(),
  tagsAny: z.array(z.string()).optional(),
  tagsNone: z.array(z.string()).optional(),
  stat: z.record(statKeySchema, statBoundSchema).optional(),
  finance: z
    .object({
      cashMin: z.number().optional(),
      cashMax: z.number().optional(),
      debtMin: z.number().optional(),
      netWorthMin: z.number().optional(),
      netWorthMax: z.number().optional(),
    })
    .optional(),
  origin: z
    .object({
      hometown: z
        .array(z.enum(['tier1', 'tier2', 'prefecture', 'county', 'village']))
        .optional(),
      family: z
        .array(z.enum(['poor', 'normal', 'comfortable', 'wealthy']))
        .optional(),
      familyTag: z.array(z.string()).optional(),
      cohort: z
        .array(z.union([z.literal(2010), z.literal(2018), z.literal(2026)]))
        .optional(),
      gender: z.array(z.enum(['m', 'f'])).optional(),
      universityTier: z
        .array(
          z.enum([
            'c9_985',
            'tier_985',
            'tier_211',
            'tier_yiben',
            'tier_erben',
            'tier_vocational',
          ]),
        )
        .optional(),
      studyRegion: z
        .array(z.enum(['tier1', 'new_tier1', 'provincial', 'local_or_remote']))
        .optional(),
      majorCategory: z
        .array(
          z.enum([
            'cs_ee',
            'finance_econ',
            'engineering',
            'medicine_normal',
            'humanities_pure',
          ]),
        )
        .optional(),
    })
    .optional(),
});

export const stageSchema = z.object({
  id: stageIdSchema,
  name: z.string().min(1),
  ageRange: z.tuple([z.number(), z.number()]),
  subtitle: z.string().min(1),
  paceMultiplier: z.number().positive().optional(),
  minEventGap: z.number().int().min(1).optional(),
  maxDilemmas: z.number().int().min(1).optional(),
});

const weightedOptionBase = {
  label: z.string().min(1),
  weight: z.number().positive(),
  delta: deltaSchema,
  addTags: z.array(z.string()).optional(),
};

export const originConfigSchema = z.object({
  baseStats: z.object({
    health: z.number(),
    wealth: z.number(),
    ability: z.number(),
    mood: z.number(),
    bonds: z.number(),
  }),
  allocationBudget: z.number().int().positive(),
  allocationMaxPerStat: z.number().int().positive(),
  allocatableStats: z.array(statKeySchema),
  initialTrack: z.string().min(1),
  wealthTiers: z.array(z.object({ max: z.number(), label: z.string().min(1) })),
  focusEffects: z.record(
    focusSchema,
    z.object({
      label: z.string().min(1),
      description: z.string().min(1),
      yearly: z.record(statKeySchema, z.number()),
    }),
  ),
  ageDecay: z.array(
    z.object({
      from: z.number().int(),
      yearly: z.record(statKeySchema, z.number()),
    }),
  ),
  hometowns: z.array(
    z.object({
      id: z.enum(['tier1', 'tier2', 'prefecture', 'county', 'village']),
      ...weightedOptionBase,
    }),
  ),
  families: z.array(
    z.object({
      id: z.enum(['poor', 'normal', 'comfortable', 'wealthy']),
      ...weightedOptionBase,
    }),
  ),
  familyTags: z.array(
    z.object({
      id: z.string().min(1),
      ...weightedOptionBase,
    }),
  ),
  cohorts: z.array(
    z.object({
      id: z.union([z.literal(2010), z.literal(2018), z.literal(2026)]),
      ...weightedOptionBase,
    }),
  ),
  genders: z.array(
    z.object({
      id: z.enum(['m', 'f']),
      ...weightedOptionBase,
    }),
  ),
});

export const trackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  yearly: z.record(statKeySchema, z.number()),
  ageMods: z
    .array(
      z.object({
        from: z.number().int(),
        yearly: z.record(statKeySchema, z.number()).optional(),
        addTags: z.array(z.string()).optional(),
      }),
    )
    .optional(),
  flavorPool: z.string().min(1),
});

export const sourceRefSchema = z.object({
  id: z.string().min(1),
  questionTitle: z.string().min(1),
  authorName: z.string().min(1),
  voteUpCount: z.number().int().nonnegative(),
  url: z.string().url(),
  excerpt: z.string().min(1),
  fetchedAt: z.string().min(1),
});

export const topicSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  queries: z.array(z.string().min(1)).min(1),
  sources: z.array(sourceRefSchema),
});

export const outcomeSchema = z.object({
  when: conditionSchema.optional(),
  weight: z.number().positive(),
  weightBy: z.record(statKeySchema, z.number()).optional(),
  delta: z.record(statKeySchema, z.number()),
  cashDeltaWan: z.number().optional(),
  debtDeltaWan: z.number().optional(),
  assetDeltaWan: z.number().optional(),
  addTags: z.array(z.string()).optional(),
  removeTags: z.array(z.string()).optional(),
  setTrack: z.string().optional(),
  log: z.string().min(1),
});

export const choiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  echoHint: z.string().min(1).optional(),
  visibleWhen: conditionSchema.optional(),
  requires: conditionSchema.optional(),
  requiresHint: z.string().optional(),
  lean: z.record(leanAxisSchema, z.number()).optional(),
  outcomes: z.array(outcomeSchema).min(1),
});

export const lifeEventSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['milestone', 'dilemma']),
  echoHint: z.string().min(1).optional(),
  when: conditionSchema,
  weight: z.number().positive(),
  topicId: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(1),
  choices: z.array(choiceSchema).min(2).max(8),
});

export const flavorSchema = z.object({
  id: z.string().min(1),
  pool: z.string().optional(),
  when: conditionSchema.optional(),
  text: z.string().min(1),
});

export const actionOutcomeSchema = z.object({
  when: conditionSchema.optional(),
  weight: z.number().positive(),
  weightBy: z.record(statKeySchema, z.number()).optional(),
  delta: z.record(statKeySchema, z.number()),
  cashDeltaWan: z.number().optional(),
  addTags: z.array(z.string()).optional(),
  removeTags: z.array(z.string()).optional(),
  log: z.string().min(1),
  kanshanComment: z.string().min(1),
});

export const lifeActionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  subtitle: z.string().min(1),
  category: z.enum(['family', 'explore', 'wealth', 'self']),
  visibleWhen: conditionSchema.optional(),
  requires: conditionSchema.optional(),
  requiresHint: z.string().optional(),
  cooldownYears: z.number().int().min(1).optional(),
  lean: z.record(leanAxisSchema, z.number()).optional(),
  outcomes: z.array(actionOutcomeSchema).min(1),
});

export const lifeBadgeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  priority: z.number().int(),
  hadLowPoint: z.boolean().optional(),
  minActions: z.number().int().nonnegative().optional(),
  when: conditionSchema,
});


