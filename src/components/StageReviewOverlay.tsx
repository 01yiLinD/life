'use client';

import { useState } from 'react';
import type { StageReview } from '@/engine/types';
import { KanshanAvatar } from './KanshanAvatar';

interface StageReviewOverlayProps {
  stageName: string;
  review: StageReview;
  onContinue: (playerReply?: string) => void;
}

export function StageReviewOverlay({
  stageName,
  review,
  onContinue,
}: StageReviewOverlayProps) {
  const [reply, setReply] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reply.trim().slice(0, 60);
    onContinue(cleaned || undefined);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-[#faf8f4] p-7 shadow-2xl">
        <div className="mb-5 flex items-center gap-3.5">
          <KanshanAvatar mood={review.mood} size="md" />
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

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block text-sm font-medium text-stone-800">
            看山留给你的问题：{review.question}
          </label>
          <div className="relative">
            <input
              type="text"
              value={reply}
              onChange={(e) => setReply(e.target.value.slice(0, 60))}
              placeholder="回一句话（可选，最多 60 字，看山会在后面记住它）"
              maxLength={60}
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-800 focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3 top-2.5 text-xs text-stone-400 tabular-nums">
              {reply.length}/60
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => onContinue(undefined)}
              className="cursor-pointer rounded-xl px-4 py-2 text-sm text-stone-500 hover:bg-stone-200/60 hover:text-stone-800"
            >
              跳过，继续往前走
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-stone-900 px-5 py-2 text-sm font-medium text-white transition hover:bg-stone-800"
            >
              记下来，进入下一阶段
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
