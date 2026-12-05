'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loadContent } from '@/content';
import {
  applyDelta,
  computeOriginBase,
  createInitialLifeState,
  createRng,
  getWealthTierLabel,
  rollOrigin,
  validateAllocation,
} from '@/engine';
import type { Delta, LifeState, Origin, StatKey } from '@/engine';
import { KanshanAvatar } from '@/components/KanshanAvatar';
import { clearLifeState, loadLifeState, saveLifeState } from '@/lib/storage';

const ALLOC_LABELS: Record<Exclude<StatKey, 'wealth'>, { label: string; hint: string }> = {
  health: { label: '健康', hint: '体能底盘，35 岁后逐渐关键' },
  ability: { label: '能力', hint: '升学、求职、晋升与转行底气' },
  mood: { label: '心态', hint: '抗压与感受日常幸福的能力' },
  bonds: { label: '羁绊', hint: '亲友连结与低谷时的支持' },
};

const DEFAULT_ORIGIN: Origin = {
  hometown: 'prefecture',
  family: 'normal',
  familyTag: 'only_child',
  cohort: 2026,
  gender: 'm',
};

export default function HomePage() {
  const router = useRouter();
  const content = useMemo(() => loadContent(), []);

  const [savedRun, setSavedRun] = useState<LifeState | null>(null);
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState<Origin>(DEFAULT_ORIGIN);
  const [allocation, setAllocation] = useState<Record<Exclude<StatKey, 'wealth'>, number>>({
    health: 3,
    ability: 3,
    mood: 3,
    bonds: 3,
  });

  useEffect(() => {
    const existing = loadLifeState();
    if (existing) {
      setSavedRun(existing);
    }
  }, []);

  const base = useMemo(
    () => computeOriginBase(origin, content.origins),
    [origin, content.origins],
  );
  const finalStats = useMemo(
    () => applyDelta(base.stats, allocation as Delta),
    [base.stats, allocation],
  );

  const usedPoints =
    allocation.health + allocation.ability + allocation.mood + allocation.bonds;
  const remainingPoints = content.origins.allocationBudget - usedPoints;
  const wealthTier = getWealthTierLabel(finalStats.wealth, content);

  const handleRandomize = () => {
    const seed = (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0;
    const rng = createRng(seed);
    setOrigin(rollOrigin(content.origins, rng));
  };

  const adjustAlloc = (key: Exclude<StatKey, 'wealth'>, delta: number) => {
    setAllocation((prev) => {
      const nextVal = prev[key] + delta;
      if (nextVal < 0 || nextVal > content.origins.allocationMaxPerStat) {
        return prev;
      }
      const nextTotal = usedPoints + delta;
      if (nextTotal > content.origins.allocationBudget) {
        return prev;
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const handleStart = () => {
    const check = validateAllocation(allocation, content.origins);
    if (!check.valid) return;

    const seed = (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0;
    const initial = createInitialLifeState({
      seed,
      name: name.trim() || '你',
      origin,
      allocation,
      content,
    });
    clearLifeState();
    saveLifeState(initial);
    router.push('/life');
  };

  const hometownLabel =
    content.origins.hometowns.find((h) => h.id === origin.hometown)?.label ?? '';
  const familyLabel =
    content.origins.families.find((f) => f.id === origin.family)?.label ?? '';
  const familyTagLabel =
    content.origins.familyTags.find((t) => t.id === origin.familyTag)?.label ?? '';
  const genderLabel =
    content.origins.genders.find((g) => g.id === origin.gender)?.label ?? '';

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Header */}
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1 text-xs text-stone-600">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1772f6]" />
            18–60 岁互动人生推演 · 知乎过来人参照
          </div>
          <h1 className="font-serif-editorial text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">
            十万种人生体验馆
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-stone-600">
            代入真实的 18 岁起点，用十几分钟替自己试走一次接下来的四十多年。在升学、去留、买房、中年转折的路口，看看知乎上真的走过这条路的人怎么说。
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-end">
          <KanshanAvatar mood="calm" size="md" />
          <div className="text-xs leading-5 text-stone-500">
            <div className="font-medium text-stone-700">刘看山陪你走一程</div>
            <div>阶段复盘 · 终局人生手记</div>
          </div>
        </div>
      </header>

      {/* Resume Banner */}
      {savedRun && (
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm">
          <div className="text-stone-700">
            检测到上次记录：<span className="font-medium text-stone-900">{savedRun.name}</span>（
            {savedRun.ended ? `已落幕于 ${savedRun.ended.age} 岁` : `进行到 ${savedRun.age} 岁`}）
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(savedRun.ended ? '/memoir' : '/life')}
              className="cursor-pointer rounded-lg bg-stone-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-stone-800"
            >
              {savedRun.ended ? '查看上次手记' : '继续走完这一生'}
            </button>
            <button
              type="button"
              onClick={() => {
                clearLifeState();
                setSavedRun(null);
              }}
              className="cursor-pointer rounded-lg border border-stone-200 px-3 py-1.5 text-xs text-stone-500 hover:bg-stone-100"
            >
              清除
            </button>
          </div>
        </div>
      )}

      {/* Section 1: Self-selected Origin */}
      <section className="mb-6 rounded-2xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-editorial text-xl font-semibold text-stone-900">
              第一步：设定你 18 岁的真实起点
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              按自身实际情况选择，推演出的分岔口和过来人经验才会更贴合你的处境。
            </p>
          </div>
          <button
            type="button"
            onClick={handleRandomize}
            className="cursor-pointer rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:border-stone-400 hover:text-stone-900"
          >
            随机试试（平行人生）
          </button>
        </div>

        <div className="space-y-5">
          {/* Name */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-stone-600">
              怎么称呼你（将印在登记卡与终局手记上，可留空）
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 16))}
              placeholder="例如：阿林、小陈，或留空默认「你」"
              className="w-full max-w-xs rounded-lg border border-stone-300 bg-[#faf8f4] px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-800 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Hometown */}
          <div>
            <div className="mb-2 text-xs font-medium text-stone-600">家乡</div>
            <div className="flex flex-wrap gap-2">
              {content.origins.hometowns.map((item) => {
                const active = origin.hometown === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOrigin((p) => ({ ...p, hometown: item.id }))}
                    className={`cursor-pointer rounded-lg border px-3.5 py-2 text-sm transition ${
                      active
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-[#faf8f4] text-stone-700 hover:border-stone-400'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Family */}
          <div>
            <div className="mb-2 text-xs font-medium text-stone-600">
              原生家庭经济状况（决定初始物质与危机兜底）
            </div>
            <div className="flex flex-wrap gap-2">
              {content.origins.families.map((item) => {
                const active = origin.family === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOrigin((p) => ({ ...p, family: item.id }))}
                    className={`cursor-pointer rounded-lg border px-3.5 py-2 text-sm transition ${
                      active
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-[#faf8f4] text-stone-700 hover:border-stone-400'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Family Tag */}
          <div>
            <div className="mb-2 text-xs font-medium text-stone-600">家庭标签</div>
            <div className="flex flex-wrap gap-2">
              {content.origins.familyTags.map((item) => {
                const active = origin.familyTag === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOrigin((p) => ({ ...p, familyTag: item.id }))}
                    className={`cursor-pointer rounded-lg border px-3.5 py-2 text-sm transition ${
                      active
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-[#faf8f4] text-stone-700 hover:border-stone-400'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cohort & Gender */}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium text-stone-600">
                大学毕业届别（决定日历年份与早期时代语境）
              </div>
              <div className="flex flex-wrap gap-2">
                {content.origins.cohorts.map((item) => {
                  const active = origin.cohort === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setOrigin((p) => ({ ...p, cohort: item.id }))}
                      className={`cursor-pointer rounded-lg border px-3.5 py-2 text-sm tabular-nums transition ${
                        active
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-[#faf8f4] text-stone-700 hover:border-stone-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-medium text-stone-600">性别</div>
              <div className="flex flex-wrap gap-2">
                {content.origins.genders.map((item) => {
                  const active = origin.gender === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setOrigin((p) => ({ ...p, gender: item.id }))}
                      className={`cursor-pointer rounded-lg border px-4 py-2 text-sm transition ${
                        active
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-[#faf8f4] text-stone-700 hover:border-stone-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-5 border-t border-stone-100 pt-3 text-xs text-stone-400">
          隐私说明：你的起点选择和人生记录仅保存在当前浏览器本地，不会存入数据库；终局分享卡支持一键隐藏家境与家庭标签。
        </p>
      </section>

      {/* Section 2: Allocation + Registration Card */}
      <section className="mb-8 rounded-2xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-serif-editorial text-xl font-semibold text-stone-900">
              第二步：分配 18 岁的个人底色
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              将 {content.origins.allocationBudget} 点分配给以下四项（单项最多 +{content.origins.allocationMaxPerStat}）。物质由起点决定，不能自由加点。
            </p>
          </div>
          <div className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700 tabular-nums">
            剩余点数：<span className="text-stone-950">{remainingPoints}</span> / {content.origins.allocationBudget}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(ALLOC_LABELS) as Array<Exclude<StatKey, 'wealth'>>).map((key) => {
            const meta = ALLOC_LABELS[key];
            const added = allocation[key];
            const total = finalStats[key];
            return (
              <div
                key={key}
                className="flex items-center justify-between rounded-xl border border-stone-200 bg-[#faf8f4] px-4 py-3"
              >
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-medium text-stone-900">{meta.label}</span>
                    <span className="text-sm font-semibold text-stone-800 tabular-nums">
                      {total}
                    </span>
                    {added > 0 && (
                      <span className="text-xs text-[#1772f6] tabular-nums">
                        (+{added})
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">{meta.hint}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={added <= 0}
                    onClick={() => adjustAlloc(key, -1)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white text-sm text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    disabled={
                      remainingPoints <= 0 ||
                      added >= content.origins.allocationMaxPerStat
                    }
                    onClick={() => adjustAlloc(key, 1)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white text-sm text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}

          {/* Locked Wealth */}
          <div className="flex items-center justify-between rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-3 sm:col-span-2">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-medium text-stone-800">物质</span>
                <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                  {wealthTier}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-stone-500">
                18 岁这一项没得选，由所选家乡与家庭经济状况决定；之后的路靠自己改写。
              </div>
            </div>
            <span className="text-xs text-stone-400">不可加点</span>
          </div>
        </div>

        {/* Registration Card Preview */}
        <div className="mt-6 rounded-xl border border-stone-300/80 bg-[#faf8f4] p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-stone-500">
            <span className="tracking-wider">人生登记卡 · 预览</span>
            <span className="tabular-nums">{origin.cohort - 4} 年夏 · 18 岁</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-stone-800">
            <span className="font-serif-editorial text-base font-semibold text-stone-950">
              {name.trim() || '你'}
            </span>
            <span>{hometownLabel}</span>
            <span>{familyLabel}家庭</span>
            <span>{familyTagLabel}</span>
            <span>{origin.cohort} 届</span>
            <span>{genderLabel}</span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-stone-500">
            {remainingPoints > 0
              ? `还可以再分配 ${remainingPoints} 点（也可以直接开始）`
              : '点数已分配完成，可以出发了'}
          </span>
          <button
            type="button"
            onClick={handleStart}
            className="cursor-pointer rounded-xl bg-stone-900 px-7 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-stone-800"
          >
            领好登记卡，进入 18 岁 →
          </button>
        </div>
      </section>
    </main>
  );
}
