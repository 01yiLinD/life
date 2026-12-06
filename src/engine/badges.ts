import { evaluateCondition } from './conditions';
import type { GameContent, LifeBadgeDef, LifeState } from './types';

export interface EarnedBadge {
  id: string;
  name: string;
  description: string;
}

export function computeLifeBadges(
  state: LifeState,
  content: GameContent,
  maxBadges = 4,
): EarnedBadge[] {
  const hadLowPoint = state.yearly.some(
    (snap) => snap.stats.mood <= 34 || snap.stats.health <= 34,
  );
  const actionCount = state.actionHistory?.length ?? 0;

  const matched: LifeBadgeDef[] = [];
  for (const badge of content.badges) {
    if (badge.hadLowPoint && !hadLowPoint) continue;
    if (badge.minActions !== undefined && actionCount < badge.minActions) continue;
    if (!evaluateCondition(badge.when, state)) continue;
    matched.push(badge);
  }

  matched.sort((a, b) => b.priority - a.priority);

  // If the player earned 2+ specific high-priority badges, omit the generic fallback badge
  const specific = matched.filter((b) => b.priority >= 60);
  const selected =
    specific.length >= 2
      ? specific.slice(0, maxBadges)
      : matched.slice(0, Math.max(2, maxBadges));

  return selected.map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
  }));
}
