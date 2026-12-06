import { getCalendarYear } from '@/engine/conditions';
import type { LifeState } from '@/engine/types';

interface LifeMapProps {
  state: Pick<LifeState, 'age' | 'origin' | 'yearly' | 'decisions' | 'actionHistory'>;
}

function moodColorClass(mood: number): string {
  if (mood >= 72) return 'bg-emerald-500/85';
  if (mood >= 55) return 'bg-teal-400/80';
  if (mood >= 40) return 'bg-amber-400/85';
  return 'bg-rose-400/85';
}

export function LifeMap({ state }: LifeMapProps) {
  const byAge = new Map(state.yearly.map((y) => [y.age, y.stats]));
  const decisionAges = new Set(state.decisions.map((d) => d.age));
  const actionAges = new Set((state.actionHistory ?? []).map((a) => a.age));
  const ages = Array.from({ length: 43 }, (_, i) => 18 + i); // 18..60

  return (
    <div className="rounded-xl border border-stone-200/80 bg-white/90 px-3.5 py-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
        <span>人生色带（18–60 岁 · 按当年心境着色，圆点为关键节点）</span>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-emerald-500/85" />
            舒展
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-teal-400/80" />
            平稳
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-amber-400/85" />
            紧绷
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-rose-400/85" />
            低谷
          </span>
        </div>
      </div>

      <div className="grid grid-cols-15 gap-[3px] sm:grid-cols-[repeat(43,minmax(0,1fr))]">
        {ages.map((age) => {
          const snap = byAge.get(age);
          const year = getCalendarYear(state.origin, age);
          const isCurrent = age === state.age;
          const hasDecision = decisionAges.has(age);
          const hasAction = actionAges.has(age);

          return (
            <div
              key={age}
              title={
                snap
                  ? `${age} 岁（${year} 年）· 心态 ${snap.mood}${hasDecision ? ' · 人生分岔' : ''}${hasAction ? ' · 自主行动' : ''}`
                  : `${age} 岁（${year} 年）`
              }
              className={`relative h-3.5 rounded-[2px] transition-all ${
                snap ? moodColorClass(snap.mood) : 'bg-stone-100/90'
              } ${isCurrent ? 'ring-2 ring-stone-900 ring-offset-1' : ''}`}
            >
              {hasDecision && (
                <span className="absolute inset-x-0 bottom-0.5 mx-auto h-1 w-1 rounded-full bg-white" />
              )}
              {!hasDecision && hasAction && (
                <span className="absolute inset-x-0 top-0.5 mx-auto h-1 w-1 rounded-full bg-stone-900/45" />
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-1 flex justify-between text-[10px] text-stone-400 tabular-nums">
        <span>18 岁</span>
        <span>30 岁</span>
        <span>40 岁</span>
        <span>50 岁</span>
        <span>60 岁</span>
      </div>
    </div>
  );
}
