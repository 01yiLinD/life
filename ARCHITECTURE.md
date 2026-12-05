# 架构设计

《十万种人生体验馆》的技术设计。目标：**12.05 上线一个稳定、可公网体验、能完整走完一生的版本**。

---

## 1. 约束（设计依据）

| 约束 | 来源 | 对设计的影响 |
| --- | --- | --- |
| 12.05 10:00–12.07 10:00 提交，评委直接打开体验 | 参赛指南 | 稳定第一；所有外部依赖都要能降级 |
| 评分：AI 场景价值 40%、创新 25%、完成度 25%、体验 10% | 参赛指南 | AI 用在「必须用 AI」的地方：个性化复盘、人生手记、理解并归纳过来人的经验 |
| 「前端 + Node 后端、无数据库写入」可部署在 AiWorks | 参赛指南 FAQ | 服务端无状态，不引入数据库 |
| OAuth 的 App ID / Key 在 12.05 创建项目后才分配 | 官方 Skill 文档 | 登录是可选增强，游客模式必须完整可玩 |
| `zhihu_search` 返回摘要（`ContentText`）而非全文，每次最多 10 条，5000 次 / 账号 / 天；禁止批量爬取 | 开放平台文档、赛事规则 | 议题来源靠少量检索 + 人工精选；引用只用原样短摘录 |
| 人气奖看 12.05–12.19 活动广场的点赞、使用、评论 | 参赛指南 | 登记卡和手记都要能分享；尽早上线 |
| 刘看山素材仅限比赛期间使用 | 赛事规则 | 不商用 |

## 2. 核心原则

1. **代码管数值，AI 管叙事。** 维度变化、事件抽取、结果判定、人生纹理全部由纯函数计算。LLM 不输出、也不修改任何数值。
2. **题材写在数据里，引擎只认通用概念。** 引擎只知道「年龄、阶段、5 个维度、标签、轨道、重心、随机数」。大厂、考公、创业、回老家都是 `content/` 里的数据。
3. **真实内容可溯源。** 知乎引用只能来自接口实际返回的文本。LLM 只输出引用编号，摘录、答主和链接由代码按编号渲染。
4. **选择只改变可能性。** 选项给出带权重的结果分支，权重受维度影响，不保证结果。
5. **刘看山少而精。** 年份流动时保持安静，只在阶段结束和终局出场；抉择时按需召唤。
6. **任何外部调用失败都能玩下去。** LLM 失败用模板，搜索失败用离线来源，没有 OAuth 就是游客。

## 3. 总览

```mermaid
flowchart LR
  subgraph Browser["浏览器"]
    UI["开局 / 人生 / 暂停片刻 / 人生手记"]
    ENG["engine（纯 TS，种子随机）"]
    CONTENT["content（构建时打包的 JSON）"]
    LS[("localStorage: LifeState")]
  end
  subgraph Server["Next.js 路由（无状态）"]
    R1["/api/review"]
    R2["/api/memoir"]
    R3["/api/ask"]
    R4["/api/auth/zhihu/*"]
  end
  UI <--> ENG --> CONTENT
  UI <--> LS
  UI --> R1 & R2 & R3
  R1 & R2 & R3 --> LLM["LLM（OpenAI 兼容）"]
  R3 --> ZS["zhihu_search"]
  R4 --> OA["openapi.zhihu.com"]
```

- **技术栈**：Next.js（App Router）+ TypeScript + Tailwind；`zod` 校验内容、请求和 LLM 输出；`vitest` 做测试。
- **引擎在浏览器运行**：每年推进不发网络请求，流畅且服务端零负担。单机体验不需要防作弊。
- **服务端只做三件事**：拼提示词并调 LLM、代理知乎搜索（保护 Access Secret）、OAuth。
- **可移植**：`output: 'standalone'`，不使用 Edge Runtime、Vercel KV 等平台专属能力。

## 4. 人生阶段与节奏

