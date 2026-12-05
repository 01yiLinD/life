'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { downloadShareCard } from '@/lib/share-card';
import { loadContent } from '@/content';
import {
  buildMemoirPayload,
  computeTexture,
  getWealthTierLabel,
} from '@/engine';
import type { LifeState, Memoir, StageId } from '@/engine';
import { fallbackMemoir } from '@/llm/fallback';
import { KanshanAvatar } from '@/components/KanshanAvatar';
import { LifeMap } from '@/components/LifeMap';
import { SourceCard } from '@/components/SourceCard';
import { StatBars } from '@/components/StatBars';
import {
  clearLifeState,
  loadCachedMemoir,
  loadLifeState,
  saveCachedMemoir,
} from '@/lib/storage';

export default function MemoirPage() {
  const router = useRouter();
  const content = useMemo(() => loadContent(), []);

  const [state, setState] = useState<LifeState | null>(null);
  const [memoir, setMemoir] = useState<Memoir | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [hideSensitive, setHideSensitive] = useState(false);

  useEffect(() => {
    const loaded = loadLifeState();
    if (!loaded) {
      router.replace('/');
      return;
    }
    setState(loaded);

    const cached = loadCachedMemoir(loaded.seed);
    if (cached) {
      setMemoir(cached);
      setLoading(false);
      return;
    }

    const payload = buildMemoirPayload(loaded, content);
    fetch('/api/memoir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Memoir failed');
        const data = (await res.json()) as { memoir: Memoir };
        saveCachedMemoir(loaded.seed, data.memoir);
        setMemoir(data.memoir);
      })
      .catch(() => {
        const fb = fallbackMemoir(payload);
        saveCachedMemoir(loaded.seed, fb);
        setMemoir(fb);
      })
      .finally(() => setLoading(false));
  }, [content, router]);

  const handleRestart = () => {
    clearLifeState();
    router.push('/');
  };

  if (!state || loading || !memoir) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-4 px-4 text-center">
        <KanshanAvatar mood="thinking" size="lg" />
        <div className="font-serif-editorial text-xl text-stone-900">
          刘看山正在整理你的《人生手记》…
        </div>
        <p className="text-xs text-stone-500">
          把这几十年的分岔口和知乎过来人的声音，串成一条时间尺
        </p>
      </main>
    );
  }

  const texture = computeTexture(state.lean);
  const payload = buildMemoirPayload(state, content);
  const isEarly = state.ended?.reason === 'health';
  const finalAge = state.ended?.age ?? state.age;

  const hometownLabel =
    content.origins.hometowns.find((h) => h.id === state.origin.hometown)?.label ?? '';
  const familyLabel =
    content.origins.families.find((f) => f.id === state.origin.family)?.label ?? '';
  const familyTagLabel =
    content.origins.familyTags.find((t) => t.id === state.origin.familyTag)?.label ?? '';
  const genderLabel =
    content.origins.genders.find((g) => g.id === state.origin.gender)?.label ?? '';

  const stageOrder: StageId[] = [
    'study',
    'early_career',
    'thirties',
    'midlife',
    'late',
  ];

  const handleExport = async () => {
    setExporting(true);
    setExportError('');
    try {
      await downloadShareCard({
        name: state.name,
        details: [`${state.origin.cohort} 届`, hometownLabel, genderLabel,
          ...(!hideSensitive ? [`${familyLabel}家庭`, familyTagLabel] : [])],
        texture: texture.name,
        // Generated prose may mention private origin details, so omit it in private mode.
        closing: hideSensitive ? '走过的每一年，都留下了自己的选择。' : memoir.epitaph,
        yearly: state.yearly,
        finalAge,
      });
    } catch {
      setExportError('图片保存失败，请重试或换一个浏览器。');
    } finally { setExporting(false); }
  };

  const hasAnyCuratedSource = payload.sources.length > 0;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Memoir Title Header */}
      <header className="mb-8 text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3.5 py-1 text-xs text-stone-600 tabular-nums">
          {isEarly
            ? `这一生停在了 ${finalAge} 岁`
            : `18 岁 — ${finalAge} 岁 · 临近退休`}
        </div>
        <h1 className="font-serif-editorial text-3xl font-semibold text-stone-900 sm:text-4xl">
          {memoir.title}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-stone-600">
          {memoir.epitaph}
        </p>
      </header>

      {/* Registration + Share Card Preview */}
      <section className="mb-8 rounded-2xl border border-stone-300/80 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium tracking-wider text-stone-500">
            人生手记档案卡
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-stone-500">
            <input
              type="checkbox"
              checked={hideSensitive}
              onChange={(e) => setHideSensitive(e.target.checked)}
              className="rounded border-stone-300"
            />
            分享时隐藏家境与家庭标签
          </label>
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-stone-800">
          <span className="font-serif-editorial text-lg font-semibold text-stone-950">
            {state.name}
          </span>
          <span>{state.origin.cohort} 届</span>
          <span>{hometownLabel}</span>
          {!hideSensitive && (
            <>
              <span>{familyLabel}家庭</span>
              <span>{familyTagLabel}</span>
            </>
          )}
          <span>{genderLabel}</span>
          <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-900">
            终局物质：{getWealthTierLabel(state.stats.wealth, content)}
          </span>
        </div>

        <div className="mb-5">
          <StatBars stats={state.stats} content={content} />
        </div>

        <div className="mb-5">
          <LifeMap state={state} />
        </div>

        <button type="button" onClick={handleExport} disabled={exporting}
          className="mb-4 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white disabled:opacity-50">
          {exporting ? '正在生成图片…' : '保存分享卡图片'}
        </button>
        {exportError && <p role="alert" className="mb-3 text-sm text-red-700">{exportError}</p>}

        {/* 4-Axis Life Texture */}
        <div className="rounded-xl border border-stone-200 bg-[#faf8f4] p-4">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-xs font-medium text-stone-500">人生纹理</span>
            <span className="font-serif-editorial text-lg font-semibold text-stone-900">
              {texture.name}
            </span>
          </div>
          <p className="mb-3 text-xs leading-5 text-stone-600">
            {memoir.textureLine}
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {texture.axes.map((ax) => (
              <div
                key={ax.axis}
                className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-center text-xs"
              >
                <div className="flex justify-between text-stone-400">
                  <span className={ax.pole === 'left' ? 'font-semibold text-stone-900' : ''}>
                    {ax.leftLabel}
                  </span>
                  <span className={ax.pole === 'right' ? 'font-semibold text-stone-900' : ''}>
                    {ax.rightLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Highlight: 18 -> 60 Longitudinal Life Timeline Cards + Zhihu Curated Answers */}
      <section className="mb-10">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold text-stone-900">
              人生时间尺 · 你的选择与知乎过来人
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              按时间顺序回看你走过的每一个分岔口，以及知乎上走过同一道坎的高赞真实回答。
            </p>
          </div>
        </div>

        <div className="relative space-y-8 border-l-2 border-stone-200 pl-5 sm:pl-7">
          {stageOrder.map((stageId) => {
            const stageDef = content.stages.find((s) => s.id === stageId);
            const chapter = memoir.chapters.find((c) => c.stage === stageId);
            const stageDecisions = state.decisions.filter(
              (d) => d.stage === stageId,
            );
            const stageReview = state.reviews.find((r) => r.stage === stageId);

            if (!chapter && stageDecisions.length === 0) return null;

            return (
              <div key={stageId} className="relative">
                {/* Stage dot */}
                <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-stone-900 bg-[#faf8f4] sm:-left-[35px]" />

                <div className="mb-3 flex flex-wrap items-baseline gap-2">
                  <h3 className="font-serif-editorial text-xl font-semibold text-stone-900">
                    {stageDef?.name}
                  </h3>
                  <span className="text-xs text-stone-400 tabular-nums">
                    {stageDef?.ageRange[0]}–{stageDef?.ageRange[1]} 岁
                  </span>
                  {stageReview && (
                    <span className="text-xs text-stone-500">
                      · {stageReview.review.title}
                    </span>
                  )}
                </div>

                {/* Kanshan Stage Memoir Paragraph */}
                {chapter && (
                  <p className="mb-4 rounded-xl border border-stone-200/80 bg-white p-4 text-sm leading-7 text-stone-700">
                    {chapter.text}
                  </p>
                )}

                {stageReview?.playerReply && (
                  <div className="mb-4 rounded-lg border-l-2 border-stone-400 bg-stone-100/70 px-3.5 py-2 text-xs text-stone-600">
                    当年你对看山说：「{stageReview.playerReply}」
                  </div>
                )}

                {/* Timeline Decision Cards + Matched Zhihu High-Value Answers */}
                <div className="space-y-4">
                  {stageDecisions.map((dec, idx) => {
                    const topic = content.topics.find((t) => t.id === dec.topicId);
                    const topicSources = topic?.sources ?? [];

                    return (
                      <div
                        key={`${dec.eventId}-${idx}`}
                        className="rounded-xl border border-stone-200 bg-white p-4 shadow-2xs"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="rounded bg-stone-900 px-2 py-0.5 font-medium text-white tabular-nums">
                            {dec.age} 岁 · {dec.year} 年
                          </span>
                          {topic && (
                            <span className="text-[#1772f6]">
                              知乎议题：{topic.name}
                            </span>
                          )}
                        </div>

                        <div className="mb-1 text-base font-semibold text-stone-900">
                          {dec.eventTitle}
                        </div>
                        <div className="mb-2 text-xs font-medium text-stone-600">
                          你的选择：{dec.choiceLabel}
                        </div>
                        <p className="text-sm leading-6 text-stone-700">
                          {dec.outcomeLog}
                        </p>

                        {/* Curated Zhihu High-Value Answer Card(s) */}
                        <div className="mt-3.5 border-t border-stone-100 pt-3">
                          {topicSources.length > 0 ? (
                            <div className="space-y-2.5">
                              <div className="text-[11px] font-medium text-[#1772f6]">
                                知乎上走过同一道坎的人这样说：
                              </div>
                              {topicSources.slice(0, 2).map((src) => (
                                <SourceCard key={src.id} source={src} />
                              ))}
                            </div>
                          ) : (
                            <div className="text-xs text-stone-400">
                              议题「{topic?.name ?? dec.topicId}」的精选高赞知乎回答接入后将展示在此节点卡片下方。
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Curated Source Pool Footer */}
      {hasAnyCuratedSource && (
        <section className="mb-8 rounded-2xl border border-blue-100 bg-white p-5">
          <h3 className="font-serif-editorial mb-3 text-lg font-semibold text-stone-900">
            你经历的这些，知乎上真的有人经历过
          </h3>
          <div className="space-y-2.5">
            {payload.sources.map((item) => (
              <SourceCard
                key={item.source.id}
                source={item.source}
                index={item.index}
              />
            ))}
          </div>
        </section>
      )}

      {/* Kanshan Farewell */}
      <section className="mb-10 flex items-start gap-4 rounded-2xl border border-stone-200 bg-white p-6">
        <KanshanAvatar mood="warm" size="md" />
        <div>
          <div className="mb-1 text-xs font-medium text-stone-500">
            刘看山的告别
          </div>
          <p className="leading-7 text-stone-800">{memoir.farewell}</p>
        </div>
      </section>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleRestart}
          className="cursor-pointer rounded-xl bg-stone-900 px-6 py-3 text-sm font-medium text-white transition hover:bg-stone-800"
        >
          再走另一种人生
        </button>
      </div>
    </main>
  );
}
