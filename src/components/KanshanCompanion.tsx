'use client';

import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { KanshanMood } from '@/engine/types';
import { KanshanFigure } from './KanshanFigure';
import type { KanshanActivity } from './KanshanFigure';

interface KanshanCompanionProps {
  mood: KanshanMood;
  message: string;
  chatLabel?: string;
  disabled?: boolean;
  isFlowing?: boolean;
  speed?: number;
  reactionSignal?: string | number;
  onChat: () => void;
}

const MOOD_STYLE: Record<KanshanMood, { glow: string; badge: string; label: string }> = {
  calm: {
    glow: 'bg-sky-200/80',
    badge: 'bg-[#e3f0ff] text-[#1f76e6] border-[#c4ddfb]',
    label: '安静陪伴',
  },
  thinking: {
    glow: 'bg-blue-200/70',
    badge: 'bg-[#ebf2ff] text-[#3b6fd8] border-[#d3e2ff]',
    label: '认真倾听',
  },
  warm: {
    glow: 'bg-amber-200/70',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
    label: '温柔回应',
  },
  wry: {
    glow: 'bg-slate-200/80',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    label: '忍不住吐槽',
  },
  concerned: {
    glow: 'bg-rose-200/70',
    badge: 'bg-rose-50 text-rose-700 border-rose-200/80',
    label: '有点担心',
  },
};

const POKE_LINES = [
  '嘿，我在呢',
  '慢慢走，不着急',
  '摸摸头 ✨',
  '这一程有我陪着',
  '想聊两句随时叫我',
];

export function KanshanCompanion({
  mood,
  message,
  chatLabel = '和看山聊两句',
  disabled = false,
  isFlowing = false,
  speed = 1,
  reactionSignal,
  onChat,
}: KanshanCompanionProps) {
  const moodStyle = MOOD_STYLE[mood];
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [hopping, setHopping] = useState(false);
  const [pokeBubble, setPokeBubble] = useState<{ id: number; text: string } | null>(
    null,
  );
  const pokeCountRef = useRef(0);
  const hopTimerRef = useRef<number | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const prevReactionRef = useRef(reactionSignal);

  const triggerHop = (showBubble: boolean) => {
    setHopping(false);
    // Restart CSS keyframe cleanly on rapid clicks
    window.requestAnimationFrame(() => {
      setHopping(true);
    });
    if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
    hopTimerRef.current = window.setTimeout(() => {
      setHopping(false);
    }, 900);

    if (showBubble) {
      const idx = pokeCountRef.current % POKE_LINES.length;
      pokeCountRef.current += 1;
      setPokeBubble({ id: Date.now(), text: POKE_LINES[idx] });
      if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = window.setTimeout(() => {
        setPokeBubble(null);
      }, 1950);
    }
  };

  // Trigger a cheerful little hop when the player completes a choice or yearly action
  useEffect(() => {
    if (
      reactionSignal !== undefined &&
      prevReactionRef.current !== undefined &&
      reactionSignal !== prevReactionRef.current
    ) {
      triggerHop(false);
    }
    prevReactionRef.current = reactionSignal;
  }, [reactionSignal]);

  useEffect(() => {
    return () => {
      if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
      if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
    };
  }, []);

  const handleMouseMove = (e: ReactMouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setGaze({ x: nx, y: ny });
  };

  const handleMouseLeave = () => {
    setGaze({ x: 0, y: 0 });
  };

  const activity: KanshanActivity = hopping
    ? 'celebrating'
    : isFlowing
      ? 'walking'
      : mood === 'thinking'
        ? 'thinking'
        : 'idle';

  return (
    <section
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="mt-6 flex flex-col gap-3 rounded-2xl border border-[#c8defa] bg-gradient-to-r from-[#e8f3ff] via-[#f7fbff] to-[#ebf4ff] p-3.5 sm:flex-row sm:items-center sm:gap-5 sm:p-4"
    >
      <div className="relative mx-auto flex h-32 w-32 shrink-0 items-center justify-center sm:mx-0 sm:h-36 sm:w-36">
        {/* Soft mood aura */}
        <span
          className={`pointer-events-none absolute h-[76%] w-[76%] rounded-full blur-2xl transition-colors duration-700 ${moodStyle.glow}`}
          aria-hidden="true"
        />

        {/* Subtle moving road line beneath feet while years flow */}
        {isFlowing && !hopping && (
          <span
            aria-hidden="true"
            style={{
              ['--walk-dur' as string]:
                speed >= 4 ? '0.46s' : speed >= 2 ? '0.68s' : speed <= 0.5 ? '1.35s' : '0.95s',
            }}
            className="kanshan-track-moving pointer-events-none absolute bottom-3 left-5 right-5 h-0.5 rounded-full opacity-75"
          />
        )}

        {/* Transient reaction bubble when poked */}
        {pokeBubble && (
          <div
            key={pokeBubble.id}
            className="kanshan-bubble-pop pointer-events-none absolute -top-3 left-1/2 z-30 whitespace-nowrap rounded-full border border-[#c3ddfb] bg-white/95 px-2.5 py-0.5 text-[11px] font-medium text-[#1f76e6] shadow-sm"
          >
            {pokeBubble.text}
          </div>
        )}

        {/* Interactive animated Liu Kanshan */}
        <button
          type="button"
          onClick={() => triggerHop(true)}
          title="点一点刘看山打个招呼"
          aria-label={`刘看山（${moodStyle.label}），点击互动`}
          className="group relative z-10 flex h-full w-full cursor-pointer items-center justify-center rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2882f2]"
        >
          <KanshanFigure
            mood={mood}
            activity={activity}
            walkSpeed={speed}
            gaze={gaze}
            hopping={hopping}
            variant="full"
            className="h-[92%] w-[92%] transition-transform duration-300 group-hover:scale-[1.03]"
            label={`刘看山（${moodStyle.label}）`}
          />
        </button>
      </div>

      <div className="min-w-0 flex-1 text-center sm:text-left">
        <div className="mb-1.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <span className="text-sm font-semibold tracking-tight text-[#1e3c62]">
            刘看山在身边
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-500 ${moodStyle.badge}`}
          >
            {isFlowing && !hopping ? '陪你同行' : moodStyle.label}
          </span>
          <span className="hidden text-[11px] text-[#7f97b5] sm:inline">
            点一点看山打招呼
          </span>
        </div>
        <p
          key={message}
          className="animate-year-enter text-sm leading-6 text-[#3e5878] sm:text-[15px]"
        >
          「{message}」
        </p>
      </div>

      <button
        type="button"
        onClick={onChat}
        disabled={disabled}
        className="shrink-0 cursor-pointer rounded-xl border border-[#bdd8fa] bg-white px-4 py-2 text-xs font-semibold text-[#1f76e6] shadow-2xs transition hover:border-[#2882f2] hover:bg-[#edf5ff] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {chatLabel}
      </button>
    </section>
  );
}
