'use client';

import { useState } from 'react';
import {
  formatTemplate,
  getCalendarYear,
  getWealthTierLabel,
} from '@/engine/conditions';
import { getAvailableChoices } from '@/engine/outcomes';
import type { ResolveChoiceResult } from '@/engine/outcomes';
import { formatOriginSummary } from '@/engine/summary';
import type { GameContent, LifeEvent, LifeState, SourceRef } from '@/engine/types';
import { CitedText } from './CitedText';
import { KanshanAvatar } from './KanshanAvatar';
import { SourceCard } from './SourceCard';
import { formatDeltaBadges } from './StatBars';

interface DilemmaModalProps {
  state: LifeState;
  event: LifeEvent;
  content: GameContent;
  resolvedOutcome: ResolveChoiceResult | null;
  onChoose: (choiceId: string) => void;
  onConfirmOutcome: () => void;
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
  onChoose,
  onConfirmOutcome,
}: DilemmaModalProps) {
  const [showOffline, setShowOffline] = useState(false);
  const [ask, setAsk] = useState<AskState | null>(null);

  const year = getCalendarYear(state.origin, state.age);
  const title = formatTemplate(event.title, state, content);
  const body = formatTemplate(event.body, state, content);
  const choices = getAvailableChoices(state, event);
  const topic = content.topics.find((t) => t.id === event.topicId);
  const offlineSources = topic?.sources ?? [];
  const leadSource = offlineSources[0];

  const handleAskKanshan = async () => {
    if (ask?.loading) return;
    setAsk({ loading: true });

    const hometownLabel =
      content.origins.hometowns.find((h) => h.id === state.origin.hometown)
        ?.label ?? state.origin.hometown;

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
    const badges = formatDeltaBadges(resolvedOutcome.delta);

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-[3px]">
        <div className="animate-year-enter max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-[#faf8f4] p-6 shadow-2xl sm:p-7">
          <div className="mb-3 flex items-center justify-between text-xs text-stone-500">
            <span className="rounded-full bg-stone-900 px-2.5 py-0.5 font-medium text-white tabular-nums">
              {state.age} 岁 · 落子回响
            </span>
            <span>{title}</span>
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
              className="cursor-pointer rounded-xl bg-stone-900 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-stone-800"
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[2px]">
      <div className="animate-year-enter max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-[#faf8f4] p-6 shadow-xl sm:p-7">
        <div className="mb-3 flex items-center justify-between text-xs text-stone-500">
          <span className="rounded-full bg-stone-200/70 px-2.5 py-0.5 font-medium text-stone-700 tabular-nums">
            {state.age} 岁 · {year} 年 · {event.kind === 'milestone' ? '人生节点' : '分岔路口'}
          </span>
          {topic && (
            <span className="text-[#1772f6]">议题：{topic.name}</span>
          )}
        </div>

        <h2 className="font-serif-editorial mb-2.5 text-2xl font-semibold text-stone-900">
          {title}
        </h2>
        {event.echoHint && (
          <div className="mb-3 inline-flex items-center rounded-lg border border-amber-300/80 bg-amber-50/90 px-3 py-1 text-xs font-medium text-amber-900">
            {event.echoHint}
          </div>
        )}
        <p className="mb-6 leading-7 text-stone-700">{body}</p>

        {/* Choices */}
        <div className="space-y-2.5">
          {choices.map(({ choice, locked, requiresHint }) => (
            <button
              key={choice.id}
              type="button"
              disabled={locked}
              onClick={() => onChoose(choice.id)}
              className={`w-full rounded-xl border px-4 py-3.5 text-left transition ${
                locked
                  ? 'cursor-not-allowed border-stone-200 bg-stone-100/80 text-stone-400'
                  : choice.echoHint
                    ? 'cursor-pointer border-amber-400 bg-amber-50/40 text-stone-900 hover:border-stone-900 hover:bg-amber-50/70'
                    : 'cursor-pointer border-stone-300 bg-white text-stone-900 hover:border-stone-900 hover:bg-stone-50'
              }`}
            >
              {choice.echoHint && (
                <div className="mb-1 text-[11px] font-semibold text-amber-800">
                  {choice.echoHint}
                </div>
              )}
              <div className="font-medium">
                {formatTemplate(choice.label, state, content)}
              </div>
              {locked && requiresHint && (
                <div className="mt-1 text-xs text-stone-500">
                  暂不可选：{requiresHint}
                </div>
              )}
            </button>
          ))}
        </div>

        {/* Zhihu Human Voice Preview + Ask Kanshan */}
        <div className="mt-6 border-t border-stone-200/90 pt-4">
          {leadSource && !showOffline && !ask && (
            <div className="mb-3 rounded-xl border border-blue-100/90 bg-white/85 px-3.5 py-2.5 text-xs leading-relaxed text-stone-600">
              <div className="mb-1 flex items-center justify-between text-[11px] text-stone-400">
                <span className="font-medium text-[#1772f6]">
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
              className="cursor-pointer rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1772f6] transition hover:bg-blue-50"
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

            <span className="ml-auto text-[11px] text-stone-400">
              选择只改变可能性，不保证结果
            </span>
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
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-[#1772f6]">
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
        </div>
      </div>
    </div>
  );
}
