'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loadContent } from '@/content';
import {
  MAJOR_CATEGORIES,
  STUDY_REGIONS,
  UNIVERSITY_TIERS,
  applyDelta,
  computeOriginBase,
  createInitialLifeState,
  createRng,
  evaluateAdmission,
  getGaokaoScoreLabel,
  getMajorCategoryDef,
  getStudyRegionDef,
  getUniversityTierDef,
  getWealthTierLabel,
  pickBestEligibleUniversityTier,
  rollOrigin,
  validateAllocation,
} from '@/engine';
import type {
  Delta,
  LifeState,
  MajorCategoryId,
  Origin,
  StatKey,
  StudyRegionId,
  UniversityTierId,
} from '@/engine';
import { KanshanFigure } from '@/components/KanshanFigure';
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
  gaokaoScore: 590,
  studyRegion: 'new_tier1',
  majorCategory: 'engineering',
  universityTier: 'tier_211',
};

const SCORE_PRESETS = [420, 500, 560, 610, 665] as const;

export default function HomePage() {
  const router = useRouter();
  const content = useMemo(() => loadContent(), []);

  const [savedRun, setSavedRun] = useState<LifeState | null>(null);
  const [heroHopping, setHeroHopping] = useState(false);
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

  const gaokaoScore = origin.gaokaoScore ?? 590;
  const studyRegion: StudyRegionId = origin.studyRegion ?? 'new_tier1';
  const majorCategory: MajorCategoryId = origin.majorCategory ?? 'engineering';
  const universityTier: UniversityTierId =
    origin.universityTier ??
    pickBestEligibleUniversityTier(gaokaoScore, studyRegion, majorCategory);

  const admissionList = useMemo(
    () =>
      UNIVERSITY_TIERS.map((tier) =>
        evaluateAdmission({
          score: gaokaoScore,
          tierId: tier.id,
          regionId: studyRegion,
          majorId: majorCategory,
        }),
      ),
    [gaokaoScore, studyRegion, majorCategory],
  );

  const syncAdmissionOrigin = (next: {
    gaokaoScore?: number;
    studyRegion?: StudyRegionId;
    majorCategory?: MajorCategoryId;
    universityTier?: UniversityTierId;
  }) => {
    setOrigin((prev) => {
      const nextScore = Math.max(
        350,
        Math.min(710, Math.round(next.gaokaoScore ?? prev.gaokaoScore ?? 590)),
      );
      const nextRegion = next.studyRegion ?? prev.studyRegion ?? 'new_tier1';
      const nextMajor = next.majorCategory ?? prev.majorCategory ?? 'engineering';
      let nextTier = next.universityTier ?? prev.universityTier ?? 'tier_211';

      const evalCurrent = evaluateAdmission({
        score: nextScore,
        tierId: nextTier,
        regionId: nextRegion,
        majorId: nextMajor,
      });
      if (evalCurrent.status === 'locked') {
        nextTier = pickBestEligibleUniversityTier(nextScore, nextRegion, nextMajor);
      }

      return {
        ...prev,
        gaokaoScore: nextScore,
        studyRegion: nextRegion,
        majorCategory: nextMajor,
        universityTier: nextTier,
      };
    });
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
  const universityDef = getUniversityTierDef(universityTier);
  const studyRegionDef = getStudyRegionDef(studyRegion);
  const majorDef = getMajorCategoryDef(majorCategory);
  const selectedAdmission = admissionList.find((a) => a.tier.id === universityTier);

  return (
    <main className="min-h-screen bg-[#f4f9ff] px-4 py-4 text-[#1a304c] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1680px]">
      {/* Header */}
      <header className="mb-4 flex flex-col gap-6 rounded-[26px] bg-gradient-to-r from-[#287ef0] via-[#368bf6] to-[#4c9bfa] px-6 py-7 text-white shadow-sm lg:flex-row lg:items-center lg:justify-between sm:px-9 sm:py-8">
        <div className="min-w-0 max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 font-mono text-[11px] tracking-[0.12em] text-white/95">
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
            <span>LIFE SIMULATOR</span>
            <span className="text-white/45">·</span>
            <span>18—60 岁</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-[42px] sm:leading-[1.15]">
            十万种人生体验馆
          </h1>
          <p className="mt-3 text-sm leading-7 text-white/90 sm:text-[15px]">
            代入真实的 18 岁起点，用十几分钟替自己试走一次接下来的四十多年。在升学、去留、买房、中年转折的路口，看看知乎上真的走过这条路的人怎么说。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-5 lg:pl-6">
          <div className="hidden border-r border-white/25 pr-5 text-right sm:block">
            <div className="font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
              18 → 60
            </div>
            <div className="mt-1 text-xs text-white/80">
              42 年人生推演
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                setHeroHopping(false);
                window.requestAnimationFrame(() => setHeroHopping(true));
                window.setTimeout(() => setHeroHopping(false), 900);
              }}
              title="点一点刘看山打招呼"
              className="group flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-white/60 bg-white/95 shadow-sm transition hover:scale-[1.03]"
            >
              <KanshanFigure
                mood="warm"
                activity={heroHopping ? 'celebrating' : 'idle'}
                hopping={heroHopping}
                variant="full"
                className="h-[92%] w-[92%]"
                label="刘看山向你挥手"
              />
            </button>
            <div className="space-y-0.5 text-xs leading-5 text-white/85">
              <div className="text-sm font-semibold text-white">刘看山陪你走一程</div>
              <div>阶段复盘 · 终局人生手记</div>
              <div className="text-[11px] text-white/65">点一点看山打招呼</div>
            </div>
          </div>
        </div>
      </header>

      {/* Resume Banner */}
      {savedRun && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#cce0fb] bg-white px-4 py-3 text-sm shadow-2xs">
          <div className="text-stone-700">
            检测到上次记录：<span className="font-medium text-stone-900">{savedRun.name}</span>（
            {savedRun.ended ? `已落幕于 ${savedRun.ended.age} 岁` : `进行到 ${savedRun.age} 岁`}）
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(savedRun.ended ? '/memoir' : '/life')}
              className="cursor-pointer rounded-lg bg-[#2882f2] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#1b71df]"
            >
              {savedRun.ended ? '查看上次手记' : '继续走完这一生'}
            </button>
            <button
              type="button"
              onClick={() => {
                clearLifeState();
                setSavedRun(null);
              }}
              className="cursor-pointer rounded-lg border border-[#cce0fb] px-3 py-1.5 text-xs text-stone-500 hover:bg-[#edf5ff]"
            >
              清除
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(420px,0.9fr)] xl:items-start">
      {/* Section 1: Self-selected Origin */}
      <section className="rounded-2xl border border-[#d2e3f8] bg-white p-5 shadow-2xs sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#1a304c]">
              第一步：设定你 18 岁的真实起点
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              按自身实际情况选择，推演出的分岔口和过来人经验才会更贴合你的处境。
            </p>
          </div>
          <button
            type="button"
            onClick={handleRandomize}
            className="cursor-pointer rounded-lg border border-[#c8defa] bg-[#eef5ff] px-3 py-1.5 text-xs font-medium text-[#3c6291] transition hover:border-[#2882f2] hover:text-[#1f76e6]"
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
              className="w-full max-w-xs rounded-lg border border-[#cce0fb] bg-[#f5faff] px-3 py-2 text-sm text-[#1a304c] placeholder:text-stone-400 focus:border-[#2882f2] focus:bg-white focus:outline-none"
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
                        ? 'border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                        : 'border-[#d2e3f8] bg-[#f5faff] text-[#405d80] hover:border-[#4e99f7] hover:bg-[#eaf3ff]'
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
                        ? 'border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                        : 'border-[#d2e3f8] bg-[#f5faff] text-[#405d80] hover:border-[#4e99f7] hover:bg-[#eaf3ff]'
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
                        ? 'border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                        : 'border-[#d2e3f8] bg-[#f5faff] text-[#405d80] hover:border-[#4e99f7] hover:bg-[#eaf3ff]'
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
                          ? 'border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                          : 'border-[#d2e3f8] bg-[#f5faff] text-[#405d80] hover:border-[#4e99f7] hover:bg-[#eaf3ff]'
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
                          ? 'border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                          : 'border-[#d2e3f8] bg-[#f5faff] text-[#405d80] hover:border-[#4e99f7] hover:bg-[#eaf3ff]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Gaokao Score + Study Region + Major + University Tier */}
          <div className="space-y-4 rounded-2xl border border-[#cce0fb] bg-[#f7fbff] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#1a304c]">
                  {origin.cohort - 4} 年高考志愿与录取（750 分制）
                </div>
                <p className="mt-0.5 text-xs text-stone-500">
                  分数、地域与专业会共同决定可录取的院校层次——可以「用地域或冷门专业换名校」，也可以「保热门专业与一线城市」。
                </p>
              </div>
              <span className="rounded-full bg-[#e6f2ff] px-3 py-1 text-xs font-semibold text-[#1f76e6] tabular-nums">
                {gaokaoScore} 分 · {getGaokaoScoreLabel(gaokaoScore)}
              </span>
            </div>

            {/* Score Slider & Presets */}
            <div className="rounded-xl border border-[#dceafa] bg-white p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-stone-600">
                  当年高考分数
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SCORE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => syncAdmissionOrigin({ gaokaoScore: preset })}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] tabular-nums transition ${
                        gaokaoScore === preset
                          ? 'border-[#2882f2] bg-[#e8f2ff] font-medium text-[#1f76e6]'
                          : 'border-[#dceafa] bg-[#f7fbff] text-stone-500 hover:border-[#78b3fa]'
                      }`}
                    >
                      {preset}分
                    </button>
                  ))}
                  <input
                    type="number"
                    min={350}
                    max={710}
                    value={gaokaoScore}
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      if (!Number.isNaN(parsed)) {
                        syncAdmissionOrigin({ gaokaoScore: parsed });
                      }
                    }}
                    aria-label="高考分数"
                    className="ml-1 w-16 rounded-md border border-[#cce0fb] bg-[#f5faff] px-2 py-0.5 text-right font-mono text-xs font-semibold text-[#1a304c] tabular-nums focus:border-[#2882f2] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <input
                type="range"
                min={350}
                max={710}
                step={1}
                value={gaokaoScore}
                onChange={(e) =>
                  syncAdmissionOrigin({ gaokaoScore: Number(e.target.value) })
                }
                className="h-1.5 w-full cursor-pointer accent-[#2882f2]"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-stone-400 tabular-nums">
                <span>350</span>
                <span>450 二本线</span>
                <span>520 一本线</span>
                <span>570 211</span>
                <span>615 985</span>
                <span>710</span>
              </div>
            </div>

            {/* Study Region */}
            <div>
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-stone-600">
                  就读地域（影响分数线溢价、大学生活开销与求职视野）
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {STUDY_REGIONS.map((item) => {
                  const active = studyRegion === item.id;
                  const offsetText =
                    item.scoreOffset > 0
                      ? `+${item.scoreOffset}分`
                      : item.scoreOffset < 0
                        ? `${item.scoreOffset}分`
                        : '基准线';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => syncAdmissionOrigin({ studyRegion: item.id })}
                      className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs transition ${
                        active
                          ? 'border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                          : 'border-[#d2e3f8] bg-white text-[#405d80] hover:border-[#4e99f7] hover:bg-[#eaf3ff]'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        className={`ml-1.5 tabular-nums ${
                          active ? 'text-white/85' : 'text-stone-400'
                        }`}
                      >
                        {offsetText}
                      </span>
                    </button>
                  );
                })}
              </div>
              {studyRegionDef && (
                <p className="mt-1.5 text-[11px] text-stone-500">
                  {studyRegionDef.description}（在校基本开销约 {studyRegionDef.collegeLivingWan} 万/年）
                </p>
              )}
            </div>

            {/* Major Category */}
            <div>
              <div className="mb-1.5 text-xs font-medium text-stone-600">
                专业方向（热门专业线更高，冷门/基础方向更容易换高一档学校）
              </div>
              <div className="flex flex-wrap gap-2">
                {MAJOR_CATEGORIES.map((item) => {
                  const active = majorCategory === item.id;
                  const offsetText =
                    item.scoreOffset > 0
                      ? `+${item.scoreOffset}分`
                      : item.scoreOffset < 0
                        ? `${item.scoreOffset}分`
                        : '基准线';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => syncAdmissionOrigin({ majorCategory: item.id })}
                      className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs transition ${
                        active
                          ? 'border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                          : 'border-[#d2e3f8] bg-white text-[#405d80] hover:border-[#4e99f7] hover:bg-[#eaf3ff]'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        className={`ml-1.5 tabular-nums ${
                          active ? 'text-white/85' : 'text-stone-400'
                        }`}
                      >
                        {offsetText}
                      </span>
                    </button>
                  );
                })}
              </div>
              {majorDef && (
                <p className="mt-1.5 text-[11px] text-stone-500">
                  {majorDef.description}
                </p>
              )}
            </div>

            {/* University Tiers */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-medium text-stone-600">
                  录取院校层次（按当前分数 + 地域 + 专业动态匹配）
                </span>
                {selectedAdmission && (
                  <span
                    className={`text-[11px] font-medium ${
                      selectedAdmission.status === 'reach'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    当前志愿：{selectedAdmission.tier.label} · {selectedAdmission.hint}
                  </span>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {admissionList.map((item) => {
                  const active = universityTier === item.tier.id;
                  const locked = item.status === 'locked';
                  return (
                    <button
                      key={item.tier.id}
                      type="button"
                      disabled={locked}
                      onClick={() =>
                        syncAdmissionOrigin({ universityTier: item.tier.id })
                      }
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        locked
                          ? 'cursor-not-allowed border-stone-200 bg-stone-100/80 text-stone-400'
                          : active
                            ? 'cursor-pointer border-[#2882f2] bg-[#2882f2] text-white shadow-2xs'
                            : 'cursor-pointer border-[#d2e3f8] bg-white text-[#1a304c] hover:border-[#4e99f7] hover:bg-[#edf5ff]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold">
                          {item.tier.label}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums ${
                            locked
                              ? 'bg-stone-200/80 text-stone-500'
                              : active
                                ? 'bg-white/20 text-white'
                                : item.status === 'reach'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {item.status === 'locked'
                            ? `差${Math.abs(item.diff)}分`
                            : item.status === 'reach'
                              ? '可冲'
                              : '稳录'}
                        </span>
                      </div>
                      <div
                        className={`mt-1 text-[11px] leading-4 ${
                          locked
                            ? 'text-stone-400'
                            : active
                              ? 'text-white/85'
                              : 'text-stone-500'
                        }`}
                      >
                        {item.tier.id === 'tier_vocational'
                          ? '不卡高分线 · 侧重技能'
                          : `参考线约 ${item.requiredScore} 分`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-5 border-t border-[#e6f0fc] pt-3 text-xs text-stone-400">
          隐私说明：你的起点选择和人生记录仅保存在当前浏览器本地，不会存入数据库；终局分享卡支持一键隐藏家境与家庭标签。
        </p>
      </section>

      {/* Section 2: Allocation + Registration Card */}
      <section className="h-fit rounded-2xl border border-[#d2e3f8] bg-white p-5 shadow-2xs xl:sticky xl:top-4 sm:p-6">
        <div className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-[#1a304c]">
              第二步：分配 18 岁的个人底色
            </h2>
            <div className="shrink-0 whitespace-nowrap rounded-full border border-[#cce0fb] bg-[#e6f2ff] px-3 py-1 text-xs font-medium text-[#1f76e6] tabular-nums">
              剩余点数：<span className="font-bold">{remainingPoints}</span> / {content.origins.allocationBudget}
            </div>
          </div>
          <p className="mt-1.5 text-xs leading-5 text-stone-500">
            将 {content.origins.allocationBudget} 点分配给以下四项（单项最多 +{content.origins.allocationMaxPerStat}）。物质由起点决定，不能自由加点。
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(ALLOC_LABELS) as Array<Exclude<StatKey, 'wealth'>>).map((key) => {
            const meta = ALLOC_LABELS[key];
            const added = allocation[key];
            const total = finalStats[key];
            return (
              <div
                key={key}
                className="flex flex-col justify-between rounded-xl border border-[#d2e3f8] bg-[#f5faff] px-4 py-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-sm font-semibold text-[#1a304c]">{meta.label}</span>
                    <span className="font-mono text-base font-semibold text-[#1a304c] tabular-nums">
                      {total}
                    </span>
                    {added > 0 && (
                      <span className="text-xs font-medium text-[#227be8] tabular-nums">
                        +{added}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={added <= 0}
                      onClick={() => adjustAlloc(key, -1)}
                      aria-label={`减少${meta.label}`}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#c5ddf9] bg-white text-sm text-[#3c5c84] transition hover:border-[#2882f2] hover:bg-[#edf5ff] disabled:cursor-not-allowed disabled:opacity-40"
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
                      aria-label={`增加${meta.label}`}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#c5ddf9] bg-white text-sm text-[#3c5c84] transition hover:border-[#2882f2] hover:bg-[#edf5ff] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-5 text-stone-500">{meta.hint}</p>
              </div>
            );
          })}

          {/* Locked Wealth */}
          <div className="rounded-xl border border-dashed border-[#c5ddf9] bg-[#f7fbff] px-4 py-3.5 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#1a304c]">物质</span>
                <span className="rounded-md bg-amber-100/90 px-2 py-0.5 text-xs font-medium text-amber-900">
                  {wealthTier}
                </span>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-[#dceafa] bg-white px-2.5 py-0.5 text-[11px] text-stone-400">
                不可加点
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-stone-500">
              18 岁这一项没得选，由所选家乡与家庭经济状况决定；之后的路靠自己改写。
            </p>
          </div>
        </div>

        {/* Registration Card Preview */}
        <div className="mt-5 rounded-xl border border-[#c9dffb] bg-[#ebf4ff] p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2 text-xs text-[#547194]">
            <span className="font-medium tracking-wider">人生登记卡 · 预览</span>
            <span className="shrink-0 tabular-nums">{origin.cohort - 4} 年夏 · 18 岁</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#304c70]">
            <span className="font-serif-editorial mr-1 text-base font-semibold text-[#1a304c]">
              {name.trim() || '你'}
            </span>
            <span className="rounded-md bg-white/80 px-2 py-0.5">{hometownLabel}</span>
            <span className="rounded-md bg-white/80 px-2 py-0.5">{familyLabel}家庭</span>
            <span className="rounded-md bg-white/80 px-2 py-0.5">{familyTagLabel}</span>
            <span className="rounded-md bg-white/80 px-2 py-0.5 tabular-nums">{origin.cohort} 届</span>
            <span className="rounded-md bg-white/80 px-2 py-0.5">{genderLabel}</span>
            <span className="rounded-md bg-[#dcebff] px-2 py-0.5 font-medium text-[#1e4f8a] tabular-nums">
              高考 {gaokaoScore} 分
            </span>
            {studyRegionDef && (
              <span className="rounded-md bg-white/80 px-2 py-0.5">
                {studyRegionDef.label}
              </span>
            )}
            {universityDef && (
              <span className="rounded-md bg-white/80 px-2 py-0.5 font-medium text-[#1a304c]">
                {universityDef.label}
              </span>
            )}
            {majorDef && (
              <span className="rounded-md bg-white/80 px-2 py-0.5">
                {majorDef.label}
              </span>
            )}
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
            className="cursor-pointer rounded-xl bg-[#2882f2] px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1b71df]"
          >
            领好登记卡，进入 18 岁 →
          </button>
        </div>
      </section>
      </div>
      </div>
    </main>
  );
}
