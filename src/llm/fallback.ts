import type { MemoirPayload, StageReviewPayload } from '@/engine/summary';
import type { Memoir, SourceRef, StageId, StageReview } from '@/engine/types';

const STAGE_QUESTIONS: Record<StageId, string> = {
  study: '如果把这几年重新过一遍，你最想留住的是哪一段？',
  early_career: '刚走上社会这几年，哪一次决定最出乎你意料？',
  thirties: '在稳妥和变化之间，你觉得自己偏向哪一边多一点？',
  midlife: '回头看这十来年，什么东西比你当初以为的更重要？',
  late: '如果给年轻时的自己递一张纸条，你会写哪几个字？',
};

const STAGE_TITLES: Record<StageId, string> = {
  study: '走出校园之前',
  early_career: '落脚的这几年',
  thirties: '三十岁的分岔口',
  midlife: '承重的中年',
  late: '慢下来的日子',
};

export function fallbackStageReview(payload: StageReviewPayload): StageReview {
  const firstDec = payload.decisions[0];
  const lastDec = payload.decisions[payload.decisions.length - 1];

  const decisionNote = firstDec
    ? lastDec && lastDec !== firstDec
      ? `这一段里，你在 ${firstDec.age} 岁面对「${firstDec.title}」时选了「${firstDec.choice}」，后来在 ${lastDec.age} 岁又经历了「${lastDec.title}」。`
      : `这一段里，最让人记住的是 ${firstDec.age} 岁面对「${firstDec.title}」时，你选了「${firstDec.choice}」。`
    : `这一段没有惊天动地的转折，你在「${payload.trackName}」的节奏里默默走过了几年。`;

  const replyEcho = payload.previousReply
    ? `上一回你说过「${payload.previousReply}」，这一路走下来，多少也能看见那句话的影子。`
    : '';

  return {
    title: STAGE_TITLES[payload.stage] ?? `${payload.stageName}这几年`,
    review: `${decisionNote}${replyEcho}从这段开头走到结尾，你的状态变成了：${payload.statChanges}。每一笔账都不是白算的，后面的路还会接着这些选择往下长。`,
    aside: '别急着给这段打分，很多选择要过五年才看得清值不值。',
    question: STAGE_QUESTIONS[payload.stage] ?? '这一段里，哪件事最让你松了一口气？',
    mood: payload.decisions.length > 0 ? 'thinking' : 'calm',
  };
}

export function fallbackMemoir(payload: MemoirPayload): Memoir {
  const stageOrder: StageId[] = [
    'study',
    'early_career',
    'thirties',
    'midlife',
    'late',
  ];

  const chapters: Memoir['chapters'] = [];
  for (const stage of stageOrder) {
    const decs = payload.decisions.filter((d) => d.stage === stage);
    const rev = payload.stageReviews.find((r) => r.stage === stage);
    if (decs.length === 0 && !rev && stage !== 'study') continue;

    const summary =
      decs.length > 0
        ? decs
            .slice(0, 2)
            .map((d) => `${d.age} 岁面对「${d.title}」，你选了「${d.choice}」。${d.outcome}`)
            .join('')
        : `在「${STAGE_TITLES[stage]}」这段时间里，日子按部就班地往前流动。`;

    const cites = payload.sources
      .filter((s) => decs.some((d) => d.topicId === s.topicId))
      .map((s) => s.index)
      .slice(0, 2);

    chapters.push({
      stage,
      text: summary,
      cite: cites.length > 0 ? cites : undefined,
    });
  }

  const isEarly = payload.ended.reason === 'health';

  return {
    title: isEarly
      ? `${payload.name}的手记：停在 ${payload.ended.age} 岁`
      : `${payload.name}的四十余年`,
    epitaph: isEarly
      ? `这一生停在了 ${payload.ended.age} 岁，来过的痕迹都留在了做过的选择里。`
      : `从 18 岁走到 ${payload.ended.age} 岁，没有完美答案，但每一步都算数。`,
    chapters:
      chapters.length > 0
        ? chapters
        : [
            {
              stage: 'study',
              text: `从${payload.originSummary}出发，你在平静的日常里走完了这一程。`,
            },
          ],
    textureLine: `这一路走下来，你的底色更接近「${payload.texture.name}」——每一次取舍，都在替你画出轮廓。`,
    farewell: isEarly
      ? '走得匆忙了些，但你认真生活过。歇一歇吧，有空再来走另一条路。'
      : '这本手记先合上到这里。真实的人生还在外面，祝你下一次站在路口时，心里更笃定一点。',
  };
}

export function fallbackAskText(params: {
  topicName: string;
  sources: SourceRef[];
  hometownLabel: string;
}): string {
  if (params.sources.length === 0) {
    return `关于「${params.topicName}」，知乎上暂时没翻到和你完全一样的经历。结合你从${params.hometownLabel}出发的底牌，先算清楚最坏情况自己能不能兜住，再决定要不要迈这一步。`;
  }
  const refs = params.sources.map((_, idx) => `[${idx + 1}]`).join('、');
  return `关于「${params.topicName}」，我翻了几条走过这条路的过来人分享（见 ${refs}）。每个人的筹码和底线不同，不妨对照着看看他们当年最看重什么、又后悔过什么。`;
}
