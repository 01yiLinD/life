import type { LifeState, Memoir } from '@/engine/types';

const STATE_KEY = 'life_museum_state_v1';
const MEMOIR_KEY = 'life_museum_memoir_v1';

let memoryFallbackState: LifeState | null = null;
let memoryFallbackMemoir: { seed: number; memoir: Memoir } | null = null;

export function saveLifeState(state: LifeState): void {
  memoryFallbackState = state;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Graceful degradation when localStorage is unavailable
  }
}

export function loadLifeState(): LifeState | null {
  if (typeof window === 'undefined') return memoryFallbackState;
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return memoryFallbackState;
    const parsed = JSON.parse(raw) as LifeState;
    if (parsed && parsed.version === 1) {
      memoryFallbackState = parsed;
      return parsed;
    }
    return null;
  } catch {
    return memoryFallbackState;
  }
}

export function clearLifeState(): void {
  memoryFallbackState = null;
  memoryFallbackMemoir = null;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STATE_KEY);
    window.localStorage.removeItem(MEMOIR_KEY);
  } catch {
    // ignore
  }
}

export function saveCachedMemoir(seed: number, memoir: Memoir): void {
  memoryFallbackMemoir = { seed, memoir };
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEMOIR_KEY, JSON.stringify({ seed, memoir }));
  } catch {
    // ignore
  }
}

export function loadCachedMemoir(seed: number): Memoir | null {
  if (memoryFallbackMemoir && memoryFallbackMemoir.seed === seed) {
    return memoryFallbackMemoir.memoir;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MEMOIR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { seed: number; memoir: Memoir };
    if (parsed && parsed.seed === seed && parsed.memoir) {
      memoryFallbackMemoir = parsed;
      return parsed.memoir;
    }
    return null;
  } catch {
    return null;
  }
}