| 阶段 `StageId` | 名称 | 年龄 | 典型抉择 |
| --- | --- | --- | --- |
| `study` | 求学 | 18–22 | 志愿（城市 / 专业）、大学恋爱、毕业去向：考研 / 考公 / 工作 / 出国 |
| `early_career` | 初入职场 | 23–29 | 留大城市还是回老家、大厂还是体制、裸辞 / 跳槽、催婚 |
| `thirties` | 而立分岔 | 30–37 | 结婚、买房、生娃、创业 / 副业、稳定还是涨薪 |
| `midlife` | 中年转折 | 38–49 | 35+ 被优化、转行、父母生病、孩子教育、婚姻危机、体检异常 |
| `late` | 渐入暮年 | 50–60 | 父母离去、孩子离家、提前退休 / 返聘、回乡、身体 |

- 每年自动推进约 3–5 秒，支持暂停、2× / 4×、「快进到下一个抉择」。
- 每个阶段 2–3 个抉择，全局 10–13 个；两次抉择至少间隔 2 年。
- 前 4 个阶段结束时各有一次「暂停片刻」（刘看山复盘）；60 岁或提前落幕后进入终局。
- 时长目标：开局 1 分钟 + 年份流动约 3 分钟 + 抉择约 4 分钟 + 复盘约 3 分钟 + 手记约 2 分钟 ≈ 13 分钟。

## 5. 开局：自选起点 + 自由加点

### 5.1 起点底牌（`Origin`）

默认由用户根据**自身真实情况自选**，使推演结果对本人具有参考意义；同时保留次要的「随机试试」按钮，方便二周目体验平行人生或快速试玩。界面提示数据仅保存在本地浏览器，不上传服务器。

| 底牌 | 取值（按大致现实比例加权） | 影响 |
| --- | --- | --- |
| 家乡 `hometown` | 一线 / 新一线与省会 / 地级市 / 县城 / 农村 | 初始财富和能力的基础值；「回老家」等事件的权重和叙事 |
| 家境 `family` | 拮据 / 普通 / 小康 / 宽裕 | 初始物质；危机时的托底（买房首付、创业失败后能否扛住） |
| 家庭标签 `familyTag` | 独生子女 / 有弟妹 / 父母体制内 / 父母做生意 / 留守长大 / 单亲 … | 解锁或加权特定事件 |
| 毕业年代 `cohort` | 2010 届 / 2018 届 / 2026 届 | 毕业那年 = 届别，18 岁 = 届别 − 4。决定事件的日历年份，以及阶段 1–2 的时代语境 |
| 性别 `gender` | 随机 | 少量事件的权重与叙事角度（如催婚、生育）；写法保持中性，不刻板化 |

**关于日历年份**：每个事件可以用 `when.year` 限定日历年份范围。贴合具体时代的事件（如互联网红利、房价快速上涨、考公热）只在对应年份出现。**2026 年之后的年份不写具体的时代预测**，只用通用事件和通用文案。例如 2010 届 60 岁时是 2052 年，那时的人生只讲人和家，不讲世界。

设定完成后生成一张**人生登记卡**：名字、家乡、家境、家庭标签、届别、性别，可分享（分享卡支持隐藏家境/家庭标签等偏隐私项）。

### 5.2 自由加点

- 底牌先决定 5 个维度的基础值（规则写在 `content/origins.json`）。
- 玩家再拿 **12 点**分给 `health` / `ability` / `mood` / `bonds`，每项最多 +6。
- **`wealth` 不能加点**，只由底牌决定。

## 6. 通用人生引擎

### 6.1 维度（均为 0–100）

| key | 名称 | 含义与主要影响 |
| --- | --- | --- |
| `health` | 健康 | 35 岁后自然衰减；高强度轨道每年会扣；**归零即提前落幕** |
| `wealth` | 物质 | 财务安全感**指数**，不是金额。用分档文案展示：捉襟见肘 / 勉强维持 / 小有积蓄 / 宽裕 / 无忧。买房、创业、出国等选项需要一定的物质门槛 |
| `ability` | 能力 | 学识与职业竞争力：考试、求职、晋升、转行成功的概率 |
| `mood` | 心态 | 幸福感：决定结局基调；过低时触发倦怠类事件 |
| `bonds` | 羁绊 | 与家人、伴侣、朋友的连结：婚恋结果、危机时的支持、晚年孤独 |

