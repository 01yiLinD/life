'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loadContent } from '@/content';
import {
  advanceYear,
  buildStageReviewPayload,
  createRng,
  deriveSeed,
  getAvailableActions,
  getCalendarYear,
  getKanshanMoodForState,
  getKanshanWhisper,
  performLifeAction,
  resolveChoice,
} from '@/engine';
import type {
  ActionCategory,
  ChatMemoryEntry,
  Delta,
  Focus,
  LifeEvent,
  LifeState,
  ResolveChoiceResult,
  StageId,
  StageReview,
} from '@/engine';
import { fallbackStageReview } from '@/llm/fallback';
import { DilemmaModal } from '@/components/DilemmaModal';
import { KanshanAvatar } from '@/components/KanshanAvatar';
import { KanshanChatDrawer } from '@/components/KanshanChatDrawer';
import { LifeMap } from '@/components/LifeMap';
import { StageReviewOverlay } from '@/components/StageReviewOverlay';
import { StatBars, formatDeltaBadges } from '@/components/StatBars';
import { loadLifeState, saveLifeState } from '@/lib/storage';

type Speed = 0.5 | 1 | 2 | 4;

const SPEED_MS: Record<Speed, number> = {
  0.5: 18000,
  1: 10800,
  2: 5200,
  4: 2200,
};

const FOCUS_ORDER: Focus[] = ['grow', 'career', 'family', 'health', 'enjoy'];
const MAX_CHATS_PER_STAGE = 3;

const CATEGORY_META: Record<
  ActionCategory,
  { badge: string; tone: string }
