export type StatKey = 'health' | 'wealth' | 'ability' | 'mood' | 'bonds';
export type Stats = Record<StatKey, number>;
export type Delta = Partial<Record<StatKey, number>>;

export type StageId = 'study' | 'early_career' | 'thirties' | 'midlife' | 'late';
export type Focus = 'grow' | 'career' | 'family' | 'health' | 'enjoy';
export type LeanAxis = 'risk' | 'others' | 'away' | 'ideal';

export type HometownId = 'tier1' | 'tier2' | 'prefecture' | 'county' | 'village';
export type FamilyId = 'poor' | 'normal' | 'comfortable' | 'wealthy';
export type CohortYear = 2010 | 2018 | 2026;
export type GenderId = 'm' | 'f';

export type KanshanMood = 'calm' | 'thinking' | 'warm' | 'wry' | 'concerned';

export interface Origin {
  hometown: HometownId;
  family: FamilyId;
  familyTag: string;
  cohort: CohortYear;
  gender: GenderId;
}

export interface Condition {
  age?: [number, number];
  year?: [number, number];
  stages?: StageId[];
  tracks?: string[];
  tagsAll?: string[];
  tagsAny?: string[];
  tagsNone?: string[];
  stat?: Partial<Record<StatKey, { min?: number; max?: number }>>;
  origin?: Partial<{ [K in keyof Origin]: Origin[K][] }>;
}

export interface StageDef {
  id: StageId;
  name: string;
  ageRange: [number, number];
  subtitle: string;
}

export interface WeightedOption<T extends string | number = string> {
  id: T;
  label: string;
  weight: number;
  delta?: Delta;
  addTags?: string[];
}

export interface OriginConfig {
  baseStats: Stats;
  allocationBudget: number;
  allocationMaxPerStat: number;
  allocatableStats: StatKey[];
  initialTrack: string;
  wealthTiers: Array<{ max: number; label: string }>;
  focusEffects: Record<Focus, { label: string; description: string; yearly: Delta }>;
  ageDecay: Array<{ from: number; yearly: Delta }>;
  hometowns: WeightedOption<HometownId>[];
  families: WeightedOption<FamilyId>[];
  familyTags: WeightedOption<string>[];
  cohorts: WeightedOption<CohortYear>[];
  genders: WeightedOption<GenderId>[];
}

export interface Track {
  id: string;
  name: string;
  yearly: Delta;
  ageMods?: Array<{ from: number; yearly?: Delta; addTags?: string[] }>;
  flavorPool: string;
}

export interface Outcome {
  when?: Condition;
  weight: number;
  weightBy?: Partial<Record<StatKey, number>>;
  delta: Delta;
  addTags?: string[];
  removeTags?: string[];
  setTrack?: string;
  log: string;
}

export interface Choice {
  id: string;
  label: string;
  visibleWhen?: Condition;
  requires?: Condition;
  requiresHint?: string;
  lean?: Partial<Record<LeanAxis, number>>;
  outcomes: Outcome[];
}

export interface LifeEvent {
  id: string;
  kind: 'milestone' | 'dilemma';
  when: Condition;
  weight: number;
  topicId: string;
  title: string;
  body: string;
  choices: Choice[];
}

export interface SourceRef {
  id: string;
  questionTitle: string;
  authorName: string;
  voteUpCount: number;
  url: string;
  excerpt: string;
  fetchedAt: string;
}

export interface Topic {
  id: string;
  name: string;
  queries: string[];
  sources: SourceRef[];
}

export interface FlavorEntry {
  id: string;
  pool?: string;
  when?: Condition;
  text: string;
}

export interface GameContent {
  stages: StageDef[];
  origins: OriginConfig;
  tracks: Track[];
  topics: Topic[];
  events: LifeEvent[];
  flavors: FlavorEntry[];
}

export interface StageReview {
  title: string;
  review: string;
  aside: string;
  question: string;
  mood: KanshanMood;
}

export interface Memoir {
  title: string;
  epitaph: string;
  chapters: Array<{ stage: StageId; text: string; cite?: number[] }>;
  textureLine: string;
  farewell: string;
}

export interface LogEntry {
  age: number;
  year: number;
  text: string;
  eventId?: string;
  starred?: boolean;
}

export interface DecisionRecord {
  age: number;
  year: number;
  stage: StageId;
  eventId: string;
  eventTitle: string;
  choiceId: string;
  choiceLabel: string;
  outcomeIndex: number;
  outcomeLog: string;
  topicId: string;
}

export interface LifeState {
  version: 1;
  seed: number;
  origin: Origin;
  name: string;
  age: number;
  stage: StageId;
  stats: Stats;
  tags: string[];
  track: string;
  focus: Focus;
  lean: Record<LeanAxis, number>;
  cooldown: { lastEventAge: number; stageEventCount: number };
  seenEventIds: string[];
  log: LogEntry[];
  decisions: DecisionRecord[];
  yearly: Array<{ age: number; stats: Stats }>;
  reviews: Array<{ stage: StageId; review: StageReview; playerReply?: string }>;
  ended?: { age: number; reason: 'retire' | 'health' };
}

export interface AdvanceHappenings {
  stageEnded?: StageId;
  event?: LifeEvent;
  flavorText?: string;
  ended?: { age: number; reason: 'retire' | 'health' };
}

export interface AdvanceResult {
  state: LifeState;
  happenings: AdvanceHappenings;
}

export interface TextureResult {
  code: string;
  name: string;
  axes: Array<{
    axis: LeanAxis;
    leftLabel: string;
    rightLabel: string;
    value: number;
    pole: 'left' | 'right';
  }>;
}
