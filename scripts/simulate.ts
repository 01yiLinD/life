import { loadContent } from '../src/content';
import {
  advanceYear,
  createInitialLifeState,
  createRng,
  getAvailableChoices,
  resolveChoice,
  rollOrigin,
  STAT_KEYS,
} from '../src/engine';
import type { Focus, Origin, StatKey } from '../src/engine';

const content = loadContent();
const batchSize = Number(process.argv[2] ?? 600);
const seedOffset = Number(process.argv[3] ?? 0);
if (!Number.isInteger(batchSize) || batchSize < 1 || !Number.isInteger(seedOffset)) {
  throw new Error('Usage: pnpm simulate [positive batch size] [integer seed offset]');
}
const FOCUSES: Focus[] = ['grow', 'career', 'family', 'health', 'enjoy'];

function simulateOne(seed: number, fixedOrigin?: Origin) {
  const rng = createRng(seed);
  const origin = fixedOrigin ?? rollOrigin(content.origins, rng);
  let state = createInitialLifeState({
    seed,
    name: '模拟者',
    origin,
    allocation: { health: 3, ability: 3, mood: 3, bonds: 3 },
    content,
  });

  let guard = 0;
  while (!state.ended && guard < 100) {
    guard += 1;
    // Periodically switch focus like a real player
    if (guard % 5 === 0) {
      state = { ...state, focus: rng.pick(FOCUSES) };
    }
    const res = advanceYear(state, content, rng);
    state = res.state;
    if (res.happenings.event && !state.ended) {
      const available = getAvailableChoices(state, res.happenings.event).filter(
        (c) => !c.locked,
      );
      if (available.length > 0) {
        const picked = rng.pick(available);
        state = resolveChoice(
          state,
          res.happenings.event,
          picked.choice.id,
          content,
          rng,
        ).state;
      }
    }
  }
  return state;
}

function summarizeBatch(label: string, count: number, fixedOrigin?: Origin) {
  let earlyEndings = 0;
  let totalDecisions = 0;
  const sums: Record<StatKey, number> = {
    health: 0,
    wealth: 0,
    ability: 0,
    mood: 0,
    bonds: 0,
  };
  const eventCounts = new Map<string, number>();

  for (let i = 1; i <= count; i += 1) {
    const state = simulateOne(i * 7919 + 13 + seedOffset, fixedOrigin);
    if (state.ended?.reason === 'health') earlyEndings += 1;
    totalDecisions += state.decisions.length;
    for (const key of STAT_KEYS) {
      sums[key] += state.stats[key];
    }
    for (const id of state.seenEventIds) {
      eventCounts.set(id, (eventCounts.get(id) ?? 0) + 1);
    }
  }

  console.log(`\n=== ${label} (N=${count}) ===`);
  console.log(
    `提前落幕比例: ${((earlyEndings / count) * 100).toFixed(1)}% (${earlyEndings}/${count})`,
  );
  console.log(`平均抉择数: ${(totalDecisions / count).toFixed(2)}`);
  console.log(
    '终局维度均值:',
    STAT_KEYS.map((k) => `${k}=${(sums[k] / count).toFixed(1)}`).join('  '),
  );

  if (!fixedOrigin) {
    console.log('\n事件覆盖率:');
    for (const ev of content.events) {
      const hits = eventCounts.get(ev.id) ?? 0;
      const pct = ((hits / count) * 100).toFixed(1);
      const warn = hits === 0 ? '  <-- DEAD EVENT!' : '';
      console.log(`  ${ev.id.padEnd(24)} ${pct.padStart(5)}% (${hits})${warn}`);
    }
  }
}

summarizeBatch('加权随机起点', batchSize);
summarizeBatch('极端起点：农村 + 拮据', 150, {
  hometown: 'village',
  family: 'poor',
  familyTag: 'only_child',
  cohort: 2026,
  gender: 'm',
});
summarizeBatch('极端起点：一线 + 宽裕', 150, {
  hometown: 'tier1',
  family: 'wealthy',
  familyTag: 'parents_business',
  cohort: 2018,
  gender: 'f',
});
