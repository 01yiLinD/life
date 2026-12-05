'use client';

import { useState } from 'react';
import { formatTemplate, getCalendarYear } from '@/engine/conditions';
import { getAvailableChoices } from '@/engine/outcomes';
import { formatOriginSummary } from '@/engine/summary';
import type { GameContent, LifeEvent, LifeState, SourceRef } from '@/engine/types';
import { KanshanAvatar } from './KanshanAvatar';
import { SourceCard } from './SourceCard';

interface DilemmaModalProps {
  state: LifeState;
  event: LifeEvent;
  content: GameContent;
  onChoose: (choiceId: string) => void;
}

interface AskState {
  loading: boolean;
  text?: string;
  sources?: SourceRef[];
  tier?: string;
  error?: string;
}

export function DilemmaModal({
  state,
  event,
  content,
  onChoose,
}: DilemmaModalProps) {
  const [showOffline, setShowOffline] = useState(false);
  const [ask, setAsk] = useState<AskState | null>(null);

  const year = getCalendarYear(state.origin, state.age);
  const title = formatTemplate(event.title, state, content);
  const body = formatTemplate(event.body, state, content);
  const choices = getAvailableChoices(state, event);
  const topic = content.topics.find((t) => t.id === event.topicId);
  const offlineSources = topic?.sources ?? [];

  const handleAskKanshan = async () => {
    if (ask?.loading) return;
    setAsk({ loading: true });

    const hometownLabel =
      content.origins.hometowns.find((h) => h.id === state.origin.hometown)
        ?.label ?? state.origin.hometown;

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
        }),
      });
      if (!res.ok) throw new Error('Ask failed');
      const data = (await res.json()) as {
        text: string;
        sources: SourceRef[];
        tier: string;
      };
      setAsk({
        loading: false,
        text: data.text,
        sources: data.sources,
        tier: data.tier,
      });
    } catch {
      setAsk({
        loading: false,
        text: '网络有点慢，可以先看看下方的选择，或者凭此刻的直觉迈出这一步。',
        sources: offlineSources,
        tier: 'offline',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[2px]">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-[#faf8f4] p-6 shadow-xl">
        <div className="mb-3 flex items-center justify-between text-xs text-stone-500">
          <span className="rounded-full bg-stone-200/70 px-2.5 py-0.5 font-medium text-stone-700 tabular-nums">
            {state.age} 岁 · {year} 年
          </span>
          {topic && (
            <span className="text-[#1772f6]">议题：{topic.name}</span>
          )}
        </div>

        <h2 className="font-serif-editorial mb-3 text-2xl font-semibold text-stone-900">
          {title}
        </h2>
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
                  : 'cursor-pointer border-stone-300 bg-white text-stone-900 hover:border-stone-900 hover:bg-stone-50'
              }`}
            >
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

        {/* Zhihu reference & Ask Kanshan (lightweight collapsible, non-intrusive) */}
        <div className="mt-6 border-t border-stone-200/90 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOffline((prev) => !prev)}
              className="cursor-pointer rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1772f6] transition hover:bg-blue-50"
            >
              {showOffline ? '收起过来人' : '翻翻过来人'}
              {offlineSources.length > 0 && `（${offlineSources.length} 条精选）`}
            </button>

            <button
              type="button"
              onClick={handleAskKanshan}
              disabled={ask?.loading}
              className="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-500 hover:bg-stone-50 disabled:opacity-60"
            >
              {ask?.loading ? '看山正在翻找…' : '问问看山'}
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
                  「{topic?.name ?? '该议题'}」的离线精选知乎回答待接入真实检索整理（不虚构任何答主原话）。你也可以点击「问问看山」尝试实时检索或听听看山的提醒，终局时间尺会自动汇集已接入的高赞回答。
                </div>
              )}
            </div>
          )}

          {ask && !ask.loading && (
            <div className="mt-3 rounded-xl border border-stone-200 bg-white p-3.5">
              <div className="flex items-start gap-3">
                <KanshanAvatar mood="thinking" size="sm" />
                <div className="min-w-0 flex-1 text-sm leading-relaxed text-stone-700">
                  <div className="mb-1 text-xs font-medium text-stone-500">
                    刘看山
                    {ask.tier === 'empty' && ' · 知乎暂未翻到完全匹配的经历'}
                  </div>
                  <p>{ask.text}</p>
                </div>
              </div>
              {ask.sources && ask.sources.length > 0 && (
                <div className="mt-3 space-y-2">
                  {ask.sources.map((src, idx) => (
                    <SourceCard key={src.id} source={src} index={idx + 1} />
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
