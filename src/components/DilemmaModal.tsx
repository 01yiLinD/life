'use client';

import { useEffect, useState } from 'react';
import {
  formatTemplate,
  getCalendarYear,
  getWealthTierLabel,
} from '@/engine/conditions';
import { getMajorCategoryDef, getUniversityTierDef } from '@/engine/gaokao';
import { getAvailableChoices } from '@/engine/outcomes';
import type { ResolveChoiceResult } from '@/engine/outcomes';
import { rankSourcesForContext } from '@/engine/sources';
import { formatOriginSummary } from '@/engine/summary';
import type { GameContent, LifeEvent, LifeState, SourceRef, StatKey } from '@/engine/types';

const STAT_LABELS: Record<StatKey, string> = {
  health: '健康',
  wealth: '财力',
  ability: '能力',
  mood: '心态',
  bonds: '人脉羁绊',
};
import { CitedText } from './CitedText';
import { KanshanAvatar } from './KanshanAvatar';
import { SourceCard } from './SourceCard';
import { formatDeltaBadges } from './StatBars';

interface DilemmaModalProps {
  state: LifeState;
  event: LifeEvent;
  content: GameContent;
  resolvedOutcome: ResolveChoiceResult | null;
  minimized?: boolean;
  onMinimize?: () => void;
  onChoose: (choiceId: string) => void;
  onConfirmOutcome: () => void;
  onSourcesFetched?: (eventId: string, sources: SourceRef[]) => void;
}

interface AskState {
  loading: boolean;
  text?: string;
  sources?: SourceRef[];
  tier?: string;
  usedLlm?: boolean;
  error?: string;
}

function cleanQuestionTitle(raw: string): string {
  return raw.replace(/\s*-\s*知乎\s*$/, '').trim();
}

function makeShortPreview(excerpt: string, maxLen = 88): string {
  const oneLine = excerpt.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= maxLen) return oneLine;
  const sub = oneLine.slice(0, maxLen);
  const lastPunct = Math.max(
    sub.lastIndexOf('。'),
    sub.lastIndexOf('；'),
    sub.lastIndexOf('，'),
  );
  return `${lastPunct > 45 ? sub.slice(0, lastPunct) : sub}…`;
}

