'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loadContent } from '@/content';
import {
  advanceYear,
  buildStageReviewPayload,
  createRng,
  deriveSeed,
  ensureFinanceState,
  formatTemplate,
  getEligibleMilestones,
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
  SourceRef,
  StageId,
  StageReview,
} from '@/engine';
import { fallbackStageReview } from '@/llm/fallback';
import { DilemmaModal } from '@/components/DilemmaModal';
import { KanshanCompanion } from '@/components/KanshanCompanion';
import { KanshanChatDrawer } from '@/components/KanshanChatDrawer';
import { LifeMap } from '@/components/LifeMap';
import { StageReviewOverlay } from '@/components/StageReviewOverlay';
import { StatBars, formatDeltaBadges } from '@/components/StatBars';
import { WealthLedgerCard } from '@/components/WealthLedgerCard';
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
  const [dilemmaMinimized, setDilemmaMinimized] = useState(false);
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
  const fetchedSourcesRef = useRef<Record<string, SourceRef[]>>({});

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
    const openingMilestone = getEligibleMilestones(loaded, content)[0];
    if (openingMilestone) setActiveEvent(openingMilestone);
  }, [content, router]);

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
        setDilemmaMinimized(false);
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
    const liveSources = fetchedSourcesRef.current[activeEvent.id];
    const nextState: LifeState =
      liveSources && liveSources.length > 0 && resolved.state.decisions.length > 0
        ? {
            ...resolved.state,
            decisions: resolved.state.decisions.map((d, idx, arr) =>
              idx === arr.length - 1 ? { ...d, fetchedSources: liveSources } : d,
            ),
          }
        : resolved.state;
    delete fetchedSourcesRef.current[activeEvent.id];
    saveLifeState(nextState);
    setState(nextState);
    setRecentDelta(resolved.delta);
    setResolvedOutcome({ ...resolved, state: nextState });
  };

  const handleConfirmOutcome = () => {
    if (!state) return;
    setResolvedOutcome(null);
    setActiveEvent(null);
    setDilemmaMinimized(false);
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
      <main className="flex min-h-screen items-center justify-center bg-[#f4f9ff] px-4 text-sm text-stone-500">
        正在铺开这一生的长卷…
      </main>
    );
  }

  const year = getCalendarYear(state.origin, state.age);
  const finance = ensureFinanceState(state);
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
    <main className="min-h-screen bg-[#f4f9ff] px-4 py-4 text-[#1a304c] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1680px]">
      {/* Quiet Top Bar */}
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#287ef0] via-[#368bf6] to-[#4c9bfa] px-4 py-3 text-white shadow-sm sm:px-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-white/85">
          <span className="h-2 w-2 rounded-full bg-white/90" aria-hidden="true" />
          <span className="font-semibold text-white">{state.name}</span>
          <span className="text-white/40">/</span>
          <span>{stageDef?.name}</span>
          {trackDef && (
            <>
              <span className="text-white/40">/</span>
              <span className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 font-medium text-white">
                {trackDef.name}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => router.push('/')}
          className="cursor-pointer rounded-lg border border-white/30 bg-white/15 px-2.5 py-1 text-xs text-white/95 transition hover:border-white/60 hover:bg-white/25"
        >
          返回开局
        </button>
      </header>

      {/* Compact 5-Dimension Ribbon + Wealth Ledger + 43-Year Color Strip */}
      <div className="mb-3 space-y-2.5">
        <StatBars
          stats={state.stats}
          finance={finance}
          content={content}
          compact
          recentDelta={recentDelta}
        />
        <WealthLedgerCard finance={finance} compact />
        <LifeMap state={state} />
      </div>

      {/* Reopen Banner when a Dilemma/Milestone is Temporarily Minimized */}
      {activeEvent && dilemmaMinimized && !resolvedOutcome && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#8dbdf8] bg-[#e9f3ff] px-4 py-3 text-sm shadow-2xs">
          <div className="min-w-0 text-[#1a304c]">
            <span className="mr-2 inline-flex rounded-full bg-[#2882f2] px-2 py-0.5 text-[11px] font-medium text-white">
              待定分岔 · 时间已暂停
            </span>
            <span className="font-semibold">
              「{formatTemplate(activeEvent.title, state, content)}」
            </span>
            <span className="ml-1.5 text-xs text-stone-600">
              你可以先查看当前财务、历史记录或找看山聊两句，想好了再继续做决定。
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDilemmaMinimized(false)}
            className="shrink-0 cursor-pointer rounded-xl bg-[#2882f2] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b71df]"
          >
            继续做决定 →
          </button>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-12 xl:items-start">
      {/* HERO STAGE: The Living Current Year */}
      <section className="mb-4 rounded-2xl border border-[#dceafa] bg-white p-5 shadow-2xs xl:col-span-8 sm:p-7">
        {/* Stage Header + Time Controls */}
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-3">
              <h1 className="font-mono text-4xl font-semibold tracking-[-0.08em] text-stone-950 tabular-nums sm:text-[42px]">
                {state.age} 岁
              </h1>
              <span className="font-mono text-lg text-stone-500 tabular-nums">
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
                    ? 'border-[#2882f2] bg-[#e8f2ff] text-[#1f76e6]'
                    : 'border-[#d2e3f8] bg-white text-stone-500 hover:border-[#78b3fa]'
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
              className="cursor-pointer rounded-lg border border-[#d2e3f8] bg-[#f5faff] px-2.5 py-1 text-xs font-medium text-[#3b5b82] transition hover:border-[#4e99f7] hover:bg-[#eaf3ff] disabled:opacity-40"
            >
              下一年
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeEvent && dilemmaMinimized) {
                  setDilemmaMinimized(false);
                } else {
                  handleFastForward();
                }
              }}
              disabled={
                (!!activeEvent && !dilemmaMinimized) ||
                !!resolvedOutcome ||
                !!pendingReview ||
                reviewLoading ||
                chatOpen ||
                !!state.ended
              }
              className="cursor-pointer rounded-lg bg-[#2882f2] px-3 py-1 text-xs font-medium text-white transition hover:bg-[#1b71df] disabled:opacity-40"
            >
              {activeEvent && dilemmaMinimized ? '回到待定分岔 →' : '跳至分岔 →'}
            </button>
          </div>
        </div>

        {/* Per-year meditative flowing progress bar */}
        <div className="mb-6">
          <div className="h-1 w-full overflow-hidden rounded-full bg-[#e6f1fe]">
            <div
              className="h-full rounded-full bg-[#2f88f5] transition-[width] duration-75 ease-linear"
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
              <p className="text-lg font-medium leading-8 text-stone-900 sm:text-[21px] sm:leading-9">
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
                    : 'border-stone-200 bg-[#f7faff] text-stone-400 hover:border-amber-300 hover:text-amber-600'
                }`}
              >
                {primarySlice.entry.starred ? '★ 已记住' : '☆ 记住'}
              </button>
            </div>
          ) : (
            <p className="text-lg font-medium leading-8 text-stone-600">
              这一年平静地翻开，日常按部就班地往前走着。
            </p>
          )}

          {/* Extra imprints made during this year (voluntary action or crossroad choice) */}
          {extraImprints.length > 0 && (
            <div className="mt-4 space-y-2.5 border-t border-stone-100 pt-3.5">
              {extraImprints.map(({ entry, index }) => {
                const badges = formatDeltaBadges(entry.delta, entry.cashDeltaWan);
                return (
                  <div
                    key={`${entry.age}-${index}`}
                    className="animate-year-enter rounded-xl border border-stone-200/90 bg-[#f7faff] px-4 py-3"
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

        <KanshanCompanion
          mood={kanshanMood}
          message={kanshanWhisper}
          chatLabel={`和看山聊两句（${remainingChats}）`}
          isFlowing={!isFlowBlocked}
          speed={speed}
          reactionSignal={`${state.decisions.length}-${state.actionHistory?.length ?? 0}`}
          disabled={
            (!!activeEvent && !dilemmaMinimized) ||
            !!resolvedOutcome ||
            !!pendingReview ||
            reviewLoading ||
            !!state.ended
          }
          onChat={() => setChatOpen(true)}
        />
      </section>

      {/* VOLUNTARY YEARLY ACTIONS + DAILY FOCUS PANEL */}
      <section className="mb-4 h-fit rounded-2xl border border-[#dceafa] bg-white p-4 shadow-2xs xl:col-span-4 sm:p-5">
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
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dceafa] bg-[#f7fbff] px-4 py-3 text-xs text-stone-600">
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
              className="cursor-pointer rounded-lg bg-[#2882f2] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1b71df] disabled:opacity-40"
            >
              直接步入 {state.age + 1} 岁 →
            </button>
          </div>
        ) : (
          <div className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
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
                      : 'cursor-pointer border-[#d2e3f8] bg-[#f5faff] hover:border-[#4e99f7] hover:bg-white'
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
                      ? 'border-[#2882f2] bg-[#2882f2] text-white'
                      : 'border-[#d2e3f8] bg-[#f5faff] text-[#405d80] hover:border-[#4e99f7]'
                  }`}
                >
                  {eff.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>
      </div>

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
          minimized={dilemmaMinimized}
          onMinimize={() => setDilemmaMinimized(true)}
          onChoose={handleChoose}
          onConfirmOutcome={handleConfirmOutcome}
          onSourcesFetched={(eventId, sources) => {
            fetchedSourcesRef.current[eventId] = sources;
          }}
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
      </div>
    </main>
  );
}