不使用货币，因此不存在任何行业的收支公式。

### 6.2 三类内容实体

- **轨道 `Track`**：读研、大厂、体制内、普通公司、创业、自由职业、回小城、待业 / 躺平、全职家庭、海外，约 10 条。每条定义每年的维度漂移、按年龄的变化（如大厂 35 岁后加 `layoff_risk` 标签）和流水文案池。
- **标签 `tags`**：`married`、`has_kid`、`homeowner`、`mortgage`、`left_hometown`、`parent_ill`、`divorced` … 事件靠标签决定能否出现，结果负责增删标签。
- **事件 `LifeEvent`**：出现条件 + 选项 + 概率结果，每个事件关联一个人生议题 `topicId`。

### 6.3 每年一步

```text
advanceYear(state, content, rng) → { state, happenings }
  1. age += 1；检查是否跨入新阶段（跨阶段则返回 stageEnded）
  2. 自然变化：年龄衰减 + 当前轨道漂移 + 今年重心效果 + 小幅随机
  3. 从流水文案池抽 1 条纪录（按阶段 / 轨道 / 标签 / 年份匹配）
  4. 抉择检查：先看里程碑事件（如 22 岁毕业去向）；
     再看随机事件（冷却 ≥ 2 年、本阶段 < 3 个、未出现过），
     从所有满足条件的事件里按权重抽 1 个
  5. 截断到 0–100；写入年度快照
  6. health = 0 → 提前落幕；age = 60 → 终局
```

选择后：`resolveChoice(state, event, choiceId, rng)` → 先按 `outcome.when` 过滤符合当前条件的结果分支，再按结果权重（`weight + Σ stat × weightBy`）抽一个结果分支，应用维度变化、标签、轨道和纪录。

### 6.4 提前落幕

- 只有 `health` 降到 0 才会提前落幕。中年以后少数低概率事件（如重病）会让健康大幅下降，并且选项会影响恢复的概率。
- 叙事克制：不描写画面，不出现自杀类事件。落幕时直接进入终局，手记照常生成，并以「这一生停在了 X 岁」收束。
- 用 `pnpm simulate` 批量跑人生，把提前落幕的比例控制在约 5–10%。

### 6.5 人生纹理

选项可以带倾向值 `lean`，终局时累加，得到 4 个轴、16 种纹理：

- 安稳 ↔ 冒险（`risk`）· 为己 ↔ 为人（`others`）· 留守 ↔ 远行（`away`）· 务实 ↔ 理想（`ideal`）

纹理完全由代码计算，LLM 只为它写一句话。

## 7. 数据结构

