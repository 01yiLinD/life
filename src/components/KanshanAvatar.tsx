'use client';

import { useState } from 'react';
import type { KanshanMood } from '@/engine/types';

interface KanshanAvatarProps {
  mood?: KanshanMood;
  size?: 'sm' | 'md' | 'lg';
  thinkingPulse?: boolean;
}

const MOOD_META: Record<
  KanshanMood,
  { label: string; badge: string; ring: string; badgeBg: string; mouth: string }
> = {
  calm: {
    label: '平静',
    badge: '静',
    ring: 'border-sky-300 ring-sky-100/90',
    badgeBg: 'bg-sky-500 text-white',
    mouth: 'M24 35 Q30 37 36 35',
  },
  thinking: {
    label: '思索',
    badge: '思',
    ring: 'border-indigo-300 ring-indigo-100/90',
    badgeBg: 'bg-indigo-500 text-white',
    mouth: 'M25 36 L35 35',
  },
  warm: {
    label: '温和',
    badge: '暖',
    ring: 'border-amber-300 ring-amber-100/90',
    badgeBg: 'bg-amber-500 text-white',
    mouth: 'M23 34 Q30 40 37 34',
  },
  wry: {
    label: '冷幽默',
    badge: '啧',
    ring: 'border-stone-400 ring-stone-200/90',
    badgeBg: 'bg-stone-700 text-white',
    mouth: 'M24 36 Q31 35 37 32',
  },
  concerned: {
    label: '关切',
    badge: '忧',
    ring: 'border-rose-300 ring-rose-100/90',
    badgeBg: 'bg-rose-500 text-white',
    mouth: 'M24 37 Q30 33 36 37',
  },
};

const SIZE_CLASS = {
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
};

export function KanshanAvatar({
  mood = 'calm',
  size = 'md',
  thinkingPulse = false,
}: KanshanAvatarProps) {
  const meta = MOOD_META[mood];
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border-2 bg-white ring-2 transition-all duration-300 ${meta.ring} ${SIZE_CLASS[size]} ${
        thinkingPulse ? 'animate-pulse' : ''
      }`}
      title={`刘看山 · ${meta.label}`}
      aria-label={`刘看山（${meta.label}）`}
    >
      {!imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/kanshan/kanshan.png"
          alt={`刘看山（${meta.label}）`}
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-full object-contain p-0.5"
        />
      ) : (
        <svg viewBox="0 0 60 60" className="h-[82%] w-[82%]" fill="none">
          <path
            d="M16 25 L13 10 L26 18 Z"
            fill="#ffffff"
            stroke="#1c1917"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M44 25 L47 10 L34 18 Z"
            fill="#ffffff"
            stroke="#1c1917"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <ellipse
            cx="30"
            cy="32"
            rx="17"
            ry="15"
            fill="#ffffff"
            stroke="#1c1917"
            strokeWidth="2"
          />
          <circle cx="23.5" cy="29" r="2" fill="#1c1917" />
          <circle cx="36.5" cy="29" r="2" fill="#1c1917" />
          <polygon points="28,32 32,32 30,34.5" fill="#1772f6" />
          <path
            d={meta.mouth}
            stroke="#1c1917"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      )}
      <span
        className={`absolute -right-1 -bottom-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-white px-1 text-[9px] font-semibold leading-none shadow-2xs ${meta.badgeBg}`}
        aria-hidden="true"
      >
        {meta.badge}
      </span>
    </div>
  );
}
