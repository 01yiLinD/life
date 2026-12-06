import { getWealthTierLabel } from '@/engine/conditions';
import type { Delta, GameContent, StatKey, Stats } from '@/engine/types';

interface StatBarsProps {
  stats: Stats;
  content: GameContent;
  compact?: boolean;
  recentDelta?: Delta;
}

const STAT_META: Array<{ key: StatKey; label: string; barColor: string }> = [
  { key: 'health', label: '健康', barColor: 'bg-emerald-600' },
  { key: 'wealth', label: '物质', barColor: 'bg-amber-600' },
  { key: 'ability', label: '能力', barColor: 'bg-sky-600' },
  { key: 'mood', label: '心态', barColor: 'bg-violet-500' },
  { key: 'bonds', label: '羁绊', barColor: 'bg-rose-500' },
];

export function formatDeltaBadges(delta?: Delta): Array<{
  key: StatKey;
  text: string;
  positive: boolean;
}> {
  if (!delta) return [];
  const badges: Array<{ key: StatKey; text: string; positive: boolean }> = [];

  for (const item of STAT_META) {
    const val = delta[item.key];
    if (!val || val === 0) continue;
    if (item.key === 'wealth') {
      const arrow = Math.abs(val) >= 5 ? (val > 0 ? '↑↑' : '↓↓') : val > 0 ? '↑' : '↓';
      badges.push({
        key: item.key,
        text: `物质 ${arrow}`,
        positive: val > 0,
      });
    } else {
      badges.push({
        key: item.key,
        text: `${item.label} ${val > 0 ? `+${val}` : val}`,
        positive: val > 0,
      });
    }
  }

  return badges;
}

export function StatBars({
  stats,
  content,
  compact = false,
  recentDelta,
}: StatBarsProps) {
  const wealthTier = getWealthTierLabel(stats.wealth, content);

  return (
    <div
      className={
        compact
          ? 'grid grid-cols-5 gap-1.5 sm:gap-2.5'
          : 'grid grid-cols-2 gap-3 sm:grid-cols-5'
      }
    >
      {STAT_META.map((item) => {
        const value = stats[item.key];
        const isDanger = item.key === 'health' && value <= 25;
        const deltaVal = recentDelta?.[item.key] ?? 0;

        return (
          <div
            key={item.key}
            className={`rounded-xl border border-stone-200/80 bg-white/90 ${
              compact ? 'px-2 py-1.5 sm:px-2.5 sm:py-2' : 'px-2.5 py-2'
            }`}
          >
            <div className="mb-1 flex items-baseline justify-between gap-1">
              <span className="text-[11px] font-medium text-stone-500 sm:text-xs">
                {item.label}
              </span>
              <span
                className={`text-[11px] font-semibold tabular-nums sm:text-xs ${
                  isDanger ? 'text-rose-600' : 'text-stone-800'
                }`}
              >
                {item.key === 'wealth' ? wealthTier : value}
                {deltaVal !== 0 && item.key !== 'wealth' && (
                  <span
                    className={`ml-0.5 text-[10px] font-normal ${
                      deltaVal > 0 ? 'text-emerald-600' : 'text-rose-500'
                    }`}
                  >
                    {deltaVal > 0 ? `+${deltaVal}` : deltaVal}
                  </span>
                )}
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-stone-100 sm:h-1.5">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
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