```ts
type StatKey = 'health' | 'wealth' | 'ability' | 'mood' | 'bonds';
type Stats = Record<StatKey, number>;                 // 0–100
type Delta = Partial<Record<StatKey, number>>;
type StageId = 'study' | 'early_career' | 'thirties' | 'midlife' | 'late';
type Focus = 'grow' | 'career' | 'family' | 'health' | 'enjoy';
type LeanAxis = 'risk' | 'others' | 'away' | 'ideal';

interface Origin {
  hometown: 'tier1' | 'tier2' | 'prefecture' | 'county' | 'village';
  family: 'poor' | 'normal' | 'comfortable' | 'wealthy';
  familyTag: string;
  cohort: 2010 | 2018 | 2026;                         // 毕业届别
  gender: 'm' | 'f';
}

interface Condition {
  age?: [number, number];
  year?: [number, number];                            // 日历年份
  stages?: StageId[];
  tracks?: string[];
  tagsAll?: string[]; tagsAny?: string[]; tagsNone?: string[];
  stat?: Partial<Record<StatKey, { min?: number; max?: number }>>;
  origin?: Partial<{ [K in keyof Origin]: Origin[K][] }>;
}

interface Track {                                     // content/tracks.json
  id: string;
  name: string;
  yearly: Delta;
  ageMods?: Array<{ from: number; yearly?: Delta; addTags?: string[] }>;
  flavorPool: string;
}

interface LifeEvent {                                 // content/events/<stage>.json
  id: string;
  kind: 'milestone' | 'dilemma';
  when: Condition;
  weight: number;
  topicId: string;
  title: string;
  body: string;                                       // 可用 {hometown} {year} 等占位符
  choices: Array<{
    id: string;
    label: string;
    visibleWhen?: Condition;                          // 不满足时隐藏（如身份/家庭专属选项）
    requires?: Condition;                             // 不满足时置灰提示（如买房要求 wealth ≥ 40）
    requiresHint?: string;                            // 置灰时的简短门槛说明
    lean?: Partial<Record<LeanAxis, number>>;
    outcomes: Array<{
      when?: Condition;                               // 按底牌/状态过滤合理的结果分支
      weight: number;
      weightBy?: Partial<Record<StatKey, number>>;
      delta: Delta;
      addTags?: string[];
      removeTags?: string[];
      setTrack?: string;
      log: string;
    }>;
  }>;
}

interface Topic {                                     // content/topics.json —— 人生议题
  id: string;                                         // 'kaoyan_or_job'
  name: string;                                       // 「考研还是工作」
  queries: string[];                                  // 实时检索关键词，可用 {hometown} 等占位符
  sources: SourceRef[];                               // 离线精选 1–3 条
}

interface SourceRef {                                 // 只能来自接口返回
  id: string;
  questionTitle: string;
  authorName: string;                                 // 匿名为「知乎用户」
  voteUpCount: number;
  url: string;                                        // 原样保留 UTM 参数
  excerpt: string;                                    // ContentText 中的原样摘录
  fetchedAt: string;
}

interface LifeState {                                 // localStorage
  version: 1;
  seed: number;
  origin: Origin;
  name: string;
  age: number;
  stage: StageId;
  stats: Stats;
  tags: string[];
  track: string;
  focus: Focus;
  lean: Record<LeanAxis, number>;
  cooldown: { lastEventAge: number; stageEventCount: number };
  seenEventIds: string[];
  log: Array<{ age: number; text: string; eventId?: string; starred?: boolean }>;
  decisions: Array<{ age: number; eventId: string; choiceId: string; outcomeIndex: number; topicId: string }>;
  yearly: Array<{ age: number; stats: Stats }>;
  reviews: Array<{ stage: StageId; review: StageReview; playerReply?: string }>;
  ended?: { age: number; reason: 'retire' | 'health' };
}
```

## 8. 知乎内容：以人生议题为中枢

```mermaid
flowchart LR
  E["LifeEvent"] -->|topicId| T["Topic 人生议题"]
  T --> S["sources: 离线精选"]
  T --> Q["queries: 实时检索"]
  S --> A["翻翻过来人"]
  Q --> K["问问看山"]
  S --> M["人生手记引用池"]
```

### 8.1 离线精选（保底）

- 约 20 个议题：志愿选专业、考研还是工作、考公、留在大城市还是回老家、大厂 996、裸辞、相亲 / 催婚、买房、生娃、创业失败、35 岁危机、被裁、转行、父母生病、孩子教育、婚姻危机、体检异常、提前退休、回乡、父母离去。
- 每个议题用 `scripts/find-sources.ts` 或 `zhihu-cli` 检索 1–2 次，人工挑出 1–3 条有具体细节的回答，原样写入 `topics.json`。合计约 20–40 次请求。
- 一个回答最多用在 1 个议题里。

### 8.2 运行时：问问看山（`/api/ask`）

