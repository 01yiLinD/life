import type {
  Choice,
  Delta,
  GameContent,
  KanshanMood,
  LifeState,
  StageId,
} from './types';

export interface ChoiceEchoResult {
  comment: string;
  mood: KanshanMood;
}

const ECHO_POOLS = {
  healthCost: [
    '拿身体换筹码的事，年轻时账面好看，记得过两年给自己补回来。',
    '这一步走得挺狠，先记一笔账，后面得留点时间喘气。',
    '拼一把没问题，但别把油门焊死。',
  ],
  wealthForPeace: [
    '少赚一点换心里踏实，这笔账不算亏。',
    '把步子放慢一点，人能睡个好觉比什么都强。',
    '钱少进一点，日子收回自己手里一点，挺公平。',
  ],
  bondsGain: [
    '关键时刻往身边人靠一靠，以后回头看，这一步会很暖。',
    '有些路一个人走得快，但有人同行才走得远。',
    '把时间分给在乎的人，从来不算浪费。',
  ],
  riskForward: [
    '选了更险的那条岔路。成不成另说，至少以后不用猜「如果当年试了会怎样」。',
    '往未知里迈了一步，手心出点汗是正常的。',
    '敢在路口拐弯的人，看到的风景总会不太一样。',
  ],
  steadyAnchor: [
    '先把脚跟站稳，不贪大，很多时候反而是最聪明的走法。',
    '选了更稳妥的一边。平淡不是退缩，是把底盘扎牢。',
    '把不确定性关在门外一点，今晚能睡得更沉些。',
  ],
  awayBound: [
    '行李箱一拉，故乡就成了身后那个词。往前走吧，别怕孤单。',
    '去更远的地方碰碰运气，年轻或者不甘心的时候，总得试这么一次。',
  ],
  homeBound: [
    '把坐标收回到熟悉的地方，烟火气会替你接住很多疲惫。',
    '往回走需要一点承认边界的坦然，这其实比硬撑更难。',
  ],
  setback: [
    '结果没往最顺的那边落，但日子还在往下走，翻篇就好。',
    '生活偶尔会给个闷棍，别全怪刚才的选择，运气本来就占一半。',
    '这一步硌了一下脚，拍拍土，后面还有很长的路。',
  ],
  breakthrough: [
    '这一步踩实了，之前攒下的底气总算派上了用场。',
    '顺风的时候别急着飘，把今天攒下的好状态留住。',
    '难得选得顺手，结果也给面子，值得今晚加个菜。',
  ],
  neutral: [
    '落子无悔，至于这颗子后面长成什么势，交给时间去慢慢显影。',
    '成年人的选择题，很少有标准答案，走下去就对了。',
    '记下了。这一页翻过去，看看前面还有什么在等你。',
  ],
};

function pickByHash<T>(items: T[], hash: number): T {
  const idx = Math.abs(hash) % items.length;
  return items[idx];
}

export function pickChoiceEcho(params: {
  age: number;
  choice: Choice;
  delta: Delta;
  changedTrack: boolean;
}): ChoiceEchoResult {
  const { age, choice, delta, changedTrack } = params;
  const hash = age * 37 + choice.id.length * 13 + Math.round((delta.mood ?? 0) * 7);

  const dHealth = delta.health ?? 0;
  const dWealth = delta.wealth ?? 0;
  const dMood = delta.mood ?? 0;
  const dBonds = delta.bonds ?? 0;
  const dAbility = delta.ability ?? 0;
  const netGain = dHealth + dWealth + dMood + dBonds + dAbility;

  if (dHealth <= -4) {
    return {
      comment: pickByHash(ECHO_POOLS.healthCost, hash),
      mood: 'concerned',
    };
  }

  if (netGain <= -3 || (dMood <= -4 && dWealth <= 0)) {
    return {
      comment: pickByHash(ECHO_POOLS.setback, hash),
      mood: 'warm',
    };
  }

  if (dBonds >= 5 && dWealth <= 0) {
    return {
      comment: pickByHash(ECHO_POOLS.bondsGain, hash),
      mood: 'warm',
    };
  }

  if (dMood >= 3 && dWealth < 0) {
    return {
      comment: pickByHash(ECHO_POOLS.wealthForPeace, hash),
      mood: 'calm',
    };
  }

  if ((choice.lean?.away ?? 0) >= 2) {
    return {
      comment: pickByHash(ECHO_POOLS.awayBound, hash),
      mood: 'thinking',
    };
  }

  if ((choice.lean?.away ?? 0) <= -2) {
    return {
      comment: pickByHash(ECHO_POOLS.homeBound, hash),
      mood: 'warm',
    };
  }

  if ((choice.lean?.risk ?? 0) >= 2 || changedTrack) {
    return {
      comment: pickByHash(ECHO_POOLS.riskForward, hash),
      mood: 'wry',
    };
  }

  if ((choice.lean?.risk ?? 0) <= -2) {
    return {
      comment: pickByHash(ECHO_POOLS.steadyAnchor, hash),
      mood: 'calm',
    };
  }

  if (netGain >= 6) {
    return {
      comment: pickByHash(ECHO_POOLS.breakthrough, hash),
      mood: 'warm',
    };
  }

  return {
    comment: pickByHash(ECHO_POOLS.neutral, hash),
    mood: 'thinking',
  };
}