> = {
  family: { badge: '陪伴', tone: 'bg-rose-50 text-rose-700 border-rose-200/70' },
  explore: { badge: '远行', tone: 'bg-sky-50 text-sky-700 border-sky-200/70' },
  wealth: { badge: '理财', tone: 'bg-amber-50 text-amber-800 border-amber-200/70' },
  self: { badge: '自处', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
};

export default function LifePage() {
  const router = useRouter();
  const content = useMemo(() => loadContent(), []);

  const [state, setState] = useState<LifeState | null>(null);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [yearProgress, setYearProgress] = useState(0);
  const yearProgressRef = useRef(0);
  const [recentDelta, setRecentDelta] = useState<Delta | undefined>(undefined);

  const [activeEvent, setActiveEvent] = useState<LifeEvent | null>(null);
  const [resolvedOutcome, setResolvedOutcome] =
    useState<ResolveChoiceResult | null>(null);

  const [reviewLoading, setReviewLoading] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [pendingReview, setPendingReview] = useState<{
    stage: StageId;
    review: StageReview;
  } | null>(null);

  const prefetchedReviews = useRef<Partial<Record<StageId, Promise<StageReview>>>>({});

  useEffect(() => {
    const loaded = loadLifeState();
    if (!loaded) {
      router.replace('/');
      return;
    }
    if (loaded.ended) {
      router.replace('/memoir');
      return;
    }
    setState(loaded);
  }, [router]);

  const fetchStageReview = useCallback(
    (snapshot: LifeState, stageId: StageId): Promise<StageReview> => {
      const existing = prefetchedReviews.current[stageId];
      if (existing) return existing;

      const payload = buildStageReviewPayload(snapshot, stageId, content);
      const promise = fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error('Review request failed');
          const data = (await res.json()) as { review: StageReview };
          return data.review;
        })
        .catch(() => fallbackStageReview(payload));

      prefetchedReviews.current[stageId] = promise;
      return promise;
    },
    [content],
  );

  // Prefetch review in the last year of each of the first 4 stages
  useEffect(() => {
    if (!state || state.ended) return;
    const stageDef = content.stages.find((s) => s.id === state.stage);
    if (!stageDef || state.stage === 'late') return;
    if (state.age === stageDef.ageRange[1] && !activeEvent) {
      void fetchStageReview(state, state.stage);
    }
  }, [state, activeEvent, content.stages, fetchStageReview]);

  const stepOneYear = useCallback(
    (current: LifeState) => {
      const rng = createRng(
        deriveSeed(
          current.seed,
          current.age * 131 +
            current.decisions.length * 17 +
            (current.actionHistory?.length ?? 0) * 31,
        ),
      );
      const result = advanceYear(current, content, rng);
      saveLifeState(result.state);
      setState(result.state);
      setRecentDelta(result.happenings.yearDelta);

      if (result.happenings.ended) {
        setTimeout(() => router.push('/memoir'), 950);
        return { stopped: true };
      }

      if (result.happenings.stageEnded) {
        const endedStage = result.happenings.stageEnded;
        setReviewLoading(true);
        void fetchStageReview(result.state, endedStage).then((review) => {
          setPendingReview({ stage: endedStage, review });
          setReviewLoading(false);
        });
        return { stopped: true };
      }

      if (result.happenings.event) {
        setActiveEvent(result.happenings.event);
        setResolvedOutcome(null);
        return { stopped: true };
      }

      return { stopped: false, nextState: result.state };
    },
    [content, fetchStageReview, router],
  );

  const isFlowBlocked = Boolean(
    !state ||
      state.ended ||
      paused ||
      activeEvent ||
      resolvedOutcome ||
      pendingReview ||
      reviewLoading ||
      chatOpen,
  );

  // Smooth per-year progress bar ticker
  useEffect(() => {
    if (!state || isFlowBlocked) {
      return;
    }
    const curStageDef = content.stages.find((s) => s.id === state.stage);
    const durationMs = Math.round(
      SPEED_MS[speed] * (curStageDef?.paceMultiplier ?? 1),
    );
    const TICK_MS = 80;
    const stepPct = (TICK_MS / durationMs) * 100;

    const interval = window.setInterval(() => {
      yearProgressRef.current += stepPct;
      if (yearProgressRef.current >= 100) {
        window.clearInterval(interval);
        yearProgressRef.current = 0;
        setYearProgress(0);
        stepOneYear(state);
      } else {
        setYearProgress(yearProgressRef.current);
      }
    }, TICK_MS);

    return () => window.clearInterval(interval);
  }, [state, isFlowBlocked, speed, content.stages, stepOneYear]);

  const handleStepNextYear = () => {
    if (
      !state ||
      state.ended ||
      activeEvent ||
      resolvedOutcome ||
      pendingReview ||
      reviewLoading ||
      chatOpen
    ) {
      return;
    }
    yearProgressRef.current = 0;
    setYearProgress(0);
    stepOneYear(state);
  };

  const handleFastForward = () => {
    if (
      !state ||
      state.ended ||
      activeEvent ||
      resolvedOutcome ||
      pendingReview ||
      reviewLoading ||
      chatOpen
    ) {
      return;
    }
    yearProgressRef.current = 0;
    setYearProgress(0);
    let cur = state;
    for (let i = 0; i < 15; i += 1) {
      const res = stepOneYear(cur);
      if (res.stopped || !res.nextState) break;
      cur = res.nextState;
    }
  };

  const handleChoose = (choiceId: string) => {
    if (!state || !activeEvent) return;
    const rng = createRng(
      deriveSeed(
        state.seed,
        state.age * 977 + state.decisions.length * 53 + choiceId.length,
      ),
    );
    const resolved = resolveChoice(state, activeEvent, choiceId, content, rng);
    saveLifeState(resolved.state);
    setState(resolved.state);
    setRecentDelta(resolved.delta);
    setResolvedOutcome(resolved);
  };

  const handleConfirmOutcome = () => {
    if (!state) return;
    setResolvedOutcome(null);
    setActiveEvent(null);
    yearProgressRef.current = 55;
    setYearProgress(55);

    if (state.ended) {
      setTimeout(() => router.push('/memoir'), 700);
    }
  };

  const handlePerformAction = (actionId: string) => {
    if (!state || state.ended || state.lastActionAge === state.age) return;
    const rng = createRng(
      deriveSeed(
        state.seed,
        state.age * 613 +
          (state.actionHistory?.length ?? 0) * 89 +
          actionId.length * 19,
      ),
    );
    const result = performLifeAction(state, actionId, content, rng);
    delete prefetchedReviews.current[state.stage];
    saveLifeState(result.state);
    setState(result.state);
    setRecentDelta(result.delta);

    // Give the player extra breathing room this year to savor the action outcome
    yearProgressRef.current = Math.min(yearProgressRef.current, 35);
    setYearProgress(yearProgressRef.current);

    if (result.state.ended) {
      setTimeout(() => router.push('/memoir'), 800);
    }
  };

  const handleContinueAfterReview = (
    playerReply?: string,
    kanshanReply?: string,
  ) => {
    if (!state || !pendingReview) return;
    const updated: LifeState = {
      ...state,
      reviews: [
        ...state.reviews,
        {
          stage: pendingReview.stage,
          review: pendingReview.review,
          playerReply,
          kanshanReply,
        },
      ],
    };
    saveLifeState(updated);
    setState(updated);
    setPendingReview(null);
    yearProgressRef.current = 0;
    setYearProgress(0);
  };

  const handleSaveChat = (entry: ChatMemoryEntry) => {
    delete prefetchedReviews.current[entry.stage];
    setState((prev) => {
      if (!prev) return prev;
      const updated: LifeState = {
        ...prev,
        chats: [...(prev.chats ?? []), entry],
      };
      saveLifeState(updated);
      return updated;
    });
  };

  const handleToggleStar = (logIndex: number) => {
    if (!state) return;
    const nextLog = state.log.map((entry, idx) =>
      idx === logIndex ? { ...entry, starred: !entry.starred } : entry,
    );
    const updated = { ...state, log: nextLog };
    saveLifeState(updated);
    setState(updated);
  };

  const handleChangeFocus = (focus: Focus) => {
    if (!state) return;
    const updated = { ...state, focus };
    saveLifeState(updated);
    setState(updated);
  };

  if (!state) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4 text-sm text-stone-500">
        正在铺开这一生的长卷…
      </main>
    );
  }

  const year = getCalendarYear(state.origin, state.age);
  const stageDef = content.stages.find((s) => s.id === state.stage);
  const trackDef = content.tracks.find((t) => t.id === state.track);
  const kanshanMood = getKanshanMoodForState(state);
  const kanshanWhisper = getKanshanWhisper(state, content);
  const usedChatsThisStage = (state.chats ?? []).filter(
    (c) => c.stage === state.stage,
  ).length;
  const remainingChats = Math.max(0, MAX_CHATS_PER_STAGE - usedChatsThisStage);

  // Split logs into current year spotlight vs past chronicle
  const indexedLogs = state.log.map((entry, index) => ({ entry, index }));
  const currentYearLogs = indexedLogs.filter((item) => item.entry.age === state.age);
  const pastLogsDesc = indexedLogs
    .filter((item) => item.entry.age < state.age)
    .reverse();

  const primarySlice = currentYearLogs[0];
  const extraImprints = currentYearLogs.slice(1);

  const availableActions = getAvailableActions(state, content);
  const actedThisYear = state.lastActionAge === state.age;
  const thisYearAction = currentYearLogs.find((item) => item.entry.actionId)?.entry;

  const visiblePastLogs = showAllLogs ? pastLogsDesc : pastLogsDesc.slice(0, 4);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-6 sm:px-6 sm:py-8">
      {/* Quiet Top Bar */}
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <span className="font-medium text-stone-800">{state.name}</span>
          <span>·</span>
          <span>{stageDef?.name}</span>
          {trackDef && (
            <>
              <span>·</span>
              <span className="rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-stone-700">
                {trackDef.name}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => router.push('/')}
          className="cursor-pointer rounded-lg border border-stone-200/90 bg-white/80 px-2.5 py-1 text-xs text-stone-500 transition hover:border-stone-400 hover:text-stone-800"
        >
          返回开局
        </button>
      </header>

      {/* Compact 5-Dimension Ribbon + 43-Year Color Strip */}
      <div className="mb-3 space-y-2.5">
        <StatBars
          stats={state.stats}
          content={content}
          compact
          recentDelta={recentDelta}
        />
        <LifeMap state={state} />
      </div>

      {/* HERO STAGE: The Living Current Year (1in8b-style narrative spotlight) */}
      <section className="mb-4 rounded-2xl border border-stone-200/95 bg-white p-5 shadow-xs sm:p-7">
        {/* Stage Header + Time Controls */}
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-3">
              <h1 className="font-serif-editorial text-4xl font-semibold tracking-tight text-stone-950 tabular-nums sm:text-[42px]">
                {state.age} 岁
              </h1>
              <span className="font-serif-editorial text-lg text-stone-500 tabular-nums">
                {year} 年
              </span>
              <span className="text-xs text-stone-400">
                {stageDef?.subtitle}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-800 transition hover:bg-stone-50"
            >
              {paused ? '继续流动' : '暂停'}
            </button>
            {([0.5, 1, 2, 4] as Speed[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSpeed(s);
                  setPaused(false);
                }}
                className={`cursor-pointer rounded-lg border px-2 py-1 text-xs font-medium tabular-nums transition ${
                  speed === s && !paused
                    ? 'border-[#1772f6] bg-blue-50 text-[#1772f6]'
                    : 'border-stone-200 bg-white text-stone-500 hover:border-stone-400'
                }`}
              >
                {s}×
              </button>
            ))}
            <button
              type="button"
              onClick={handleStepNextYear}
              disabled={
                !!activeEvent ||
                !!resolvedOutcome ||
                !!pendingReview ||
                reviewLoading ||
                chatOpen ||
                !!state.ended
              }
              title="直接走完今年，进入下一年"
              className="cursor-pointer rounded-lg border border-stone-200 bg-[#faf8f4] px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-400 hover:bg-stone-100 disabled:opacity-40"
            >
              下一年
            </button>
            <button
              type="button"
              onClick={handleFastForward}
              disabled={
                !!activeEvent ||
                !!resolvedOutcome ||
                !!pendingReview ||
                reviewLoading ||
                chatOpen ||
                !!state.ended
              }
              className="cursor-pointer rounded-lg bg-stone-900 px-3 py-1 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-40"
            >
              跳至分岔 →
            </button>
          </div>
        </div>

        {/* Per-year meditative flowing progress bar */}
        <div className="mb-6">
          <div className="h-1 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-stone-800/85 transition-[width] duration-75 ease-linear"
              style={{ width: `${Math.min(100, yearProgress)}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-400">
            <span>
              {isFlowBlocked
                ? `${year} 年暂时驻足`
                : `${year} 年的光阴正在慢慢流过…`}
            </span>
            <span className="tabular-nums">
              {Math.min(100, Math.round(yearProgress))}%
            </span>
          </div>
        </div>

        {/* Current Year Narrative Centerpiece */}
        <div key={state.age} className="animate-year-enter min-h-[96px]">
          {primarySlice ? (
            <div className="flex items-start justify-between gap-4">
              <p className="font-serif-editorial text-lg leading-8 text-stone-900 sm:text-[21px] sm:leading-9">
                {primarySlice.entry.text}
              </p>
              <button
                type="button"
                onClick={() => handleToggleStar(primarySlice.index)}
                title={
                  primarySlice.entry.starred
                    ? '取消星标'
                    : '标记这一年，让刘看山在阶段复盘时记住它'
                }
                className={`mt-1 shrink-0 cursor-pointer rounded-full border px-2.5 py-1 text-xs transition ${
                  primarySlice.entry.starred
                    ? 'border-amber-300 bg-amber-50 text-amber-700'
                    : 'border-stone-200 bg-[#faf8f4] text-stone-400 hover:border-amber-300 hover:text-amber-600'
                }`}
              >
                {primarySlice.entry.starred ? '★ 已记住' : '☆ 记住'}
              </button>
            </div>
          ) : (
            <p className="font-serif-editorial text-lg leading-8 text-stone-600">
              这一年平静地翻开，日常按部就班地往前走着。
            </p>
          )}

          {/* Extra imprints made during this year (voluntary action or crossroad choice) */}
          {extraImprints.length > 0 && (
            <div className="mt-4 space-y-2.5 border-t border-stone-100 pt-3.5">
              {extraImprints.map(({ entry, index }) => {
                const badges = formatDeltaBadges(entry.delta);
                return (
                  <div
                    key={`${entry.age}-${index}`}
                    className="animate-year-enter rounded-xl border border-stone-200/90 bg-[#faf8f4] px-4 py-3"
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-stone-700">
                        {entry.actionLabel
                          ? `今年主动做的事 · ${entry.actionLabel}`
                          : '今年走过的分岔口'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {badges.map((b) => (
                          <span
                            key={b.key}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              b.positive
                                ? 'bg-emerald-100/80 text-emerald-800'
                                : 'bg-amber-100/80 text-amber-900'
                            }`}
                          >
                            {b.text}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleToggleStar(index)}
                          className={`cursor-pointer text-xs ${
                            entry.starred
                              ? 'text-amber-500'
                              : 'text-stone-300 hover:text-amber-500'
                          }`}
                        >
                          {entry.starred ? '★' : '☆'}
                        </button>
                      </div>
                    </div>
                    <p className="text-sm leading-6 text-stone-800">{entry.text}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Full-width Liu Kanshan Companion Remark inside the Stage */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/75 bg-[#faf8f4]/90 px-3.5 py-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <KanshanAvatar mood={kanshanMood} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium text-stone-400">
                刘看山在旁白
              </div>
              <p className="text-xs leading-5 text-stone-700 sm:text-sm sm:leading-6">
                {kanshanWhisper}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setChatOpen(true)}
            disabled={
              !!activeEvent ||
              !!resolvedOutcome ||
              !!pendingReview ||
              reviewLoading ||
              !!state.ended
            }
            className="shrink-0 cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-800 hover:text-stone-950 disabled:opacity-50"
          >
            和看山聊两句（{remainingChats}）
          </button>
        </div>
      </section>

      {/* VOLUNTARY YEARLY ACTIONS + DAILY FOCUS PANEL */}
      <section className="mb-4 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">
              今年想主动做的一件事
            </h2>
            <p className="text-xs text-stone-500">
              岁月流淌时，每年可以主动拨动一次生活：陪家人、去旅行、打理积蓄或照顾自己；不选也会自然流过。
            </p>
          </div>
          <span className="text-[11px] text-stone-400 tabular-nums">
            {actedThisYear ? '今年已行动' : `${state.age} 岁可选 1 项`}
          </span>
        </div>

        {actedThisYear ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-[#faf8f4] px-4 py-3 text-xs text-stone-600">
            <span>
              今年你已选择了「
              <strong className="font-medium text-stone-900">
                {thisYearAction?.actionLabel ?? '日常行动'}
              </strong>
              」，静看这一年的余韵走完吧。
            </span>
            <button
              type="button"
              onClick={handleStepNextYear}
              disabled={
                !!activeEvent ||
                !!resolvedOutcome ||
                !!pendingReview ||
                reviewLoading ||
                chatOpen ||
                !!state.ended
              }
              className="cursor-pointer rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-40"
            >
              直接步入 {state.age + 1} 岁 →
            </button>
          </div>
        ) : (
          <div className="mb-4 grid gap-2 sm:grid-cols-2">
            {availableActions.map(({ action, locked, hint }) => {
              const cat = CATEGORY_META[action.category];
              return (
                <button
                  key={action.id}
                  type="button"
                  disabled={locked || !!activeEvent || !!pendingReview || reviewLoading}
                  onClick={() => handlePerformAction(action.id)}
                  className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                    locked
                      ? 'cursor-not-allowed border-stone-200/70 bg-stone-50/80 opacity-65'
                      : 'cursor-pointer border-stone-200 bg-[#faf8f4]/70 hover:border-stone-900 hover:bg-white'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-900 sm:text-sm">
                      {action.label}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${cat.tone}`}
                    >
                      {cat.badge}
                    </span>
                  </div>
                  <p className="text-xs leading-5 text-stone-500">
                    {locked && hint ? hint : action.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* Yearly Background Focus */}
        <div className="border-t border-stone-100 pt-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-medium text-stone-600">长期生活重心</span>
            <span className="text-stone-400">
              {content.origins.focusEffects[state.focus].description}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FOCUS_ORDER.map((focusKey) => {
              const eff = content.origins.focusEffects[focusKey];
              const active = state.focus === focusKey;
              return (
                <button
                  key={focusKey}
                  type="button"
                  onClick={() => handleChangeFocus(focusKey)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-[#faf8f4] text-stone-600 hover:border-stone-400'
                  }`}
                >
                  {eff.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* QUIET PAST CHRONICLE */}
      {pastLogsDesc.length > 0 && (
        <section className="rounded-2xl border border-stone-200/80 bg-white/85 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-stone-400">
            <span>
              走过的岁月（已做 {state.decisions.length} 次抉择 ·{' '}
              {state.actionHistory?.length ?? 0} 次主动日常）
            </span>
            {pastLogsDesc.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllLogs((prev) => !prev)}
                className="cursor-pointer font-medium text-stone-600 hover:text-stone-900"
              >
                {showAllLogs
                  ? '收起较早记录'
                  : `展开全部（${pastLogsDesc.length} 条）`}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {visiblePastLogs.map(({ entry, index }) => (
              <div
                key={`${entry.age}-${index}`}
                className={`group flex items-start gap-3 rounded-lg px-2.5 py-1.5 text-xs leading-6 transition sm:text-sm ${
                  entry.eventId
                    ? 'bg-blue-50/45 text-stone-900'
                    : entry.actionId
                      ? 'bg-amber-50/40 text-stone-800'
                      : 'text-stone-600 hover:bg-stone-50'
                }`}
              >
                <span className="mt-0.5 shrink-0 font-mono text-xs text-stone-400 tabular-nums">
                  {entry.age}岁
                </span>
                <p className="flex-1">
                  {entry.actionLabel && (
                    <span className="mr-1.5 rounded bg-stone-200/70 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                      {entry.actionLabel}
                    </span>
                  )}
                  {entry.text}
                </p>
                <button
                  type="button"
                  onClick={() => handleToggleStar(index)}
                  title={entry.starred ? '取消星标' : '标记这一年'}
                  className={`shrink-0 cursor-pointer text-sm transition ${
                    entry.starred
                      ? 'text-amber-500'
                      : 'text-stone-300 opacity-60 group-hover:opacity-100 hover:text-amber-400'
                  }`}
                >
                  {entry.starred ? '★' : '☆'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {reviewLoading && (
        <p role="status" className="mt-3 text-center text-sm text-stone-500">
          看山正在整理这一段经历，时间暂时停下…
        </p>
      )}

      {/* Modals */}
      {activeEvent && (
        <DilemmaModal
          state={state}
          event={activeEvent}
          content={content}
          resolvedOutcome={resolvedOutcome}
          onChoose={handleChoose}
          onConfirmOutcome={handleConfirmOutcome}
        />
      )}

      {pendingReview && (
        <StageReviewOverlay
          state={state}
          content={content}
          stageName={
            content.stages.find((s) => s.id === pendingReview.stage)?.name ??
            pendingReview.stage
          }
          review={pendingReview.review}
          onContinue={handleContinueAfterReview}
        />
      )}

      {chatOpen && (
        <KanshanChatDrawer
          state={state}
          content={content}
          remainingChats={remainingChats}
          onChatSaved={handleSaveChat}
          onClose={() => setChatOpen(false)}
        />
      )}
    </main>
  );
}