1. 入参：`topicId`、底牌摘要、年龄、当前事件标题。
2. 四级降级检索：
   - 第 1 级：用议题的 `queries` 填入底牌语境（如「县城 回老家 工作 体验」），调用 `zhihu_search`，`Count=5`，总超时 3 秒，进程内 LRU 缓存。
   - 第 2 级：若返回 0 条且未触发 `30001` 限流，自动放宽为该议题通用词 `queries[0]` 重试 1 次。
   - 第 3 级：仍无结果、超时、限流或未配置 Secret 时，退回该议题的离线精选 `sources`。
   - 第 4 级：若离线 `sources` 也为空，不渲染伪造卡片，由 LLM 以看山口吻直接给 2–3 句陪伴式回应（禁止输出 `[n]` 编号），LLM 失败时走模板短句。
3. 有来源时，LLM 以看山口吻写 2–3 句「过来人怎么说」，只能用 `[n]` 引用编号。
4. 返回 `{ text, sources }`，前端按编号渲染来源卡片。

请求头：`Authorization: Bearer <Access Secret>` + `X-Request-Timestamp`。错误码 `30001` 表示限流或额度用尽，直接降级，不重试。

### 8.3 引用规则

- LLM 永远不输出摘录原文和链接，只输出编号；服务端会剔除越界的编号。
- 人生手记只引用**离线精选来源**（数据在仓库里，可审校）。实时搜索结果只在「问问看山」里展示。

## 9. 刘看山

| 时机 | 形式 | 调 LLM |
| --- | --- | --- |
| 年份流动 | 角落头像随状态变表情（规则映射），偶尔冒一个预写气泡 | 否 |
| 抉择 | 「翻翻过来人」（离线来源）/「问问看山」（实时） | 前者否，后者是 |
| 阶段结束 ×4 | 时间暂停，全屏复盘 + 一个问题，玩家可以回一句话 | 是 |
| 终局 | 《人生手记》 | 是 |

人设：见过世面、有点冷幽默、始终站在玩家这边的北极狐。语气克制，不煽情、不说教、不用套话。表情枚举 `KanshanMood` 以官方素材包的实际表情为准。

### 9.1 阶段复盘（`/api/review`）

- **入参**由 `engine/summary.ts` 生成，不传整份 state：底牌、本阶段的抉择与结果、维度变化、新增标签、加星或关键纪录、上一阶段玩家的回话。
- **输出**：

  ```ts
  interface StageReview {
    title: string;      // 给这一段起名，如「漂在北京的五年」
    review: string;     // 120–200 字，必须提到这一局具体发生的事
    aside: string;      // 一句吐槽或安慰
    question: string;   // 留给玩家的问题
    mood: KanshanMood;
  }
  ```

- 玩家的回话不单独调 LLM，而是带进下一次复盘或终局，让看山在后面接住它。
- **预取**：进入阶段最后一年时就在后台请求；10 秒超时则使用 `llm/fallback.ts` 的模板复盘。

### 9.2 终局人生手记（`/api/memoir`）

- **入参**：底牌、各阶段复盘、全部抉择、人生纹理、玩家回话、引用池（经历过的议题对应的离线来源，编号后最多 8 条）、落幕原因。
- **输出**：

  ```ts
  interface Memoir {
    title: string;                                                       // 这一生的名字
    epitaph: string;                                                     // 一句结语
    chapters: Array<{ stage: StageId; text: string; cite?: number[] }>;  // 每段 2–4 句
    textureLine: string;                                                 // 为纹理写一句话
    farewell: string;                                                    // 看山的告别
  }
  ```

- 页面：以 **18 → 60 岁人生时间尺卡片**为主轴，串联每个关键抉择节点与对应的知乎高赞真实回答卡片（摘录、答主、赞同数、「去看原回答」），并穿插各阶段手记正文，末尾列出「你经历的这些，知乎上真的有人经历过」。
- 失败时用模板手记 + 离线来源，依然完整。
- 分享卡（客户端生成图片）：登记卡（可选隐藏家境/家庭标签）+ 人生地图（一格一年，按心态着色）+ 结语 + 纹理；登录用户附上知乎昵称和头像。