const AGE_MILESTONE_WHISPERS: Record<number, string> = {
  18: '十八岁，手里的牌刚发齐，怎么打都不算晚。',
  20: '二十岁出头，连迷茫本身都带着一点奢侈的年轻感。',
  22: '校园的围墙快走到头了，外面的风比想象中急一点，也大一点。',
  25: '二十五岁，第一次真切体会到时间和精力都是有额度的东西。',
  28: '奔三的前两年，同龄人的生活开始分出截然不同的时区。',
  30: '三十岁其实没有钟声，只是某天醒来，发现自己成了别人指望的大人。',
  35: '三十五岁这道坎，外界吵得很凶，但日子终归是一天一天具体过出来的。',
  40: '四十岁了，渐渐明白很多事不必非争个输赢，稳住基本盘就是本事。',
  45: '四十五岁，上有老下有小的年纪，记得偶尔把车停在路边自己静五分钟。',
  50: '知天命的年纪，前半生攒下的习惯和关系，都在慢慢显出回响。',
  55: '五十五岁，脚步慢下来之后，连窗外的树影都比年轻时清楚。',
  59: '快六十岁了，这一路摇摇晃晃走过来，你其实撑住了很多不容易的时刻。',
};

const STAGE_WHISPERS: Record<StageId, string[]> = {
  study: [
    '这几年试错成本最低，有空不妨做件和绩点无关的事。',
    '校园里的每个选择，当时看像天大的事，回头看都是铺垫。',
    '趁还没被账单追着跑，多给家里打个电话，或者攒点路费出去看看。',
    '书本教的是标准答案，接下来的几十年全是没有参考答案的开卷题。',
  ],
  early_career: [
    '刚落脚的几年最容易焦虑，先攒住自己随时能带走的本事。',
    '工资条和房租单夹击的年纪，偶尔请自己吃顿好的不算乱花钱。',
    '二十多岁的孤独很常见，大家都揣着差不多的心事在地铁里挤。',
    '如果觉得节奏太紧，在下面挑件小事犒劳下自己或家人也挺好。',
    '别急着和朋友圈里光鲜的那一页比，每个人都在背地里算自己的账。',
  ],
  thirties: [
    '三十岁后的选择题，很少有完全不付代价的选项。',
    '手头要是有了一点余粮，怎么打理它，往往决定了心里的安全垫有多厚。',
    '忙着往前赶路的时候，父母头上的白发是按年往外冒的，抽空回去看看。',
    '日子开始变得具体：柴米油盐、体检单、银行卡和身边那个人。',
    '能把普通的一天过得不拧巴，在三十多岁已经是很稀缺的能力了。',
  ],
  midlife: [
    '这一段肩上的担子重，别忘了给自己留一点透气孔。',
    '中年以后，体检报告比年终奖更值得你花心思盯着。',
    '老朋友见一面少一面，有空约出来喝杯茶，不用非得有事才联系。',
    '不用向所有人证明你能扛下一切，承认累了，歇一歇，不丢人。',
    '前半程拼命做加法，到了四十多岁，学会做减法反而更轻松。',
  ],
  late: [
    '风慢下来了，走过的每一年、善待过的每一个人都算数。',
    '不必再赶路了，去没去过的地方走走，或者在阳光底下发会儿呆。',
    '回头看二三十岁睡不着觉的那些槛，如今也不过是笔记里的两行字。',
    '平平安安、吃得下睡得着，就是这一段最好的消息。',
  ],
};

export function getRichKanshanWhisper(
  state: LifeState,
  content: GameContent,
): string {
  // 1. Immediate voluntary action feedback this year
  const latestLog = state.log[state.log.length - 1];
  if (latestLog && latestLog.age === state.age && latestLog.kanshanComment) {
    return latestLog.kanshanComment;
  }

  // 2. Immediate decision feedback this year
  const lastDecision = state.decisions[state.decisions.length - 1];
  if (lastDecision && lastDecision.age === state.age) {
    if (lastDecision.kanshanComment) {
      return lastDecision.kanshanComment;
    }
    if (state.stats.health <= 32) {
      return `刚走完「${lastDecision.eventTitle}」，记得先顾好身体。`;
    }
    return `刚才在「${lastDecision.eventTitle}」落了子，看看后面怎么长。`;
  }

  // 3. Critical stat warnings (urgent companion care)
  if (state.stats.health <= 26) {
    return '身体已经在亮红灯了，今年别硬撑，赶紧调理休息一下。';
  }
  if (state.stats.mood <= 26) {
    return '心里的弦绷得太紧了，出去透透气，或者找亲近的人聊两句吧。';
  }
  if (state.stats.wealth <= 16) {
    return '手头有点紧巴，大花销先缓一缓，稳住现金流要紧。';
  }
  if (state.stats.bonds <= 28 && state.age >= 30) {
    return '独来独往久了心里容易空，抽空联系一下家人或老朋友吧。';
  }

  // 4. Special age milestones
  const milestoneWhisper = AGE_MILESTONE_WHISPERS[state.age];
  if (milestoneWhisper) {
    return milestoneWhisper;
  }

  // 5. High-harmony moments
  if (state.stats.bonds >= 82 && state.stats.mood >= 72 && state.age % 3 === 0) {
    return '身边有人惦记、心里也松弛，这种普通的安稳其实挺难得的。';
  }

  // 6. Stage + Track contextual rotation without immediate repeats
  const trackName =
    content.tracks.find((t) => t.id === state.track)?.name ?? '';
  const pool = STAGE_WHISPERS[state.stage] ?? STAGE_WHISPERS.study;
  const idx = (state.age * 3 + state.decisions.length) % pool.length;
  const picked = pool[idx];

  if (state.age % 4 === 1 && trackName) {
    return `在「${trackName}」走着第 ${state.age} 岁的日子——${picked}`;
  }
  return picked;
}
