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
export type UniversityTierId =
  | 'c9_985'
  | 'tier_985'
  | 'tier_211'
  | 'tier_yiben'
  | 'tier_erben'
  | 'tier_vocational';
export type StudyRegionId =
  | 'tier1'
  | 'new_tier1'
  | 'provincial'
  | 'local_or_remote';
export type MajorCategoryId =
  | 'cs_ee'
  | 'finance_econ'
  | 'engineering'
  | 'medicine_normal'
  | 'humanities_pure';

export type KanshanMood = 'calm' | 'thinking' | 'warm' | 'wry' | 'concerned';

export interface Origin {
  hometown: HometownId;
  family: FamilyId;
  familyTag: string;
  cohort: CohortYear;
  gender: GenderId;
  gaokaoScore?: number;
  universityTier?: UniversityTierId;
  studyRegion?: StudyRegionId;
  majorCategory?: MajorCategoryId;
}

export interface FinanceBreakdown {
  livingWan: number;
  mortgageWan: number;
  childWan: number;
  medicalWan: number;
  debtInterestWan: number;
}

export interface FinanceSnapshot {
  age: number;
  cashWan: number;
  debtWan: number;
  assetWan: number;
  netWorthWan: number;
  incomeWan: number;
  expenseWan: number;
  netCashflowWan: number;
}

export interface FinanceState {
  cashWan: number;
  debtWan: number;
  assetWan: number;
  netWorthWan: number;
  lastIncomeWan: number;
  lastExpenseWan: number;
  lastNetCashflowWan: number;
  totalEarnedWan: number;
  totalSpentWan: number;
  peakNetWorthWan: number;
  lowestCashWan: number;
  breakdown: FinanceBreakdown;
  history: FinanceSnapshot[];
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
  finance?: {
    cashMin?: number;
    cashMax?: number;
    debtMin?: number;
    netWorthMin?: number;
    netWorthMax?: number;
  };
  origin?: Partial<{ [K in keyof Origin]: Origin[K][] }>;
}

export interface StageDef {
  id: StageId;
  name: string;
  ageRange: [number, number];
  subtitle: string;
  paceMultiplier?: number;
  minEventGap?: number;
  maxDilemmas?: number;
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
  cashDeltaWan?: number;
  debtDeltaWan?: number;
  assetDeltaWan?: number;
  addTags?: string[];
  removeTags?: string[];
  setTrack?: string;
  log: string;
}

export interface Choice {
  id: string;
  label: string;
  echoHint?: string;
  visibleWhen?: Condition;
  requires?: Condition;
  requiresHint?: string;
  lean?: Partial<Record<LeanAxis, number>>;
  outcomes: Outcome[];
}

export interface LifeEvent {
  id: string;
  kind: 'milestone' | 'dilemma';
  echoHint?: string;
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

export type ActionCategory = 'family' | 'explore' | 'wealth' | 'self';

export interface ActionOutcome {
  when?: Condition;
  weight: number;
  weightBy?: Partial<Record<StatKey, number>>;
  delta: Delta;
  cashDeltaWan?: number;
  addTags?: string[];
  removeTags?: string[];
  log: string;
  kanshanComment: string;
}

export interface LifeAction {
  id: string;
  label: string;
  subtitle: string;
  category: ActionCategory;
  visibleWhen?: Condition;
  requires?: Condition;
  requiresHint?: string;
  cooldownYears?: number;
  lean?: Partial<Record<LeanAxis, number>>;
  outcomes: ActionOutcome[];
}

export interface LifeBadgeDef {
  id: string;
  name: string;
  description: string;
  priority: number;
  hadLowPoint?: boolean;
  minActions?: number;
  when: Condition;
}

export interface GameContent {
  stages: StageDef[];
  origins: OriginConfig;
  tracks: Track[];
  topics: Topic[];
  events: LifeEvent[];
  flavors: FlavorEntry[];
  actions: LifeAction[];
  badges: LifeBadgeDef[];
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
  parallelNote?: {
    text: string;
    cite?: number[];
  };
  textureLine: string;
  farewell: string;
}

export interface LogEntry {
  age: number;
  year: number;
  text: string;
  eventId?: string;
  actionId?: string;
  actionLabel?: string;
  delta?: Delta;
  cashDeltaWan?: number;
  kanshanComment?: string;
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
  unchosenLabels?: string[];
  outcomeIndex: number;
  outcomeLog: string;
  delta?: Delta;
  cashDeltaWan?: number;
  debtDeltaWan?: number;
  kanshanComment?: string;
  topicId: string;
  fetchedSources?: SourceRef[];
}

export interface ChatMemoryEntry {
  age: number;
  stage: StageId;
  userText: string;
  kanshanReply: string;
  mood?: KanshanMood;
}

export interface ActionRecord {
  age: number;
  year: number;
  actionId: string;
  label: string;
  log: string;
}

export interface LifeState {
  version: 1;
  seed: number;
  origin: Origin;
  name: string;
  age: number;
  stage: StageId;
  stats: Stats;
  finance?: FinanceState;
  tags: string[];
  track: string;
  focus: Focus;
  lean: Record<LeanAxis, number>;
  cooldown: { lastEventAge: number; stageEventCount: number };
  seenEventIds: string[];
  seenFlavorIds?: string[];
  lastActionAge?: number;
  actionCooldowns?: Record<string, number>;
  actionHistory?: ActionRecord[];
  log: LogEntry[];
  decisions: DecisionRecord[];
  yearly: Array<{ age: number; stats: Stats }>;
  reviews: Array<{
    stage: StageId;
    review: StageReview;
    playerReply?: string;
    kanshanReply?: string;
  }>;
  chats?: ChatMemoryEntry[];
  ended?: { age: number; reason: 'retire' | 'health' };
}

export interface AdvanceHappenings {
  stageEnded?: StageId;
  event?: LifeEvent;
  flavorText?: string;
  yearDelta?: Delta;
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
