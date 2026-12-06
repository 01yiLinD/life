'use client';

import type { KanshanMood } from '@/engine/types';
import { KanshanFigure } from './KanshanFigure';

interface KanshanAvatarProps {
  mood?: KanshanMood;
  size?: 'sm' | 'md' | 'lg';
  thinkingPulse?: boolean;
}

const MOOD_META: Record<
  KanshanMood,
  { label: string; badge: string; ring: string; badgeBg: string }
> = {
  calm: {
    label: '平静',
    badge: '静',
    ring: 'border-[#a7d0ff] ring-[#e5f2ff]',
    badgeBg: 'bg-[#2882f2] text-white',
  },
  thinking: {
    label: '思索',
    badge: '思',
    ring: 'border-[#b6ccff] ring-[#edf3ff]',
    badgeBg: 'bg-[#5d8cff] text-white',
  },
  warm: {
    label: '温和',
    badge: '暖',
    ring: 'border-amber-200 ring-amber-50',
    badgeBg: 'bg-amber-400 text-white',
  },
  wry: {
    label: '冷幽默',
    badge: '啧',
    ring: 'border-slate-300 ring-slate-100',
    badgeBg: 'bg-slate-600 text-white',
  },
  concerned: {
    label: '关切',
    badge: '忧',
    ring: 'border-rose-200 ring-rose-50',
    badgeBg: 'bg-rose-400 text-white',
  },
};

const SIZE_CLASS = {
  sm: 'w-11 h-11',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
};

export function KanshanAvatar({
  mood = 'calm',
  size = 'md',
  thinkingPulse = false,
}: KanshanAvatarProps) {
  const meta = MOOD_META[mood];

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border-2 bg-gradient-to-b from-[#f5faff] to-white ring-2 transition-all duration-300 ${meta.ring} ${SIZE_CLASS[size]}`}
      title={`刘看山 · ${meta.label}`}
      aria-label={`刘看山（${meta.label}）`}
    >
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full p-0.5">
        <KanshanFigure
          mood={thinkingPulse ? 'thinking' : mood}
          activity={thinkingPulse ? 'thinking' : 'idle'}
          variant="bust"
          className="h-[96%] w-[96%]"
          label={`刘看山（${meta.label}）`}
        />
      </div>
      <span
        className={`absolute -right-1 -bottom-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-white px-1 text-[9px] font-semibold leading-none shadow-2xs ${meta.badgeBg}`}
        aria-hidden="true"
      >
        {meta.badge}
      </span>
    </div>
  );
}
