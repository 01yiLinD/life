import type { MemoirPayload, StageReviewPayload } from '@/engine/summary';
import type {
  KanshanMood,
  Memoir,
  SourceRef,
  StageId,
  StageReview,
} from '@/engine/types';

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
    ? `之前你曾对我说「${payload.previousReply}」，这一路走下来，多少也能看见那句话的影子。`
    : payload.stageChats && payload.stageChats.length > 0
      ? `还记得你在 ${payload.stageChats[0].age} 岁停下来跟我聊过「${payload.stageChats[0].userText}」，转眼这一程也翻篇了。`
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

    const cites = payload.sources
      .filter((s) => decs.some((d) => d.topicId === s.topicId))
      .map((s) => s.index)
      .slice(0, 2);

    const citeTag = cites.length > 0 ? ` [${cites[0]}]` : '';
    const summary =
      decs.length > 0
        ? decs
            .slice(0, 2)
            .map(
              (d, idx) =>
                `${d.age} 岁面对「${d.title}」，你选了「${d.choice}」。${d.outcome}${idx === 0 ? citeTag : ''}`,
            )
            .join('')
        : `在「${STAGE_TITLES[stage]}」这段时间里，日子按部就班地往前流动。`;

    chapters.push({
      stage,
      text: summary,
      cite: cites.length > 0 ? cites : undefined,
    });
  }

  // Build parallel life reflection ("未走之路") grounded in a real curated Zhihu source
  const pivotWithUnchosen = [...payload.decisions]
    .reverse()
    .find((d) => d.unchosen && d.unchosen.length > 0);

  let parallelNote: Memoir['parallelNote'];
  if (pivotWithUnchosen && pivotWithUnchosen.unchosen?.[0]) {
    const matchedSources = payload.sources.filter(
      (s) => s.topicId === pivotWithUnchosen.topicId,
    );
    const altSource =
      matchedSources[matchedSources.length - 1] ?? payload.sources[0];

    if (altSource) {
      parallelNote = {
        text: `偶尔也会想，如果 ${pivotWithUnchosen.age} 岁在「${pivotWithUnchosen.title}」的路口，你没选「${pivotWithUnchosen.choice}」，而是走向「${pivotWithUnchosen.unchosen[0]}」，人生会翻开哪一页？知乎上走过同一道题的人留过真实的切片 [${altSource.index}]——其实没有哪条路全是坦途，只是换了一套风景和代价。`,
        cite: [altSource.index],
      };
    } else {
      parallelNote = {
        text: `如果 ${pivotWithUnchosen.age} 岁面对「${pivotWithUnchosen.title}」时，你选了「${pivotWithUnchosen.unchosen[0]}」，也许会认识另一群人、操心另一本账。但人生无法双开，你把选定的这一条走完了，这就够了。`,
      };
    }
  }

  const lastPlayerQuote =
    [...payload.stageReviews].reverse().find((r) => r.playerReply)?.playerReply ??
    payload.chatHighlights?.[payload.chatHighlights.length - 1]?.userText;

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
    parallelNote,
    textureLine: `这一路走下来，你的底色更接近「${payload.texture.name}」——每一次取舍，都在替你画出轮廓。`,
    farewell: isEarly
      ? '走得匆忙了些，但你认真生活过。歇一歇吧，有空再来走另一条路。'
      : lastPlayerQuote
        ? `还记得你在路上对我说过「${lastPlayerQuote}」。这本手记先合上到这里，真实的人生还在窗外，祝你下一次站在路口时心里更笃定。`
        : '这本手记先合上到这里。真实的人生还在外面，祝你下一次站在路口时，心里更笃定一点。',
  };
}

export function fallbackAskText(params: {
  topicName: string;
  sources: SourceRef[];
  hometownLabel: string;
  choices?: string[];
}): string {
  const choiceHint =
    params.choices && params.choices.length >= 2
      ? `眼前的「${params.choices[0]}」和「${params.choices[1]}」各有账要算：`
      : '';

  if (params.sources.length === 0) {
    return `关于「${params.topicName}」，知乎上暂时没翻到完全一致的切片。${choiceHint}结合你从${params.hometownLabel}出发的底牌，先想清楚最坏结果自己能不能兜住，再迈这一步。`;
  }
  const refs = params.sources.map((_, idx) => `[${idx + 1}]`).join('、');
  return `关于「${params.topicName}」，${choiceHint}我翻了几条走过这道坎的知乎过来人亲历（见 ${refs}）。每个人的底牌和承受力不同，不妨对照看看他们当年图什么、后来又在哪件事上付了代价。`;
}

export function fallbackChatReply(params: {
  age: number;
  stageName: string;
  trackName: string;
  statSummary: string;
  userMessage: string;
  mode?: 'free_chat' | 'review_reply';
}): { reply: string; mood: KanshanMood } {
  const msg = params.userMessage;

  if (params.mode === 'review_reply') {
    return {
      reply: `「${msg}」——这句话我替你记在页边了。等过上十来年再回头翻，看看那时候的你会不会改口。`,
      mood: 'warm',
    };
  }

  if (/累|崩|难|压|焦虑|顶不住|歇/.test(msg)) {
    return {
      reply: `${params.age} 岁这一段在「${params.trackName}」里扛着确实不容易。实在撑不住就在今年主动做次运动调理，或者把重心往「放慢生活」拨一拨，人先稳住要紧。`,
      mood: 'concerned',
    };
  }
  if (/钱|投资|穷|存款|房|买/.test(msg)) {
    return {
      reply: `账面上的安全感得慢慢垫。${params.age} 岁这会儿手头要是紧就先稳健储蓄，别在心慌的时候乱下重注；手头宽裕了再拿余钱试水也不迟。`,
      mood: 'thinking',
    };
  }
  if (/家|父母|爸妈|陪|孤独|朋友/.test(msg)) {
    return {
      reply: `忙起来最容易把最亲近的人排在日程最后。趁今年还有空档，主动抽个周末陪父母吃顿饭或者约老友坐坐，心气一下子就会顺很多。`,
      mood: 'warm',
    };
  }
  if (/错|后悔|选|冒险/.test(msg)) {
    return {
      reply: `站在 ${params.age} 岁回头看，每个路口都像少了点剧透。但你当时也是拿手头仅有的筹码在选——「${params.stageName}」还在往前走，后面的日常还能慢慢往回找补。`,
      mood: 'wry',
    };
  }
  if (/状态|怎么|建议|看/.test(msg)) {
    return {
      reply: `你现在 ${params.age} 岁，底盘大致是：${params.statSummary}。不用要求五项全满，挑这一两年最怕掉链子的那一项护住就行。`,
      mood: 'thinking',
    };
  }
  return {
    reply: `听见了。${params.age} 岁在「${params.trackName}」走着，能停下来把心事说出口本身就是松绑。我在这儿陪你记着，咱们慢慢往下走。`,
    mood: 'calm',
  };
}
