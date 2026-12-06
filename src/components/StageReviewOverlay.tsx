'use client';

import { useState } from 'react';
import { formatOriginSummary, getWealthTierLabel } from '@/engine';
import type { GameContent, KanshanMood, LifeState, StageReview } from '@/engine/types';
import { KanshanAvatar } from './KanshanAvatar';

interface StageReviewOverlayProps {
  state: LifeState;
  content: GameContent;
  stageName: string;
  review: StageReview;
  onContinue: (playerReply?: string, kanshanReply?: string) => void;
}

export function StageReviewOverlay({
  state,
  content,
  stageName,
  review,
  onContinue,
}: StageReviewOverlayProps) {
  const [reply, setReply] = useState('');
  const [sendingAck, setSendingAck] = useState(false);
  const [ackState, setAckState] = useState<{
    userText: string;
    kanshanReply: string;
    mood: KanshanMood;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reply.trim().slice(0, 60);
    if (!cleaned) {
      onContinue(undefined, undefined);
      return;
    }

    setSendingAck(true);
    const trackDef = content.tracks.find((t) => t.id === state.track);
    const statSummary = [
      `健康 ${state.stats.health}`,
      `物质 ${getWealthTierLabel(state.stats.wealth, content)}`,
      `能力 ${state.stats.ability}`,
      `心态 ${state.stats.mood}`,
      `羁绊 ${state.stats.bonds}`,
    ].join('，');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          age: state.age,
          stageName,
          trackName: trackDef?.name ?? state.track,
          originSummary: formatOriginSummary(state, content),
          statSummary,
          recentLogs: state.log.slice(-3).map((l) => `${l.age}岁：${l.text}`),
          userMessage: cleaned,
          mode: 'review_reply',
          reviewQuestion: review.question,
        }),
      });
      if (!res.ok) throw new Error('Ack failed');
      const data = (await res.json()) as {
        reply: string;
        mood: KanshanMood;
      };
      setAckState({
        userText: cleaned,
        kanshanReply: data.reply,
        mood: data.mood,
      });
    } catch {
      setAckState({
        userText: cleaned,
        kanshanReply: `「${cleaned}」——这句话我替你记在页边了。等过上十来年再回头翻，看看那时候的你会不会改口。`,
        mood: 'warm',
      });
    } finally {
      setSendingAck(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4f729c]/32 p-4 backdrop-blur-xs">
      <div className="animate-year-enter max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d6e8fd] bg-[#f8fbff] p-6 shadow-2xl sm:p-7">
        <div className="mb-5 flex items-center gap-3.5">
          <KanshanAvatar
            mood={ackState?.mood ?? review.mood}
            size="md"
            thinkingPulse={sendingAck}
          />
          <div>
            <div className="text-xs tracking-wider text-stone-500">
              暂停片刻 · 「{stageName}」结束
            </div>
            <h2 className="font-serif-editorial text-2xl font-semibold text-stone-900">
              {review.title}
            </h2>
          </div>
        </div>

        <p className="mb-4 leading-7 text-stone-800">{review.review}</p>

        <div className="mb-5 rounded-xl border border-stone-200/80 bg-white px-4 py-3 text-sm text-stone-600">
          「{review.aside}」
        </div>

        {!ackState ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <label className="block text-sm font-medium text-stone-800">
              看山留给你的问题：{review.question}
            </label>
            <div className="relative">
              <input
                type="text"
                value={reply}
                disabled={sendingAck}
                onChange={(e) => setReply(e.target.value.slice(0, 60))}
                placeholder="回一句话（可选，最多 60 字，看山当场接住并在后面记住它）"
                maxLength={60}
                className="w-full rounded-xl border border-[#c5ddf9] bg-white px-3.5 py-2.5 pr-14 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#2882f2] focus:outline-none disabled:opacity-60"
              />
              <span className="pointer-events-none absolute right-3 top-2.5 text-xs text-stone-400 tabular-nums">
                {reply.length}/60
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={sendingAck}
                onClick={() => onContinue(undefined, undefined)}
                className="cursor-pointer rounded-xl px-4 py-2 text-sm text-stone-500 hover:bg-stone-200/60 hover:text-stone-800 disabled:opacity-50"
              >
                跳过，继续往前走
              </button>
              <button
                type="submit"
                disabled={sendingAck}
                className="cursor-pointer rounded-xl bg-[#2882f2] px-5 py-2 text-sm font-medium text-white transition hover:bg-[#1b71df] disabled:opacity-60"
              >
                {sendingAck
                  ? '看山正在听…'
                  : reply.trim()
                    ? '告诉看山'
                    : '进入下一阶段'}
              </button>
            </div>
          </form>
        ) : (
          <div className="animate-year-enter space-y-4 border-t border-stone-200/80 pt-4">
            <div className="text-xs text-stone-500">
              看山问：{review.question}
            </div>
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-xl bg-[#2882f2] px-3.5 py-2 text-sm text-white">
                {ackState.userText}
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-stone-200 bg-white p-3.5">
              <KanshanAvatar mood={ackState.mood} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="mb-0.5 text-[11px] font-medium text-stone-400">
                  刘看山的当场回音（已收入人生手记）
                </div>
                <p className="text-sm leading-6 text-stone-800">
                  {ackState.kanshanReply}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                autoFocus
                onClick={() =>
                  onContinue(ackState.userText, ackState.kanshanReply)
                }
                className="cursor-pointer rounded-xl bg-[#2882f2] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1b71df]"
              >
                带着这句话，进入下一阶段 →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
