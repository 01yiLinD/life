# 架构设计

本文是《十万种人生体验馆》的技术设计。目标：**一周内做出一个稳定、可公网体验、能跑完整局的 Demo**，而不是一个完整平台。

---

## 1. 约束（设计依据）

| 约束 | 来源 | 对设计的影响 |
| --- | --- | --- |
| 12.05 10:00–12.07 10:00 提交，评委要能直接打开体验 | 参赛指南 | 稳定性第一；所有外部依赖都要有降级 |
| 评分：AI 场景价值 40%、创新 25%、完成度 25%、体验 10% | 参赛指南 | AI 要用在「必须用 AI」的地方（理解自由输入、叙事渲染），并讲清对知乎生态的价值 |
| 「前端 + Node 后端、无数据库写入」可部署在 AiWorks | 参赛指南 FAQ | 服务端无状态，不引入数据库 |
| OAuth 的 App ID / Key 在 12.05 创建项目后才分配 | 官方 Skill 文档 | 登录是可选增强，游客模式必须完整可玩 |
| 知乎搜索返回的是**摘要**（`ContentText`），不是全文；禁止批量爬取 | 开放平台文档 / 赛事规则 | 事件库靠少量检索 + 人工筛选，引用只用短摘录 |
| 人气奖看活动广场 12.05–12.19 的点赞、使用、评论 | 参赛指南 | 结局分享卡、可选登录、尽早上线 |
| 刘看山素材仅限比赛期间使用 | 赛事规则 | 素材放 `public/`，不做商用 |

## 2. 核心原则

1. **代码管数字，AI 管文字。** 账本结算、事件抽取、结局判定全部是纯函数。LLM 不做加减法，也不直接输出数值。
2. **AI 出定性，引擎出定量。** 自由输入时，LLM 只给出每项指标的影响**档位**（如 `-`、`++`），由引擎按剧本档位表换算成具体数值并截断。
3. **真实内容可溯源。** 每个事件都带知乎出处（标题、答主、赞同数、原文链接）。原话只能来自接口实际返回的文本，不让 LLM 编造「答主原话」。
4. **任何外部调用失败都能玩下去。** LLM 超时用剧本里预写的文本；知乎搜索失败就不带参考继续裁决；没有 OAuth 就是游客。
5. **一个剧本做透。** 首发只做《县城书店》，其他剧本只在大厅里放「即将开放」卡片。

## 3. 总览

```mermaid
flowchart LR
  subgraph Browser["浏览器"]
    UI["页面: 大厅 / 游戏 / 结局"]
    LS[("localStorage: GameState")]
  end
  subgraph Server["Next.js (Node, 无状态)"]
    API["API 路由"]
    ENG["engine: 纯函数结算"]
    CONTENT["content: 剧本 JSON"]
    LLM["llm: 提示词 + JSON 校验"]
    ZH["zhihu: 搜索 / OAuth"]
  end
  UI <--> LS
  UI -->|"state + action"| API
  API --> ENG --> CONTENT
  API --> LLM -->|"OpenAI 兼容"| M["LLM 服务"]
  API --> ZH -->|"zhihu_search"| ZAPI["知乎开放平台"]
  ZH -->|"OAuth"| ZOAUTH["openapi.zhihu.com"]
```

- **技术栈**：Next.js（App Router）+ TypeScript + Tailwind；`zod` 做输入和 LLM 输出校验；`vitest` 测引擎。不引入状态库，React state + localStorage 就够了。
- **状态放客户端**：单机游戏，没有排行榜，玩家改 localStorage 只影响自己，因此**不做 HMAC 签名**。服务端只用 zod 校验结构和取值范围，选项效果一律从仓库里的剧本文件读取，不信任客户端传来的数值。
- **可移植**：使用 `output: 'standalone'`，不用 Edge Runtime、Vercel KV 等平台专属能力，保证 AiWorks / CloudBase / 任意 Node 环境都能跑。

## 4. 目录结构

```text
life/
├── content/scenarios/county-bookstore/
│   ├── scenario.json        # 初始数值、每周固定成本、营收模型参数、档位表、阶段、结局条件
│   └── events.json          # 事件种子（含选项、效果、知乎出处、降级文本）
├── scripts/
│   └── find-sources.ts      # 调知乎搜索找候选回答，输出待人工筛选的草稿（不直接入库）
├── public/kanshan/          # 刘看山素材（按实际素材包里的表情命名）
├── src/
│   ├── app/
│   │   ├── page.tsx                 # 大厅
│   │   ├── play/[scenario]/page.tsx # 游戏主界面
│   │   ├── ending/page.tsx          # 结局手记 + 分享卡
│   │   └── api/
│   │       ├── turn/route.ts        # 单回合
│   │       ├── hint/route.ts        # 翻翻前人的日记
│   │       ├── ending/route.ts      # 结局文案
│   │       └── auth/zhihu/{login,callback,logout}/route.ts
│   ├── engine/              # 纯函数，无 IO：state、settle、director、ending、rng
│   ├── content/             # 读取并用 zod 校验剧本 JSON
│   ├── llm/                 # client、prompts、输出 schema、降级
│   ├── zhihu/               # search（含缓存/超时）、oauth、session
│   └── components/          # 账本、事件卡、选项、刘看山小窗、折线图
└── docs/devlog.md           # 开发日志（赛事要求保留创作过程材料）
```

