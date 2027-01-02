# 项目协作

这是「任务助手（Quest Assistant）」独立通用插件仓库，面向「命定之诗与黄昏之歌」，不绑定特定核心。

- **核心入口**：
  - 世界书条目：模块化开发源码位于 [worldbook/](worldbook/)（共 12 个职责分片：`00-header-data.ejs`、`10-utils-region.js`、`20-skeletons-micros.js`、`30-rewards.js`、`35-calendar-lore.js`、`38-story-state.js`、`40-notes-board-state.js`、`45-bond-state.js`、`48-story-prompt.js`、`50-prompt-rules.js`、`60-tpl-plot.ejs`、`70-tpl-update.ejs`）；根目录 [任务助手-世界书.ejs](任务助手-世界书.ejs) 为 `build.mjs` 自动拼装生成的整编产物（勿直接手工修改），最终导出双条目 JSON（按版本命名为 `命定任务助手世界书v*.json`，当前为 [命定任务助手世界书v3.22.0.json](命定任务助手世界书v3.22.0.json)）
  - 前端源码：[src/](src/)（构建产物为 CDN 分发产物 [dist/quest-assistant.js](dist/quest-assistant.js) 与酒馆一键导入脚本 JSON：远程自动更新版 `命定任务助手脚本.json` / 本地离线版 `命定任务助手脚本-本地版-v*.json`；不再保留离线 `.js`/`.txt` 粘贴文件）
  - 构建、测试与 CDN 工具：[build.mjs](build.mjs)、[test.mjs](test.mjs)、[tools/purge-cdn.mjs](tools/purge-cdn.mjs)
  - 更新日志与文档：[CHANGELOG.md](CHANGELOG.md)、[README.md](README.md)、[使用说明.md](使用说明.md)
