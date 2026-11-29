# AGENT.md

给在本仓库工作的 AI 编码助手的说明。动手前先读 [README.md](./README.md)（做什么、为什么）和 [ARCHITECTURE.md](./ARCHITECTURE.md)（怎么做）。

## 项目一句话

知乎黑客松 S3「AI × 陪伴与交互」赛道作品：把知乎「在 XX 是一种怎样的体验」的真实回答变成有账本、有刘看山陪伴的短篇互动叙事。首发剧本《在四线县城开一家独立书店（90 天）》。

## 截止时间（2026 年，北京时间）

- 12.04 23:59 报名截止 · 12.05 10:00 开放提交 · **12.07 10:00 提交截止，之后不能改**
- 一切取舍以「12.05 能上线一个稳定可玩的版本」为准。拿不准时选更简单的方案。

## 当前状态

设计阶段，尚无代码。下面的命令是约定，脚手架搭好后保持一致；变化时同步更新本文件。

```bash
pnpm install
pnpm dev        # 本地开发
pnpm test       # vitest：引擎 + 剧本 schema
pnpm lint
pnpm typecheck
pnpm build      # next build（standalone）
```

## 技术栈

Next.js（App Router）+ TypeScript（strict）+ Tailwind + zod + vitest，包管理用 pnpm。新增依赖前先想想能不能不加：不引入数据库、状态管理库、UI 组件库和 ORM。

## 必须遵守的规则

### 架构

1. **代码管数字，AI 管文字。** 所有数值变化都在 `src/engine/` 里用纯函数计算。不要让 LLM 输出金额，也不要解析 LLM 文本中的数字入账。
2. **`src/engine/` 不做 IO**：不 fetch、不读环境变量、不用 `Math.random()`（用 `engine/rng` 的种子随机）。所有引擎改动都要有单测。
3. **服务端无状态**：游戏状态在客户端 localStorage，每次请求整体提交。不引入数据库或服务端会话存储。
4. **不信任客户端数值**：选项效果只能从 `content/` 里的剧本文件读取；请求用 zod 校验。
5. **每个外部调用都要有降级**：LLM（超时 + 一次重试 + `fallback` 文本）、知乎搜索（3 秒超时，失败直接跳过）、OAuth（未配置时只显示游客模式）。缺少任何可选环境变量时，应用仍要能完整玩一局。
6. 不使用 Edge Runtime 或某个平台专属的能力（Vercel KV 等），保持 `standalone` 可在任意 Node 环境运行。

### 知乎内容与接口

7. **不编造知乎内容。** `source.excerpt` 只能是接口返回文本的原样摘录；不得虚构答主、赞同数、链接或引言。LLM 提示词里同样禁止编造引用。
8. 保留接口返回的原始 `Url`（带 UTM 溯源参数），匿名作者显示为「知乎用户」。
9. **不批量抓取。** 找素材时按主题少量检索，结果要人工筛选后才能写入 `content/`。不要写循环翻页的采集脚本。
10. 开放平台请求头：`Authorization: Bearer <Access Secret>` + `X-Request-Timestamp: <秒级时间戳>`。错误码 `30001` 是限流或额度用尽，直接降级，不要重试。
11. 不调用任何发布、评论、点赞等写接口。
12. 接口细节以官方 Skill 为准（`zhihu-cli-skill.zip`，见参赛指南「黑客松官方 Skill」）。不确定的协议细节（如 OAuth `state`）不要猜，写 TODO 并告诉用户。

### 密钥与安全

13. `ZHIHU_ACCESS_SECRET`、`ZHIHU_OAUTH_APP_KEY`、`LLM_API_KEY`、`SESSION_SECRET` 和任何 OAuth token **只能出现在服务端**：不写进代码、提交、前端响应、日志、错误信息或截图。新增变量要同步写进 `.env.example`（只放占位符）。
14. OAuth 只用来取昵称和头像：拿到 `/user` 结果后写入签名 Cookie，立即丢弃 access_token。用户标识用 `hash_id`，不要把 `uid` 当 JS number 处理。
15. 玩家自由输入限长 100 字，作为数据放进提示词的独立字段；LLM 输出必须通过 zod schema 和枚举校验才能使用。

### 刘看山与素材

16. 刘看山素材只用官方素材包里的文件，放在 `public/kanshan/`；表情枚举 `KanshanMood` 以实际素材为准，不要虚构不存在的表情。
17. 看山的人设：有点冷幽默、见过世面、始终站在玩家这边的北极狐；台词 30 字以内、口语化，不说教、不用「总而言之」「命运的齿轮」之类的套话。

## 写剧本内容（`content/`）

- 每个事件必须有：`situation`、2–3 个选项（效果用档位或来自原文的真实数字）、完整的 `source`、`fallback`。
- 一个知乎回答最多贡献 1–2 个事件。
- 改动后跑 `pnpm test`，schema 测试会检查出处、降级文本和效果是否合法。
- 数值平衡（初始资金、每周成本、档位表）只改 `scenario.json`，不要硬编码在代码里。

## 工作习惯

- 改动保持小而聚焦；不要顺手重构无关代码，也不要提前做多剧本、数据库、排行榜（见 ARCHITECTURE「明确不做」）。
- 改了数据结构、接口或目录，同步更新 `ARCHITECTURE.md`；改了命令或规则，同步更新本文件。
- 有意义的决策和进展追加一行到 `docs/devlog.md`（日期 + 做了什么 + 为什么）。赛事要求保留 AI 交互记录、开发日志等创作过程材料。
- 完成一项改动前，至少跑过 `pnpm typecheck` 和 `pnpm test`；涉及 UI 的改动在浏览器里实际走一遍完整一局。
- 提交信息用简短中文或英文祈使句，例如 `engine: 加入营收模型`。
- 仓库在 GitHub（`01yiLinD/life`）。赛事规定「已公开发布的项目不得参赛」，修改仓库可见性、推送到新远程或对外发布前先问用户。

## 参考链接

- 参赛指南：<https://hackathon-s3.event.zhihu.com/>
- 知乎数据开放平台：<https://developer.zhihu.com/>（Access Secret 与用量：`/profile`）
- 官方 Skill：<https://developer-cdn.zhihu.com/zhihu-cli/releases/stable/skill/zhihu-cli-skill.zip>
