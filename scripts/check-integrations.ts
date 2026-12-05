import { loadContent } from '../src/content';
import { buildStageReviewPayload, createInitialLifeState } from '../src/engine';

async function main() {
  const base = process.argv[2] ?? 'http://localhost:3000';
  const content = loadContent();
  const state = createInitialLifeState({ seed: 42, name: '联通测试',
    origin: { hometown: 'county', family: 'normal', familyTag: 'only_child', cohort: 2026, gender: 'm' },
    allocation: { health: 3, ability: 3, mood: 3, bonds: 3 }, content });
  async function post(path: string, body: unknown) {
    const response = await fetch(new URL(path, base), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  const ask = await post('/api/ask', { topicId: 'major_choice', hometownLabel: '县城',
    originSummary: '用于联通测试的虚拟起点', age: 22, eventTitle: '毕业选择' });
  console.log('知乎检索层级:', ask.tier, '来源数:', ask.sources?.length, '问看山使用 LLM:', ask.usedLlm);
  const review = await post('/api/review', buildStageReviewPayload(state, 'study', content));
  console.log('复盘来源:', review.source);
  if (!String(ask.tier).startsWith('realtime_') || review.source !== 'llm') {
    console.log('当前至少一个服务使用了降级，请检查服务端环境变量、网络、模型名和额度。HTTP 200 不等于上游已联通。');
    process.exitCode = 1;
  }
}
main().catch(() => {
  console.error('联通检查未完成，请确认本地服务器已启动且端口正确。未输出凭证或服务端原始错误。');
  process.exitCode = 1;
});