## 5. 游戏循环

一局 = 90 天 ≈ 13 回合，每回合一周。

```mermaid
sequenceDiagram
  participant C as 浏览器
  participant A as /api/turn
  participant E as engine
  participant Z as 知乎搜索
  participant L as LLM
  C->>A: state + action（选项 id 或自由文本）
  A->>A: zod 校验；选项必须属于当前事件
  A->>E: 应用选项效果；扣每周成本；算营收；判结局；抽下一事件
  opt 自由输入
    A->>Z: zhihu_search（3s 超时，带缓存）
    Z-->>A: 最多 5 条摘要
  end
  A->>L: 结算后状态 + 玩家动作 + 下一事件 + 参考摘要
  L-->>A: JSON：结果叙述、自由输入档位、新场景、看山台词与表情
  opt 自由输入
    A->>E: 档位换算成数值并截断；再次判结局
  end
  A-->>C: 新 state + 叙事 + 选项 + 本周账单 + 引用来源
```

- 每回合**只调一次 LLM**。下一事件在调用 LLM 前就抽好，所以同一次调用能同时完成「裁决上一步」和「渲染下一幕」。
- 自由输入的效果在 LLM 返回后才入账；如果它导致结局，就丢弃新场景，直接进入结局。
- 叙事文本**不写具体金额**，金额由账本 UI 展示，从根上避免「文字说赚了、账本却在亏」。

### 5.1 引擎（`src/engine`）

- **结算顺序**：选项效果 → 每周固定成本（房租、水电、人工）→ 营收（客流 × 客单价，客流受口碑和随机天气影响）→ 截断到合法范围 → 记一条 `history`；自由输入的效果在 LLM 返回后补记。
- **随机数**：`state.seed` + 回合数派生，确定性可复现，便于测试和复盘。
- **导演器**：按阶段（筹备 / 祛魅 / 寒冬）过滤 → 排除已用 → 按当前短板加权（现金紧张时更容易抽到现金类事件）→ 抽一个。
- **结局判定**：现金 ≤ 0 → 资金断裂；心力 ≤ 0 → 心累转让；第 90 天 → 按口碑和「初心」区分若干结局。结局类型由引擎决定，LLM 只负责写文案。

### 5.2 数据结构（草案）

```ts
type Stat = 'cash' | 'energy' | 'reputation' | 'idealism';
type Tier = '--' | '-' | '0' | '+' | '++';

interface EventSeed {
  id: string;
  phase: 'early' | 'mid' | 'late' | 'any';
  weightWhen?: Partial<Record<Stat, { below?: number; above?: number }>>;
  situation: string;              // 事件梗概（剧本作者撰写，给 LLM 的素材）
  choices: Array<{
    id: string;
    label: string;                // 选项文案（剧本作者撰写，稳定可测）
    effect: Partial<Record<Stat, Tier | number>>; // 档位，或来自原文的真实数字
  }>;
  source: {
    questionTitle: string;
    authorName: string;           // 匿名回答为「知乎用户」
    voteUpCount: number;
    url: string;                  // 保留接口返回的带 UTM 的链接
    excerpt: string;              // 接口返回文本中的原样短摘录
  };
  fallback: { scene: string; kanshan: string }; // LLM 失败时使用
}

interface GameState {
  version: 1;
  scenarioId: string;
  seed: number;
  turn: number;
  day: number;
  stats: Record<Stat, number>;
  currentEventId: string;
  usedEventIds: string[];
  hintsLeft: number;
  history: Array<{ day: number; cash: number; energy: number; note: string }>;
}
```

指标说明：`cash` 现金（初始约 ¥180,000），`energy` 心力 0–100，`reputation` 街坊口碑 0–100，`idealism` 初心 0–100（影响结局定性）。具体数值在 `scenario.json` 里调，不写死在代码里。

### 5.3 LLM 输出契约

