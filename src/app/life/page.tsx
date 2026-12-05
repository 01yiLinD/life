'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loadContent } from '@/content';
import {
  advanceYear,
  buildStageReviewPayload,
  createRng,
  deriveSeed,
  getCalendarYear,
  getKanshanMoodForState,
  resolveChoice,
} from '@/engine';
import type {
  Focus,
  LifeEvent,
  LifeState,
  StageId,
  StageReview,
} from '@/engine';
import { fallbackStageReview } from '@/llm/fallback';
import { DilemmaModal } from '@/components/DilemmaModal';
import { KanshanAvatar } from '@/components/KanshanAvatar';
import { LifeMap } from '@/components/LifeMap';
import { StageReviewOverlay } from '@/components/StageReviewOverlay';
import { StatBars } from '@/components/StatBars';
import { loadLifeState, saveLifeState } from '@/lib/storage';

type Speed = 1 | 2 | 4;

const SPEED_MS: Record<Speed, number> = {
  1: 3200,
  2: 1500,
  4: 650,
};

const FOCUS_ORDER: Focus[] = ['grow', 'career', 'family', 'health', 'enjoy'];

const KANSHAN_WHISPERS: Record<string, string> = {
  study: '这几年先别急着定终生，多看几条路。',
  early_career: '刚落脚的时候最容易焦虑，慢慢算账。',
  thirties: '三十岁后的选择题，很少有标准答案。',
  midlife: '这一段肩上的担子重，记得也留一点给自己。',
  late: '风慢下来了，走过的路都在身后。',
};

