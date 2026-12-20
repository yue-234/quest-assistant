# 打包与发版注意事项

本文档约定「任务助手」正式打包与发版时的版本号递进原则、世界书兼容规则及发布前核对清单。**阶段性日常提交不升版本号、不打 Tag、不执行正式发版流程**（修改源码后仍需运行 `node build.mjs` 保持构建产物与单测一致；改动世界书协议或尚处调试的半成品优先推至 `dev` 分支），仅在 lili 明确确认进入发版阶段时按本文执行。

---

## 一、版本号递进规则（语义化版本）

| 本次改动范围 | 递进字段 | 示例（基于 `v2.0.3`） | `SCRIPT_VERSION` | `WORLDBOOK_VERSION` 与 `worldbook/00-header-data.ejs` `@version` | 用户侧是否需重导世界书 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **仅更新前端代码**（UI、面板交互、脚本逻辑，**未改世界书**） | 升 **修订号（PATCH）** | `v2.0.3` → `v2.0.4` | 升至 `v2.0.4` | **保持 `v2.0.3` 不变** | **否**（旧世界书直接兼容） |
| **更新了世界书条目**（无论是否同步修改前端） | 升 **次版本（MINOR）**，PATCH 归零 | `v2.0.3` / `v2.0.4` → `v2.1.0` | 升至 `v2.1.0` | **同步升至 `v2.1.0`** | **是**（需导入新版本世界书） |
| **破坏性大架构重构** | 升 **主版本（MAJOR）**，后两位归零 | `v2.x.x` → `v3.0.0` | 升至 `v3.0.0` | **同步升至 `v3.0.0`** | **是** |

### 版本兼容自推导约束（前端依赖）

前端设置页会根据 Git Tag 列表自动计算**「最新世界书版本」**与**「适配当前世界书的最新前端版本」**（逻辑见 [src/scriptRef.js](../src/scriptRef.js)）：

1. **历史基线**：
   - `v2.0.0 ～ v2.0.2` 共用 `v2.0.0` 世界书。
   - `v2.0.3` 起至 `v2.0.x` 后续纯前端补丁（如 `v2.0.4`）共用 `v2.0.3` 世界书。
2. **`v2.1.0` 及之后约定**：
   - 每个 `X.Y.0` 代表该小版本分支的世界书基准；同分支下的所有 `X.Y.Z`（`Z ≥ 0`）均向下兼容 `vX.Y.0` 世界书。
   - **禁止**在改动世界书协议、字段或提示词核心规则后，仅以修订号（如 `v2.0.4`）发布；凡是改动了世界书的发版，必须升级小版本至 `vX.(Y+1).0`（如 `v2.1.0`）。

---

## 二、正式打包前核对清单

确认进入发版后，按顺序完成以下操作：

1. **审校提示词与配置同步**：
   - 若改动了 `worldbook/` 中的世界书源码分片（如 [worldbook/20-skeletons-micros.js](../worldbook/20-skeletons-micros.js)、[worldbook/48-story-prompt.js](../worldbook/48-story-prompt.js)、[worldbook/50-prompt-rules.js](../worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](../worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](../worldbook/70-tpl-update.ejs)），先按 [prompt-style](../.agents/skills/prompt-style/SKILL.md) 完成去古风与 Token 复核。
   - 核对 [src/data.js](../src/data.js) 中的 `DATA` 与 [worldbook/00-header-data.ejs](../worldbook/00-header-data.ejs) 顶部的 `@data-begin` ～ `@data-end` 完全一致，以及 [src/state.js](../src/state.js) `SUB_PLACE_SUFFIX` 与 [worldbook/10-utils-region.js](../worldbook/10-utils-region.js) `_subPlaceRe` 字面一致。
2. **更新版本号**：
   - 在 [src/data.js](../src/data.js) 更新 `SCRIPT_VERSION`（若本次更新了世界书，同步更新 `WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](../worldbook/00-header-data.ejs) 顶部的 `// @version`）。
3. **执行打包构建**：
   - 运行 `node build.mjs`，自动从 `worldbook/` 拼装并回写根目录整编文件 [任务助手-世界书.ejs](../任务助手-世界书.ejs)（勿直接手改），同步生成最新 CDN 分发脚本（[dist/quest-assistant.js](../dist/quest-assistant.js)）与酒馆导入脚本 JSON（远程自动更新版 `命定任务助手脚本.json` / 本地离线版 `命定任务助手脚本-本地版-v*.json`；若版本号带 `-dev` 后缀则生成测试版 `命定任务助手脚本-v*-dev.json`），若升级了 `WORLDBOOK_VERSION` 还会自动替换生成 `命定任务助手世界书v*.json`。
4. **同步文档与日志**：
   - 按 [更新日志模版](changelog-template.md) 更新 [CHANGELOG.md](../CHANGELOG.md)（标注【需更新世界书】或【无需更新世界书】）；自 `v4.0.0` 起，跨主版本发版时同步将旧主版本日志滚动归档至 `docs/changelogs/`，根目录 `CHANGELOG.md` 始终保留当前主版本系列。
   - 同步更新 [README.md](../README.md)、[使用说明.md](../使用说明.md) 与 [AGENTS.md](../AGENTS.md) 中的当前版本号及世界书文件名引用；若本次新增或调整了面向作者的扩展接口（如 `qa_event_hooks`），同步更新 [event-chain-integration.md](event-chain-integration.md) 等开发者文档与模板。
5. **全量验证并推送 Tag**：
   - 运行 `node --test test.mjs`，必须全部通过（`0` 失败，含构建产物一致性断言）。
   - 提交发布 commit、打上 `vX.Y.Z` Tag 并一并推送远端；如需刷新 CDN 缓存，执行 `node tools/purge-cdn.mjs`。