- **原版世界书参考**：原版「命定之诗与黄昏之歌」世界书仓库位于 [The-poem-of-destiny/Destined-Poem-Card](https://github.com/The-poem-of-destiny/Destined-Poem-Card)（本地只读克隆位于 `F:\开发存档\Destined-Poem-Card`，优先直接查阅本地目录，仅只读不修改）；需要核对原版地理图谱、区域归属、危险度分级、变量路径、规则条目或世界观设定时，直接查阅该仓库资料，避免凭记忆臆断。
- **提示词去古风与标准化（重要）**：编写、修改世界书提示词（优先编辑 [worldbook/](worldbook/) 中对应分片，如 [worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js)、[worldbook/48-story-prompt.js](worldbook/48-story-prompt.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)，再通过 `node build.mjs` 拼装至 [任务助手-世界书.ejs](任务助手-世界书.ejs)）及任何模型提示词时，须严格拆成三步隔离执行：**① 先完成功能与模板改动 → ② 另起独立新窗口（或独立审校子代理），专职按 [prompt-style](.agents/skills/prompt-style/SKILL.md)、[提示词写作与古风清理](docs/archaic-wording-cleanup.md) 与 [Token 估算参考](docs/gemini-tokenizer-estimation.md) 完成语体、文风、`<user>` 指代、冗余与 Token 审校并定稿（严禁与功能编写在同一轮混在一起自查）→ ③ 最后再执行模型探针与回归验证**（严禁先跑探针后再大改词句导致语义偏移）。
- **Token 估算口径**：估算世界书条目或提示词注入的 Token 消耗时，查阅 [Gemini 分词器与 Token 估算参考](docs/gemini-tokenizer-estimation.md)。
- **单一真源（SSoT）同步**：跨端共享的配置、地理正则、状态判定与骨架/微词条目录统一维护在 [shared/](shared/)（如 `shared/config.js`、`shared/geo.js`、`shared/statusRules.js`、`shared/skeletons.js`、`shared/cdn.js`），由 `build.mjs` 自动编译注入前端与世界书（含 `@data-begin` 与 `@shared-bundle`），并由 `npm run lint`（[tools/lint-repo.mjs](tools/lint-repo.mjs)）强校验一致性；禁止在 `src/` 或 `worldbook/` 中重复硬编码共享规则。
- **扩展接口与开发者文档同步**：每当新增重要玩法或模块（如行动笔记、新词条机制、新事件链能力等），需同步评估是否为事件链作者或外部扩展预留可选接入接口（如在 `qa_event_hooks` 中增加按需开关与字段），并同步更新 [事件链作者接入指南](docs/event-chain-integration.md) 等开发者文档与复制模板。
- **双条目称谓约定**：官方世界书导出的两个条目均带 `[mvu_plot]` 标签并随主模型注入（不再支持额外模型）；日常交流、文档与提交说明中统一称呼为**「剧情引导条」**（`order: 1600`，源码内部角色 `plot`）与**「变量更新条」**（`order: 101500`，源码内部角色 `update`），避免将后者简称为 `update` 或 `update 模式` 造成“仍支持额外模型”的误解。
- **构建与发版节奏**：
  - 阶段性修改**不要擅自升版本号、打 Git Tag 或按正式发版流程对外发布新版包**。
  - 仅在 lili 明确确认进入打包或发版阶段时，再按 [打包与发版注意事项](docs/release-guide.md) 统一升级版本号、运行 `node build.mjs` 生成产物、跑全量 `node --test test.mjs` 并打 Tag 推送。
  - **版本号约定**：**更新了世界书**时升次版本（MINOR，如 `v2.0.3` → `v2.1.0`，`SCRIPT_VERSION` / `WORLDBOOK_VERSION` / [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 同步更新）；**仅更新前端**（未改世界书）时升修订号（PATCH，如 `v2.0.3` → `v2.0.4`，`WORLDBOOK_VERSION` 保持不变）。
  - **测试版标记约定**：在 `dev` 分支产出供酒馆实测的测试包时，使用下一目标版本号加递增测试后缀（如 `v3.12.0-dev.1` → `v3.12.0-dev.2`，同步更新 `SCRIPT_VERSION` / `WORLDBOOK_VERSION` / `@version`），由 `build.mjs` 自动生成带测试标记的独立交付文件、脚本名、测试 UUID 与世界书条目名（测试期不修改 `README.md` / `使用说明.md`）；正式合入 `main` 发版时再移除 `-dev.N` 后缀定格正式版本号。
  - 日常开发不直接手工修补构建生成物及 [任务助手-世界书.ejs](任务助手-世界书.ejs) 整编产物；修改 `worldbook/` 或 `src/` 后仍须运行 `node build.mjs` 同步生成构建产物，并通过 `node --test test.mjs` 确认逻辑与产物一致性正确。
- **世界书交付命名约定**：`build.mjs` 会按当前 `WORLDBOOK_VERSION` 动态生成 `命定任务助手世界书v*.json`（如 `命定任务助手世界书v3.22.0.json`），并在生成前自动清理旧版 `⭐导入这个-命定任务助手世界书.json` 及历史 `命定任务助手世界书v*.json`；仅在正式发版且版本变更时同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与本文档。
- **日志与提交**：
  - 重要功能、规则调整或问题修复按 [更新日志模版](docs/changelog-template.md) 同步记录到 [CHANGELOG.md](CHANGELOG.md)；对外撰写玩家向版本更新公告（含标准公告与 QQ 群小公告双风格）时，同步遵循 [更新日志模版](docs/changelog-template.md) 中的对外公告格式约定。
  - **小步独立提交**：Git 提交信息默认使用中文；每次独立修改、审校收尾或问题修复在通过验证后，即可单独做一次语义清晰的 `commit` 留档，便于按节点精准撤回（`git revert`）。在 `dev` 等测试分支上，完成验证后直接按本次涉及文件精准执行本地 `commit` 存档（无需事先询问，也不自动合入 `main`、升版本号或打 Tag）；涉及敏感或不宜第一时间存档的文件（如凭据/本地私有配置、`.gitignore` 变更、临时协作文件 `docs/collab/`、未定稿/无关脏改动或高风险不可逆迁移）须排除或先与 lili 确认。
  - **分支推送分流（因远程自动更新默认追踪 `main`）**：
    - 兼容当前世界书、且已通过构建与单测的稳妥阶段性改动：可直接推送至 `main`（不升版本号、不打 Tag）。
    - 改动世界书字段/协议、影响旧版兼容，或尚处多轮调试的半成品：优先提交并推送至 `dev` 分支备份（若 `dev` 落后于 `main` 需先对齐 `main`），待全部验证与审校收敛后再合入 `main`。
  - **多窗口并行防误提交**：当工作区同时存在其他并行修改或未完成文件时，只暂存本次改动涉及的文件（禁止无脑 `git add -A`），或由 lili 指定一个窗口核对 `git status` 后统一提交推送。