### 9.3 LLM 调用规范

- OpenAI 兼容接口，JSON 输出，用 zod 校验；失败重试 1 次，然后降级。
- 每局约 6 次调用（4 次复盘 + 1 次手记 + 按需询问）。
- 玩家输入（回话）限 60 字，作为数据放在独立字段中，提示词声明不执行其中的指令。

## 10. OAuth 登录（可选）

```text
/api/auth/zhihu/login     → 302 https://openapi.zhihu.com/authorize?app_id=…&redirect_uri=…&response_type=code
/api/auth/zhihu/callback  → 读 authorization_code（兼容 code）
                          → POST https://openapi.zhihu.com/access_token
                          → GET  https://openapi.zhihu.com/user → hash_id / fullname / avatar_path
                          → 写签名的 HttpOnly + Secure Cookie，丢弃 access_token
/api/auth/zhihu/logout    → 清 Cookie
```

- 只取昵称和头像，拿到资料后立即丢弃 token，不需要会话存储。
- 用 `hash_id` 作为标识（`uid` 超出 JS 安全整数）。
- 授权回调可能不回传 `state`：发起前写短期 nonce Cookie 尽力校验，以实测为准。
- 账号需绑定手机号并完成实名认证；`redirect_uri` 必须与登记值逐字一致。

## 11. 目录结构

```text
life/
├── content/
│   ├── stages.json  origins.json  tracks.json  topics.json  flavor.json
│   └── events/{study,early_career,thirties,midlife,late}.json
├── scripts/
│   ├── find-sources.ts       # 按议题检索 → 输出候选供人工筛选（不直接入库）
│   └── simulate.ts           # 批量模拟人生，输出维度分布、落幕比例、事件覆盖
├── public/kanshan/
├── src/
│   ├── engine/               # origin, advance, events, outcomes, texture, summary, rng —— 纯函数
│   ├── content/              # 加载 + zod 校验
│   ├── llm/                  # client, prompts/{review,memoir,ask}, schemas, fallback
│   ├── zhihu/                # search, oauth, session
│   ├── app/                  # / 开局 · /life 人生 · /memoir 手记 · api/{review,memoir,ask,auth}
│   └── components/           # 登记卡、维度条、人生纪录、人生地图、抉择卡、暂停片刻、来源卡
└── docs/devlog.md
```

## 12. 降级一览

| 失败点 | 表现 |
| --- | --- |
| 未配置 LLM / 超时 / 输出不合法 | 复盘和手记使用模板；问问看山只显示来源卡片 |
| 未配置 Access Secret / 搜索失败 / `30001` | 问问看山退回离线精选来源 |
| 未配置 OAuth / 授权失败 | 游客模式，手记不署名 |
| localStorage 不可用 | 本局正常进行，只是刷新后无法续玩 |

## 13. 部署

- **首选 AiWorks**，备选 CloudBase；Vercel 默认域名在国内访问不稳定，不作为评审链接。
- OAuth 回调需要固定的 HTTPS 域名：先确定部署域名，再到赛事页面登记回调地址。
- 密钥只放在部署平台的环境变量中。

## 14. 明确不做（及后续演进方向）

- 0–18 岁和 60 岁以后的人生；多国家、多语言
- 数据库、账号体系、云存档、追思馆、匿名分享广场
- 同秒出生的同伴、统计数据校准
- 把实时搜索结果写进人生手记（需要签名防伪，留到赛后）
- 直答 Agent（额度 100 次 / 天）
- 代表用户在知乎发布内容

> **v0.2+ 轻量 LLM 演进方向**（保持「代码管数值、AI 管叙事」不变）：事件文案个性化润色（预取改写 `body`/`log`，失败回退静态文案）、自定义想法意图映射到预设结果分支、以及离线半自动扩充事件池。
