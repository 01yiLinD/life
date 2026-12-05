# 开发日志

- 2026-12-05：更新设计文档（开局由随机抽卡改为自选真实起点 + 可选随机入口；事件数据结构补充 `choice.visibleWhen` 与 `outcome.when` 强化条件因果；知乎内容采用当下轻折叠 + 终局人生时间尺卡片双层推送与四级降级兜底）。
- 2026-12-05：初始化 Next.js (App Router, standalone) + TypeScript strict + Tailwind + zod + vitest 脚手架。
- 2026-12-05：完成初步 Demo v0.1：纯函数引擎（含 `visibleWhen`/`outcome.when` 因果链与种子随机）、5 阶段最小内容集（8 轨道、15 议题、15 事件、42 条流水）、9 项单测通过、`pnpm simulate` 调平（提前落幕 8.8%、0 死事件）、无状态服务端 API 与四级降级兜底、以及 `/`/`/life`/`/memoir`（人生时间尺卡片）三页联调。