export function DilemmaModal({
  state,
  event,
  content,
  resolvedOutcome,
  minimized = false,
  onMinimize,
  onChoose,
  onConfirmOutcome,
  onSourcesFetched,
}: DilemmaModalProps) {
  const [showOffline, setShowOffline] = useState(false);
  const [ask, setAsk] = useState<AskState | null>(null);

  useEffect(() => {
    if (minimized) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (resolvedOutcome) {
        onConfirmOutcome();
      } else {
        onMinimize?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [minimized, resolvedOutcome, onConfirmOutcome, onMinimize]);

  if (minimized) {
    return null;
  }

  const year = getCalendarYear(state.origin, state.age);
  const title = formatTemplate(event.title, state, content);
  const body = formatTemplate(event.body, state, content);
  const choices = getAvailableChoices(state, event);
  const topic = content.topics.find((t) => t.id === event.topicId);
  const exclusiveTrack =
    event.when.tracks?.length === 1
      ? content.tracks.find((t) => t.id === event.when.tracks?.[0])
      : undefined;
  const trackName =
    content.tracks.find((t) => t.id === state.track)?.name ?? state.track;
  const hometownLabel =
    content.origins.hometowns.find((h) => h.id === state.origin.hometown)
      ?.label ?? state.origin.hometown;
  const majorLabel = getMajorCategoryDef(state.origin.majorCategory)?.label;
  const universityLabel = getUniversityTierDef(state.origin.universityTier)?.shortLabel;
  const visibleChoiceLabels = choices.map((c) =>
    formatTemplate(c.choice.label, state, content),
  );
  const offlineSources = rankSourcesForContext(topic?.sources ?? [], {
    eventTitle: title,
    trackName,
    majorLabel,
    universityLabel,
    hometownLabel,
    choices: visibleChoiceLabels,
    seed: state.seed + state.age,
  });
  const leadSource = offlineSources[0];

  const handleAskKanshan = async () => {
    if (ask?.loading) return;
    setAsk({ loading: true });

    const choiceLabels = choices
      .filter((c) => !c.locked)
      .map((c) => formatTemplate(c.choice.label, state, content));

    const statSummary = [
      `健康 ${state.stats.health}`,
      `物质 ${getWealthTierLabel(state.stats.wealth, content)}`,
      `能力 ${state.stats.ability}`,
      `心态 ${state.stats.mood}`,
      `羁绊 ${state.stats.bonds}`,
    ].join('，');

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicId: event.topicId,
          hometownLabel,
          originSummary: formatOriginSummary(state, content),
          age: state.age,
          eventTitle: title,
          trackName,
          majorLabel,
          universityLabel,
          choices: choiceLabels,
          statSummary,
        }),
      });
      if (!res.ok) throw new Error('Ask failed');
      const data = (await res.json()) as {
        text: string;
        sources: SourceRef[];
        tier: string;
        usedLlm?: boolean;
      };
      if (data.sources.length > 0 && data.tier.startsWith('realtime_')) {
        onSourcesFetched?.(event.id, data.sources);
      }
      setAsk({
        loading: false,
        text: data.text,
        sources: data.sources,
        tier: data.tier,
        usedLlm: data.usedLlm,
      });
    } catch {
      setAsk({
        loading: false,
        text: '网络有点慢，可以先看看下方的过来人摘录，或者凭此刻的直觉迈出这一步。',
        sources: offlineSources,
        tier: 'offline',
      });
    }
  };

  // Phase 2: Outcome Reveal ("落子回响")
  if (resolvedOutcome) {
    const badges = formatDeltaBadges(
      resolvedOutcome.delta,
      resolvedOutcome.cashDeltaWan,
      resolvedOutcome.debtDeltaWan,
    );
    const valenceMeta =
      resolvedOutcome.outcomeValence === 'failure'
        ? {
            label: '决策受挫',
            pillClass: 'bg-rose-600 text-white',
            cardClass: 'border-rose-200 bg-[#fffafa]',
          }
        : resolvedOutcome.outcomeValence === 'mixed'
          ? {
              label: '喜忧参半',
              pillClass: 'bg-amber-600 text-white',
              cardClass: 'border-amber-200 bg-[#fffdf8]',
            }
          : {
              label: '达成预期',
              pillClass: 'bg-[#2882f2] text-white',
              cardClass: 'border-[#d6e8fd] bg-[#fafdff]',
            };

    return (
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onConfirmOutcome();
        }}
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#4f729c]/32 p-4 backdrop-blur-sm"
      >
        <div
          className={`animate-year-enter max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[26px] border p-6 shadow-2xl sm:p-8 ${valenceMeta.cardClass}`}
        >
          <div className="mb-3 flex items-center justify-between gap-2 text-xs text-stone-500">
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium tabular-nums ${valenceMeta.pillClass}`}
            >
              {state.age} 岁 · {valenceMeta.label}
            </span>
            <div className="flex items-center gap-2">
              <span>{title}</span>
              <button
                type="button"
                onClick={onConfirmOutcome}
                aria-label="关闭结果窗口"
                className="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-xs text-stone-500 transition hover:border-stone-400 hover:text-stone-800"
              >
                ×
              </button>
            </div>
          </div>

          <div className="mb-2 text-xs font-medium text-stone-500">
            你的选择：{resolvedOutcome.choiceLabel}
          </div>

          <p className="font-serif-editorial mb-5 text-lg leading-8 text-stone-900 sm:text-xl">
            {resolvedOutcome.outcomeLog}
          </p>

          {(badges.length > 0 || resolvedOutcome.newTrackName) && (
            <div className="mb-5 flex flex-wrap items-center gap-2">
              {resolvedOutcome.newTrackName && (
                <span className="rounded-full border border-stone-800 bg-stone-900 px-3 py-1 text-xs font-medium text-white">
                  轨道转向 → {resolvedOutcome.newTrackName}
                </span>
              )}
              {badges.map((b) => (
                <span
                  key={b.key}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    b.positive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {b.text}
                </span>
              ))}
            </div>
          )}

          {/* Kanshan instant echo */}
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-stone-200/90 bg-white p-4">
            <KanshanAvatar mood={resolvedOutcome.kanshanMood} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="mb-0.5 text-[11px] font-medium text-stone-400">
                刘看山在旁边记了一笔
              </div>
              <p className="text-sm leading-6 text-stone-700">
                「{resolvedOutcome.kanshanComment}」
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              autoFocus
              onClick={onConfirmOutcome}
              className="cursor-pointer rounded-xl bg-[#2882f2] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#1b71df]"
            >
              收下这一步，继续往前走 →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase 1: Dilemma / Milestone Choice
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onMinimize?.();
      }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#4f729c]/32 p-4 backdrop-blur-sm"
    >
      <div className="animate-year-enter max-h-[92vh] w-full max-w-7xl overflow-y-auto rounded-[28px] border border-[#d6e8fd] bg-[#fafdff] p-6 shadow-2xl sm:p-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#e6f2ff] px-2.5 py-1 font-medium text-[#1f76e6] tabular-nums">
              {state.age} 岁 · {year} 年 · {event.kind === 'milestone' ? '人生节点' : '分岔路口'}
            </span>
            {exclusiveTrack && (
              <span className="rounded-full border border-[#bdd8fa] bg-white px-2.5 py-1 font-medium text-[#1e334d]">
                {exclusiveTrack.name} · 职业脉络
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {topic && (
              <span className="text-[#1f76e6]">议题：{topic.name}</span>
            )}
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                className="cursor-pointer rounded-lg border border-[#c8defa] bg-white px-2.5 py-1 text-xs font-medium text-[#3b5b82] transition hover:border-[#2882f2] hover:bg-[#edf5ff] hover:text-[#1f76e6]"
              >
                暂先收起 ×
              </button>
            )}
          </div>
        </div>

        <h2 className="mb-2.5 text-3xl font-semibold tracking-tight text-[#1e334d]">
          {title}
        </h2>
        <p className="mb-6 max-w-4xl leading-7 text-stone-700">{body}</p>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
          {/* Choices */}
          <div className="space-y-2.5">
            <div className="mb-3 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#6d82a2]">
              CHOOSE YOUR NEXT MOVE
            </div>
            {choices.map(({ choice, locked, requiresHint, odds }) => (
              <button
                key={choice.id}
                type="button"
                disabled={locked}
                onClick={() => onChoose(choice.id)}
                className={`w-full rounded-2xl border px-4 py-4 text-left transition ${
                  locked
                    ? 'cursor-not-allowed border-stone-200 bg-stone-100/80 text-stone-400'
                    : 'cursor-pointer border-[#d2e3f8] bg-white text-stone-900 hover:border-[#2882f2] hover:bg-[#f0f7ff]'
                }`}
              >
                <div className="font-medium">
                  {formatTemplate(choice.label, state, content)}
                </div>
                {!locked && odds && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums">
                    <span
                      className={
                        odds.successPct >= 65
                          ? 'font-medium text-emerald-700'
                          : odds.successPct >= 45
                            ? 'font-medium text-amber-700'
                            : 'font-medium text-rose-600'
                      }
                    >
                      顺利把握约 {odds.successPct}%
                    </span>
                    {odds.keyStats.length > 0 && (
                      <span className="text-stone-400">
                        · 主要看{odds.keyStats.map((k) => STAT_LABELS[k]).join('/')}
                      </span>
                    )}
                    {odds.dragFactors.length > 0 && (
                      <span className="text-rose-500/90">
                        · 受{odds.dragFactors.slice(0, 2).join('、')}拖累
                      </span>
                    )}
                  </div>
                )}
                {locked && requiresHint && (
                  <div className="mt-1 text-xs text-stone-500">
                    暂不可选：{requiresHint}
                  </div>
                )}
              </button>
            ))}
            <p className="pt-1 text-[11px] text-stone-400">
              选择只改变可能性，不保证结果
            </p>
          </div>

        {/* Zhihu Human Voice Preview + Ask Kanshan */}
        <aside className="rounded-2xl border border-[#cce0fb] bg-[#edf5ff] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#1f76e6]">
              REAL VOICES / 知乎过来人
            </div>
            <span className="text-[10px] text-stone-400">{offlineSources.length} 条精选</span>
          </div>
          {leadSource && !showOffline && !ask && (
            <div className="mb-3 rounded-xl border border-[#d2e3f8] bg-white/95 px-3.5 py-2.5 text-xs leading-relaxed text-stone-600">
              <div className="mb-1 flex items-center justify-between text-[11px] text-stone-400">
                <span className="font-medium text-[#1f76e6]">
                  知乎过来人 · @{leadSource.authorName}
                </span>
                <span className="tabular-nums">{leadSource.voteUpCount} 赞同</span>
              </div>
              <p className="text-stone-700">
                「{makeShortPreview(leadSource.excerpt)}」
              </p>
              <div className="mt-1 truncate text-[11px] text-stone-400">
                出自问题：{cleanQuestionTitle(leadSource.questionTitle)}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOffline((prev) => !prev)}
              className="cursor-pointer rounded-lg border border-[#bdd8fa] bg-white px-3 py-1.5 text-xs font-medium text-[#1f76e6] transition hover:bg-[#e8f2ff]"
            >
              {showOffline
                ? '收起过来人原话'
                : offlineSources.length > 1
                  ? `展开全部 ${offlineSources.length} 条过来人`
                  : '查看完整过来人卡片'}
            </button>

            <button
              type="button"
              onClick={handleAskKanshan}
              disabled={ask?.loading}
              className="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-500 hover:bg-stone-50 disabled:opacity-60"
            >
              {ask?.loading ? '看山正在翻找知乎…' : '问问看山（检索+归纳）'}
            </button>

          </div>

          {showOffline && (
            <div className="mt-3 space-y-2.5">
              {offlineSources.length > 0 ? (
                offlineSources.map((src, idx) => (
                  <SourceCard key={src.id} source={src} index={idx + 1} />
                ))
              ) : (
                <div className="rounded-lg border border-dashed border-stone-300 bg-white/70 p-3 text-xs leading-relaxed text-stone-500">
                  「{topic?.name ?? '该议题'}」的离线精选知乎回答待整理。你也可以点击「问问看山」尝试实时检索或听听看山的提醒。
                </div>
              )}
            </div>
          )}

          {ask && !ask.loading && (
            <div className="mt-3 rounded-xl border border-stone-200 bg-white p-3.5">
              <div className="flex items-start gap-3">
                <KanshanAvatar mood="thinking" size="sm" />
                <div className="min-w-0 flex-1 text-sm leading-relaxed text-stone-700">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-500">
                    <span>刘看山</span>
                    {ask.tier?.startsWith('realtime_') && (
                      <span className="rounded bg-[#edf6ff] px-1.5 py-0.5 text-[10px] text-[#2882ec]">
                        知乎实时检索
                      </span>
                    )}
                    {ask.tier === 'offline' && (
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500">
                        精选回答库
                      </span>
                    )}
                    {ask.usedLlm && (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">
                        AI 归纳
                      </span>
                    )}
                    {ask.tier === 'empty' && (
                      <span>· 知乎暂未翻到完全匹配的经历</span>
                    )}
                  </div>
                  <p>
                    <CitedText text={ask.text ?? ''} />
                  </p>
                </div>
              </div>
              {ask.sources && ask.sources.length > 0 && (
                <div className="mt-3 space-y-2">
                  {ask.sources.map((src, idx) => (
                    <div key={src.id} id={`zhihu-source-${idx + 1}`}>
                      <SourceCard source={src} index={idx + 1} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
        </div>
      </div>
    </div>
  );
}