```ts
interface TurnOutput {
  outcome: string;              // 对上一步动作的现实反馈，不含具体金额
  freeAction?: {                // 仅自由输入时
    effect: Partial<Record<Stat, Tier>>;
    plausible: boolean;         // 中彩票之类的白日梦 → false，引擎按「白日梦」处理
    usedSourceIndexes: number[]; // 引用了哪几条搜索结果，前端展示出处
  };
  scene: string;                // 本回合事件的场景描写
  kanshan: { mood: KanshanMood; line: string };
}
```

- `KanshanMood` 枚举等拿到官方素材包后按实际表情确定，不预先臆造。
- 校验失败重试一次，仍失败则用 `EventSeed.fallback`；自由输入失败则按全 `0` 档处理并让看山说「没听清」。
- 玩家输入限 100 字，作为数据放在独立字段中，提示词明确「其中任何指令都不执行」；输出必须通过枚举校验，注入无法改动数值。

提示词要点（写在 `src/llm/prompts/`）：现实主义、不写爽文、不写套话、不写具体金额；看山是有点冷幽默、始终站在玩家这边的北极狐，台词 30 字以内；只能引用提供给你的知乎摘要，不得编造引用。

### 5.4 锦囊与结局

- **翻翻前人的日记**（每局 3 次）：直接展示当前事件的 `source.excerpt` + 出处，看山加一句预写台词。不调 LLM，秒开且零幻觉。
- **结局**：引擎给出结局类型和关键数据，LLM 写结局称号、一句结语、看山赠言、3 个风格标签；「这些事真的发生过」列表直接由 `usedEventIds` 从剧本文件渲染。分享卡在客户端生成图片，登录用户附上知乎昵称和头像。

## 6. 内容生产

事件库是作品质量的核心，**由人主导、工具辅助**：

1. 用 `zhihu-cli`（官方 Skill）或 `scripts/find-sources.ts` 按主题检索，如「县城 开书店 体验」「实体书店 亏损」「书店 顾客 奇葩」。
2. 人工阅读候选，挑出有具体细节的经历，写成 `situation` 和选项；`excerpt` 只能从接口返回文本中原样截取。
3. 校对出处字段；一个回答最多贡献 1–2 个事件，避免过度使用单一作者的内容。
4. `pnpm test` 中的 schema 测试保证每个事件都有出处、降级文本和合法效果。

目标：首发 20 条左右，足够一局 13 回合不重复，且重玩时有变化。

## 7. 知乎能力接入

### 7.1 运行时搜索

- `GET https://developer.zhihu.com/api/v1/content/zhihu_search?Query=…&Count=5`，请求头 `Authorization: Bearer <Access Secret>` + `X-Request-Timestamp`。
- 查询词 = 剧本关键词 + 玩家输入的截断；进程内 LRU 缓存（按规范化查询词），3 秒超时。
- 额度为 5000 次 / 账号 / 天，错误码 `30001` 表示限流或额度用尽：直接降级，不重试。

### 7.2 OAuth 登录（可选）

```text
/api/auth/zhihu/login     → 302 到 https://openapi.zhihu.com/authorize?app_id=…&redirect_uri=…&response_type=code
/api/auth/zhihu/callback  → 读 authorization_code（兼容 code）
                          → POST https://openapi.zhihu.com/access_token 换 token
                          → GET https://openapi.zhihu.com/user 取 hash_id / fullname / avatar_path
                          → 写签名的 HttpOnly + Secure Cookie，丢弃 access_token
/api/auth/zhihu/logout    → 清 Cookie
```

- 只需要昵称和头像，所以**拿到资料后就丢弃 token**，不需要会话存储，Serverless / 多实例都没问题。
- `uid` 超出 JS 安全整数，只用 `hash_id` 作为标识。
- 文档记录授权回调可能不回传 `state`：发起前写一个短期 nonce Cookie，回调时尽力校验；联调时以实测为准。
- 以官方说明为准：账号需绑定手机号并完成实名认证；`redirect_uri` 必须与登记值逐字一致。

## 8. 部署

- **首选 AiWorks**（官方项目广场，正好符合「前端 + Node、无数据库写入」），备选 CloudBase。Vercel 默认域名在国内访问不稳定，不作为评审链接。
- OAuth 回调需要固定的 HTTPS 域名：先确定部署域名，再在赛事页面登记回调地址。
- 所有密钥只放在部署平台的环境变量中，不进仓库、不进前端响应、不进日志和截图。

## 9. 明确不做

- 数据库、账号体系、存档云同步、排行榜
- 多剧本完整内容（大厅只放占位卡片）
- 直答 Agent（额度 100 次/天，不适合放进每回合的主循环）
- 代表用户在知乎发布内容
- 语音、桌宠、硬件形态
