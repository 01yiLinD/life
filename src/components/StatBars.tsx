import { getWealthTierLabel } from '@/engine/conditions';
import type { GameContent, StatKey, Stats } from '@/engine/types';

interface StatBarsProps {
  stats: Stats;
  content: GameContent;
  compact?: boolean;
}

const STAT_META: Array<{ key: StatKey; label: string; barColor: string }> = [
  { key: 'health', label: '健康', barColor: 'bg-emerald-600' },
  { key: 'wealth', label: '物质', barColor: 'bg-amber-600' },
  { key: 'ability', label: '能力', barColor: 'bg-sky-600' },
  { key: 'mood', label: '心态', barColor: 'bg-violet-500' },
  { key: 'bonds', label: '羁绊', barColor: 'bg-rose-500' },
];

export function StatBars({ stats, content, compact = false }: StatBarsProps) {
  const wealthTier = getWealthTierLabel(stats.wealth, content);

  return (
    <div
      className={
        compact
          ? 'grid grid-cols-5 gap-2'
          : 'grid grid-cols-2 gap-3 sm:grid-cols-5'
      }
    >
      {STAT_META.map((item) => {
        const value = stats[item.key];
        const isDanger = item.key === 'health' && value <= 25;
        return (
          <div
            key={item.key}
            className="rounded-lg border border-stone-200/80 bg-white px-2.5 py-2"
          >
            <div className="mb-1 flex items-baseline justify-between gap-1">
              <span className="text-xs font-medium text-stone-600">
                {item.label}
              </span>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  isDanger ? 'text-rose-600' : 'text-stone-800'
                }`}
              >
                {item.key === 'wealth' ? wealthTier : value}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isDanger ? 'bg-rose-600' : item.barColor
                }`}
                style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
