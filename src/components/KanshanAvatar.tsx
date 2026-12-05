'use client';

import { useState } from 'react';
import type { KanshanMood } from '@/engine/types';

interface KanshanAvatarProps {
  mood?: KanshanMood;
  size?: 'sm' | 'md' | 'lg';
}

const MOOD_META: Record<KanshanMood, { label: string; bg: string; mouth: string }> = {
  calm: { label: '平静', bg: 'bg-sky-50 border-sky-200', mouth: 'M24 35 Q30 37 36 35' },
  thinking: { label: '思索', bg: 'bg-indigo-50 border-indigo-200', mouth: 'M25 36 L35 35' },
  warm: { label: '温和', bg: 'bg-amber-50 border-amber-200', mouth: 'M23 34 Q30 40 37 34' },
  wry: { label: '冷幽默', bg: 'bg-stone-100 border-stone-300', mouth: 'M24 36 Q31 35 37 32' },
  concerned: { label: '关切', bg: 'bg-rose-50 border-rose-200', mouth: 'M24 37 Q30 33 36 37' },
};

const SIZE_CLASS = {
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
};

/**
 * Placeholder Arctic fox emblem for Liu Kanshan.
 * Replace inner SVG with official assets from `public/kanshan/` when available.
 */
export function KanshanAvatar({ mood = 'calm', size = 'md' }: KanshanAvatarProps) {
  const meta = MOOD_META[mood];
  const [loadedMood, setLoadedMood] = useState<KanshanMood | null>(null);
  // Official files only: /kanshan/{calm,thinking,warm,wry,concerned}.png
  const imageReady = loadedMood === mood;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border ${meta.bg} ${SIZE_CLASS[size]}`}
      title={`刘看山 · ${meta.label}`}
      aria-label={`刘看山（${meta.label}）`}
    >
      {/* Keep the SVG underneath until the official image has loaded. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={mood} src={`/kanshan/${mood}.png`} alt=""
        onLoad={() => setLoadedMood(mood)} onError={() => setLoadedMood(null)}
        className={`absolute inset-0 h-full w-full rounded-full object-contain transition-opacity duration-200 ${imageReady ? 'opacity-100' : 'opacity-0'}`} />
      <svg style={{ opacity: imageReady ? 0 : 1, transition: 'opacity 200ms' }} viewBox="0 0 60 60" className="h-[82%] w-[82%]" fill="none">
        {/* Ears */}
        <path d="M16 25 L13 10 L26 18 Z" fill="#ffffff" stroke="#1c1917" strokeWidth="2" strokeLinejoin="round" />
        <path d="M44 25 L47 10 L34 18 Z" fill="#ffffff" stroke="#1c1917" strokeWidth="2" strokeLinejoin="round" />
        {/* Head */}
        <ellipse cx="30" cy="32" rx="17" ry="15" fill="#ffffff" stroke="#1c1917" strokeWidth="2" />
        {/* Eyes */}
        <circle cx="23.5" cy="29" r="2" fill="#1c1917" />
        <circle cx="36.5" cy="29" r="2" fill="#1c1917" />
        {/* Nose */}
        <polygon points="28,32 32,32 30,34.5" fill="#1772f6" />
        {/* Expression */}
        <path d={meta.mouth} stroke="#1c1917" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </svg>
    </div>
  );
}