export default function LifePage() {
  const router = useRouter();
  const content = useMemo(() => loadContent(), []);

  const [state, setState] = useState<LifeState | null>(null);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [activeEvent, setActiveEvent] = useState<LifeEvent | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [pendingReview, setPendingReview] = useState<{
    stage: StageId;
    review: StageReview;
  } | null>(null);

  const prefetchedReviews = useRef<Partial<Record<StageId, Promise<StageReview>>>>({});
  const logEndRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [state?.log.length]);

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
        deriveSeed(current.seed, current.age * 131 + current.decisions.length * 17),
      );
      const result = advanceYear(current, content, rng);
      saveLifeState(result.state);
      setState(result.state);

      if (result.happenings.ended) {
        setTimeout(() => router.push('/memoir'), 900);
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
        return { stopped: true };
      }

      return { stopped: false, nextState: result.state };
    },
    [content, fetchStageReview, router],
  );

  // Auto-advance timer
  useEffect(() => {
    if (!state || state.ended || paused || activeEvent || pendingReview || reviewLoading) {
      return;
    }
    const timer = window.setTimeout(() => {
      stepOneYear(state);
    }, SPEED_MS[speed]);

    return () => window.clearTimeout(timer);
  }, [state, paused, speed, activeEvent, pendingReview, reviewLoading, stepOneYear]);

  const handleFastForward = () => {
    if (!state || state.ended || activeEvent || pendingReview || reviewLoading) return;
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
    setActiveEvent(null);

    if (resolved.state.ended) {
      setTimeout(() => router.push('/memoir'), 900);
    }
  };

  const handleContinueAfterReview = (playerReply?: string) => {
    if (!state || !pendingReview) return;
    const updated: LifeState = {
      ...state,
      reviews: [
        ...state.reviews,
        {
          stage: pendingReview.stage,
          review: pendingReview.review,
          playerReply,
        },
      ],
    };
    saveLifeState(updated);
    setState(updated);
    setPendingReview(null);
  };

  const handleToggleStar = (index: number) => {
    if (!state) return;
    const nextLog = state.log.map((entry, idx) =>
      idx === index ? { ...entry, starred: !entry.starred } : entry,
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
        正在展开人生纪录…
      </main>
    );
  }

  const year = getCalendarYear(state.origin, state.age);
  const stageDef = content.stages.find((s) => s.id === state.stage);
  const trackDef = content.tracks.find((t) => t.id === state.track);
  const kanshanMood = getKanshanMoodForState(state);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-6 sm:px-6">
      {/* Top Bar */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif-editorial text-3xl font-semibold text-stone-900 tabular-nums">
              {state.age} 岁
            </span>
            <span className="text-sm text-stone-500 tabular-nums">
              {year} 年
            </span>
            <span className="rounded-full bg-stone-200/80 px-2.5 py-0.5 text-xs font-medium text-stone-700">
              {stageDef?.name}
            </span>
            {trackDef && (
              <span className="rounded-full border border-stone-300 bg-white px-2.5 py-0.5 text-xs text-stone-600">
                {trackDef.name}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            {state.name} · {stageDef?.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => router.push('/')}
          className="cursor-pointer rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-500 hover:border-stone-400 hover:text-stone-800"
        >
          返回开局
        </button>
      </header>

      {/* 5 Dimensions */}
      <div className="mb-4">
        <StatBars stats={state.stats} content={content} />
      </div>

      {/* Life Map */}
      <div className="mb-4">
        <LifeMap state={state} />
      </div>

      {/* Scrollable Journal */}
      <section className="mb-4 flex-1 overflow-y-auto rounded-2xl border border-stone-200/90 bg-white p-4 sm:p-5" style={{ maxHeight: '42vh', minHeight: '220px' }}>
        <div className="mb-3 flex items-center justify-between text-xs text-stone-400">
          <span>人生纪录（点击星标可让刘看山在复盘时记住这一年）</span>
          <span className="tabular-nums">已做 {state.decisions.length} 次抉择</span>
        </div>
        <div className="space-y-2.5">
          {state.log.map((entry, idx) => (
            <div
              key={`${entry.age}-${idx}`}
              className={`group flex items-start gap-3 rounded-lg px-2.5 py-2 text-sm leading-6 transition ${
                entry.eventId
                  ? 'bg-blue-50/50 text-stone-900'
                  : 'text-stone-700 hover:bg-stone-50'
              }`}
            >
              <span className="mt-0.5 shrink-0 font-mono text-xs text-stone-400 tabular-nums">
                {entry.age}岁
              </span>
              <p className="flex-1">{entry.text}</p>
              <button
                type="button"
                onClick={() => handleToggleStar(idx)}
                title={entry.starred ? '取消星标' : '标记这一年'}
                className={`cursor-pointer shrink-0 text-sm transition ${
                  entry.starred
                    ? 'text-amber-500'
                    : 'text-stone-300 opacity-60 group-hover:opacity-100 hover:text-amber-400'
                }`}
              >
                {entry.starred ? '★' : '☆'}
              </button>
            </div>
          ))}
          <div ref={logEndRef} />
        </div>
      </section>

      {/* Bottom Controls: Focus + Time Controls + Kanshan */}
      <section className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-stone-600">
            今年重心：{content.origins.focusEffects[state.focus].description}
          </span>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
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
                    : 'border-stone-200 bg-[#faf8f4] text-stone-700 hover:border-stone-400'
                }`}
              >
                {eff.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
            >
              {paused ? '继续流动' : '暂停'}
            </button>
            {([1, 2, 4] as Speed[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSpeed(s);
                  setPaused(false);
                }}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums ${
                  speed === s && !paused
                    ? 'border-[#1772f6] bg-blue-50 text-[#1772f6]'
                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-400'
                }`}
              >
                {s}×
              </button>
            ))}
            <button
              type="button"
              onClick={handleFastForward}
              disabled={!!activeEvent || !!pendingReview || reviewLoading || !!state.ended}
              className="cursor-pointer rounded-lg bg-stone-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-stone-800"
            >
              快进到下一抉择 →
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden max-w-[200px] truncate text-xs text-stone-500 sm:inline">
              {KANSHAN_WHISPERS[state.stage]}
            </span>
            <KanshanAvatar mood={kanshanMood} size="sm" />
          </div>
        </div>
      </section>

      {reviewLoading && <p role="status" className="mt-3 text-sm text-stone-500">看山正在整理这一段经历，时间暂时停下。</p>}

      {/* Modals */}
      {activeEvent && (
        <DilemmaModal
          state={state}
          event={activeEvent}
          content={content}
          onChoose={handleChoose}
        />
      )}

      {pendingReview && (
        <StageReviewOverlay
          stageName={
            content.stages.find((s) => s.id === pendingReview.stage)?.name ??
            pendingReview.stage
          }
          review={pendingReview.review}
          onContinue={handleContinueAfterReview}
        />
      )}
    </main>
  );
}
