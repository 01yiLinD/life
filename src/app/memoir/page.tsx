'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { downloadShareCard } from '@/lib/share-card';
import { loadContent } from '@/content';
import {
  buildMemoirPayload,
  computeLifeBadges,
  computeTexture,
  ensureFinanceState,
  formatTemplate,
  formatWan,
  getMajorCategoryDef,
  getStudyRegionDef,
  getUniversityTierDef,
  getWealthTierLabel,
  pickBestSourcesForDecision,
} from '@/engine';
import type { LifeState, Memoir, MemoirPayload, StageId } from '@/engine';
import { fallbackMemoir } from '@/llm/fallback';
import { CitedText } from '@/components/CitedText';
import { KanshanAvatar } from '@/components/KanshanAvatar';
import { KanshanFigure } from '@/components/KanshanFigure';
import { LifeMap } from '@/components/LifeMap';
import { SourceCard } from '@/components/SourceCard';
import { StatBars } from '@/components/StatBars';
import { WealthLedgerCard } from '@/components/WealthLedgerCard';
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
  const [resolvedSources, setResolvedSources] = useState<
    MemoirPayload['sources'] | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [hideSensitive, setHideSensitive] = useState(false);
  const [highlightedCite, setHighlightedCite] = useState<number | null>(null);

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
        const data = (await res.json()) as {
          memoir: Memoir;
          sources?: MemoirPayload['sources'];
        };
        saveCachedMemoir(loaded.seed, data.memoir);
        setMemoir(data.memoir);
        if (data.sources && data.sources.length > 0) {
          setResolvedSources(data.sources);
        }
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

  const handleJumpToSource = (citeIndex: number) => {
    setHighlightedCite(citeIndex);
    const el = document.getElementById(`memoir-source-${citeIndex}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      setHighlightedCite((cur) => (cur === citeIndex ? null : cur));
    }, 2600);
  };

  if (!state || loading || !memoir) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f7fbff] px-4 text-center">
        <KanshanAvatar mood="thinking" size="lg" thinkingPulse />
        <div className="font-serif-editorial text-xl text-stone-900">
          刘看山正在整理你的《人生手记》…
        </div>
        <p className="text-xs text-stone-500">
          把这几十年的分岔口、你说过的话，和知乎过来人的声音串成一条时间尺
        </p>
      </main>
    );
  }

  const texture = computeTexture(state.lean);
  const finance = ensureFinanceState(state);
  const earnedBadges = computeLifeBadges(state, content, 4);
  const payload = buildMemoirPayload(state, content);
  const activeSources = resolvedSources ?? payload.sources;
  const sourceByIndex = new Map(activeSources.map((s) => [s.index, s]));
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
  const universityLabel = getUniversityTierDef(state.origin.universityTier)?.shortLabel;
  const studyRegionLabel = getStudyRegionDef(state.origin.studyRegion)?.label;
  const majorLabel = getMajorCategoryDef(state.origin.majorCategory)?.label;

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
    const safeBadges = hideSensitive
      ? earnedBadges.filter((b) => b.id !== 'against_the_grain')
      : earnedBadges;
    try {
      await downloadShareCard({
        seed: state.seed,
        name: state.name,
        memoirTitle: hideSensitive ? `${state.name}的人生手记` : memoir.title,
        details: [
          `${state.origin.cohort} 届`,
          hometownLabel,
          genderLabel,
          ...(!hideSensitive ? [`${familyLabel}家庭`, familyTagLabel] : []),
        ],
        badges: safeBadges,
        stats: state.stats,
        wealthLabel: getWealthTierLabel(state.stats.wealth, content),
        texture: texture.name,
        textureLine: hideSensitive
          ? `这一路走下来，你的底色更接近「${texture.name}」。`
          : memoir.textureLine,
        closing: hideSensitive
          ? '走过的每一年，都留下了自己的选择。'
          : memoir.epitaph,
        yearly: state.yearly,
        decisionAges: state.decisions.map((d) => d.age),
        finalAge,
        isEarly,
      });
    } catch {
      setExportError('图片保存失败，请重试或换一个浏览器。');
    } finally {
      setExporting(false);
    }
  };

  const hasAnyCuratedSource = activeSources.length > 0;
  const trackName =
    content.tracks.find((t) => t.id === state.track)?.name ?? state.track;

  // Match each decision card to the Zhihu answer that best fits the player's actual choice
  const decisionSourceMap = new Map<string, typeof content.topics[number]['sources']>();
  {
    const usedIds = new Set<string>();
    const countsByTopic = new Map<string, number>();
    for (const dec of state.decisions) {
      countsByTopic.set(dec.topicId, (countsByTopic.get(dec.topicId) ?? 0) + 1);
    }

    state.decisions.forEach((dec, idx) => {
      const key = `${dec.eventId}-${dec.age}-${idx}`;
      const matchedLive = activeSources
        .filter((s) => s.matchedEventId === dec.eventId)
        .map((s) => s.source);
      const totalForTopic = countsByTopic.get(dec.topicId) ?? 1;
      const picked = pickBestSourcesForDecision({
        decision: dec,
        content,
        trackName,
        extraSources: matchedLive,
        usedSourceIds: usedIds,
        limit: totalForTopic === 1 ? 2 : 1,
      });
      decisionSourceMap.set(key, picked);
    });
  }

  const parallelNote = memoir.parallelNote ?? fallbackMemoir(payload).parallelNote;
  const parallelSources = (parallelNote?.cite ?? [])
    .map((idx) => sourceByIndex.get(idx))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <main className="min-h-screen bg-[#f4f9ff] px-4 py-4 text-[#1a304c] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1680px]">
      {/* Memoir Title Header */}
      <header className="mb-4 flex flex-col gap-5 rounded-[26px] bg-gradient-to-r from-[#287ef0] via-[#368bf6] to-[#4c9bfa] px-6 py-7 text-white shadow-sm sm:flex-row sm:items-end sm:justify-between sm:px-9 sm:py-8">
        <div className="min-w-0 max-w-3xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-xs text-white/95 tabular-nums">
            {isEarly
              ? `这一生停在了 ${finalAge} 岁`
              : `18 岁 — ${finalAge} 岁 · 临近退休`}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-[42px] sm:leading-[1.15]">
            {memoir.title}
          </h1>
          <p className="mt-3 text-sm leading-7 text-white/90 sm:text-base">
            {memoir.epitaph}
          </p>
        </div>
        <div className="hidden shrink-0 text-right sm:block">
          <div className="font-mono text-xs tracking-[0.18em] text-white/65">
            LIFE MEMOIR
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tracking-tight text-white/95 tabular-nums">
            18 → {finalAge}
          </div>
        </div>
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
          {state.origin.gaokaoScore && universityLabel && (
            <span className="rounded bg-[#eaf3ff] px-2 py-0.5 text-xs text-[#1e4f8a] tabular-nums">
              高考 {state.origin.gaokaoScore} 分 · {studyRegionLabel ? `${studyRegionLabel} · ` : ''}
              {universityLabel}
              {majorLabel ? ` · ${majorLabel}` : ''}
            </span>
          )}
          <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-900">
            终局物质：{getWealthTierLabel(state.stats.wealth, content)}（净资产 {formatWan(finance.netWorthWan)}）
          </span>
        </div>

        <div className="mb-4">
          <StatBars stats={state.stats} finance={finance} content={content} />
        </div>

        <div className="mb-5">
          <WealthLedgerCard finance={finance} />
        </div>

        <div className="mb-5">
          <LifeMap state={state} />
        </div>

        {/* Earned Life Imprints / Badges */}
        {earnedBadges.length > 0 && (
          <div className="mb-5 rounded-xl border border-amber-200/80 bg-amber-50/45 p-4">
            <div className="mb-2.5 text-xs font-medium text-amber-900/80">
              本局点亮的人生印记
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {earnedBadges.map((badge) => (
                <div
                  key={badge.id}
                  className="rounded-lg border border-amber-200/90 bg-white px-3 py-2"
                >
                  <div className="text-xs font-semibold text-amber-950">
                    ✦ {badge.name}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-4 text-stone-600">
                    {badge.description}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="mb-4 cursor-pointer rounded-lg bg-[#2882f2] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1b71df] disabled:opacity-50"
        >
          {exporting ? '正在生成图片…' : '保存分享卡图片'}
        </button>
        {exportError && (
          <p role="alert" className="mb-3 text-sm text-red-700">
            {exportError}
          </p>
        )}

        {/* 4-Axis Life Texture */}
        <div className="rounded-xl border border-stone-200 bg-[#f7faff] p-4">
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
                  <span
                    className={
                      ax.pole === 'left' ? 'font-semibold text-stone-900' : ''
                    }
                  >
                    {ax.leftLabel}
                  </span>
                  <span
                    className={
                      ax.pole === 'right' ? 'font-semibold text-stone-900' : ''
                    }
                  >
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
              按时间顺序回看你走过的每一个分岔口、留下的对话，以及知乎上走过同一道坎的真实回答。
            </p>
          </div>
        </div>

        <div className="relative space-y-8 border-l-2 border-[#cbe2fd] pl-5 sm:pl-7">
          {stageOrder.map((stageId) => {
            const stageDef = content.stages.find((s) => s.id === stageId);
            const chapter = memoir.chapters.find((c) => c.stage === stageId);
            const stageDecisions = state.decisions.filter(
              (d) => d.stage === stageId,
            );
            const stageReview = state.reviews.find((r) => r.stage === stageId);
            const stageChats = (state.chats ?? []).filter(
              (c) => c.stage === stageId,
            );

            if (!chapter && stageDecisions.length === 0 && stageChats.length === 0) {
              return null;
            }

            const chapterCitedItems = (chapter?.cite ?? [])
              .map((idx) => sourceByIndex.get(idx))
              .filter((item): item is NonNullable<typeof item> => Boolean(item));

            return (
              <div key={stageId} className="relative">
                {/* Stage dot */}
                <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-[#2882f2] bg-[#f4f9ff] sm:-left-[35px]" />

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

                {/* Kanshan Stage Memoir Paragraph + Connected Zhihu Cite Pills */}
                {chapter && (
                  <div className="mb-4 rounded-xl border border-stone-200/80 bg-white p-4">
                    <p className="text-sm leading-7 text-stone-700">
                      <CitedText
                        text={chapter.text}
                        onSelectCite={handleJumpToSource}
                      />
                    </p>
                    {chapterCitedItems.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-2.5 text-[11px] text-stone-400">
                        <span>看山参照的过来人：</span>
                        {chapterCitedItems.map((item) => (
                          <button
                            key={item.index}
                            type="button"
                            onClick={() => handleJumpToSource(item.index)}
                            className="cursor-pointer rounded-full border border-[#c5defc] bg-[#e9f3ff] px-2 py-0.5 font-medium text-[#1f76e6] transition hover:bg-[#dbeaff]"
                          >
                            [{item.index}] @{item.source.authorName}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Stage Review Dialogue Memory */}
                {stageReview?.playerReply && (
                  <div className="mb-4 space-y-1.5 rounded-xl border-l-2 border-stone-500 bg-stone-100/75 px-3.5 py-2.5 text-xs text-stone-700">
                    <div>
                      <span className="font-medium text-stone-900">
                        当年你对看山说：
                      </span>
                      「{stageReview.playerReply}」
                    </div>
                    {stageReview.kanshanReply && (
                      <div className="text-stone-500">
                        <span className="font-medium text-stone-700">
                          看山当场回你：
                        </span>
                        {stageReview.kanshanReply}
                      </div>
                    )}
                  </div>
                )}

                {/* Night Chats Memory during this Stage */}
                {stageChats.length > 0 && (
                  <div className="mb-4 space-y-1.5 rounded-xl border border-stone-200/80 bg-[#f7faff] px-3.5 py-2.5 text-xs text-stone-600">
                    <div className="text-[11px] font-medium text-stone-400">
                      这一程你停下来和看山的闲聊
                    </div>
                    {stageChats.map((c, idx) => (
                      <div key={idx} className="leading-5">
                        <span className="font-mono text-stone-400 tabular-nums">
                          {c.age}岁
                        </span>{' '}
                        你说「{c.userText}」 · 看山回：「{c.kanshanReply}」
                      </div>
                    ))}
                  </div>
                )}

                {/* Timeline Decision Cards + Matched Zhihu High-Value Answers */}
                <div className="space-y-4">
                  {stageDecisions.map((dec) => {
                    const globalIdx = state.decisions.indexOf(dec);
                    const topic = content.topics.find((t) => t.id === dec.topicId);
                    const cardSources =
                      decisionSourceMap.get(`${dec.eventId}-${dec.age}-${globalIdx}`) ??
                      topic?.sources.slice(0, 1) ??
                      [];

                    const ev = content.events.find((e) => e.id === dec.eventId);
                    const unchosen =
                      dec.unchosenLabels ??
                      (ev
                        ? ev.choices
                            .filter((c) => c.id !== dec.choiceId)
                            .map((c) => formatTemplate(c.label, state, content))
                        : []);

                    return (
                      <div
                        key={`${dec.eventId}-${globalIdx}`}
                        className="rounded-xl border border-stone-200 bg-white p-4 shadow-2xs"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="rounded bg-[#2882f2] px-2 py-0.5 font-medium text-white tabular-nums">
                            {dec.age} 岁 · {dec.year} 年
                          </span>
                          {topic && (
                            <span className="text-[#1f76e6]">
                              知乎议题：{topic.name}
                            </span>
                          )}
                        </div>

                        <div className="mb-1 text-base font-semibold text-stone-900">
                          {dec.eventTitle}
                        </div>
                        <div className="mb-1 text-xs font-medium text-stone-700">
                          你的选择：{dec.choiceLabel}
                        </div>
                        {unchosen.length > 0 && (
                          <div className="mb-2 text-[11px] text-stone-400">
                            当年未选的另一边：{unchosen.join(' ／ ')}
                          </div>
                        )}
                        <p className="text-sm leading-6 text-stone-700">
                          {dec.outcomeLog}
                        </p>

                        {/* Curated Zhihu High-Value Answer Card(s) */}
                        <div className="mt-3.5 border-t border-stone-100 pt-3">
                          {cardSources.length > 0 ? (
                            <div className="space-y-2.5">
                              <div className="text-[11px] font-medium text-[#1f76e6]">
                                知乎上走过同一道坎的人这样说：
                              </div>
                              {cardSources.map((src) => {
                                const numbered = activeSources.find(
                                  (s) => s.source.id === src.id,
                                );
                                return (
                                  <SourceCard
                                    key={src.id}
                                    source={src}
                                    index={numbered?.index}
                                  />
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-xs text-stone-400">
                              议题「{topic?.name ?? dec.topicId}」的精选知乎回答接入后将展示在此节点卡片下方。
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

      {/* Parallel Life Counterfactual Reflection ("平行人生的回声 · 未走之路") */}
      {parallelNote && (
        <section className="mb-8 rounded-2xl border border-stone-300/80 bg-[#f7faff] p-6">
          <div className="mb-3 flex items-center gap-3">
            <KanshanAvatar mood="thinking" size="sm" />
            <div>
              <h3 className="font-serif-editorial text-lg font-semibold text-stone-900">
                平行人生的回声 · 如果当年选了另一边
              </h3>
              <p className="text-xs text-stone-500">
                刘看山替你对照了那条未走之路与知乎过来人的切片
              </p>
            </div>
          </div>

          <p className="mb-4 text-sm leading-7 text-stone-800">
            <CitedText
              text={parallelNote.text}
              onSelectCite={handleJumpToSource}
            />
          </p>

          {parallelSources.length > 0 && (
            <div className="space-y-2.5">
              {parallelSources.map((item) => (
                <SourceCard
                  key={item.source.id}
                  source={item.source}
                  index={item.index}
                  highlighted={highlightedCite === item.index}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Curated Source Pool Footer */}
      {hasAnyCuratedSource && (
        <section className="mb-8 rounded-2xl border border-blue-100 bg-white p-5">
          <h3 className="font-serif-editorial mb-1 text-lg font-semibold text-stone-900">
            你经历的这些，知乎上真的有人经历过
          </h3>
          <p className="mb-3.5 text-xs text-stone-500">
            手记与平行回声中引用的真实知乎回答索引（点击上方蓝色编号可直接定位至此）
          </p>
          <div className="space-y-2.5">
            {activeSources.map((item) => (
              <div key={item.source.id} id={`memoir-source-${item.index}`}>
                <SourceCard
                  source={item.source}
                  index={item.index}
                  highlighted={highlightedCite === item.index}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Kanshan Farewell */}
      <section className="mb-10 flex items-center gap-4 rounded-2xl border border-[#dceafa] bg-gradient-to-r from-[#f1f8ff] via-white to-[#eef6ff] p-6">
        <div className="h-24 w-24 shrink-0">
          <KanshanFigure
            mood="warm"
            activity="idle"
            variant="full"
            className="h-full w-full"
            label="刘看山向你挥手告别"
          />
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-[#547194]">
            刘看山的告别
          </div>
          <p className="leading-7 text-[#2b425e]">{memoir.farewell}</p>
        </div>
      </section>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleRestart}
          className="cursor-pointer rounded-xl bg-[#2882f2] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#1b71df]"
        >
          再走另一种人生
        </button>
      </div>
      </div>
    </main>
  );
}
