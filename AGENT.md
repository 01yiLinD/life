# AGENT.md

给在本仓库工作的 AI 编码助手的说明。动手前先读 [README.md](./README.md)（做什么、为什么）和 [ARCHITECTURE.md](./ARCHITECTURE.md)（怎么做）。

## 项目一句话

知乎黑客松 S3「AI × 陪伴与交互」赛道作品：玩法参考《80 亿分之 1》 （https://1in8b.life/zh-hans/） 的互动人生叙事，从 18 岁走到 60 岁。自选真实起点（附可选随机）+ 自由加点开局，人生自动流动，在分岔口做选择；知乎真实回答作为每个人生议题的参照（抉择时按需展开，终局以人生时间尺卡片沉淀）；刘看山在阶段结束时复盘，终局写一份《人生手记》。

## 截止时间（2026 年，北京时间）

- 12.04 23:59 报名截止 · 12.05 10:00 开放提交 · **12.07 10:00 提交截止，之后不能改**
- 一切取舍以「12.05 能上线一个稳定、能完整走完一生的版本」为准。拿不准时选更简单的方案。ARCHITECTURE 里「明确不做」的东西不要做。

## 当前状态

设计已定稿，尚无代码。下面的命令是约定，脚手架搭好后保持一致；有变化时同步更新本文件。

```bash
pnpm install
pnpm dev         # 本地开发
pnpm test        # vitest：引擎 + 内容 schema
pnpm simulate    # 批量模拟人生，看数值分布、提前落幕比例、事件覆盖
pnpm lint
pnpm typecheck
pnpm build       # next build（standalone）
```

## 技术栈

Next.js（App Router）+ TypeScript（strict）+ Tailwind + zod + vitest，包管理用 pnpm。不引入数据库、状态管理库、UI 组件库或 ORM。新增依赖前先想想能不能不加。

## 必须遵守的规则

### 引擎与内容

1. **代码管数值，AI 管叙事。** 所有维度变化、事件抽取、结果判定、人生纹理都在 `src/engine/` 用纯函数计算。LLM 不输出、也不修改任何数值；不要解析 LLM 文本里的数字。
2. **引擎去题材化。** `src/engine/` 只认识年龄、阶段、5 个维度（`health` `wealth` `ability` `mood` `bonds`）、标签、轨道、重心和随机数。**不要在引擎里写任何具体职业、城市或题材的判断**（例如 `if (track === 'bigtech')`），这些一律放进 `content/` 的数据和 `Condition` 里。如果现有的 `Condition` 表达不了某个需求，就扩展通用字段，并同步更新 ARCHITECTURE。
3. **不使用货币。** `wealth` 是 0–100 的指数，展示时用分档文案。
4. **`src/engine/` 不做 IO**：不 fetch、不读环境变量、不用 `Math.random()`（用 `engine/rng` 的种子随机），也不依赖 React 或 DOM，保证浏览器、测试和 `simulate` 脚本都能直接调用。引擎改动必须有单测。
5. **选择只改变可能性**：结果通过 `outcomes` 的权重抽取，不要写成选了就必然成功。
6. **2026 年之后不写具体时代预测。** 有时代特征的事件和文案必须用 `when.year` 限定在 2026 年及以前。
7. **数值平衡只改 `content/`**，改完跑 `pnpm simulate` 看分布：提前落幕约 5–10%，事件覆盖不能有长期触发不了的死事件。
8. **服务端无状态**：人生状态在浏览器 localStorage；不引入数据库或服务端会话存储。

### 知乎内容与接口

9. **不编造知乎内容。** `SourceRef` 的每个字段都必须来自接口实际返回的数据，`excerpt` 是 `ContentText` 的原样摘录。不得虚构答主、赞同数、链接或引言。
10. **LLM 只引用编号。** 提示词只给带编号的来源；输出里只允许出现 `[n]` / `cite: number[]`，摘录和链接由代码渲染；服务端剔除越界的编号。人生手记只引用 `content/topics.json` 里的离线精选来源。
11. 保留接口返回的原始 `Url`（带 UTM 溯源参数）；匿名作者显示为「知乎用户」；一个回答最多用在 1 个议题里。
12. **不批量抓取。** 按议题少量检索，结果人工筛选后才能写入 `content/`。不要写循环翻页的采集脚本。
13. 开放平台请求头：`Authorization: Bearer <Access Secret>` + `X-Request-Timestamp: <秒级时间戳>`。错误码 `30001` 表示限流或额度用尽，直接降级，不重试。
14. 不调用任何发布、评论、点赞等写接口。
15. 接口细节以官方 Skill（`zhihu-cli-skill.zip`）为准。不确定的协议细节（如 OAuth `state`）不要猜，写 TODO 并告诉用户。

