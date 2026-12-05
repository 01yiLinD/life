/** One topic/query per invocation; candidates only, never writes content/. */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

async function main() {
  // Node's env parser avoids evaluating shell code and never prints credentials.
  const localEnv = resolve('.env.local');
  if (existsSync(localEnv)) process.loadEnvFile(localEnv);
  const topics = JSON.parse(readFileSync(resolve('content/topics.json'), 'utf8')) as
    Array<{ id: string; queries: string[] }>;
  const [topicId, queryIndex = '0'] = process.argv.slice(2);
  const topic = topics.find((entry) => entry.id === topicId);
  const index = Number(queryIndex);
  if (!topic || !Number.isInteger(index) || index < 0 || !topic.queries[index]) {
    console.error('用法：pnpm exec tsx scripts/find-sources.ts <topicId> [queryIndex]');
    console.error('议题：' + topics.map((entry) => entry.id).join(', '));
    process.exitCode = 1;
    return;
  }
  const secret = process.env.ZHIHU_ACCESS_SECRET;
  if (!secret) throw new Error('请在 .env.local 或环境变量配置 ZHIHU_ACCESS_SECRET。');
  const query = topic.queries[index].replaceAll('{hometown}', '').trim();
  const url = new URL('https://developer.zhihu.com/api/v1/content/zhihu_search');
  url.searchParams.set('Query', query);
  url.searchParams.set('Count', '5');
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${secret}`,
      'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
    },
    signal: AbortSignal.timeout(10000),
  });
  const payload: unknown = await response.json();
  // Inspect error envelopes before HTTP status, including nested platform errors.
  function rateLimited(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    return Object.entries(value).some(([key, child]) =>
      (/^code$/i.test(key) && String(child) === '30001') || rateLimited(child));
  }
  if (response.status === 429 || rateLimited(payload)) {
    throw new Error('知乎限流或额度用尽（30001 / 429），已停止，不重试。');
  }
  if (!response.ok) throw new Error(`知乎请求失败（HTTP ${response.status}）。`);
  const envelope = payload as { Code?: unknown; code?: unknown } | null;
  const code = envelope?.Code ?? envelope?.code;
  if (code === undefined || String(code) !== '0') {
    throw new Error('知乎返回非成功状态或未知格式，已停止，请检查鉴权与接口状态。');
  }
  // Keep the returned envelope and field names: do not guess undocumented fields.
  // ContentText is retained in full, removing only search highlight <em> tags.
  function clean(value: unknown, key = ''): unknown {
    if (typeof value === 'string') {
      if (/^url$/i.test(key)) return value; // preserve original UTM verbatim
      const text = value.replace(/<\/?em\b[^>]*>/gi, '');
      if (/^(authorname|author_name)$/i.test(key) &&
          (!text.trim() || ['匿名用户', '匿名', '匿名作者'].includes(text.trim()))) return '知乎用户';
      return text;
    }
    if (Array.isArray(value)) return value.map((entry) => clean(entry));
    if (value && typeof value === 'object') return Object.fromEntries(
      Object.entries(value).map(([field, entry]) => [field, clean(entry, field)]));
    return value;
  }
  console.log(JSON.stringify({ topicId, query, fetchedAt: new Date().toISOString(),
    note: '仅供人工筛选。excerpt 使用 ContentText 原样短摘录；缺失作者统一知乎用户；不得补造缺失字段；同一回答不跨议题复用。',
    response: clean(payload) }, null, 2));
}

main().catch((error: unknown) => {
  // Network errors can contain request details; only our controlled messages are shown.
  const message = error instanceof Error ? error.message : '';
  console.error(message.startsWith('请在') || message.startsWith('知乎')
    ? message : '检索失败，请检查网络或返回格式；未重试，未修改内容。');
  process.exitCode = 1;
});