### LLM 与降级

16. 每个外部调用都要有降级：LLM（超时 + 重试 1 次 + `llm/fallback.ts` 模板）、知乎搜索（3 秒超时 → 离线来源）、OAuth（未配置时只显示游客模式）。**不配置任何环境变量也必须能完整走完一生。**
17. LLM 输出必须通过 zod schema 和枚举校验才能使用。玩家输入（回话限 60 字）作为数据放在独立字段中，提示词声明不执行其中的指令。
18. 只在约定的时机调 LLM：阶段复盘、终局手记、问问看山。不要给年份流动或普通抉择加 LLM 调用。阶段复盘要在阶段最后一年预取。

### 密钥与安全

19. `ZHIHU_ACCESS_SECRET`、`ZHIHU_OAUTH_APP_KEY`、`LLM_API_KEY`、`SESSION_SECRET` 和任何 OAuth token **只能出现在服务端**：不写进代码、提交、前端响应、日志、错误信息或截图。新增变量要同步写进 `.env.example`（只放占位符）。
20. OAuth 只取昵称和头像：拿到 `/user` 结果后写入签名 Cookie，立即丢弃 access_token。用户标识用 `hash_id`，不要把 `uid` 当 JS number 处理。
21. 不使用 Edge Runtime 或平台专属能力，保持 `standalone` 可在任意 Node 环境运行。

### 文风、敏感内容与刘看山

22. 文风克制、平静，像《80 亿分之 1》：不煽情、不说教、不写爽文，不用「总而言之」「命运的齿轮」之类的套话。
23. 疾病、离世、离婚等沉重内容可以出现，但不描写画面；**不写自杀、暴力类事件**。性别相关事件的写法保持中性，不强化刻板印象。
24. 刘看山：见过世面、有点冷幽默、始终站在玩家这边的北极狐。只在阶段结束、终局和按需询问时说话。素材只用官方素材包里的文件（放在 `public/kanshan/`），表情枚举 `KanshanMood` 以实际素材为准，不虚构表情。

## 写内容（`content/`）

- **事件**：必须有 `topicId`（指向已存在的议题）、2–3 个选项，每个选项至少 1 个结果分支并带 `log`；有门槛的选项用 `requires`。
- **议题**：必须有 `queries`；`sources` 为 1–3 条真实来源。还没检索到来源的议题，`sources` 留空数组，不要占位编造。
- **流水文案、事件正文**可以用 LLM 起草，但要人工审校；这些属于泛化叙事，不能写成某位答主的经历。
- 改完跑 `pnpm test`（schema 和引用完整性）和 `pnpm simulate`。

## 工作习惯

- 改动保持小而聚焦，不要顺手重构无关代码。
- 改了数据结构、接口或目录，同步更新 `ARCHITECTURE.md`；改了命令或规则，同步更新本文件。
- 有意义的决策和进展追加一行到 `docs/devlog.md`（日期 + 做了什么 + 为什么）。赛事要求保留 AI 交互记录、开发日志等创作过程材料。
- 完成一项改动前，至少跑过 `pnpm typecheck` 和 `pnpm test`；涉及 UI 的改动要在浏览器里实际走完一生（可以用 4× 速）。
- 提交信息用简短的祈使句，例如 `engine: 加入结果分支权重`。
- 仓库在 GitHub（`01yiLinD/life`）。赛事规定「已公开发布的项目不得参赛」：修改仓库可见性、推送到新远程或对外发布前，先问用户。

## 参考链接

- 参赛指南：<https://hackathon-s3.event.zhihu.com/>
- 知乎数据开放平台：<https://developer.zhihu.com/>（Access Secret 与用量：`/profile`）
- 官方 Skill：<https://developer-cdn.zhihu.com/zhihu-cli/releases/stable/skill/zhihu-cli-skill.zip>
- 玩法参考：<https://1in8b.life/zh-hans/>（闭源，只参考公开的交互方式）

离线检索命令：`pnpm exec tsx scripts/find-sources.ts <topicId> [queryIndex]`，读取环境变量或 `.env.local`，每次只查一条关键词，输出候选供人工筛选，不自动入库。
验证辅助：`pnpm simulate [样本数] [种子偏移]`；本地服务启动后用 `pnpm exec tsx scripts/check-integrations.ts [本地服务URL]` 检查真实搜索与 LLM 返回状态，使用虚拟起点，会消耗少量上游额度。
