# 更新日志（CHANGELOG）

本文档记录「任务助手（Quest Assistant）」自初始化以来的全部功能更新、优化与问题修复。新增条目请按 [更新日志模版](docs/changelog-template.md) 分类填写。

---

## 2027-01-02

### `v3.22.0`（`c51a4fa` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书与前端（刷板全模式同区局部动态条件避重、区域与世界词条及旅途见闻微观边界收口、双 `[mvu_plot]` 条目对齐 `ignoreBudget: true` 防长对话预算误裁），**须导入新版 `v3.22.0` 世界书（[命定任务助手世界书v3.22.0.json](命定任务助手世界书v3.22.0.json)）并升级前端脚本至 `v3.22.0`**；零存档迁移，对未安装其他生态扩展的单开玩家保持零额外开销。

#### 优化
- **【生态协同 · 刷板全模式同区局部动态避重】**（`c51a4fa`、`58c203b`、`b60f265`）【需更新世界书】：
  - 在 `init` / `relocate` / `refill` / `rescan` 四种刷板模式下，防御性只读检查 `/事件/事件助手/活跃` 并按当前区域精准匹配同城/同区活跃条目，仅提取精简 `主题`（去重、空白折叠、安全截断至 28 字符、至多 4 条，附 `try/catch` 静默降级）并在命中非空时输出独立避重行，避免与同区正在追踪的局部地标动态线索重影或提前泄露未显现内容；未安装、无匹配或非刷板轮严格 `+0 Token` 且零点名外部插件（[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）。
- **【区域与世界词条、旅途见闻微观边界收口】**（`c51a4fa`）【需更新世界书】：
  - 在 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 完整版与精简版词条规则中同步明确：单处街巷、铺面或地标的短期局部异动，在未波及区域秩序、物价或常态时不写入区域词条；离开旧区域满 14 天重返改写仅反映区域级常态变化；旅途见闻同步明确不把进行中的局部突发异常写成静态见闻。

#### 修复
- **【世界书双条目启用 `ignoreBudget: true` 防预算误裁】**（`c51a4fa`）【需更新世界书】：
  - 在 [build.mjs](build.mjs) 将 `createWorldbookEntry` 的 `ignoreBudget` 由 `false` 改为 `true`，与生态内其他双 `[mvu_plot]` 扩展对齐，避免长对话触发酒馆世界书 Token 预算裁剪时静默裁掉剧情引导或变量更新条目导致状态残留。

#### 其他
- **【`v3.22.0` 正式打包发布与验证】**（本次发版）【需更新世界书】【需更新脚本】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION`（[shared/config.js](shared/config.js)）与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.22.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)，补齐刷板全模式避重、地理树同省异镇隔离、野外探索隔离、`try/catch` 降级与 `ignoreBudget: true` 强断言回归测试（[tests/cases/01-worldbook-core.mjs](tests/cases/01-worldbook-core.mjs)、[tests/cases/04-notes-lore-aftermath.mjs](tests/cases/04-notes-lore-aftermath.mjs)、[tests/cases/08-build-updater-contract.mjs](tests/cases/08-build-updater-contract.mjs)），运行 `node build.mjs` 生成全套正式产物并自动清理旧版 `v3.21.0` 交付文件，通过 `npm run lint` 与全量 `node --test test.mjs`（`156/156` 全部通过）。

### `v3.21.0`（`3c65ed9` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书与前端（原版任务与事件链按需开启行动笔记、双条目注入号段迁移至 `1600 / 101500`、冒险者公会与狩猎行会委托板让路原版数量、原创剧情主角性别上限放宽至 100 字并改多行输入，以及多轮地理层级解析加固与奖励解析修复），**须导入新版 `v3.21.0` 世界书（[命定任务助手世界书v3.21.0.json](命定任务助手世界书v3.21.0.json)）并升级前端脚本至 `v3.21.0`**；零存档迁移，旧存档与既有任务完全兼容。

#### 重要更新
- **【原版任务与事件链按需开启行动笔记】**（`f8eb82b`）【需更新世界书】【需更新脚本】：
  - 支持在面板中为原版任务与事件链按需开启「行动笔记」，同步打通前后端与世界书的 `optIn` 注入范围、建桶/收尾规则与提示词衔接（涉及 [shared/statusRules.js](shared/statusRules.js)、[shared/worldbookBridge.js](shared/worldbookBridge.js)、`src/actions/`、`src/state/`、`src/ui/`、[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）；未开启笔记的目标保持零额外注入。
- **【双条目注入号段迁移至 `1600 / 101500`】**（`d635d41`）【需更新世界书】：
  - 在 [build.mjs](build.mjs) 将剧情引导条与变量更新条的注入 `order` 从 `1150 / 99999` 迁移至 `1600 / 101500`，并同步更新 [AGENTS.md](AGENTS.md)、[README.md](README.md)、[docs/roadmap.md](docs/roadmap.md) 及相关单测断言。

#### 优化
- **【原创剧情主角性别自由词放宽至 100 字】**（`27c07c2`、`243b7c0`）【需更新世界书】【需更新脚本】：
  - 在 [shared/storyGender.js](shared/storyGender.js)、[src/ui/storySpacePage.js](src/ui/storySpacePage.js)、[src/ui/storyBanner.js](src/ui/storyBanner.js)、[src/styles/02-board-left.css](src/styles/02-board-left.css) 与 [src/styles/06-settings.css](src/styles/06-settings.css) 将原创剧情主角性别自由词上限放宽至 100 字，输入控件改为多行文本框并标注字数上限，同时适配长文本展示。
- **【顶部统计分片防断词】**（`3c65ed9`）【需更新脚本】：
  - 优化委托板顶部统计分片布局样式（[src/styles/02-board-left.css](src/styles/02-board-left.css)、[src/ui/boardDossier.js](src/ui/boardDossier.js)），防止统计标签意外断词。

#### 修复
- **【地理层级解析加固：省经自然过渡段下钻与跨省边界防护】**（`3c65ed9`、`74c2889`、`29fe116`、`dd38b00`）【需更新世界书】【需更新脚本】：
  - 修复省级经道路/方位段进入城镇外围未下钻的问题，贯通「省 - 自然过渡段 - 城镇」解析路径，加固后缀边界、跨层停机与索引缓存，并完成一审与二审收口：补齐冰原剥尾、短路径防误升格、过渡子区白名单、片区下钻、孤儿城镇匹配以及跨省前缀/后缀边界防护（[shared/geo.js](shared/geo.js)、[tests/cases/02-region-geo.mjs](tests/cases/02-region-geo.mjs)）。
- **【冒险者公会与狩猎行会委托板让路原版数量】**（`1148063`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 调整委托板规则：按原规则与应有数量正常生成、不缩减委托数；存在合适且标为「公开」的在板可接条目时顺带并入，其余栏位照常补足，仍禁止填入「非公开」条目或泄露后台字段。
- **【奖励括号/领取方式误拆与品质误判修复】**（`f8eb82b`）【需更新脚本】：
  - 修复括号说明与领取方式文本导致的奖励误拆，并在 [src/rewardDisplay.js](src/rewardDisplay.js) 调整 `classifyRewardSlot` 匹配顺序：先匹配去括号主文本的显式品级，再按括号首位显式品质词兜底，避免括号后半句比喻（如「对标史诗级上限」）抢先劫持品质判定（补齐回归测试 [tests/cases/04-notes-lore-aftermath.mjs](tests/cases/04-notes-lore-aftermath.mjs)）。

#### 其他
- **【`v3.21.0` 正式打包发布与验证】**（本次发版）【需更新世界书】【需更新脚本】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION`（[shared/config.js](shared/config.js)）与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.21.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)，运行 `node build.mjs` 生成全套正式产物并自动清理旧版 `v3.20.0` 交付文件，通过 `npm run lint` 与全量 `node --test test.mjs`（`155/155` 全部通过）。

---

## 2026-12-27

### `v3.20.0`（`5680183` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书与前端（正式上线「薄引子 + 本地主线原地生长 + 自然结算」新引擎、高阶生态裁撤低阶支线与低危终局可选线索闭环、剧情篇章礼让原因透明提示、委托右栏分层瘦身与委托定制原地展开），**须导入新版 `v3.20.0` 世界书（[命定任务助手世界书v3.20.0.json](命定任务助手世界书v3.20.0.json)）并升级前端脚本至 `v3.20.0`**；旧存档中带 `真相` 或 `预期收益` 栏位的既有任务保持向下兼容，无需清空或迁移旧档。

#### 重要更新
- **【薄引子建板与本地主线原地生长引擎】**（`5680183` ~ `cd146df`）【需更新世界书】【需更新脚本】：
  - 重构世界书任务生成与推进机制：新建本地主线与支线统一生成极简薄引子（省略预设 `真相` 与固定 `预期收益` 栏位，优先使用对象字典型 `列表` 便于增量增删），取消建板 21 骨架抽签与稀缺 `【假象余震】` 二段伏笔机制（旧档既有静态任务与 `预期收益` 栏位仍保留兼容读取与结算，并统一清洗残留后台标签）。
  - 本地主线在 `<user>` 实际介入或接取后于原条目内原地立项并按 `起势 → 变局 → 终局` 三拍自然生长（动态写入 `阶段`、`定调`、`阻力`、`人物`、`现状`、`纪要`），配合三条推进铁律（`防早泄与步幅`、`有感阻力不卡关`、`自由生长`）与纯口语接取/防整块覆写保护，避免点对点跳过旅途或单轮速通；拆分现状回喂字段并实现双端共享前缀清洗（[shared/statusRules.js](shared/statusRules.js)），同步强化「悬疑交涉」关闭偏好在建板与原地立项定调中的全链路生效。
  - 前端新增纯黑箱动态状态解析与卷宗动态局势展示，显著压降初始化、跨区与活跃轮框架 Token 开销（初始化与跨区纯框架各省约 `1,000+ Tokens`）。
- **【高阶生态优化：裁撤低阶支线、自由空位补板与低危终局可选线索】**（`eec01b1`、`16fb811`、`bf5ab8d`）【需更新世界书】：
  - 严格遵守原版各聚落与区域任务层级上限；当 `<user>` 处于第 4 生命层级及以上时，自动裁撤城镇、机遇探索与野外探索中的低阶支线配额（支线配额归 `0`，多条主线时保留 1 条在公会板公开展示、其余走非公开渠道），并将补板（`refill`）门控切换为排除已接取、`★已锁定`、事件链、剧情任务与残留支线后的自由空位 `< 1`。
  - 高阶角色处理低危本地主线仍完整保留 `起势 → 变局 → 终局` 三拍节奏（保留高阶装低阶扮演体验）；进入 `终局` 且未处于礼让或剧情高潮静默时，每轮至多 1 次在步幅末尾追加半句非强制提示：契合现场可顺带透出指向邻近高危区或大城的高阶异常线索，`<user>` 主动追查时走 `剧情追加` 按邻近目标地上限定级展开，不契合则直接收尾，平时严格 `+0 Token`。
- **【自然结算规则重构与双条目分工对齐】**（`4b6984a`）【需更新世界书】：
  - 去除历史「降 1 档 / 降档结算」旧词，明确无固定栏位的本地主线圆满结案除明面赏金外，按任务等级、当事方财力与现场实存给出契合的实用物品、特产素材、装备或人情回报（实物 `D~C 级 1 件`、`B~S 级 1~2 件`，强推留瑕疵或客观失误仅给明面报酬，彻底失败无新收获），完整保留原版写实 / 丰厚越级双档品质与低阶装备封顶及单地点单批核心收获上限。
  - 修复 [worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 中 `收益边界` 仅在存在旧栏位时输出的隐藏门控缺陷，将自然结算与品质/装备封顶规则统一收束至剧情引导条，变量更新条精简为纯入库护栏（单条目 `all` 模式保持自足）。

#### 优化
- **【剧情篇章礼让原因透明提示】**（`20501fb`）【需更新脚本】：
  - 在 [src/storyArc.js](src/storyArc.js) 新增纯只读 `readStoryArcYieldInfo`，区分原版主线事件、100 档羁绊终章与扩展事件链三类礼让来源，并在启幕台预约前、待启幕、待重逢与进行中 4 处界面（[src/ui/storyBanner.js](src/ui/storyBanner.js)）及亮暗主题下明确展示礼让原因、恢复时机与异常核查指引。
- **【新版委托右栏瘦身与委托定制原地展开】**（`20501fb`、`faac505`、`a4876eb`、`b2f5583`、`bf5ab8d`）【需更新脚本】：
  - 无预设固定收益栏位的任务将右栏报酬区收紧为单条紧凑提示、已接取指引统一为「委托指引」、精简底栏文案，并在已有原地「当前局势」现状时自动省略重复的「最新进展」卡片。
  - 移除委托定制中已失效的 21 主轴骨架 UI 区块与骨架校验（保留只读旧档兼容与标签清洗），取消独立三级双页，将「过程阻力明细（23 项）」合并回「委托定制」右页默认收起、点击原地展开/收起且保持当前滚动位置（`Esc` 优先收起抽屉再退出定制页）。
  - 设置页按当前存档是否含老档收益槽动态隐藏「预期收益显示（老存档兼容）」并切换「修改模式」对应说明；对齐「丰厚越级」说明与世界书真实生效范围；兼容诊断中的双条目名称改用分行列表展示，避免长标题被截断折行。

#### 修复
- **【补建控制键、重扫清理、静默门控与多轮审校修补】**（`04212f1` ~ `bf5ab8d`）【需更新世界书】【需更新脚本】：
  - 修复空壳板补建覆写控制键、重扫漏删 `待重扫`、常规停留对纯支线/老档误触发原地立项、原地立项整块覆写与字段漂移、以及区间脏等级（如 `C-B`/`C/B`/`C至B`）误判低危层级等问题。
  - 消化网页端全景独立一审与二审复核（`#042`）问题清单：修复过程阻力抽屉切换与 `Esc` 收起时意外触发 `resetScroll` 跳回顶部的问题，清理残留死样式与死回调，并修正世界书 `50-prompt-rules.js` 末尾残留口语词（`利落收束` → `直接收束`）。

#### 其他
- **【全量单测迁移、`v3.20.0` 正式打包与文档同步】**（本次发版）【需更新世界书】【需更新脚本】：
  - 将 [tests/cases/](tests/cases/) 中 `01~09` 历史旧断言全面迁移至 `v3.20.0` 新架构并补齐 [tests/cases/10-living-story-exp.mjs](tests/cases/10-living-story-exp.mjs) 与礼让分流回归测试；同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION`（[shared/config.js](shared/config.js)）与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.20.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)，运行 `node build.mjs` 生成全套正式产物，并通过 `npm run lint` 与全量 `node --test test.mjs`（`152/152` 全部通过）。

---

## 2026-12-24

### `v3.19.0`（`b680403` ~ 本次发版）

> **兼容提示**：本版本更新了世界书（恢复非机遇立场下野外探索的活人势力生态、为「地下与反派」立场补齐野外主动掠夺与作恶分流、引入 `1 活人 + 1 生态古迹` 配对抽签与精准门控的低阶武器防具残件/通缉犯另领赏金规则），**须导入新版 `v3.19.0` 世界书（[命定任务助手世界书v3.19.0.json](命定任务助手世界书v3.19.0.json)）并升级前端脚本至 `v3.19.0`**；零存档迁移，旧存档与既有任务完全兼容。

#### 重要更新
- **【野外探索活人生态回归与 4 立场差异化分流】**（`b680403`、`1c29b26`、`e45786b`、`ffc04e4`）【需更新世界书】：
  - 在 [shared/skeletonPrompts.js](shared/skeletonPrompts.js)、[shared/worldbookBridge.js](shared/worldbookBridge.js)、[worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js) 与 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js) 扩充 `QUEST_WILD_SEEDS`（新增 11 条现代西幻活人势力种子，标记 `living: true`）：`opportunity`（机遇探索，含城镇 fallback）继续独占纯秘藏/古迹/魔物巢穴，不混入活人匪帮；`order` / `auto` / `underworld` 野外启用 **`1 活人 + 1 生态/古迹` 配对抽签**，其中 3 条直球作恶种子（贵族商队、满载宿营的冒险者小队、防备松懈的边境矿场补给营地）标记 `strictStance: true`，仅 `underworld` 立场可见，绝不污染默认 `auto` 守序玩家。
  - 新增 `WILD_SKELETON_SOFT_BAN`（9 项），非机遇野外仅放行 `断后掩护`（适合野外险地掩护撤离），继续避开带委托人交付语境的 `护送突围` 与其余 8 个纯城镇骨架，且严格遵守玩家禁用偏好不越权复活。
  - 在 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 重写野外 4 立场视角（`underworld` 聚焦劫掠商队与贵族车队、伏击满载冒险小队、捕猎黑市活体或禁术实验体、偷袭边防哨所与矿场营地及走私暗线；`order` / `auto` 均衡覆盖拦路匪帮、匪帮营地、潜逃通缉犯、遇险商队、魔物清剿与古迹异象），并轻度分叉非机遇野外的 `标题`、`摘要` 与 `真相` 收束模板（解除「高宝藏地点特征」与「深层秘藏」强绑定）。
- **【野外活人目标精准门控防爆装与通缉犯另领赏金松绑】**（`b680403`、`1c29b26`、`e45786b`、`ffc04e4`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 新增 `_freeHumanLootTargetRe` 精准词面门控（排除 `无主营地` / `废弃矿场` 误触发）：仅在非机遇野外建板或活跃自由探索命中活人目标（含携带任务回城触发 `relocate` 与新旧混排）时注入极简规则——低阶普通武器防具按损毁残件处理，移交潜逃通缉犯给当地卫队可按当地规矩另领通缉赏金（不以搜身为由生硬克扣；城内古墓、纯魔物洞穴与常规空闲回合维持 `+0 Token`）。

#### 其他
- **【审校、12 项野外行为探针压测与 `v3.19.0` 正式打包发布】**（本次发版）【需更新世界书】【需更新脚本】：
  - 完成独立提示词语体与 Token 审校、独立只读代码一审及全部 4 项修补，补充 [tests/cases/02-region-geo.mjs](tests/cases/02-region-geo.mjs) 野外 4 立场 12 天循环抽签、极端禁用降级、软过滤边界与精准门控回归断言，并通过 12 项 DS 野外行为探针验证；同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION`（[shared/config.js](shared/config.js)）与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.19.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)，运行 `node build.mjs` 生成全套 `v3.19.0` 正式产物，并通过 `npm run lint` 与全量 `node --test test.mjs`（`150/150` 全部通过）。

### `v3.18.0`（`9317b08` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书与前端（行动立场新增第 4 档「机遇探索」、城镇机遇与野外探索统一合流为无固定报酬自由探索、野外探索补齐本地主线保底，并在常规停留目录表头补齐常驻休整防强推护栏），**须导入新版 `v3.18.0` 世界书（[命定任务助手世界书v3.18.0.json](命定任务助手世界书v3.18.0.json)）并升级前端脚本至 `v3.18.0`**；旧存档中已带固定收益栏位的任务继续按原流程结算，支持新旧混排零迁移兼容。

#### 重要更新
- **【行动立场新增第 4 档「机遇探索」】**（`9317b08`、`6a67ba9`）【需更新世界书】【需更新脚本】：
  - 在 [shared/statusRules.js](shared/statusRules.js)、[src/state/common.js](src/state/common.js)、[src/ui/customizeView.js](src/ui/customizeView.js) 与 [worldbook/10-utils-region.js](worldbook/10-utils-region.js) 扩展行动立场为 4 档（`随人设自动｜常规秩序｜机遇探索｜地下与反派`，仅存当前存档，新档默认仍为 `随人设自动`），并补齐琥珀金主题色与窄屏 `2×2` 响应式排布。
  - 选择「机遇探索」后，全部生成非公开、无雇主的高价值秘藏地点与主动探索机遇（城镇配额 `1~2 条本地主线 + 2 条支线`），不生成公开公告板委托与城镇跑腿，自动避让冒险者公会/狩猎行会公开建板规则，并新增 7 条城镇与近郊秘藏破框种子（[shared/skeletonPrompts.js](shared/skeletonPrompts.js)）。
  - 在 [worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js) 与 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js) 为「机遇探索」启用 `11 骨架 × 16 微词条` 硬池过滤（自动剔除 `护送突围`、`打造试制`、`成品验收`、`契约漏洞` 等 10 个雇主向骨架与 7 个雇主向微词条，极端禁用下亦不复活越界骨架），同时在城镇机遇中保留古迹余震伏笔槽（仅限 8 个合法机遇宿主）。
- **【城镇机遇与野外探索统一合流为无固定报酬自由探索】**（`9317b08`、`6a67ba9`、`1f034a7`）【需更新世界书】【需更新脚本】：
  - 在 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 通过 `_qbFreeRewardMode` 合流城镇机遇与野外探索：建板与后续追加省略 `预期收益` 字段、不走栏位 `兑现Patch`/`失效Patch`，改用正向品质封顶与成品红线（原版写实 / 丰厚越级双档均守低阶装备与技能书禁令，本地主线全任务成品装备至多 1 件，写实支线禁用武器、防具与饰品；按「外围探察→深入险境→核心秘藏」层次推进，单处地点全程只结算 1 批核心收获，反复搜查未预设暗格或密室不凭空生成额外高价值物品，取得核心收获后写明该处已搜空并推动结案）；微词条门槛与 `【多方竞速】` 自动转为纯剧情态演进（隔绝环境仅写 `竞速暂存` 不提前改进展）。
  - 在 [src/ui/rewardsAndReceipts.js](src/ui/rewardsAndReceipts.js) 与 [src/styles/03-dossier.css](src/styles/03-dossier.css) 为无固定报酬机遇卡片渲染琥珀金「机遇探索 · 自由收获」提示条，并为对应结案回执补齐自由探索结案提示（不影响事件链与原版任务）。

#### 优化
- **【野外探索保底主线与推进厚度对齐】**（`9317b08`、`6a67ba9`）【需更新世界书】：
  - 将 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 中的野外探索配额明确为**至少 1 条带完整骨架、微词条与隐藏 `真相` 的 `本地主线` + 1~2 条支线**，消除野外探索易被简化为单场遭遇战的体感落差；纯自由探索活跃轮同步屏蔽雇主向 `委托权责`，净省约 `105~1180 Tokens`。
- **【常规停留 `在板可接` 补齐常驻休整防强推护栏】**（`9317b08`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 所有立场的常规停留目录表头常驻补入休整防招揽约束，避免 `<user>` 明确休整或无意深入时仍被安排路人/店主主动拉客。

#### 其他
- **【全链路审校、多轮探针压测与 `v3.18.0` 正式打包发布】**（本次发版）【需更新世界书】【需更新脚本】：
  - 完成 3 路正交 DS 初审、独立只读双轨一审（代码边界 + 提示词语体/Token 审校）、8 场景 × 3 次（24 发）基础行为探针及多轮反复搜查/口胡密室前后对比探针验证；同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION`（[shared/config.js](shared/config.js)）与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.18.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用；运行 `node build.mjs` 生成 `v3.18.0` 全套正式产物（自动清理 `-dev.1` 测试包），并通过 `npm run lint` 与全量 `node --test test.mjs`（`150/150` 全部通过）。

---

## 2026-12-23

### `v3.17.0`（`3ab2220` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书与前端（新增新得物品默认入包与防自动穿戴约束、补齐日记终局状态同步与老存档纠偏及剧情篇章中文数字季数标示、调整收益为货币与常规实物分轨计价并优化支线轻步幅与接取后不跳交互刹车），**须导入新版 `v3.17.0` 世界书（[命定任务助手世界书v3.17.0.json](命定任务助手世界书v3.17.0.json)）并升级前端脚本至 `v3.17.0`**。

#### 重要更新
- **【新得物品默认收入背包与防自动穿戴约束】**（`b6133ab`）【需更新世界书】：
  - 在 [worldbook/45-bond-state.js](worldbook/45-bond-state.js)、[worldbook/48-story-prompt.js](worldbook/48-story-prompt.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 为角色羁绊（50/100 档与间章引子，且 `禁发物品: true` 严格不注入）、常规任务（含建板轮活跃任务补盲）、剧情篇章与旅途偶遇补齐双条目正交约束：剧情引导条约束新得物品默认收入背包、`<user>` 未明示时不代写穿戴或佩戴；变量更新条约束 `<user>` 新得物品默认写入 `/主角/背包`，未明示穿戴或替换时不写入 `/主角/装备`（正常放行主动换装与同伴收礼，常态空闲轮与豁免场景均为 `+0 Token`），避免 AI 将新获纪念物、饰品或小物直接穿戴并顶替原有装备。
- **【日记终局状态同步、老存档纠偏与剧情篇章中文数字季数标示】**（`f2573b2`、`2a47431`）【需更新世界书】【需更新脚本】：
  - 统一跨端 `DIARY_ONGOING_RE` 单一真源（[shared/diaryMatch.js](shared/diaryMatch.js)、[shared/worldbookBridge.js](shared/worldbookBridge.js)），在 [worldbook/35-calendar-lore.js](worldbook/35-calendar-lore.js)、[worldbook/48-story-prompt.js](worldbook/48-story-prompt.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 补齐日记终局结局同步写回与跨季防串页加固；前端 [src/state/diaryReceipts.js](src/state/diaryReceipts.js)、[src/storyArc.js](src/storyArc.js) 与 [src/ui/loreDiaryViews.js](src/ui/loreDiaryViews.js) 新增老存档日记进行中状态自动纠偏及剧情篇章中文数字季数标示，并完成双轨一审修复与回归测试补齐。

#### 优化
- **【收益分轨计价口径调整与公会板联动报酬展示优化】**（`92756f8`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 将任务收益口径明确调整为货币与常规实物分轨计价（设货币栏时按同级委托基准与委托人财力足额计发，不因附带常规实物而折半扣减；非货币栏位作为额外收获独立控额），并优化公会板联动报酬展示。
- **【支线轻步幅与接取后赴现场/高阶不跳交互刹车优化】**（`3ab2220`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 补齐纯支线单点轻步幅约束，明确初遇、接取后前往行动现场及实力占优时不跳过现场交互直接结案，同时清理主线重复催收尾语。

#### 其他
- **【`v3.17.0` 正式打包发布与全量验证】**（本次发版）【需更新世界书】【需更新脚本】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION`（[shared/config.js](shared/config.js)）与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.17.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用；运行 `node build.mjs` 生成 `v3.17.0` 全套正式产物（自动清理旧版 `v3.16.0` 世界书与离线脚本包），完成新得物品入包约束独立语体审校与 3 路模型探针验证，并通过 `npm run lint` 与全量 `node --test test.mjs`（`149/149` 全部通过）。

---

## 2026-12-22

### `v3.16.0`（`fb6e9d7` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书建板与推进规则（新增外部风物与材料拓展优先取材软引导、解除主线分批奖励进度条与设施/水渠/赌约锚点、任务与剧情篇章标题全面转向日式西幻现代白话、补齐主线礼让/羁绊/终局高潮期自动 `refill` 暂缓门控及修正终局日记 `附注` 格式）与前端模块化重构，**须导入新版 `v3.16.0` 世界书（[命定任务助手世界书v3.16.0.json](命定任务助手世界书v3.16.0.json)）并升级前端脚本至 `v3.16.0`**。

#### 重要更新
- **【建板新增外部风物与材料拓展优先取材软引导】**（`1c71d43`）【需更新世界书】：
  - 在 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 建板规格中新增 `风物取材` 软引导：涉及采集、狩猎、驯养、制作原料或奖励素材时，如果上下文已有当地动植物、矿物、材料或生态拓展设定，在契合等级与情境的前提下优先取材，同时不强行纳入、不违背原有的时令地貌、稀缺度与未披露限制。
- **【解除主线分批奖励进度条与设施/水渠/赌约锚点】**（`3ca8f86`）【需更新世界书】【需更新脚本】：
  - 在 [shared/skeletonPrompts.js](shared/skeletonPrompts.js)、[shared/skeletons.js](shared/skeletons.js)、[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/48-story-prompt.js](worldbook/48-story-prompt.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 与 [src/ui/boardDossier.js](src/ui/boardDossier.js) 全面解除主线分批奖励进度条及水渠、设施、赌约等历史题材锚点，同步清理多余寒暄用语，降低同类委托反复刷屏的机械感。
- **【任务与剧情篇章标题全面切换为日式西幻现代白话】**（`d52c159`）【需更新世界书】：
  - 统一升级 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 与 [worldbook/48-story-prompt.js](worldbook/48-story-prompt.js) 全部 7 处常规委托、野外探索、剧情追加及剧情篇章标题规格：由 `4~10` 字压缩口径调整为 `5~10` 字日式西幻白话短语（优选 `6~9` 字，允许 1 个自然的「的」字），明确同板各条变换句式、避免单一「地名+物件」模板，禁用古风四字格、文言缩写、双地名拼接、同字叠用与末尾附方式词；经独立语体审校定稿与 26 发专项 A/B 探针实测，4 字古风缩写、末尾方式词与野外模具连排全部清零。

#### 优化
- **【前端与世界书核心模块职责拆分】**（`fb6e9d7`、`5a27783`）【需更新世界书】【需更新脚本】：
  - 将剧情提示词、剧情前端动作与静默空间二级页拆分为独立模块（含 [worldbook/48-story-prompt.js](worldbook/48-story-prompt.js) 等），按独立代码一审意见清理冗余导入、复用清洗函数并同步更新开发文档。

#### 修复
- **【主线礼让、羁绊线与终局高潮期自动 `refill` 抢戏补板修复】**（`d52c159`）【需更新世界书】：
  - 在 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js) 中新增 `_qbPauseRefill` 门控并前移共用 `_isBondHookTaken`（[worldbook/45-bond-state.js](worldbook/45-bond-state.js) 直接复用单一真源），在主线 `<event>` 或外部 `yieldMainBoard` 礼让、角色羁绊进行中或有效待开启窗口、以及剧情篇章终局高潮期间暂缓被动自动 `refill` 补板（保留手动 `rescan` 穿透，且过期或被外部 `bond` 接管的待开启节点不误锁），消除关键剧情回合被无关补板抢戏及额外上下文开销的问题。
- **【剧情终局日记 `附注` 与占位符全角括号修复】**（`d52c159`）【需更新世界书】：
  - 将 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 与 [worldbook/48-story-prompt.js](worldbook/48-story-prompt.js) 中残留的全角括号占位符（终局日记 `附注`、`印象`、余震 `主角名`）统一改为 `<...>` 占位并明确 `附注` 为主角本人口吻，彻底解决模型照抄外层括号及人称跑偏的问题。

#### 其他
- **【全链路模型探针摸底与 `v3.16.0` 正式打包验证】**（本次发版）【需更新世界书】【需更新脚本】：
  - 覆盖 `v3.7 ~ v3.16.0` 完成 71 发四层基线实盘探针与 26 发标题专项及修复项 A/B 回归探针；同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.16.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用；重新运行 `node build.mjs` 生成 `v3.16.0` 全套正式产物（自动清理 `-dev.1` 测试交付文件），并通过 `npm run lint` 与全量 `node --test test.mjs`（`147/147` 全部通过）。

---

## 2026-12-20

### `v3.15.2`（`ca176ce`）

> **兼容提示**：本版本为纯前端世界书检测收紧修复补丁，**完全兼容 `v3.15.0` 世界书**（无需重导 [命定任务助手世界书v3.15.0.json](命定任务助手世界书v3.15.0.json)，升级前端脚本至 `v3.15.2` 即可）。

#### 修复
- **【第三方创意工坊兼容 DLC 误报「新旧条目混用」彻底修复】**（本次发版）【无需更新世界书】【需更新脚本】：
  - 移除 [src/scriptRef.js](src/scriptRef.js) 中 `isQuestAssistantEntry` 仅凭「标题含任务助手 + 正文出现 `/事件/任务情报板` 路径」的宽泛兜底分支，收紧为仅认任务助手自身强特征（`独立任务助手世界书条目` 身份横幅、协议块，或 `// @role` / `_wbRole` / `// @version` / `// @data-begin` 元信息头与核心路径组合），彻底修复第三方创意工坊兼容 DLC（如标题含「兼容任务助手」且正文提及 `/事件/任务情报板/任务日记` 的纯提示词扩展）及说明条目误触发「新旧条目混用」告警的问题。

#### 其他
- **【`v3.15.2` 正式打包发布与回归测试验证】**（本次发版）【无需更新世界书】【需更新脚本】：
  - 升级 `SCRIPT_VERSION` 至 `v3.15.2`（`WORLDBOOK_VERSION` 保持 `v3.15.0` 不变），在 [tests/cases/08-build-updater-contract.mjs](tests/cases/08-build-updater-contract.mjs) 补齐真实第三方创意工坊兼容 DLC 与说明条目的防误伤回归测试；重新打包生成 `v3.15.2` 产物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本-本地版-v3.15.2.json](命定任务助手脚本-本地版-v3.15.2.json)）并自动清理旧版 `v3.15.1` 离线包，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [CHANGELOG.md](CHANGELOG.md)，通过 `npm run lint` 与全量 `node --test test.mjs`。

### `v3.15.1`（`059cf3a`）

> **兼容提示**：本版本为纯前端世界书诊断修复与定位优化补丁，**完全兼容 `v3.15.0` 世界书**（无需重导 [命定任务助手世界书v3.15.0.json](命定任务助手世界书v3.15.0.json)，升级前端脚本至 `v3.15.1` 即可）。

#### 优化
- **【世界书异常诊断精准定位】**（本次发版）【无需更新世界书】【需更新脚本】：
  - 在 [src/scriptRef.js](src/scriptRef.js) 为 `legacy_dual_mixed`（新旧条目混用）、`duplicate_role`（同角色条目重复）、`legacy_mvu_update`、`missing_mvu_tag`、`versionConflict`、`missingRoleVersion`、`disabled` 与 `partial_disabled` 全部诊断提示补齐命中的具体世界书名与条目标题定位（含正文标版本补 `[vX.Y.Z]`、标题大小写/省略 `v` 前缀防重复拼接及超上限截断），并在 [src/ui/settingsVersion.js](src/ui/settingsVersion.js) 调整设置页签悬浮提示分隔符，消除嵌套括号。

#### 修复
- **【世界书「新旧条目混用」误报修复】**（本次发版）【无需更新世界书】【需更新脚本】：
  - 收紧 [src/scriptRef.js](src/scriptRef.js) 中的 `isQuestAssistantEntry` 判定：不再仅凭标题包含「任务助手」或正文包含 `yue-234/quest-assistant` 链接直接命中，同时排除仅注册 `qa_event_hooks` 的外部事件链联动条目（含带 `// @version` 注释写法），彻底修复空分组分隔条、说明/备忘、仓库致谢或第三方事件链适配条目被误判为旧版单条目并触发「新旧条目混用」的问题。

#### 其他
- **【`v3.15.1` 正式打包发布与全量单测验证】**（本次发版）【无需更新世界书】【需更新脚本】：
  - 升级 `SCRIPT_VERSION` 至 `v3.15.1`（`WORLDBOOK_VERSION` 保持 `v3.15.0` 不变），在 [tests/cases/08-build-updater-contract.mjs](tests/cases/08-build-updater-contract.mjs) 补齐误伤防护与冲突定位回归断言；运行 `node build.mjs` 生成新版产物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.15.1.json](命定任务助手脚本-本地版-v3.15.1.json)）并自动清理 `命定任务助手脚本-本地版-v3.15.0.json`，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [CHANGELOG.md](CHANGELOG.md)，通过 `npm run lint` 与全量 `node --test test.mjs`。

### `v3.15.0`（`78b87af` ~ `79631c3`）

> **兼容提示**：本版本新增「全局唯一偶遇槽 × 6 回合节拍槽 × 野外场景奇遇与氛围型回礼」、独行者阶梯长 CD 多季续篇与启幕台旧角承接、原创主角性别与年龄/气质本地偏好、空地点开局保护与自定义静默空间、已退场角色归档闭环，并重构了委托板双端顶栏与「剧情与空间设置」二级页，**须导入新版 `v3.15.0` 世界书（[命定任务助手世界书v3.15.0.json](命定任务助手世界书v3.15.0.json)）并升级前端脚本至 `v3.15.0`**。

#### 重要更新
- **【全局唯一偶遇槽、6 回合节拍槽、野外场景奇遇与氛围型回礼】**（`a691c8c`、`0af0b5b`、`e920da1`）【需更新世界书】【需更新脚本】：
  - **城镇与野外统一零字段偶遇节拍**（[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/38-story-state.js](worldbook/38-story-state.js)、[shared/config.js](shared/config.js)）：城镇首访维持 35% 人物槽（内部分流老熟人重逢与原创过客），未命中首访的常规城镇与野外开放探索域统一接入 6 回合确定性节拍槽（前 4 槽择 1、后 2 槽硬留白，物理保证相邻奇遇间隔 ≥ 3 回合），彻底解决 65% 常规城镇首访未中后长期死城的问题；场景轻奇遇在变量更新条侧严格零写入、`+0` 字符，并排除山洞、古墓、下水道等封闭私密场景（保留埋骨圣所与野外前哨站）。
  - **刚擦肩三向分岔与氛围型零负重回礼**：明确擦肩次轮离开断开 / 顺手轻帮客串 / 主动深挖立项三条路径，随手轻帮按性格与出力自然给予当地饮品、近道、纪念小物或邻城风土传闻；收紧聊天唤醒规则（必须含寻人动词并支持带间隔号全名的短名唤醒），防止普通道别误拉入长篇，并补齐连续玩家消息抗 Swipe 与 `+6` 擦肩护栏。
- **【剧情篇章独行者阶梯长 CD 续季、同阶段续篇与启幕台旧角承接】**（`e4dda47`、`0af0b5b`、`e920da1`、`4f8c312`）【需更新世界书】【需更新脚本】：
  - **阶梯长 CD 续季与 3 季彻底收官**（[shared/calendar.js](shared/calendar.js)、[shared/storySeason.js](shared/storySeason.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[src/storyArc.js](src/storyArc.js)）：基于同纪元日期差与结案消息间隔建立阶梯门槛（`1→2 季：365 天 + 60 消息`，`2→3 季：730 天 + 100 消息`），第 3 季演完彻底收官不再续季；`已完结` 上限放宽至 36 条，前序记忆回喂超过 3 条自动裁剪为「最早 1 条 + 最近 2 条」；终局落幕或自然收束当轮可向 `/关系列表/<主角>/背景故事` 末尾追加 1 句本次经历与去向（严格跳过 `_隐藏` 与 `已退场` 角色）。
  - **启幕台旧角承接与同阶段续篇**（[src/ui/storyBanner.js](src/ui/storyBanner.js)、[src/actions/bondAndMaintain.js](src/actions/bondAndMaintain.js)）：启幕台新增「续开往季主角」芯片行与往期行内快捷入口，未满升季天数可手动开启「同阶段续篇」（不升季、不消耗 3 季上限），跨满天数正式升入第 2/3 季；兼容老存档缺失 `来源`/`地点`/`结案消息数`/`季数`、全/简称归并互斥、独立日记防串轨及世界书角色重逢隐形扫描。
- **【原创主角性别/年龄/气质本地偏好与右滑换人】**（`78b87af`、`a77f2b4`、`112b1fd`、`22572a5`）【需更新世界书】【需更新脚本】：
  - 新增纯 `localStorage` 本地偏好（[shared/storyGender.js](shared/storyGender.js)），支持「随机 / 女性 / 男性 / 中性」预设及自由词输入（可同时指定性别、年龄段或气质，如 `少女`、`无性别`），同步作用于「旅途擦肩」原创过客与「启幕台」原创主角，不污染存档、不影响指定世界书角色；接入同楼首滑随机锚点，连续右滑 Swipe 稳定轮换原型与性别。
- **【空地点开局保护、内置与自定义静默空间】**（`df9001c`、`a77f2b4`）【需更新世界书】【需更新脚本】：
  - 尚未读取到有效世界地点时暂缓自动初始化与城镇刷板；扩展原版特殊/私密/神国空间识别并开放纯本地「自定义静默空间（上限 30 条）」与 `qa_event_hooks.quietZone` 扩展声明，进入静默空间自动暂留旧情报板、屏蔽刷板与偶遇。
- **【羁绊已退场角色归档闭环与后台字段以果代因约束】**（`7192017`、`517c618`、`b75073b`）【需更新世界书】【需更新脚本】：
  - 羁绊页与日记页新增「已退场」归档与底部折叠恢复，自动联动屏蔽自动重逢、启幕台旧角开启与未启动的剧情预约并即时撤回隐形扫描；羁绊与剧情篇章后台字段统一补齐「以果代因、自然融入言行与神态」约束，并将正文线索高亮规则与角色羁绊线解耦。

#### 优化
- **【委托板顶栏双端 Grid 重构与「剧情与空间设置」双页二级页】**（`a77f2b4`、`a4d79ee`、`31a97df`、`23e04da`、`22572a5`）【需更新脚本】：
  - 将「原创剧情主角性别」与「自定义静默空间」从设置页迁入委托板专属双页二级页「剧情与空间设置」（左页主角偏好带「当前生效」状态条与保存按钮实时脏态反馈，右页静默空间带当前位置快捷切换条），设置页左栏大幅减负；
  - 彻底移除顶栏易误触的迷你「设为静默」药丸，重构委托板顶栏为 PC 双行四象限（左上大衬线地名 + 右上饱满重扫火漆大胶囊，左下摘要 + 右下 `静默空间` / `委托定制`）与手机端三段式底部等宽双按钮布局。
- **【世界书提示词独立审校与路线图清理】**（`0af0b5b`、`7192017`）【需更新世界书】：
  - 完成 `#024` 与 `#025` 全量新增提示词独立只读语体、去古风与 Token 审校定稿，并同步清理 [docs/roadmap.md](docs/roadmap.md) 已落地项。

#### 修复
- **【公开告示渠道判定、创意工坊 AST 与跨端边界修复】**（`08b7cdc`、`b75073b`、`90dc72d`、`e920da1`、`4f8c312`、`a77f2b4`）【需更新世界书】【需更新脚本】：
  - 修复引导语含显式「公会公告栏 / 悬赏栏 / 公会前台」却被误判为非公开渠道的问题；
  - 修复创意工坊 AST 阻断项与版本号输入框 `.qh-setting-ver-input` 选择器误串写性别输入框的问题；
  - 修复尾楼为 AI 时后台维护 `parseStoryArcOmen` 刻度错位提前 1 轮清理 `续接消息数`、第 4.5 步覆写显式 `季数: 1`、`arc_cur` 同名新日记被 `excludeTitles` 误排、启幕台预约离场原创老角与手输简称合流唤醒吞掉引子/未启用警告等边界问题，并补齐 146 项全量回归单测。

#### 其他
- **【`v3.15.0` 正式打包、文档同步与全量验证】**（本次发版）【需更新世界书】【需更新脚本】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.15.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本与交付文件名引用；重新运行 `node build.mjs` 生成 `v3.15.0` 全套正式产物（自动清理旧版 `v3.14.0` 世界书与本地离线包），并通过 `npm run lint` 与全量 `node --test test.mjs`（`146` 项通过、`0` 失败）。

---

## 2026-12-18

### `v3.14.0`（`461aaa1` ~ 本次发版）

> **兼容提示**：本版本升级了世界书重 R 词条真随机刷新、Swipe/Regenerate 重扫放行、旧板分桶避重、30 条去标题材破框种子、本地主线自由原创与低级委托惯性收口，并同步调整了均衡态悬疑权重、「纯正冒险（关阴谋）」预设配置及前端新玩家默认偏好，**须导入新版 `v3.14.0` 世界书（[命定任务助手世界书v3.14.0.json](命定任务助手世界书v3.14.0.json)）并升级前端脚本至 `v3.14.0`**。

#### 重要更新
- **【重 R 词条真随机刷新与 Swipe/Regenerate 双闸门放行】**（`461aaa1`、`2664a80`）【需更新世界书】【需更新脚本】：
  - **真随机词条轮换与 `plot` 零抽签隔离**（[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)）：`_genRng` 接入 `swipes.length`、`Math.random()` 与时间戳，彻底解除同楼重 roll（Swipe/Regenerate）或同日重扫时骨架与微词条推荐组合锁死的问题；同步统一 `_needGenRoll = _emitUpdate && _qbNeedGen` 门控并保留单测确定性开关 `qaDeterministicGen`。
  - **重扫结果楼右滑重 R 精准放行**（[shared/chatCount.js](shared/chatCount.js)、[shared/worldbookBridge.js](shared/worldbookBridge.js)）：新增 `isRescanRerollRetry` 双闸门判定（步进 `+1`/`+2` 且末条 AI 紧邻玩家发言），支持对刚重扫落地的结果楼直接右滑 `Swipe` 或 `Regenerate` 重新刷新一板并保活单次「关注方向」，同时继续拦截预约当楼误消费、连续 AI、续写 `continue`、`delta >= 3` 跨轮复活与 `swipe` 误触因果引爆。
- **【破除重扫同质化：旧板分桶避重、词条松绑与 30 条去标题材破框种子】**（`461aaa1`、`0fed25d`、`2664a80`）【需更新世界书】：
  - **同区旧板分桶避重**：同区重扫时将刚替换掉的旧未接任务单独写入降权避重桶（骨架 `×0.12`、微词条优先跳过）并输出 `本轮避重`（最多 6 条去重旧标题，不与 `已忽略` 重复、不污染已保留任务骨架，且跨区首探或跨城重扫不串味旧城旧任务）。
  - **本区词条衍生限 1 条**：`外部事件隔离` 将本区词条衍生上限收束为至多 1 条，重扫不再反复围绕固定 1~2 条 `[黄]/[红]` 词条换皮；同时准确区分「野外首次免费探索」与「同野外区二次重扫」。
  - **30 条去标立场感知破框种子**（[shared/skeletonPrompts.js](shared/skeletonPrompts.js)）：新增城镇公开 10 / 城镇非公开 10 / 野外探索 10 共 30 条西幻书面语题材切面，未填关注方向时每轮随机抽 2 条（遵循大类关闭与行动立场过滤），要求至少 2 条脱离当前剧情、本区既有词条与近期出场人物，并明确可拆分配给任意主线或支线、不必强行搭配骨架。
- **【默认未定制态开放主线自由度与无骨架中性推进】**（`461aaa1`、`2664a80`）【需更新世界书】：
  - 默认未定制态下，[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 将推荐骨架与微词条降为可选参考（支持直接自由原创），精简冗余渠道后缀与固定支线品类约束；[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 对无骨架原创主线改为中性推进演化，不再默认强拉悬疑偏差节奏。
- **【切断低级低价委托压级惯性】**（`461aaa1`、`2664a80`）【需更新世界书】：
  - 在城镇 `rescan` / `refill` / `relocate` 及存在保留项时新增独立选档纠偏，避免板上或近期低级、低价旧任务拖低新刷评级；高阶主角挂低阶公会/狩猎行会牌照时，低阶公开委托收束至至多 1 条、其余高阶事务经非公开/势力/探索渠道独立定档；3 层级及以上主角支线优先 `C~B` 级、避免连续生成 D 级低价委托。
- **【均衡态悬疑降权、「纯正冒险」精简与新玩家前端默认切换】**（`c1009c2`、`a7e27c2`）【需更新世界书】【需更新脚本】：
  - **均衡态悬疑降权至 `0.25`**：默认 `normal` 态下悬疑类骨架与微词条权重降至 `0.25`（主动选择「偏好」仍维持 `2.8`/`2.4`，破框种子保持等权）。
  - **「纯正冒险（关阴谋）」精简并设为新玩家全局默认**（[shared/skeletons.js](shared/skeletons.js)、[src/questPrefs.js](src/questPrefs.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)）：纯正冒险新增停用 `打造试制`、`工程修筑` 与全部 4 个生产建造微词条（保留 `珍稀采集`、`活体驯养`），并拆分采集与打造支线引导；前端对从未调过偏好的玩家默认采用「纯正冒险（关阴谋）」并自动带入新存档，已调过偏好或显式点过「恢复全部均衡」的玩家保持原配置不覆写。

#### 优化
- **【提示词语体独立审校定稿与路线图归档】**（`461aaa1`、`0fed25d`、`2664a80`）【需更新世界书】：
  - 完成独立只读提示词语体与 Token 审校定稿（消除 30 条种子高频词扎堆与武侠/口语词，修复跨段重词、方位词与标点作用域），并将「旅途擦肩升级为全局唯一偶遇槽 × 氛围型回礼」下一阶段方向归档至 [docs/roadmap.md](docs/roadmap.md)。

#### 修复
- **【一审边界修复与回归单测补齐】**（`2664a80`）【需更新世界书】：
  - 修复野外轻模式首次探索恒真死代码分支与文案自相矛盾、跨区进野外首探误污染旧城避重桶、`relocate` 空保留态漏注反 few-shot 尾句及 `本地主线` 引用推荐方位词写反等问题，并补齐全链路重 R、记忆压缩与偏好降权单测。

#### 其他
- **【`v3.14.0` 正式打包、文档同步与全量验证】**（本次发版）【需更新世界书】【需更新脚本】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.14.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本与交付文件名引用；重新运行 `node build.mjs` 生成 `v3.14.0` 全套正式产物（自动清理旧版 `v3.13.0` 世界书与本地离线包），并通过 `npm run lint` 与全量 `node --test test.mjs`（`138` 项通过、`0` 失败）。

---

## 2026-12-17

### `v3.13.0`（`e2ce3b1` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书定级规则、本地主线跨区/词条配比与隐秘/斩首微词条约束，并新增剧情篇章世界书角色隐形扫描激活、前端纯展示分桶与 3 栏圆满横幅，**须导入新版 `v3.13.0` 世界书（[命定任务助手世界书v3.13.0.json](命定任务助手世界书v3.13.0.json)）并升级前端脚本至 `v3.13.0`**。

#### 重要更新
- **【主角生命层级动态定级与未登记冒险者压级修复】**（`06987cd`、`12230a2`）【需更新世界书】【需更新脚本】：
  - **统一 `1~7` 生命层级解析单一真源**（[shared/statusRules.js](shared/statusRules.js)、[shared/worldbookBridge.js](shared/worldbookBridge.js)、[worldbook/10-utils-region.js](worldbook/10-utils-region.js)、[worldbook/45-bond-state.js](worldbook/45-bond-state.js)、[src/bond.js](src/bond.js)）：收口前后端层级解析，完整支持 1~7 层级、原版境界词与等级兜底换算，并同步修复 7 层 NPC 品质跌落默认 `'稀有'` 与 `"第五层级 (LV.19)"` 误吃 `1` 层的历史问题。
  - **5 档动态建板定级与高阶渠道分流**（[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）：建板改为读取 `/主角/生命层级`（`/主角/等级` 兜底）在当地世界书上限内按 5 档动态选级（`1层 D~C / 2层 C / 3层 C~B / 4层 B~A / 5~7层 A~S 级或当地高阶`），移除多处「常规城镇 D~C 级为主」硬锚点并保持野外轻模式零污染；冒险者扩展与狩猎行会在未登记（空值、`未登记`、`无`、`未加入公会` 等变体）时自动跳过档案参考，避免将无评级高战玩家压回低阶，低牌高战也自然分流至势力直接委托、私下托付、异象或主动探索。
  - **解除高阶任务关联封顶**：将 S 级六/七层敌对允许范围由 `仅 S 级剧情线` 放开为 `仅 S 级任务`，维护轮剧情追加改为按当地上限定级，因果引爆二段（含熟人升格前兆）放开至 `B~S` 级。
- **【剧情篇章世界书角色隐形扫描与自动激活】**（`07b5d5d`、`3c4c7f1`）【需更新脚本】：
  - 新增 [src/storyRoleScan.js](src/storyRoleScan.js)、[src/runtime/storyRoleScan.js](src/runtime/storyRoleScan.js) 与启幕台重检入口（[src/ui/storyBanner.js](src/ui/storyBanner.js)）：在预约指定世界书角色或推进世界书角色剧情篇章时，后台隐形扫描已启用的角色世界书条目（支持绿灯/蓝灯条目识别、替代条目优先级、缓存校验、手动重新检测与并发竞态防护），自动激活对应角色设定，并补充专项单测套件 [tests/cases/10-story-role-scan.mjs](tests/cases/10-story-role-scan.mjs)。
- **【委托板定位重塑、纯展示分桶与本地主线升级】**（`e2ce3b1`、`aaf7f7f`、`979dbe1`）【需更新世界书】【需更新脚本】：
  - 松绑本地主线允许护送、寻踪、追查等中篇委托自然延伸至邻镇或相邻区域，并将本地主线与伏笔宿主统一升级为 `1 骨架 + 1 微词条`（保留禁空纯骨架兜底）。
  - 前端在不改动底层持久化 `类别` 契约的前提下引入纯展示分桶，将「事件链（独立筛选胶囊）」「原版任务（青色徽章）」「老 6 栏剧情」「本地主线」「支线任务」清晰拆分展示，并盘活本地主线 3 栏圆满结案顶部横幅。

#### 优化
- **【隐秘行动与斩首行动微词条补齐生路约束】**（`9cb2f17`）【需更新世界书】【需更新脚本】：
  - 为 [shared/skeletonPrompts.js](shared/skeletonPrompts.js) 中的「隐秘行动」「斩首行动」补齐合理可行生路缺口与禁止模型临时反堵的约束，减少推进时被强行堵死或机械升格为全面混战的问题。
- **【刷板减法与提示词瘦身】**（`979dbe1`、`338e002`、`06987cd`）【需更新世界书】【需更新脚本】：
  - 清理刷板层老版 6 栏剧情死规则、UI 过时提示文案、`★已锁定` 到期空头文案与 `hList` 未使用 `deadline` 死字段，同步完成本轮世界书提示词独立语体审校定稿。

#### 修复
- **【委托板与剧情篇章边界缺陷修复】**（`08b73da`、`3c4c7f1`、`12230a2`）【需更新世界书】【需更新脚本】：
  - 修复原版任务误触 6 轮间章冷却、原生事件链分桶断层、世界书时限透传缺失与假阳性单测；修复剧情篇章隐形扫描替代条目优先级与重检并发竞态问题，并补齐缺省生命层级 NPC 羁绊防降档回归断言。

#### 其他
- **【`v3.13.0` 正式打包、文档同步与全量验证】**（`552c0aa` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.13.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本与交付文件名引用；重新运行 `node build.mjs` 生成 `v3.13.0` 全套正式产物（自动清理 `-dev.2` 测试交付文件），并通过 `npm run lint` 与全量 `node --test test.mjs`（`137` 项通过、`0` 失败）。

---

## 2026-12-16

### `v3.12.0`（`094a416` ~ 本次发版）

> **兼容提示**：本版本新增独立「剧情篇章（他者成长弧光 · 极简三拍）」与「旅途擦肩」剧情偶遇机制，同步重构委托板剧情架构并新增 `worldbook/38-story-state.js` 分片与前端紧凑剧情名片横幅及状态栏头像只读联动，**须导入新版 `v3.12.0` 世界书（[命定任务助手世界书v3.12.0.json](命定任务助手世界书v3.12.0.json)）并升级前端脚本至 `v3.12.0`**。

#### 重要更新
- **【新版剧情篇章（他者成长弧光 · 极简三拍）】**（`094a416`、`df6908c`、`c2a50bc`、`0aeabb7`、`748096f`、`4e3f82e`）【需更新世界书】【需更新脚本】：
  - **独立剧情架构与三拍成长弧光**（[worldbook/38-story-state.js](worldbook/38-story-state.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)、[src/storyArc.js](src/storyArc.js)）：将剧情玩法重构为独立节点 `/事件/任务情报板/剧情`，以「他者成长弧光」为主轴按 `起势 → 变局 → 终局` 三拍推进（支持世界书既有角色与原创命运主角双来源，内置按阶段本地映射的本拍节奏提示、西幻与日式奇幻原创原型短池、双轴人物轮廓与隐瞒类演出通用认知边界）；不套用常规委托骨架、微词条、6 栏预期收益与行动笔记，也不写入 `/任务列表`，终局按当前奖励尺度自然结算回报、写入区域/世界词条并以 `<user>` 第一人称记录任务日记（可选附主角告别独白 `附注`）。
  - **支持分道独行演进、礼让避让与启幕台预约**（[src/actions/bondAndMaintain.js](src/actions/bondAndMaintain.js)、[src/ui/storyBanner.js](src/ui/storyBanner.js)、[docs/event-chain-integration.md](docs/event-chain-integration.md)）：支持分道满 10 日后台独自演进，原版主线事件、角色 100 档终章及外部 `qa_event_hooks.story`（支持 `yield` 与 `blockCharacters`）活跃时自动礼让；委托板顶部新增「剧情篇章」紧凑紫雾渐变名片横幅与启幕台（支持预约指定世界书角色或原创题材倾向、手动「中断任务」自然收束与「删除任务」立即移除，以及与状态栏同源头像的只读联动）。
- **【旅途擦肩剧情偶遇与静默断连唤醒】**（`bfcb6fa`、`2141139`、`115d743`、`c501337`、`848eb25`）【需更新世界书】【需更新脚本】：
  - **全大陆日常/旅途偶遇与自然分岔**：除绝地与私密房间外，在城镇、异族聚落与野外旅途间隙按 35% 概率（带 10 回合跨区冷却与存档盐去复读抽签）自然触发 1 位原创过客擦肩；`<user>` 主动搭话或追寻即顺势切入三拍剧情篇章，离开或未搭理则自然错身断开、不尾随不强拉。
  - **面板直立、无名寻人与离场档案安全回喂**：擦肩前兆支持在面板点击直接重逢启幕，或在后续对话中提及特征词/姓名自然唤醒；支持立项姓名占位符对齐 `/关系列表` 键名与简称唯一前缀兜底匹配在场/头像，结案同步记录结案消息数。

#### 优化
- **【剧情篇章视觉排版、按钮命名与原创底座精简】**（`ac95cf1`、`a6ee459`、`c2c3d08`、`d52dc06`、`a322126`、`7f21442`、`7f605c6`、`327308b`）【需更新世界书】【需更新脚本】：
  - 重构剧情篇章横幅为半透明紫雾渐变紧凑名片（同步适配暗色主题），右侧固定阶段标，主角身份、动向与更新采用逐排网格对齐，操作按钮改称「中断任务」「删除任务」降低误点概率，并双端去除冗余同行标牌。
  - 精简原创主角底座、词条池与性别年龄主词条适配过滤，去 4 字原型标签防抄串，标题改正面短语锚点并完成独立去古风与语体审校。
- **【支持递增 `-dev.N` 测试版打包标记】**（`4c275f8`）【工程】：
  - [build.mjs](build.mjs) 与 [src/scriptRef.js](src/scriptRef.js) 支持 `vX.Y.Z-dev.N` 递增测试包命名与独立测试 UUID 生成，便于测试分支真机联调。

#### 修复
- **【剧情篇章多轮审校缺陷修复与回归加固】**（`45cf270`、`471a383`、`68533df`、`5002ced`、`ab1dc17`、`396ff51`、`dc4e6a6`）【需更新世界书】【需更新脚本】：
  - 修复擦肩紧急动作词过宽误杀、缺少称呼时真名回退泄露、唤醒冲突与重复立项拦截、余震避让与礼让保活、状态栏头像只读联动及弱模型容错等问题，并补齐前端简称唯一前缀兜底匹配。
  - 修复历史低危缺陷：假象余震二段硬拦重复留种，以及被动补检透传偏好播种参数。

#### 其他
- **【规划备忘与 `v3.12.0` 正式打包验证】**（`09d00a1` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 补充 [docs/archive/v3.12-story-arc-redesign.md](docs/archive/v3.12-story-arc-redesign.md) 架构设计记录、[docs/roadmap.md](docs/roadmap.md) 后续演进规划与 [tests/cases/09-story-arc.mjs](tests/cases/09-story-arc.mjs) 剧情篇章专项测试套件。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.12.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用与目录说明；重新运行 `node build.mjs` 生成 `v3.12.0` 全套正式产物（自动清理测试版与旧版 `v3.11.0` 交付文件），并通过 `npm run lint` 与全量 `node --test test.mjs`（`130` 项通过、`0` 失败）。

---

## 2026-12-15

### `v3.11.0`（`e5eae10` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书规则（收紧默认奖励尺度并新增「原版写实 / 丰厚越级」双档、豁免高阶同伴与高阶队伍免受低阶任务板压制、兼容组队赏金分账、封堵未兑现及已错失非货币收益提前剧透）与前端设置页奖励尺度切换及待阅结案回执盲盒收口，**须导入新版 `v3.11.0` 世界书（[命定任务助手世界书v3.11.0.json](命定任务助手世界书v3.11.0.json)）并升级前端脚本至 `v3.11.0`**。

#### 重要更新
- **【奖励尺度双档开关（原版写实 / 丰厚越级）与默认尺度收紧】**（`894d806`、`b2ac241`）【需更新世界书】【需更新脚本】：
  - **收紧默认「原版写实」奖励口径**（[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）：统一按原等级封顶（剧情与本地主线核心原等级、中坚降 1 档、基础降 2 档），收紧低阶红线（D 级禁用武器/防具/饰品/图纸，C 级禁用武器/防具/图纸且单人禁用饰品，D~B 级禁用技能书，支线禁用成品装备），总值与成品装备来源匹配委托基准、委托人财力与涉案利益。
  - **新增双档设置与跨存档静默同步**（[src/ui/settingsPage.js](src/ui/settingsPage.js)、[src/actions/bondAndMaintain.js](src/actions/bondAndMaintain.js)、[src/rewardDisplay.js](src/rewardDisplay.js)、[worldbook/10-utils-region.js](worldbook/10-utils-region.js)）：设置页新增「原版写实 / 丰厚越级」双档开关，选「丰厚越级」时恢复原「剧情任务圆满第 1 栏可 +1 档」并同步写入 `/事件/任务情报板/奖励尺度: "generous"`（默认档不占存档键，新档首轮建板同步带入、跨区重置自动保留）；兼容旧存档显式品级盲盒展示、折价清洗与凭证人情归类。

#### 优化
- **【高阶同伴与高阶队伍豁免低阶任务板压制】**（`edc7b6a`）【需更新世界书】：
  - 在城镇与野外版「在板可接」表头（[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)）明确本板仅面向 `<user>` 及与板上等级相符的常规委托/探索，实力明显高于板上等级的同伴或高阶队伍可按自身层级另接外部高阶委托、组织调令或应对独立事务，不写入本板，也不强行安排他们接取板上低阶委托。
  - 在「冒险者公会 / 狩猎行会联动」补齐高阶分流，防止 `[GuildBoard]` / `[HuntBoard]` 将高阶队友锁死在板上低阶条目；将「层级匹配 / 层级与串联」（[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）主语收窄为任务中的敌对角色与幕后势力，明确不限制高阶同伴的真实实力与独立事务。

#### 修复
- **【组队赏金分账兼容与待阅结案回执盲盒收口】**（`4e08d97`）【需更新世界书】【需更新脚本】：
  - 放开城镇团队任务的 `（团队）` 后缀并规范团队赏金格式（`团队总赏金 X（个人份额 Y）` / `按人数分账`），结算按 `<user>` 份额分账且非货币栏位默认归 `<user>`；修复 [src/state/diaryReceipts.js](src/state/diaryReceipts.js) 与 [src/actions/closing.js](src/actions/closing.js) 中待阅结案回执的盲盒收口问题。
- **【封堵未兑现及已错失非货币收益提前剧透】**（`e5eae10`）【需更新世界书】：
  - 在剧情引导条、变量更新条的通用规则、建板摘要、接取写入、`<task_info>` 奖励栏及公会联动中统一约束未兑现 `[□]` 与已错失 `[✕]` 非货币具体物品名称及品类仅在兑现当轮揭晓，禁止提前写入正文、选项或摘要。

#### 其他
- **【协作规范补充与 `v3.11.0` 正式打包验证】**（`35dcce3` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 在 [AGENTS.md](AGENTS.md) 补充测试分支验证通过后按涉及文件精准本地提交与敏感文件排除规则。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.11.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用；重新运行 `node build.mjs` 生成 `v3.11.0` 全套分发产物（自动清理旧版 `v3.10.0` 交付文件），并通过 `npm run lint` 与全量 `node --test test.mjs`（`118/118` 全部通过）。

---

## 2026-12-13

### `v3.10.0`（`14ac8c6` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书规则（正文线索 `<u>` 轻标按需注入、悬疑任务知情范围分流与终局交接收束、跨日时限粒度边界）与前端宿主样式控制、行动笔记防误删裁剪及共存扩展兼容性修复，**须导入新版 `v3.10.0` 世界书（[命定任务助手世界书v3.10.0.json](命定任务助手世界书v3.10.0.json)）并升级前端脚本至 `v3.10.0`**。

#### 重要更新
- **【正文线索高亮（`<u>` 轻标 + 宿主纯 CSS 控制）】**（`a57be89`、`f7fb8cf`）【需更新世界书】【需更新脚本】：
  - **零侵入正文轻标与按需条件注入**（[worldbook/10-utils-region.js](worldbook/10-utils-region.js)、[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）：仅在开启高亮、无外部主线事件活跃且存在有效调查/主线/羁绊/笔记事件链或到期引信时，在剧情引导条注入线索标注指令；采用条件前置约束（仅出现新的未查实客观异常、物证特征或关键言行矛盾时标记 1~2 处短语或半句，不标常规人物神态，真相已查明进入收尾交接时停标，禁止给清白或已招认对象编造假疑点）。
  - **宿主纯 CSS 开关与跨存档同步**（[src/runtime/clueHighlightStyle.js](src/runtime/clueHighlightStyle.js)、[src/entryMode.js](src/entryMode.js)、[src/actions/bondAndMaintain.js](src/actions/bondAndMaintain.js)、[src/ui/settingsPage.js](src/ui/settingsPage.js)）：默认开启且不写多余存档键，关闭时以宿主纯 CSS 同时隐藏下划线与主题高亮色并仅写 `正文线索高亮: false` 同步至 `/事件/任务情报板`（跨区重置自动保留，冷挂载与多存档切档自动对齐，零 `.mes_text` DOM 文本改写）。

#### 优化
- **【悬疑调查按知情范围分流、单城去权谋化与终局交接收束】**（`67106eb`、`f7fb8cf`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[shared/skeletonPrompts.js](shared/skeletonPrompts.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 中明确拆清不知情方与知情/隐瞒方的演绎边界（不知情方按表面认知与性格行事，不无故心虚遮掩或阻挠查证），单城悬疑移除跨城多方博弈与暗线站队诱导，`【悬疑反转】` 初段微矛盾锚定至物证/时间差/证词出入并放宽终局取舍以兼容和平结案，列表头就近锚定“按各角色知情范围演绎”。
  - 补充“未明示前往时不代写跨地点转场”与“核心真相已当面查实、转入交接或返程时合并常规搬运返程直达结算、不再制造新障碍拖延”的终局收敛出口，并限定补写/刷新 `时限` 仅用于跨日绝对日期（`YYYY年-M月-D日`），禁止写入临时小时倒计时。
- **【设置页精简去重】**（`f5e916e`）【需更新脚本】：
  - 移除设置页冗余的羁绊开关项，统一收口至「羁绊任务」页顶部原地胶囊直接切换，界面更清爽。

#### 修复
- **【行动笔记来源上限裁剪误删未用完「已准备」项】**（`f7fb8cf`）【需更新脚本】【需更新世界书】：
  - 修复 [src/actions/loreNotes.js](src/actions/loreNotes.js) 在 `已核实` 条目占满 `maxSources` 但总条数未满 `maxItems` 时，新写入的未用完 `已准备` 条目被当场裁剪并引发键号重复回滚的问题；同步将 [shared/config.js](shared/config.js) 与 `@data` 中的来源配额放宽为本地主线 `8` 组、剧情任务 `10` 组（总条数上限 `10 / 16` 保持不变）。
- **【槽位编号误连日记续篇、余震升格与设置连点竞态修复】**（`f5e916e`、`a57be89`）【需更新脚本】：
  - 修复任务槽位编号误连冒险日记续篇及余震升格为剧情任务时的处理异常；修复设置页连续快速切换开关时的 `ps.sweeping` 异步提交竞态问题。
- **【隐藏旧楼层消息计数免疫与第三方双 `[mvu_plot]` 扩展共存兼容】**（`703a976`、`bdc1bce`）【需更新脚本】【需更新世界书】：
  - 双轨消息计数免疫隐藏旧楼层导致的计数偏差，放行共存世界书授权节点，并收紧世界书条目识别特征，避免误判第三方双 `[mvu_plot]` 扩展条目。

#### 其他
- **【提示词确定性红线门禁、协作备忘与 `v3.10.0` 正式打包验证】**（`14ac8c6`、`67106eb` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 在 [tools/lint-repo.mjs](tools/lint-repo.mjs) 与 [tests/cases/01-worldbook-core.mjs](tests/cases/01-worldbook-core.mjs) 新增提示词确定性红线门禁（拦截禁用黑话/口语/情绪堆叠、`玩家` 越界指代、旧模板回流、冗余空行与 Token 预算膨胀），并补充《群像助手》跨视角协作边界备忘文档。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.10.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用；重新运行 `node build.mjs` 生成 `v3.10.0` 全套分发产物（自动清理旧版 `v3.9.0` 交付文件），并通过 `npm run lint` 与全量 `node --test test.mjs`（`113/113` 全部通过）。

---

## 2026-12-10

### `v3.9.0`（`fb2016c` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书角色羁绊奖励四态规则（支持独立屏蔽纪念品/实用物品与专属技能，以及纯剧情收尾与间章引子联动）与前端羁绊页原地胶囊开关及跨存档自动同步，**须导入新版 `v3.9.0` 世界书（[命定任务助手世界书v3.9.0.json](命定任务助手世界书v3.9.0.json)）并升级前端脚本至 `v3.9.0`**。

#### 重要更新
- **【角色羁绊奖励双独立开关与纯剧情模式】**（`fb2016c`）【需更新世界书】【需更新脚本】：
  - **独立控制纪念品与专属技能**（[src/bond.js](src/bond.js)、[src/actions/bondAndMaintain.js](src/actions/bondAndMaintain.js)、[worldbook/45-bond-state.js](worldbook/45-bond-state.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）：新增「纪念品 / 实用物品」与「羁绊专属技能」两项独立全局开关（默认双开，开启态保持既有奖励承诺不变）；关闭项以极简布尔键 `禁发物品: true` / `禁发技能: true` 自动同步至 `/事件/任务情报板/羁绊`（默认双开不占存档字段，恢复双开时自动回收空壳节点）。
  - **四态世界书提示词与间章引子联动**：仅开物品时 50/100 档转为专属纪念物或终章信物并禁发技能与技能书；仅开技能时移除 100 档退回给信物的出口，50 档无合适项时纯剧情收尾并禁发纪念品、信物或物品；双关切换为纯剧情模式（仅推进剧情、关系定位、解 50 锁与写角色日记）；关闭物品时间章羁绊引子同步移除「随手递来一件物品」并禁止借引子新增背包物品。

#### 优化
- **【羁绊页原地双胶囊开关、弹窗交互与动态里程碑文案】**（`fb2016c`）【需更新脚本】：
  - [src/ui/bondView.js](src/ui/bondView.js)、[src/ui/settingsPage.js](src/ui/settingsPage.js)、[src/styles/04b-bond.css](src/styles/04b-bond.css)、[src/styles/07b-dark-features.css](src/styles/07b-dark-features.css)：羁绊名录右上角 `50硬锁：开/关` 胶囊升级为点击直接原地切换，并排新增 `奖励：全开 / 仅物品 / 仅技能 / 纯剧情` 胶囊，点击原地展开适配亮/暗双皮肤及窄屏防越界的羊皮纸浮层勾选两项开关（支持点击外部与 `Esc` 收起并恢复焦点，同时与设置页实时互通）。
  - 角色详情页 50 / 100 档里程碑描述随四态开关动态联动，确保界面承诺与模型执行口径完全一致。
- **【跨存档切档与生成中止自动对齐】**（`fb2016c`）【需更新脚本】：
  - [src/runtime/mvuGuard.js](src/runtime/mvuGuard.js)、[src/runtime.js](src/runtime.js)、[src/ui/settingsPage.js](src/ui/settingsPage.js)：切换对话（`CHAT_CHANGED`）、页面重载及手动停止生成（`GENERATION_STOPPED`）后存在待对齐项时自动静默调度维护，避免切档首轮开关失效；切换写回补齐 MVU 落盘缓冲与 50 锁待钳位防抢跑守卫。

#### 其他
- **【`v3.9.0` 正式打包、静态检查与回归验证】**（本次发版）【需更新世界书】【需更新脚本】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.9.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用；重新运行 `node build.mjs` 生成 `v3.9.0` 全套分发产物（自动清理旧版 `v3.8.0` 交付文件），并通过 `npm run lint` 与全量 `node --test test.mjs`（`106/106` 全部通过）。

---

## 2026-12-09

### `v3.8.0`（`0f37c65` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书规则（冒险日记沉浸回忆录体系、`同行` 与同伴第一人称 `同伴批注` 页边留字、自定义续篇阶段标签、委托归属二选一自洽与可行收尾出口）与前端手记解析渲染及模块化架构，**须导入新版 `v3.8.0` 世界书（[命定任务助手世界书v3.8.0.json](命定任务助手世界书v3.8.0.json)）并升级前端脚本至 `v3.8.0`**。

#### 重要更新
- **【冒险日记沉浸手记升级与同伴页边留字】**（`698b16f`、`6ee7071`、`a831cd7`）【需更新世界书】【需更新脚本】：
  - **体量分档、分段写法与防编造约束**（[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)）：正文篇幅按体量分档（重要支线 `140~220` 字分 1~2 段、本地主线/剧情任务/重大事件 `220~360` 字分 2~3 段、角色羁绊 `180~300` 字分 1~2 段、续篇 `120~200` 字），明示段间用 `\n` 转义并禁止 JSON 裸换行；优先记录实际发生过的同行同伴互动、关键人物交锋、过程波折与应对细节（不凭空补编经过），自然提及收获不逐条列清单，已出现的细微未解异样一笔带过；`心情` 标注 `2~6` 字、`角注` 改为必填，续篇标签放活为 `<2~4字阶段标签，如转折/余震/结案>`。
  - **可选「同行」标注与「同伴页边留字」**（[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)、[src/state/diaryReceipts.js](src/state/diaryReceipts.js)、[src/ui/loreDiaryViews.js](src/ui/loreDiaryViews.js)、[src/styles/04-lore-diary.css](src/styles/04-lore-diary.css)、[src/styles/07-dark-base.css](src/styles/07-dark-base.css)）：常规日记新增零上下文回喂的可选 `同行` 与单篇至多 1 条 `同伴批注`（限熟络亲近且性格会翻看或调侃手记的同行同伴，且非 `<user>` 刻意隐瞒该同伴的私密内容，以该同伴第一人称口吻写页边调侃或补记）；前端手记在标题下方渲染轻量 `同行` 行、在页边角注下方以青绿虚线便签区分展示 `页边留字`，兼容浅/暗双皮肤、旧存档隐藏、字面量 `\\n` 拆段兜底、纯字符串署名解析及与羁绊日记互斥。

#### 优化
- **【任务生成委托归属二选一自洽、防微词条死锁与可行收尾出口】**（`0f37c65`）【需更新世界书】：
  - 在 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 与 [worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js) 中要求每条新建任务在「有委托/收购方」与「无雇主主动机会」间自洽二选一，并要求 `真相` 写明至少一条不违背微词条前提的可行处置与交割获益路径，避免出现无结算出口或词条互相卡死的任务设计（不误伤地下反派立场与野外轻模式）。
- **【前端日记视觉清晰度与架构模块化重构】**（`4885950`、`3cd67d2`、`6ee7071`）【需更新脚本】：
  - 完成前端源码、样式表与测试套件的模块化拆分，抽离 `shared/` 前后端与世界书唯一真源（由 `build.mjs` 自动注入），升级羁绊页局部插槽更新机制，减少整页重绘。
  - 移除冒险日记 `同行`、`页边留字` 与羁绊 `角色附记` 内心评价中的中文斜体样式（[src/styles/04-lore-diary.css](src/styles/04-lore-diary.css)、[src/styles/04b-bond.css](src/styles/04b-bond.css)），消除 Windows 下中文伪斜体发糊问题。

#### 修复
- **【PC 切任务卡死、回执重读、样式回归、IME 失焦与羁绊日记类别修复】**（`e85c846`、`698b16f`、`7db8d8b`）【需更新脚本】：
  - 修复 PC 双页切换任务卡死、待阅结案回执 settle 重读、暗色与响应式样式回归及羁绊页搜索框中文输入法（IME）组字态异常失焦复位问题。
  - 修复 [src/state/diaryReceipts.js](src/state/diaryReceipts.js) 将 `类别: 角色羁绊` 经 `normalizeQuestCategory` 误归一化为 `支线任务` 的既有问题，恢复日记顶部正确展示 `角色羁绊` 胶囊。
  - 对齐世界书拼装默认 LF 行尾与跨平台换行归一化测试。

#### 其他
- **【CI 自动化门禁、静态检查工具与 `v3.8.0` 正式打包验证】**（`b1e3170`、`e85c846` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 新增 GitHub Actions CI 工作流（[.github/workflows/](.github/workflows/)）、`package.json` 最小开发依赖配置与仓库静态门禁工具 [tools/lint-repo.mjs](tools/lint-repo.mjs)。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.8.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 版本引用；重新运行 `node build.mjs` 生成 [dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.8.0.json](命定任务助手脚本-本地版-v3.8.0.json) 与 [命定任务助手世界书v3.8.0.json](命定任务助手世界书v3.8.0.json)（自动清理旧版 `v3.7.0` 文件），并通过 `npm run lint` 与全量 `node --test test.mjs`（`104/104` 全部通过）。

---

## 2026-12-08

### `v3.7.0`（`a9f8d29` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书规则与区域判定逻辑（野外冒险区默认冻结与显式免费探索轻模式、原版冒险区域与标准城市三层对齐、通用外部 `/任务列表` 兼容分层与「冒险者扩展 / 狩猎行会」惰性联动、分段目标双端结案判定及自然地理区树下钻）与前端交互（野外温和暂留横幅与首次免单探索、羁绊页三视图与好感门槛筛选、相对天数时限换算与脚本冲突检测），**须导入新版 `v3.7.0` 世界书（[命定任务助手世界书v3.7.0.json](命定任务助手世界书v3.7.0.json)）并升级前端脚本至 `v3.7.0`**。

#### 重要更新
- **【野外冒险区默认冻结与显式免费探索（方案 1.5）】**（`c975e5b`、`636cd2c`、`7c40c0c`）【需更新世界书】【需更新脚本】：
  - **双标志分离（前后端双端字面同步）**（[src/state.js](src/state.js)、[worldbook/10-utils-region.js](worldbook/10-utils-region.js)、[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)）：拆分为 `isIsolatedLoc`（信息隔绝态，含城内下水道/密室/地窖与全部野外区；控制暂停自动 `init` / `relocate` / `refill`、【多方竞速】风声隔绝暂存、暂停「旅途见闻」与冒险者拓展借板）与 `isWildRegion`（野外冒险区域态；控制温和暂留横幅、免标 `staleRegion`、显式免费探索切「野外轻模式」及野外自刷板目录解静）；支持野外固定信息据点例外（`狩猎行会`、`冒险者公会`、`驿站`、`前哨站`、`哨站` 及其大厅/柜台/前台/分部，并排除下属地下密室等隔绝子点）。
  - **跨入新野外区首次免单探索（选 B 口径）**（[src/state.js](src/state.js)、[src/actions.js](src/actions.js)、[src/panel.js](src/panel.js)、[src/panelViews.js](src/panelViews.js)）：身处野外冒险区且情报板尚未记录本区情报（含开局野外无板）时，隐藏「下回合自动同步」黄条且不给原城委托打 `staleRegion` 灰标，改为温和暂留提示与「探索本区机遇（免费）」按钮（0 FP、不占 null 核心每日免费重扫次数，取消时不误退 FP 且自动清理空壳节点）；刷出本区机遇后，同野外区二次洗板回归常规 100 FP / 每日 1 次口径；同步对齐空板引导卡与委托定制页的野外探索文案。
  - **显式触发「野外轻模式」与严格解静范围**（[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）：仅在野外主动触发探索/重扫时启用野外轻模式，生成 2~3 条全部非公开的无雇主主动机遇/生态危机/秘藏（不设公开委托、公告板招募与城镇跑腿，仅选 `探索/危机/异象/调查`）与 1~2 条环境、异象或势力盘踞现状词条；推荐引擎在玩家已启用偏好池内优先抽取野外友好骨架与微词条（绝不越权复活禁用项），并补齐野外场景转化说明；当板上已是当前野外区自刷内容时仅解除「在板可接」目录静音（改为探索途中自然察觉痕迹或遭遇），【多方竞速】隔绝暂存、`旅途见闻` 与公会借板仍保持隔绝。
  - **原版世界书冒险区域与标准城市三层优先级对齐**（[src/state.js](src/state.js)、[worldbook/10-utils-region.js](worldbook/10-utils-region.js)）：按「文明据点/标准城市/图谱聚落标签优先否决 → 静态冒险区域名单与图谱危级/遗迹标签精准命中（放行诺斯加德纯 `地块` 行政区） → 泛化野外后缀兜底」三层执行；双端同步补齐 5 座含中点 `·` 专名（`伯恩·瑞瑟喃斯`、`艾琉德雷姆·尼尔`、`拜特·纳尔`、`达尔·苏克`、`诺瓦·瓦伦蒂亚城?`）防劈半、`臭鱼窝` 反否决与 `天霜王国`/`黑方舟`/`鹿鸣峡湾` 等有/无图谱一致性。

#### 优化
- **【通用外部 `/任务列表` 兼容分层与「冒险者扩展」惰性联动】**（`e9c8da3`、`01691e2`）【需更新世界书】：
  - 拆分 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 中的板上任务与纯外部 `/任务列表` 任务标志位：纯外部态改为轻量「外部任务推进」（关闭情报板 `波折节拍`、`分批兑现`、`折损与失效` 与 `收益边界`，同时保留 `区域与世界词条` 与 `任务日记` 触发资格），混合态追加「外部任务豁免」，兼容原版突发委托及各类扩展 DLC。
  - 新增「冒险者扩展 / 狩猎行会」只读惰性嗅探（未装 DLC 或常规逛街严格 0 字节增量，绝不写对方变量）：双档案共存时按兽族联盟区域优先匹配 `狩猎行会 + [HuntBoard]（D~S 级对应 1~5 阶）`、其余区域优先 `冒险者公会 + [GuildBoard]`；按精准门控提供「借板上市（仅公开待接条目、不强凑 3 项超标奖励）」「三档公会交割结算（纯支线/无微词条主线自动省略微词条门槛与核心栏说明，单双条目同步不提前写入 `已兑现`）」与「建板只读档案参考」。
- **【羁绊页防堆叠筛选、搜索穿透与僵尸记录清理】**（`da33937`）【需更新脚本】：
  - 升级 [src/bond.js](src/bond.js)、[src/panel.js](src/panel.js)、[src/panelViews.js](src/panelViews.js)、[src/panel.css](src/panel.css) 与 [src/actions.js](src/actions.js)：新增「全部 / 在场 / 离场」三视图胶囊切换与可调好感度门槛（`-100 ~ 100`，默认 `-100` 全显，本地保存于 `localStorage` 不污染存档）；在场角色、进行中/已预约羁绊及外部事件链接管项始终豁免门槛过滤，离场低于门槛项收纳至懒渲染折叠抽屉。
  - 新增两行紧凑工具栏（适配移动端窄屏），活跃角色超过 10 人时提供搜索框并支持直接穿透隐藏抽屉匹配（附带「低于门槛」轻标签与 IME 输入防打断）；在底部「已关闭的角色线」中自动标出已不在 `/关系列表` 的残留角色并提供一键移除（`removeDisabledBondCharacter`）。
- **【任务相对天数时限兜底换算与左栏预览统一】**（`da33937`）【需更新脚本】：
  - 在 [src/state.js](src/state.js) 的 `normalizeQuestDeadline` 中支持兜底换算老存档或模型偶发写入的相对天数（如 `10天`、`3日内`、`5天后`），结合任务 `更新日`（非纯 `/任务列表` 项无则回退情报板 `更新日`）随世界日推进自动递减，同时排除区间、节点进度、小时级与异常基准日；[src/panel.js](src/panel.js) 左侧目录兜底预览统一改走 `formatQuestDeadline(item).slipText`，消除裸拼时限文本残留。

#### 修复
- **【野外/文明父子边界隔离与未初始化/过期探索自愈】**（`636cd2c`、`7c40c0c`）【需更新世界书】【需更新脚本】：
  - 修复 `sameRegion`、`isDirectProvinceChild` 与 `needsProvinceRegionRefine` 跨越「野外父区 ↔ 文明子聚落」边界（如 `北部边境带 ↔ 曙光瞭望`、`放逐之地 ↔ 隐风关`、`风泣雪原 ↔ 天霜王国`、`暴风沙漠 ↔ 巡天王庭`）导致误解静、免费探索丢失或野外板被静默覆写成城镇名的问题，同时保留文明行省/地块（如 `红丘省 ↔ 风车镇`、`云息盆地 ↔ 白曜城`）的正常同区延续与细化。
  - 修复开局处于野外或隔绝态（无板或仅含控制字段空壳板）时变量更新条 `路径:` 与 `_visitPatchHint` 反向命令模型建板的问题，改为显式暂缓自动初始化并保持常规城镇态严格 `+0` Token；补齐预约野外免费探索后未消费即离开野外进入城镇时的自动降级（迁入新城镇降级 `relocate` 保留未接剧情、开局无板进入城镇降级 `init`、回到原城进入 `maintain`）并同步清理过期 `待重扫` 标记。
- **【分段目标状态误判结案、终局回退守门及原版/DLC 任务等级与行会兼容】**（`63b785d`、`e9c8da3`、`01691e2`）【需更新世界书】【需更新脚本】：
  - **双端精准结案状态判定**（[src/state.js](src/state.js)、[worldbook/35-calendar-lore.js](worldbook/35-calendar-lore.js)、[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)）：将单一 `CLOSED_TASK_RE` / `_closedTaskRe` 升级为双端同源 `isClosedTaskStatus` / `_isClosedTaskStatus`，排除进行中备注、分段/子目标/分支完成（「第一阶段顺利完成」「子任务已完成」等）、未满进度分数与百分比（避开 `4/12` 等日期误伤）、待回公会/行会交割（「待返回冒险者公会提交」「目标已完成，待回公会」等）及否定表述，同时放行全部/最终阶段收官与带未满进度的明确全局失败/放弃（「任务失败（进度 1/3）」等），修复大型分段任务完成首个小目标即被手记提前归档并弹出待阅结案回执的问题。
  - **终局回退守门与异常终态兜底**（[src/actions.js](src/actions.js)）：新增 `resolveClosedStatusText` 统一守住 `buildReceiptRecord`、`isEntryFailedOrCanceled` 与 `isEntryAftershockBlocked` 三处对 `prevFormal?.status` 的回退读取，防止上轮分段进行态污染本轮结案终局或假象余震留种；补齐 `已作废`/`已终止` 归入 `已放弃`（不误触发自动兑现）及复合终态「第一阶段失败，任务已完成」归入 `已完成`。
  - **原版/DLC 等级全链路与兽盟「行会」场所兼容**（[src/state.js](src/state.js)、[src/actions.js](src/actions.js)、[src/panel.js](src/panel.js)、[src/panelViews.js](src/panelViews.js)、[src/rewardDisplay.js](src/rewardDisplay.js)、[worldbook/10-utils-region.js](worldbook/10-utils-region.js)、[worldbook/35-calendar-lore.js](worldbook/35-calendar-lore.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）：`formalEntriesOf` 新增读取 `等级` 字段，提取时按 `等级 → 标题 → 详情` 兼容 `EX级` 与狩猎行会 `1~6阶`（并防「第一阶段」误识别成 `1阶`），同步补齐 `stripTaskTitle` 前后缀剥离、`qa_event_hooks` 等级归一化、盲盒支线/剧情品级映射及前后端等级展示（防拼出 `5阶级`/`B级级`）；双端 `SUB_PLACE_SUFFIX` / `_subPlaceRe` 与 `_populatedLocRe` 同步补齐 `行会`，避免进入兽盟「狩猎行会」误判换区或隔绝环境。
- **【跨区刷新死锁与版本假匹配综合加固】**（`b5d43c6`）【需更新世界书】【需更新脚本】：
  - **脚本版本自检与多实例冲突检测**（[src/scriptRef.js](src/scriptRef.js)、[src/runtime.js](src/runtime.js)、[src/panel.js](src/panel.js)）：运行时版本与兼容性判定（`runtimeVerified`）强制以脚本内置 `SCRIPT_VERSION` 为准，不再轻信共享全局状态上的 `loadedRef`；新增双加载器共存（`dual_loader`）、旧版存活实例接管（`duplicate_instance`）及远端标称 ref 与实际代码版本不符（`ref_version_mismatch`，含预发布标签校验）三类冲突识别，命中断定为 `脚本冲突 · 请去重` 并弹出设置红点与精确排查提示；补齐正常卸载清空 `win.__QuestHelperOfflineBundle` 与同窗口离线版临时热切换保留离线标记的边界处理。
  - **双端 `runtime_geo_compact_data` 读取对齐**（[worldbook/10-utils-region.js](worldbook/10-utils-region.js)、[src/host.js](src/host.js)、[src/panel.js](src/panel.js)）：世界书新增 `getvar(..., { scope: 'local' })` → `getLocalVar` → `chatMetadata.variables` 三层兜底，双端统一支持 JSON 字符串解析与 `places.length > 0` 有效性校验，并修复前端遍历宿主窗口读取地理数据时异常中断后续窗口回退的问题。
  - **自然地理区与断链节点树下钻同步**（[src/state.js](src/state.js)、[worldbook/10-utils-region.js](worldbook/10-utils-region.js)）：双端字面同步新增 `WILD_REGION_SUFFIX` / `_wildRegionRe`（与 `SETTLEMENT_NAME_SUFFIX` 解耦以保护省域判定）；当树下钻停留在省/国等大区层时，支持精确匹配地理库孤儿/断链节点（严格排除祖先节点）或安全落位未收录聚落与自然地理区（聚落优先覆盖自然地理区），消除前后端区域解析口径分裂导致的跨区旧情报横幅永不刷新死锁。

#### 其他
- **【`v3.7.0` 正式打包验证、历史规划归档与规范完善】**（`a9f8d29` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 按版本拆分归档历史规划至 [docs/archive/](docs/archive/)，在 [docs/changelog-template.md](docs/changelog-template.md) 与 [docs/release-guide.md](docs/release-guide.md) 约定自 `v4.0.0` 起按主版本滚动归档更新日志，并在 [AGENTS.md](AGENTS.md) 登记原版世界书只读参考路径。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.7.0`，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 文件引用；重新运行 `node build.mjs` 生成 [dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.7.0.json](命定任务助手脚本-本地版-v3.7.0.json) 与 [命定任务助手世界书v3.7.0.json](命定任务助手世界书v3.7.0.json)（自动清理旧版 `v3.6.0` 文件），并通过全量 `node --test test.mjs`（`101/101` 全部通过）。

---

## 2026-12-06

### `v3.6.0`（`f1eb832` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书规则与词条协议（日常 Token 精简与 10 项条件门控、行动立场三档与双向余波棋盘、防行动选项泄题、微词条演出强化与剧情 `1 演出 + 1 博弈` 搭配及 `'版本': 2` 生成偏好校验）与前端交互（独立事件链隐藏、普通委托放弃、委托定制演出/博弈双计数及旧偏好重置居中大弹窗），**须导入新版 `v3.6.0` 世界书（[命定任务助手世界书v3.6.0.json](命定任务助手世界书v3.6.0.json)）并升级前端脚本至 `v3.6.0`**。

#### 重要更新
- **【微词条演出强化、剧情任务 `1 演出 + 1 博弈` 搭配与旧偏好全清迁移】**（`7b8692a`、`99a6f44`、`9613934`）【需更新世界书】【需更新脚本】【不兼容旧定制偏好】：
  - 保留全部 23 个微词条并为双端目录（[worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js)、[src/questPrefs.js](src/questPrefs.js)）补齐 `演出（11 条）/ 博弈（12 条）` 角色分类；重点精修 7 条词条的生成、剧情与更新文案（强化 `[成品验收]`、`[收尾清理]`、`[击倒头目]`、`[连续作战]`、`[速战速决]` 的场面与 NPC 反应演出锚点；解除 `[攻打弱点]`、`[利用地形]` 的唯解法硬扣分并补齐真实物理/地势反馈），常驻 Token 零净增。
  - 升级剧情任务推荐抽选引擎（[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)）：双词条剧情任务预筛存在互不互斥搭档的首条微词条，按「自然跨类 → 温和跨类（亲和 `≥0.55` 且非 `off`，防纯文斗悬疑被强塞战斗词条）→ 兜底回退」三层优先配出 `1 演出 + 1 博弈`，取消 `late` 阶段硬截断并改为最终权重温和 `×1.2`，避免 `[控制损失]`、`[遵守禁忌]` 等词条被饿死。
  - 同步升级前端「委托定制」与协议版本（[src/questPrefs.js](src/questPrefs.js)、[src/panelViews.js](src/panelViews.js)、[src/panel.js](src/panel.js)、[src/panel.css](src/panel.css)、[src/state.js](src/state.js)、[src/actions.js](src/actions.js)、[src/runtime.js](src/runtime.js)）：微词条芯片展示「演出 / 博弈」标识与实时计数（`演出 X/11 · 博弈 Y/12`），底线校验升至微词条总数 `≥10`、每边 `≥5` 且跨城剧情骨架至少能配出 1 对互不互斥的 `1+1` 组合；同步对齐 `action_craft` 预设并启用 `'版本': 2` 强校验（前后端及世界书统一忽略无版本 2 的旧偏好，历史楼层回溯不再复活旧偏好；外部手动导入 JSON 豁免版本号，校验通过后保存时自动补写）。
  - 上线一次性旧偏好全清迁移与居中大弹窗提醒（三态标记 `'' / 'pending' / 'dismissed'`）：升级后自动清空旧版 `localStorage` 默认偏好、旧自定义方案与旧存档 `生成偏好`；仅对原先存过非默认配置的玩家在进入冒险手记时于正中央弹出带半透明遮罩、打开态入场动效、优先焦点与彩色「我知道了」主按钮的说明大弹窗，点击确认后写入 `dismissed` 态防止重复弹窗。
- **【当前存档「行动立场」三档、关注方向主导、重扫洗旧剧情与双向余波棋盘】**（`d19c99a`）【需更新世界书】【需更新脚本】：
  - 新增当前存档专属 `/事件/任务情报板/行动立场`（[src/panel.js](src/panel.js)、[src/panelViews.js](src/panelViews.js)、[src/actions.js](src/actions.js)、[src/state.js](src/state.js) 与 [worldbook/](worldbook/)）：支持 `auto`（随人设自动，缺省删键）、`order`（常规秩序）、`underworld`（地下与反派）三档，仅存当前存档 `stat_data` 不跨会话自动播种；21 骨架保持原权重，按立场切换渠道提示与演绎视角，并拓宽现有 7 类 `方式` 语义覆盖黑市悬赏与无雇主主动机会（非生成回合零增量）。
  - 提升「关注方向」为主导题材与立场视角，解放支线常规品类硬凑要求；区分跨区 `relocate`（仍保留全部剧情任务）与主动 `rescan`（仅保留已接取与 `★已锁定` 项，刷新未接取未锁定的旧剧情并补出新剧情）；左栏新增立场切换器与便捷重扫卡片，支持未先点应用方向时同事务顺手保存草稿并拦截 IME 组字态误提交。
  - 重构区域与世界词条棋盘（[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)）为中性双向余波规则，支持反派视角利用 `[绿]` 词条、暗面控制记 `[黄]` 及破坏颠覆升 `[黄]/[红]`；外部事件隔离按立场分流，消除 `underworld` 模式下强推「普通民生委托」的冲突，并同步前后端暗面渠道正则（`_privateUnderworldCueRe` / `PRIVATE_UNDERWORLD_CUE_RE`）。
- **【独立事件链前端隐藏与普通进行中委托放弃】**（`d19c99a`）【需更新脚本】：
  - 新增 [src/hiddenChains.js](src/hiddenChains.js) 并接入 [src/state.js](src/state.js)、[src/runtime.js](src/runtime.js)、[src/panel.js](src/panel.js)、[src/panelViews.js](src/panelViews.js)、[src/panel.css](src/panel.css)：按 `chatId` 隔离存储独立事件链隐藏列表（不污染 `stat_data`），同步过滤面板展示、任务计数、笔记未读红点与外部悬浮导航线索气泡，并提供折叠区一键恢复。
  - 在 [src/actions.js](src/actions.js) 新增 `abandonQuest` 动作与二次确认交互：允许放弃普通进行中委托，精准清理 `/任务列表` 对应前缀键（保留空对象）、同步清理情报板条目与控制键并防回执误抓；严格排除事件链与角色羁绊线。

#### 优化
- **【世界书日常 Token 精简与 10 项条件门控强化】**（`f1eb832`）【需更新世界书】：
  - 在 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 落地 10 项条件门控与精简：包含词条规则两档切换、冒险日记三分流、剧情/本地主线/支线活跃三档分流（无活跃非事件链任务时不注入冗余推进护栏）、强沉浸紧凑目录、笔记单路径、预计算折损、100 档契约按需裁剪及 `refill` 伏笔门控，并将 `refill` 补板阈值从 `< 4` 收紧至 `< 3`，降低日常非生成轮上下文开销。
- **【防行动选项泄题、防留白划重点与队友明暗分工理顺】**（`6fb401b`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js)（`[核实真伪]`、`[契约漏洞]`）补全防泄题与防抢跑边界：切分团队分工为「常规与明面分工自主处理」与「暗面伪装与隐藏破绽仅露轻度神态或泛泛直觉，待 `<user>` 主动追问或委托后再细查」，明确委托人与普通 NPC 不主动找出或递上隐藏物证；同步约束第三方预设附带的文末行动选项（含队友/NPC 视角与转场选项）不得引用后台真相与门槛，也不得把正文留白异常直接单列为排查或破局选项。

#### 修复
- **【`relocate` 事件链判定对齐与冗余变量清理】**（`d19c99a`）【需更新世界书】：
  - 修正跨区 `relocate` 下仅被提及的事件链剧情任务在 `_qbHasEventChainActive` 与任务日记判定侧的对齐问题，并移除 [worldbook/10-utils-region.js](worldbook/10-utils-region.js) 无用死变量 `_player`。

#### 其他
- **【设计备忘沉淀、路线图补充与 `v3.6.0` 正式打包验证】**（`f1eb832` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 新增设计备忘 [docs/archive/v3.6-stance-and-focus.md](docs/archive/v3.6-stance-and-focus.md) 与 [docs/archive/v3.6-micro-tags-upgrade.md](docs/archive/v3.6-micro-tags-upgrade.md)，并在 [docs/roadmap.md](docs/roadmap.md) 补充后续工艺/外勤词条扩充与第三方扩展兼容备选。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.6.0`，运行 `node build.mjs` 生成全套正式交付物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.6.0.json](命定任务助手脚本-本地版-v3.6.0.json)、[命定任务助手世界书v3.6.0.json](命定任务助手世界书v3.6.0.json)）并自动清理旧版 `v3.5.0` 产物，更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)。
  - 在 [test.mjs](test.mjs) 补齐 10 项条件门控、行动立场与双向余波、事件链隐藏与委托放弃、防选项泄题、微词条 1+1 抽选防饿死、每边 `≥5` 与跨城无互斥校验及旧偏好全清/居中大弹窗全链路回归用例，全量 `95/95` 通过。

---

## 2026-12-05

### `v3.5.0`（`ee47740` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书架构、词条协议与前端交互（新增角色羁绊 50 突破锁 × 100 终章篇与角色视角日记、委托定制宽幅三级页与命名方案、地域左到右逐步下钻解析及防套娃/短标题规则），**须导入新版 `v3.5.0` 世界书（[命定任务助手世界书v3.5.0.json](命定任务助手世界书v3.5.0.json)）并升级前端脚本至 `v3.5.0`**。

#### 重要更新
- **【角色羁绊专属任务线（50 突破锁 × 100 终章篇）】**（`69fe34f`、`d7ef6c9`、`afff860`、`f404afb`）【需更新世界书】【需更新脚本】：
  - 新增 [src/bond.js](src/bond.js)、[worldbook/45-bond-state.js](worldbook/45-bond-state.js) 与手记「羁绊任务」分页（[src/panelViews.js](src/panelViews.js)、[src/panel.js](src/panel.js)、[src/panel.css](src/panel.css)、[src/actions.js](src/actions.js)、[src/runtime.js](src/runtime.js)）：遵循原版 `/关系列表` 字段白名单约束，所有状态统一保存在 `/事件/任务情报板/羁绊`；提供「50 破冰 / 溯心篇」（2~4 回合轻体量）与「100 终章 / 归宿篇」（5~10+ 回合三幕长线，与原版 `命定契约` 严格解耦），不套用常规 21 骨架 × 23 微词条与 6 栏物质掉落表，绝不预建闲置任务且全局至多激活 1 条。
  - 实现双层 50 单向硬锁（只锁上限、放行下降），自动放行手动改数、`命定契约` 跃迁、外力暴涨（`≥65`）与老存档高好感角色（记入 `跳级50` 并提供可选「溯心补完篇」，直冲 `100` 自动收束 50 档）；并在「设置」页提供「全局 50 硬锁 / 无锁模式」开关与修改模式手动解锁/中止安全阀。
  - 联动 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs)：支持间章轻引子单人择优、开启 50 线动态延展间章（`+8` 消息，结案收束 `+2`）与 100 线结案新开 `+6` 余韵、单角色 `×` 二次确认永久关闭与折叠恢复、多元关系自然收束防单一模板，以及结案以角色第一人称写入「冒险日记」（`类别: 角色羁绊`）与 `角色附记`（离场 0 Token，仅在场按角色提取最新 1 条并附双向好感校准回喂）；同步在 `qa_event_hooks` 新增 `bond` 接管与放行协议。
- **【「委托定制」宽幅三级页与自定义命名方案导入导出】**（`ac5ea77`）【需更新脚本】：
  - 将原内嵌在二级页底部的词条明细升级为独立宽幅三级页（移动端提供「← 返回上一级」独立视图），平铺展示 21 骨架 × 23 微词条并与二级页实时共享草稿、4 套一键预设与底线校验；在 [src/questPrefs.js](src/questPrefs.js) 新增最多 24 套自定义命名方案保存、改名、二次确认删除及单套/全套 JSON 导入导出。

#### 优化
- **【地域左到右逐步下钻解析与独立地标豁免】**（`eef7aa5`、`ccaea54`）【需更新世界书】【需更新脚本】：
  - 同步升级 [src/state.js](src/state.js) 与 [worldbook/10-utils-region.js](worldbook/10-utils-region.js) 共 7 组地域正则与层级解析流程：按分隔符从左到右逐级向下识别大区、省域、聚落与同城子地点，扩充子地点后缀并加入独立地标白名单豁免，防止同城地点微调或近郊地标误判为跨区迁城。
- **【防套娃集邮、因果引爆规范补齐与任务短标题约束】**（`dcd6b9e`、`d7ef6c9`、`13b562f`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 收紧防连续收集套娃与单次交付同场加派同类委托约束，移除因预期收益仍有未发栏位而强行拖延回合的条件，并对齐常规轮 `剧情追加` 与 `因果引爆` 的字段、数组收益和 100 终章静默前缀。
  - 将任务 `标题` 规范由软性避重升级为 **`4~10` 字纯任务名（优选 `6~8` 字）**，禁止用「与/和/及/、」串联两个对象或多层「的」字长定语（因果二段关联标题放宽到 `12` 字），且日常 0 接取态保持 `+0 Token`。
- **【羁绊任务页签与按钮文案简化】**（`afff860`、`f404afb`）【需更新脚本】：
  - 在 [src/panel.js](src/panel.js) 与 [src/panelViews.js](src/panelViews.js) 将顶部页签宽屏名调整为 `羁绊任务`（窄屏与手机端维持 `羁绊` 简写）并同步提示/设置文案，将开启主按钮简化为 `开启专属任务`（悬停 `title` 保留阶段与写入草稿说明）。

#### 修复
- **【地域解析边界与因果引爆/100终章静默细节修复】**（`ccaea54`、`d7ef6c9`）【需更新世界书】【需更新脚本】：
  - 修补左到右逐步下钻地域解析在边界分隔与省级后缀上的特殊用例；修复 100 档终章进行中常规轮仍输出「除因果引爆」前缀及常规轮因果引爆提示词缺失字符串数组收益提醒的问题。

#### 其他
- **【文档归档、接口手册更新与 `v3.5.0` 正式打包验证】**（`ee47740` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 归档历史路线图草案至 [docs/archive/README.md](docs/archive/README.md)，更新 [docs/roadmap.md](docs/roadmap.md)、[docs/event-chain-integration.md](docs/event-chain-integration.md)（模板 6 与 `qa_event_hooks.bond`）、[README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.5.0`，运行 `node build.mjs` 生成全套正式产物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.5.0.json](命定任务助手脚本-本地版-v3.5.0.json)、[命定任务助手世界书v3.5.0.json](命定任务助手世界书v3.5.0.json)）并自动清理旧版 `v3.4.0` 产物，补全单测后执行 `node --test test.mjs` 验证通过。

### `v3.4.0`（`3f28aea` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书词条协议与建板规则（21 骨架 × 23 微词条、生成偏好与推荐组合引擎、三类任务奖励品质梯度统一及建板防错加固）与前端交互（「委托定制」二级页与异常偏好自动自愈），**须导入新版 `v3.4.0` 世界书（[命定任务助手世界书v3.4.0.json](命定任务助手世界书v3.4.0.json)）并升级前端脚本至 `v3.4.0`**。

#### 重要更新
- **【任务生成风格偏好与「委托定制」二级页】**（`3f28aea`）【需更新世界书】【需更新脚本】：
  - 新增 [src/questPrefs.js](src/questPrefs.js) 与面板「委托定制」二级页（[src/panelViews.js](src/panelViews.js)、[src/panel.js](src/panel.js)、[src/panel.css](src/panel.css)、[src/actions.js](src/actions.js)、[src/runtime.js](src/runtime.js)）：支持「战斗对抗 / 生产建造 / 探索守防 / 悬疑交涉」四大风格模式切换（关闭 / 常规 / 偏好）、4 套一键预设与展开明细对单个骨架和正交微词条单独启停；支持偏好跨会话持久化、新存档自动单次播种至 `/事件/任务情报板/生成偏好`，且非生成回合保持零额外注入开销。
  - 重构「骨架与微词条」双端目录至 **21 骨架 × 23 微词条**（[worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js)、[src/questPrefs.js](src/questPrefs.js)）：大幅充实战斗（`正面强攻`、`悬赏狩猎`、`围点打援`、`断后掩护`、`斩首行动`）与生产建造（`珍稀采集`、`打造试制`、`工程修筑`、`活体驯养`、`重振产业` 与 4 项精干生产词条）方向，将 `隐蔽潜入` 更名为 `隐秘行动` 并整合封存显眼强装与伪装混入机制，合并 `原料完好` 至通用 `严防破损`，统一去古风造词并消除善恶阵营偏向；双端保留 `_oldSkeletonAliases` / `_oldMicroAliases`（及 `OLD_*_ALIASES`）兼容老存档标签与偏好。
  - 落地「正交微词条与大类关闭解耦」与「推荐组合引擎」重构（[worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js)）：关闭大类仅停用对应主轴骨架，微词条可独立单选混搭（前后端校验分离为骨架 ≥2 大类/≥2 跨城/≥2 本地，微词条 ≥6 个/≥2 阶段且存在兼容配对）；推荐引擎新增多 `prefer` 组轮转、跨剧情/本地组互补、微词条四维亲和加权（`大类偏好 × 骨架亲和 × 黄金协同 × 跨槽去重`）与 `off` 组微词条自动降权（手工精留 `≤2` 个时适度提权以便动作手法偶发）。
- **【三类任务奖励品质三阶梯统一】**（`ed595e5`、`251578f`）【需更新世界书】【需更新脚本】：
  - 同步统一 [src/rewardDisplay.js](src/rewardDisplay.js)、[worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 的奖励品质阶梯：剧情任务（6 栏）核心 `+1` 档（C~S 级，最高神话）/ 中坚 `+0` / 基础 `-1` 档；本地主线（3 栏）核心 `+0` / 中坚 `-1` 档 / 基础 `-2` 档；支线任务（2 栏）第 1 栏 `+0` / 第 2 栏 `-1` 档（全部最低普通），同步对齐非建板轮「剧情追加」品质口径。
  - 放开个人 C 级本地主线第 1 栏可放至多 1 件实用工具（仍严禁武器与防具），并约束每栏预期收益只写 1 个独立品类（禁同栏并写多物）。

#### 优化
- **【预设配方对齐、互斥收紧与多阵营提示词联动】**（`3f28aea`、`b1ac290`）【需更新世界书】【需更新脚本】：
  - 为 `战斗 + 生产爽刷`、`纯正冒险（关阴谋）`、`硬核推理交涉` 三套预设配置精准的禁用骨架与微词条清单（[src/questPrefs.js](src/questPrefs.js)），同步兼顾黑市/反派玩法核心手法；将 `【断后掩护】` 收归本地作用域（`scope: 'local'`），为 `【灾变探索】` 补入 `击倒头目` 互斥并精简 `[击倒头目]` 生成描述。
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 为支线引导补入 `查访交涉`、为关闭悬疑交涉时保留的动作微词条增加战术语义锚定与 `<user>` 主动反派行动直推保护，并按当前启用骨架同步过滤稀缺伏笔槽宿主名单；[src/state.js](src/state.js) 与 [worldbook/30-rewards.js](worldbook/30-rewards.js) 动态同步后台标签正则。
- **【建板规则防错加固与动态控制键保护】**（`b1ac290`、`ed595e5`、`251578f`）【需更新世界书】：
  - 在 [worldbook/40-notes-board-state.js](worldbook/40-notes-board-state.js) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 改为动态检测实际存在的控制键并在未涉及本轮定向更新时保持原样（禁止覆写或误删，且不预先创建空字段）；同步加固建板 `语体`、`方式`（单选不拼斜杠）、`地点`（禁 `→` 串站、支线不跨镇）、`时限`（总计 `0~2` 条且支线默认不设、本地主线仅限时骨架/词条或急件设 `3~15` 天）、`外部事件隔离` 及 `区域访问日` 同步写入约束，并清理重复短句与半文言回潮。

#### 修复
- **【异常 `生成偏好` 自动无损自愈】**（`ed595e5`、`251578f`）【需更新脚本】：
  - 在 [src/actions.js](src/actions.js) 新增 `isMalformedGenPrefsValue`、`findPrevValidGenPrefs`、`hasMalformedGenPrefs` 与 `repairMalformedGenPrefs` 接入维护队列：可识别非对象、空对象、未知键对象及校验不通过（四类全关等）的脏偏好值，支持跨多轮跳过连续脏层无损还原至最近有效偏好；遇到用户已主动清空为默认态的历史层时立即停止回溯（不复活旧偏好），并消除无历史层时的自引用隐患。
- **【交互边界与组内全停兜底修复】**（`3f28aea`）：
  - 修复 [src/panel.js](src/panel.js) 在定制页 `focus` 输入框按 `Esc` 时误清空未保存偏好草稿的问题；修复 [src/questPrefs.js](src/questPrefs.js) `isMatchingPreset` 按数组下标比对导致先启后停时预设高亮脱落的问题；补齐 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) `_sideFocusKinds` / `_sideExploreText` 的 `_hasAllowedSkInGroup` 守卫，消除手写全禁同组骨架时的前后文冲突。

#### 其他
- **【接入文档同步与 `v3.4.0` 正式打包验证】**（`3f28aea` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 同步更新 [docs/event-chain-integration.md](docs/event-chain-integration.md) 第 4 节 21 骨架 × 23 微词条及别名兼容说明，在 [test.mjs](test.mjs) 补齐目录一致/去古风检查、解耦校验、推荐抽签统计、旧名兼容、定制页 DOM 交互、三阶梯奖励推算与脏生成偏好全场景回溯回归测试。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.4.0`，运行 `node build.mjs` 生成全套正式交付物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.4.0.json](命定任务助手脚本-本地版-v3.4.0.json)、[命定任务助手世界书v3.4.0.json](命定任务助手世界书v3.4.0.json)）并自动清理旧版 `v3.3.0` 产物，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 并通过全量 `84/84` 单元测试。

---

## 2026-12-04

### `v3.3.0`（`f7d8a96` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书规则与前端交互（新增剧情完结间章静默冷却、多人协作职级降维与防拖延收尾规则，以及行动笔记双列瀑布流排版），**须导入新版 `v3.3.0` 世界书（[命定任务助手世界书v3.3.0.json](命定任务助手世界书v3.3.0.json)）并升级前端脚本至 `v3.3.0`**。

#### 重要更新
- **【剧情完结间章静默冷却与防休整强行招揽】**（`f7d8a96`）【需更新世界书】【需更新脚本】：
  - 在 [src/data.js](src/data.js)、[src/actions.js](src/actions.js) 与 [worldbook/](worldbook/) 新增剧情任务结案后的「间章静默冷却」联动机制（默认跨度 `interludeMessages: 6`，约为 3 个问答回合）：无论由前端清扫还是后台自动移出剧情任务，均在 `/事件/任务情报板/导演状态/间章至消息数` 写入冷却窗口，并将已存在但尚未到期的 `待引爆` 伏笔顺延至间章期之后；间章期间暂缓自动 `refill` 补板与伏笔引爆，同时向剧情引导与变量更新提示词注入休整保护约束，明确外部不主动传话、送信或上门提出无关新委托（`<user>` 主动追问或查看告示时仍照常回应）。
  - 同步在 [worldbook/60-tpl-plot.ejs](worldbook/60-tpl-plot.ejs) 与 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 为引爆异常细节与剧情追加补入休整边界，禁止安排路人或店主在 `<user>` 明确休整或无意深入时强行招揽委托。

#### 优化
- **【团队分工与职级降维规则、及时收尾防拖延】**（`f7d8a96`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 与 [worldbook/20-skeletons-micros.js](worldbook/20-skeletons-micros.js) 补齐多人协作与团队职级规范：明确同行伙伴、领队及各岗位成员（副官、斥候、文书等）按职级、性格与专长自主决策、交涉、查证与善后（仅不代演 `<user>` 言行）；当 `<user>` 处于普通随员或非指挥岗位时，不再越级向 `<user>` 请示或将指挥决策、机密核对与多线事务全数派给 `<user>`，仅按实际岗位安排具体分工。
  - 在推进与演化规则末尾新增及时收尾约束：核心矛盾或既定目标落实且 `<user>` 无意深挖幕后或明确要求收尾时，按当前达成度及时结算有效收益并完结，避免在已解决现场反复制造新波折或中间人拖延流程。
- **【行动笔记双列瀑布流排版优化】**（`f7d8a96`）【需更新脚本】：
  - 在 [src/panelViews.js](src/panelViews.js) 与 [src/panel.css](src/panel.css) 将桌面端非编辑模式下的行动笔记便签墙由等高行网格改为左右独立双列 `.qh-note-col` 瀑布流，使同一列下方卡片紧贴上方卡片底部、消除另一列较高卡片撑出的多余竖向留白；同时通过 `--qh-note-order` 与响应式 `display: contents` + `order` 保障移动端、紧凑视图及编辑模式维持 `1 → 2 → 3 → ...` 原始阅读顺序。

#### 其他
- **【仓库协作与发版文档口径对齐、`v3.3.0` 正式打包验证】**（`d9be20b` ~ 本次发版）【需更新世界书】【需更新脚本】：
  - 完善 [AGENTS.md](AGENTS.md) 与 [docs/release-guide.md](docs/release-guide.md) 中的小步提交、`main`/`dev` 分支推送分流、多窗口防误提交及构建产物一致性约定。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.3.0`，运行 `node build.mjs` 生成全套正式交付物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.3.0.json](命定任务助手脚本-本地版-v3.3.0.json)、[命定任务助手世界书v3.3.0.json](命定任务助手世界书v3.3.0.json)）并自动清理旧版 `v3.2.0`/`v3.2.1` 产物，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md) 并通过全量单元测试。

### `v3.2.1`（`5088fa5` ~ 本次发版）

> **兼容提示**：本版本为纯前端修复与设置页交互收敛更新，**完全兼容 `v3.2.0` 世界书**（无需重导 [命定任务助手世界书v3.2.0.json](命定任务助手世界书v3.2.0.json)，升级前端脚本至 `v3.2.1` 即可）。

#### 优化
- **【设置页版本区单卡收敛与交互优化】**（`5088fa5`）【无需更新世界书】【需更新脚本】：
  - 在 [src/panel.js](src/panel.js)、[src/panel.css](src/panel.css) 将原世界书检查与脚本切换双框收敛为单张紧凑卡片，提供唯一动态主快捷按钮并将手动切换版本号、复制 `import` 代码、固定版本至酒馆脚本等低频操作收进受控折叠工具区（保留面板重绘时的展开状态）；检查更新成功改为轻量提示并按错误来源隔离状态，断网重检失败时保留已缓存远端版本标签，切换提交时通过 `readOnly` 保焦并为长报错 URL 容器配置 `min-width: 0` 与 `overflow-wrap: anywhere`。
- **【魔法棒监听降耗与 CDN 刷新校核】**（`5088fa5`）【无需更新世界书】【需更新脚本】：
  - 在 [src/wand.js](src/wand.js) 将 `#extensionsMenu` 补挂观察改为沿菜单元素祖先链逐级监听直接子节点 `childList`，减少流式回复高频触发开销；在 [tools/purge-cdn.mjs](tools/purge-cdn.mjs) 新增多 ref 刷新与 `--verify` 远端 `@version` 校核参数。

#### 修复
- **【远端检查更新 `data.jsdelivr.com` 纠偏、次级限流退避与三级容错回退】**（`5088fa5`）【无需更新世界书】【需更新脚本】：
  - 在 [src/scriptRef.js](src/scriptRef.js) 修复 jsDelivr 包版本接口域名为 `data.jsdelivr.com`，并兼容省略前导 `v` 的预发布版本号归一化；补充 GitHub `403` / `429` 次级限流 `retry-after` 识别退避与 `15s` 失败短重试冷却；新增受总时间预算约束的静态 CDN 文本兜底通道（跳过 `gcore`，先后从 `@main/CHANGELOG.md` 与 `@main/src/data.js` 提取版本）；在远端检测不可达但本地世界书高于当前脚本且支持热切时，按本地世界书推算目标切换版本。
- **【写库清锁防重复自举、通道隔离与 `hidden` 布尔属性修复】**（`5088fa5`）【无需更新世界书】【需更新脚本】：
  - 在 [src/runtime.js](src/runtime.js) 与 [build.mjs](build.mjs) 实现宿主脚本写库成功及启动 `scanHostScript()?.currentRef === overrideRef` 自洁清锁，防止刷新后重复 CDN 自举或旧锁反向降级；隔离非 `main` 测试通道及独立 UUID 离线包对正式锁定键的读取，对齐远程加载器与主脚本的预发布分段数值比较；修复 [src/panelViews.js](src/panelViews.js) `el()` 构造器对 `hidden` 布尔属性的处理并在 [test.mjs](test.mjs) 补齐 DOM Mock 保真断言与全链路回归用例。

#### 其他
- **【`v3.2.1` 正式打包发布与全量单测验证】**（本次发版）【无需更新世界书】【需更新脚本】：
  - 升级 `SCRIPT_VERSION` 至 `v3.2.1`（`WORLDBOOK_VERSION` 保持 `v3.2.0` 不变），运行 `node build.mjs` 生成新版产物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.2.1.json](命定任务助手脚本-本地版-v3.2.1.json)）并自动清理 `命定任务助手脚本-本地版-v3.2.0.json`，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [CHANGELOG.md](CHANGELOG.md)，通过全部 `79/79` 单元测试。

### `v3.2.0`（`255e57c` ~ 本次发版）

> **兼容提示**：本版本同步升级了世界书提示词规则与数据口径（行动笔记素纸备忘四态模型与生长式记事、条件门控委托权责三层常识、`单轮步幅` 防连跨与防代演精明、防未查实剧透与 NPC 不主动点名边界、建板 `更新日` 必填及同城子地点补充）与前端交互（外部抽屉快跳导航条、线索提示气泡、忽略二次确认与手机端拖动修复），**须导入新版 `v3.2.0` 世界书（[命定任务助手世界书v3.2.0.json](命定任务助手世界书v3.2.0.json)）并升级前端脚本至 `v3.2.0`**。

#### 重要更新
- **【外部快捷悬浮抽屉导航条与轻量线索提示气泡】**（`255e57c`、`8911c7c`、`87b5c8c`、`872384a`、`699581d`、`14a2459`）【需更新脚本】：
  - 升级外部悬浮入口（[src/fab.js](src/fab.js)、[src/runtime.js](src/runtime.js)）：存在行动笔记（线索）的任务时，自动展开为带双行状态摘要的 `50px` 暗金抽屉导航条（支持点击快跳对应行动笔记、多任务下拉切换与关闭同步记忆最后查看任务、以及原地三角收起钮；无任何线索时保持微缩牛皮书本不占地）；在 [src/panel.js](src/panel.js) 同步开放设置页悬浮抽屉双开关。
  - 新增线索快照差分检测（[src/notesSeen.js](src/notesSeen.js) `buildNotesSnapshot` / `diffNotesSnapshots`）与自动淡出轻量提示气泡：无论悬浮入口处于书本态还是导航条态，回合间新增或更新线索时弹出持续约 4 秒（并消除 80ms 吞气泡竞态）的简洁提示（如「获得 1 条线索」「1 条线索已更新」），点击气泡可直接打开对应任务行动笔记，切聊天与首次载入只建基线不误弹；移除线索触发的外部常驻红点以消除红点疲劳。

#### 优化
- **【行动笔记升级为「素纸备忘 + 三成果印章」与「生长式记事」、委托筹备公费常识】**（`0db928a`、`f8922b8`、`f775123`）【需更新世界书】【需更新脚本】：
  - 彻底去除「待核实 / 待准备」催促标签，行动笔记重构为**四态极简模型**（`备忘` / `已核实` / `已准备` / `已推翻`）：新记下的见闻、证词与难处统一为默认 `备忘`，**前端渲染为无右上角徽章的暖米羊皮素纸**（`已核实` 翠绿章、`已准备` 青碧章、`已推翻` 灰红章＋删除线，暗色主题同步适配），点选素纸默认「只插入词条」不预设动作；外部悬浮导航条与 PC 计数行去除待办催促词，改报备忘条数与已落章成果；读取旧存档时自动把 `待核实` / `待准备` 与 `未/待/尚未/暂未` 前缀无痛归入 `备忘`（防误升格为成果态）。
  - 世界书落地「生长式记事」与素纸省流回喂：取消「同来源最多 1 条」死限制，单次罗列的多项并列缺口按用途合并为 1 条实情备忘（不预拆采购清单、禁抄机制原话与指令式口吻），`<user>` 实际落实某项准备后再单独新建对应的 `已准备` 成果记录；素纸备忘回喂主模型时直接省略状态词、已用完的 `已准备` 折叠为短标签回喂，常规轮保持每轮每任务最多新增 `2` 条（预供给双可用键序列 `可用键:cN、cN+1`）。
  - 新增条件门控的 `委托权责` 三层常识（0 接取且未提及/未锁定在板任务时严格 `+0 Token`，洽谈接取轮与进行中轮次精准生效）：① 个人装备、常规药水、干粮与随身工具由 `<user>` 自备（悬赏讨伐与采集耗费默认计入报酬）；② 随行护卫伙食、雇佣人手、载具、工事材料与大宗专用物资由委托方或相关各方提供现有有限资源、指定赊账、调拨凭证或按实际花费结算（仅限任务使用、不可折现，放弃委托时作废，不要求 `<user>` 自费垫付公用开销；资金紧张、吝啬或另有目的的委托方可议价、改用替代办法或拒接）；③ 委托方只交代实际知晓的情况、不凭空补充未知细节，缺少目击者或情况不明时危险与弱点改由现场痕迹、异常环境或先行者遗物显现，允许 `<user>` 先探明再筹备。同步将 `资源调度` 微词条口径重塑为有限资源与调拨额度的分配取舍。
  - 在 [src/actions.js](src/actions.js) `trimTaskNotesBucket` 淘汰顺序同步适配四态并补齐未用完 `[已准备]` 末位兜底（始终不删除核心 `[已核实]` 物证）。
- **【行动笔记直达路径、忽略防误触二次确认与手机端单步返回】**（`be5be0f`）【需更新脚本】：
  - [src/panel.js](src/panel.js) 的 `open()` 支持接收外部直达目标任务参数（跳过委托列表与详情页一步落入行动笔记）；委托板任务卡片上的 `笔记 N` 徽章升级为可点击直达按钮（同步照顾魔法棒模式入口）；为任务卡片与详情底栏的忽略操作增加原地二次确认防误触；手机端行动笔记页顶栏优化为 `← 列表` + `委托详情`，避免连续退出两级。

#### 修复
- **【单轮步幅刹车、防代演精明与防剧透收口】**（`df6ed33`）【需更新世界书】：
  - 在 [worldbook/50-prompt-rules.js](worldbook/50-prompt-rules.js) 与模板中为活跃或被点名的 `剧情任务` / `本地主线` 新增条件门控的 `单轮步幅` 规则，并在 `已跟踪任务` / `板上任务` 存在 `幕后真相` 输出时条件渲染行头轻锚点（日常闲逛、常规 0 接取未提及、纯支线及事件链严格保持 `+0 Token`）：限定单轮只推进 1 个场面并停在新障碍、阻拦、疑点或抉择口（初遇、接取或首次前往现场时，只写到接洽、谈妥条件，或初遇阻拦、抵达入口察觉异常），没有针对性追问或实地撞见矛盾前 NPC 不主动点名嫌疑人或指向性人证物证；明确“仅写动身、前往或点名目的地”不构成连推授权，而 `<user>` 明确要求连续推进、直接动手或现场紧急时照常顺势推进，不卡死玩家主动节奏。
  - 新增防未查实剧透与性格守口约束：建板 `摘要` 诉求只写已知现象的排查或表面处置，不把未查实的作案定性（如私改/掉包/投毒）或未出现的特定证据形态（如人证账本/密信）写成既定前提或验收条件，并同步拦截 `<task_info>`、角色对话与 `/任务列表` 接取目标中的未查实定性与物证剧透；正文只客观写出可见、可听的异常现象与言行出入，不代写 `<user>` 的精细观察、心理推理或主动起疑，保持 `<user>` 原有的性格、粗细心程度与注意范围，避免把粗线条或憨直角色强行写成侦探。
  - 同步微调 5 处骨架（`护送破局`、`阵营调停`、`骗局反制`、`契约追索`、`防线共建`）与 3 处微词条（`真伪查证`、`派系制衡`、`契约漏洞`），保留可追问/核验的具体细节抓手，去掉“当场核验/全拉齐/直接透露去向/初段交锋”等催抢跑措辞并兼容求助旁人、直球追问等解法；取消行动笔记首轮 `最多新建 3 条` 例外，统一保持 `每轮每任务最多新增 2 条`（补写“不强凑条数”“不代记未注意到的隐晦推论”），并精简 [test.mjs](test.mjs) 同步回归测试。
- **【建板任务 `更新日` 必填口径加固】**（`eb6de48`）【需更新世界书】：
  - 在 [worldbook/70-tpl-update.ejs](worldbook/70-tpl-update.ejs) 将建板附加字段 `更新日` 明确为“直接填入当前世界日期（`_day`），不留空，支线不写”（无 `_day` 时退回“填当前世界日期”），防止生成新任务时模型因将其理解为“进展变更日”而统一填入空字符串 `""` 并平添支线无用字段，同步在 [test.mjs](test.mjs) 补齐有/无日期双路径断言。
- **【城镇内部子地点后缀补齐，防同城走动误判换区】**（`7283f70`）【需更新世界书】【需更新脚本】：
  - 同步补齐 [worldbook/10-utils-region.js](worldbook/10-utils-region.js)（`_subPlaceRe`）与 [src/state.js](src/state.js)（`SUB_PLACE_SUFFIX`）中的常见城内/近郊子地点后缀（仓储工坊农作：`谷仓`/`粮仓`/`仓库`/`货栈`/`磨坊`/`工坊`/`麦田`/`农田` 等；宅邸厅堂馆所：`宅`/`邸`/`厅`/`大堂`/`馆`/`诊所`/`书库` 等；城镇机构与出入口：`公会`/`协会`/`商会`/`分部`/`驿站`/`兵营`/`哨所`/`城门`/`桥头` 等；近郊矿点坡岸：`矿洞`/`矿坑`/`山坡`/`北坡`～`西坡`/`河畔`/`河岸`），修复无 `geoData` 时在 `风车镇·北坡一号谷仓`、`风车镇·酒馆与镇长宅`、`风车镇·南巷黑帆货栈`、`风车镇·冒险者公会` 等同城内部子地点走动误触发跨区迁移的问题，并在 [test.mjs](test.mjs) 新增两端正则字面严格同步及全场景回归测试。
- **【手机端悬浮框拖拽、重扫防呆与审查回归】**（`7089bee`、`dce84f2`）【需更新脚本】：
  - 修复手机端悬浮手记框拖不动根因及多轮代码审查发现的中低危边界问题并补齐强断言回归；加固 `null核心` 缺失世界时间时的重扫拦截提示、生成中占位楼保持进行态及 `generating()` 宿主信号兜底。

#### 其他
- **【世界书源码模块化拆分与构建拼装一致性校验】**（`e74b626`）：
  - 在保持酒馆端双 `[mvu_plot]` 条目、运行时逻辑及渲染输出 **100% 字节级一致**的前提下，将原 3292 行 `任务助手-世界书.ejs` 按职责拆分为 [worldbook/](worldbook/) 下 9 个模块化源码分片（`00-header-data.ejs`、`10-utils-region.js`、`20-skeletons-micros.js`、`30-rewards.js`、`35-calendar-lore.js`、`40-notes-board-state.js`、`50-prompt-rules.js`、`60-tpl-plot.ejs`、`70-tpl-update.ejs`），在 [build.mjs](build.mjs) 新增 `assembleWorldbookSource()` 与 `stripWorldbookAutogenBanner()` 并在 [test.mjs](test.mjs) 新增分片语法、拼装等价性与零字节偏差回归测试；同步更新 [docs/event-chain-integration.md](docs/event-chain-integration.md) `qa_event_hooks.notes` 的四态说明与缺省 `备忘` 口径。
- **【`v3.2.0` 正式打包发布与 `78/78` 全量单测验证】**（本次发版）【需更新脚本】【需更新世界书】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 [worldbook/00-header-data.ejs](worldbook/00-header-data.ejs) `@version` 至 `v3.2.0`，运行 `node build.mjs` 生成全套正式交付物（[dist/quest-assistant.js](dist/quest-assistant.js)、[命定任务助手脚本.json](命定任务助手脚本.json)、[命定任务助手脚本-本地版-v3.2.0.json](命定任务助手脚本-本地版-v3.2.0.json)、[命定任务助手世界书v3.2.0.json](命定任务助手世界书v3.2.0.json)）并清理 `-dev` 与历史 `v3.1.0` 产物，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)，并通过全部 `78/78` 单元测试。

### `v3.1.0`（`0c4cd0a` ~ 本次发版）

> **兼容提示**：本版本同步更新了世界书数据结构与提示词规则（新增行动笔记系统、重构任务时限分级、放开 C 级剧情第 1 栏 `+1 档`、新增建板西幻现代白话语体锚定与标题/余震防剧透加固）以及全面重构的前端界面，**须导入新版 `v3.1.0` 世界书（[命定任务助手世界书v3.1.0.json](命定任务助手世界书v3.1.0.json)）并升级前端脚本至 `v3.1.0`**。

#### 重要更新
- **【任务行动笔记系统与 `qa_event_hooks.notes` 扩展接入】**（`0c4cd0a`、`b9af536`、`4bf4bb7`、`3747c6b`）【需更新脚本】【需更新世界书】：
  - 新增 `/事件/任务情报板/笔记` 行动笔记系统（面向 `剧情任务` 与 `本地主线`），仅记录 `<user>` 在正文中已明确知晓的线索与行前准备，采用 5 种状态（`待核实` / `待准备` / `已核实` / `已准备` / `已推翻`）与安全末尾追加草稿机制（支持单步撤销）；支持接取当轮放行与刚接取空笔记首轮回看接取简报补录（最多 2 条），无笔记或未接取时保持 `+0` 字节注入。
  - 前端提供 PC 端右页顶部回形针「行动笔记」二级页切换与手机端独立二级视图，支持整卡勾选、粘底操作栏生成行动草稿与按任务本地未读追踪；同步预留 `qa_event_hooks.notes` 开关，方便事件链作者按需接入。
- **【复古羊皮纸双主题 UI 重构与移除风物图包】**（`96343ae`、`53ad54d`、`3747c6b`、`92793ba`、`e1d18b0`、`5e07fad`）【需更新脚本】：
  - 全面重构冒险手记双端界面：新增胡桃皮框锻铜包角、缝线书签页签、无问号三态信封与品质圆满横幅、风物志地区现状/限时异动置顶胶囊墙与城邦红绿灯站牌；手机端委托板升级为独立二级详情页固定底栏。
  - 将 PC 与手机端委托详情页拆为「上方正文独立滚区 + 底部恒定吸底操作栏」（「接取委托」居中全宽拉满，锁定/忽略等高稳排一行）；平衡 PC 设置页左右双栏布局（左页外观偏好、右页版本诊断与修改模式）并收紧间距，适配标准窗口一屏展示。
  - 彻底移除城邦风物图包、单条贴图与大图灯箱功能，精简设置页与前端体积；移除悬浮手记常驻红丝带，改为仅在未读时于右上角显示静态高对比立体红点与暖光边框（`7407db9`、`42cb702`）。
- **【任务时限精细分级、三档倒计时色阶与 C 级剧情第 1 栏 `+1 档` 放开】**（`e1d18b0`、`fcd1305`、`81f2d61`、`f557f34`）【需更新脚本】【需更新世界书】：
  - 重构世界书与前端任务时限策略：`时限` 改为条件字段，仅当存在明确外部截止节点（`多方竞速` / `护送破局` / `防线共建` / `[择时取舍]` / 挂接区域限时活动或突发事件）时填写，常规采集、清剿、一般调查默认省略，同批新建限 `0~2` 条；前端自动清洗占位词并按 **钢青蓝（>3 天）→ 暖琥珀（2~3 天）→ 绯红（≤1 天或逾期）** 三档渲染倒计时。
  - 放开 C 级剧情任务圆满结案第 1 栏核心奖励可 `+1 档` 至 `稀有`（即全部 `C~S` 级剧情任务圆满第 1 栏均可 `+1 档`，本地主线与支线仍按原等级封顶），同步更新世界书四处口径与 [src/rewardDisplay.js](src/rewardDisplay.js) 盲盒品质推断。
- **【全链路防剧透收口、西幻现代白话语体锚定与余震一阶段自洽加固】**（`6145838`、`b9af536`、`3b2dd32`、`c702702`、`68b8f37`）【需更新世界书】：
  - 收紧外部事件零干涉隔离、本地起步锚点与 `世界` 词条非新闻准入门槛；双向收口任务接取边界，并在变量更新条提供极简「在板待接」纯标题索引。
  - 优化任务标题命名规则，要求以单个可见表象、核心物件或地点异常命名并避开「A与B」并列结构，同步覆盖常规停留轮的「剧情追加」路径；在建板 `生成规格` 新增西幻现代白话语体锚定（日常停留轮 `+0 Token`），压制半文言公文腔、中式古代称谓与职场黑话。
  - 加固 `稀缺伏笔槽`（`【假象余震】`）规则：明确一阶段 `真相` 主体只写成常规事故、自然变故或明面竞争，不预先写入蓄意破坏或暗中操纵等幕后线索，异常仅依托普通物件或痕迹留待结案后在 `｜余震引信：` 中显露。

#### 优化
- **【交付体系统一与 jsDelivr 节点回退优化】**（`b80d7f9`、`42ae1c8`、`c33dafd`、`539f2f5`）【需更新脚本】：
  - 移除旧版离线粘贴 `.js`/`.txt` 文件，由 [build.mjs](build.mjs) 统一产出 CDN 脚本 [dist/quest-assistant.js](dist/quest-assistant.js)、远程自动更新脚本 JSON（正式版 [命定任务助手脚本.json](命定任务助手脚本.json)）、零外网依赖本地离线版 JSON（[命定任务助手脚本-本地版-v3.1.0.json](命定任务助手脚本-本地版-v3.1.0.json)）与双 `[mvu_plot]` 世界书 JSON。
  - 将 jsDelivr 节点优先级调整为 `fastly` / `cdn` / `gcore` 优先、`testingcf` 降级末尾并跳过历史 `testingcf` 记忆；离线版注入 `__QuestHelperOfflineBundle` 标识免疫历史锁版键覆盖。

#### 修复
- **【根治 PC 右页偶发点击内容全无与跨年/任务列表时限边界修复】**（`e1d18b0`、`fcd1305`、`92793ba`）【需更新脚本】【需更新世界书】：
  - 移除 `.qh-body::before` 实时全屏 SVG `<feTurbulence>` 滤镜与 `mix-blend-mode`、移除容器常驻 3D `perspective`，并将 PC 端左侧切换任务改为原地更新高亮且仅重建右侧卷宗，消除 Chromium `iframe[srcdoc]` 下合成层丢绘空白。
  - 修复前后端无年份日期解析缺少跨年对称回退（`ord > curOrd + 180` 回借上年）的问题，补齐 `/任务列表` 时限兜底读取与 `769~920px` 窄 PC 底栏防挤，完成多轮独立只读代码审查与回归测试闭环。

#### 其他
- **【`v3.1.0` 正式打包发布与 `73/73` 全量单测验证】**（本次发版）【需更新脚本】【需更新世界书】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 `.ejs @version` 至 `v3.1.0`，运行 `node build.mjs` 生成全套正式交付物并清理 `-dev` 测试产物，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)，并通过全部 `73/73` 单元测试。

## 2026-12-01

### `v3.0.0`（`8e26584` ~ 本次发版）

> **兼容提示**：本版本为大版本架构与能力跃升，同步扩展了世界书数据结构、风物志旅途见闻、任务渠道分流以及三类事件链兼容与作者接入协议，**须导入新版 `v3.0.0` 世界书（[命定任务助手世界书v3.0.0.json](命定任务助手世界书v3.0.0.json)）并升级前端脚本至 `v3.0.0`**。
>
> **开发阶段免责声明**：本插件仍处于活跃开发阶段，数据结构、世界书规则及外部扩展接口（含 `qa_event_hooks`、本地图包协议等）随时可能发生不兼容的大幅变动或废弃，作者不对接口失效或旧存档兼容承担责任。

#### 重要更新
- **【风物志双页手账升级：跨时代旅途见闻、手绘足迹与标准本地图包】**（`ab1e454`、`c603569`、`019c381`、`91fcd47`）【需更新脚本】【需更新世界书】：
  - 新增 `/事件/任务情报板/见闻` 旅途见闻系统：在 [任务助手-世界书.ejs](任务助手-世界书.ejs) 实现 4 条件硬静音门控（仅在非建板/非重扫/未写日记/无重大变故的常规停留轮开放），按 `风貌` / `食宿` / `民风` / `奇闻` / `人情` 五类实行**同区同代不重复分类**，避免在同一城镇反复记录同类场所；结合 `loreEraYears = 15` 双向跨时代分层（当代 / 尘封旧志 / 异时余响），跨时代重访时自动重新开放分类池，并支持跨城/同城跨时代双向闪现与多方博弈 NPC 首轮守口。
  - 在 [src/panel.js](src/panel.js)、[src/panelViews.js](src/panelViews.js)、[src/panel.css](src/panel.css) 将「风物志」升级为含词条与旅途见闻的双页手账，支持手绘足迹切城、旧卷折叠与修改模式行内删除；新增 [src/loreImages.js](src/loreImages.js) 实现零侵入标准本地图包协议（默认 0 网络请求、安全白名单、BOM/越界防护、负缓存与破图静默降级）。
- **【任务公开告示与非公开线索渠道分流】**（`dae54c3`）【需更新脚本】【需更新世界书】：
  - 在 [任务助手-世界书.ejs](任务助手-世界书.ejs) 与 [src/state.js](src/state.js) 统一区分公开告示（`委托`/`悬赏`，可贴公告板）与非公开线索（`周旋`/`调查`/`探索`/`危机`/`异象`，仅私下接洽、中间人引荐或实地目击）；为建板骨架补全渠道推荐，并在「在板可接」目录硬约束禁止将非公开线索张贴到公开公告板；前端 [src/panel.js](src/panel.js) 与 [src/panel.css](src/panel.css) 同步展示「渠道 · 公开告示 / 非公开线索」标签。
- **【三类事件链零冲突兼容、亮紫徽章与模块化作者接入协议 `qa_event_hooks`】**（`7f9b556`、`91fcd47`、`69a6fbf`）【需更新脚本】【需更新世界书】：
  - 全面适配原版及创意工坊的**主线事件**（`stat_data.事件.开启`）、**信号事件**（`stat_data.事件.信号`）与**世界事件**（`stat_data.事件.<事件名>.*`）：声明 `<event>` 最高优先级，严守禁止整块覆写 `/事件` 红线；原版主线开启或事件链声明 `yieldMainBoard: true` 时，世界书与前端导演维护（[src/actions.js](src/actions.js)、[src/runtime.js](src/runtime.js)、[src/panel.js](src/panel.js)）同步暂缓常规任务搁置演进与因果引爆。
  - 约束松散事件链承接：每轮至多承接 1 条，明确禁止照抄原文设定或把未解锁阶段、幕后人物与反转真相泄露进公开 `标题`/`摘要`/`引导`，允许 `预期收益` 留空由前端优雅显示为「预期收益 · 随事件链揭晓」；前端自动只读聚合活跃事件链并展示亮紫色「事件链」高对比徽章（编辑模式锁定只读）。
  - 新增零依赖可选协议 `qa_event_hooks`（兼容局部聊天变量对象/JSON 字符串与 `事件链配置` 兜底）及开发者指南 [docs/event-chain-integration.md](docs/event-chain-integration.md)（含 4 套复制模板），支持事件链作者按需单独开关面板卡、指定/随机骨架与微词条、自定义阶梯时限（如 `[1, 8, 27]` 天与 `allowFail`）、精准日记开关、区域/世界词条更新与暂缓主面板演进；无接入或仅展示型 Hook 保持 `+0` 字节注入。

#### 优化
- **【世界书全篇中式古装违和词清洗、双条目称谓规范与多轮探针实测】**（`a0c53da`、`39d3f65`、`91fcd47`、`69a6fbf`）：
  - 完成 [任务助手-世界书.ejs](任务助手-世界书.ejs) 全篇去古风与去中式古装违和词清理（清理 `官府`、`酒馆耳目`、`口供`、`领赏交割`、`商都`、`盛会`、`惊走`、`均无` 等词与开发黑话），并将全部禁用词固化进 [test.mjs](test.mjs) 反回潮正则。
  - 统一文档与协作口径，将双 `[mvu_plot]` 条目固定称呼为**「剧情引导条」**与**「变量更新条」**；全部改动经过多轮独立提示词/代码安全审计及 6 路 DeepSeek-V4.1-Flash 实盘探针全量验证。
- **【新增开发阶段免责声明与文档体系全面焕新】**（本次发版）：
  - 在 [任务助手-世界书.ejs](任务助手-世界书.ejs)（双条目导出 JSON 同步携带，运行时零注入零 Token）、[README.md](README.md)、[使用说明.md](使用说明.md) 与 [docs/event-chain-integration.md](docs/event-chain-integration.md) 顶部统一加入开发阶段免责声明及致 AI 助手风险提示。
  - 全面重写精炼 [README.md](README.md) 与 [使用说明.md](使用说明.md)，补齐 `v2.4 ~ v3.0` 全部核心机制与目录说明。

#### 修复
- **【远程加载器自举接管与独立审计全量闭环】**（`9476be0`、`c603569`、`019c381`、`91fcd47`、`69a6fbf`）【需更新脚本】【需更新世界书】：
  - 修复远程加载器在宿主页延迟初始化时的自举接管逻辑，保留超时后的自定义版本设置，并支持 `dev` 分支版本校验。
  - 修复多轮独立代码与安全审计发现的边界缺陷：包括原型污染防护（`Object.create(null)` 与保留键拦截）、`all` 模式 Hook 语义对齐、仅展示型 Hook 空标题段抑制、`!board` 阶段打开面板实时刷新、跨区旧任务升格事件链时清除 `staleRegion`/`intent` 残留、以及文档模板 JSON 字符串安全解析兼容。

#### 其他
- **【`v3.0.0` 正式打包发布与 `68/68` 全量单测验证】**（本次发版）【需更新脚本】【需更新世界书】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 `.ejs @version` 至 `v3.0.0`，运行 `node build.mjs` 生成全套前端分发产物与 [命定任务助手世界书v3.0.0.json](命定任务助手世界书v3.0.0.json)（自动清理旧版 `v2.5.0` 世界书 JSON），同步更新 [AGENTS.md](AGENTS.md)，并通过全部 `68/68` 单元测试。

### `v2.5.0`（`b5296da` ~ 本次发版）

> **兼容提示**：本版本同步更新了世界书任务生成与推进规则、奖励降档与分层结案机制以及前端 UI，**需导入新版 `v2.5.0` 世界书（[命定任务助手世界书v2.5.0.json](命定任务助手世界书v2.5.0.json)）并升级脚本至 `v2.5.0`**。

#### 重要更新
- **【11 骨架 × 12 正交微词条预计算轮盘与稀缺余震 CD 重构】**（`b5296da`、`addd748`）【需更新脚本】【需更新世界书】：
  - 在 [任务助手-世界书.ejs](任务助手-世界书.ejs) 将宏观骨架扩展为 11 种并按作用域隔离：通用 5 种（`悬疑反转`、`灾变探索`、`护送破局`、`阵营调停`、`收容干预`）、剧情专属 2 种（`拼图寻踪`、`错案翻查`）、本地主线专属 4 种（`多方竞速`、`骗局反制`、`契约追索`、`防线共建`）。
  - 新增 12 个正交微词条（`精密保护`、`真伪查证`、`隐蔽潜入`、`派系制衡`、`规则禁忌`、`活捉问讯`、`限损代价`、`善后稳控`、`舆论声誉`、`资源调度`、`契约漏洞`、`择时取舍`），在 EJS JS 侧按作用域、骨架禁忌与互斥矩阵预过滤，生成时输出 2 组剧情推荐（2 个跨阶段微词条）与 2 组本地主线推荐（一半单微词条、一半纯骨架），未接取任务保持零额外开销；已接取任务将命中的微词条门槛行内附于对应条目末尾，防止跨任务混淆。
  - 重构 `【假象余震】` 触发机制：移除 25% 随机门控，改为 `DATA.questBoard.aftershockCooldown = 4` 单源冷却 + 过期引信过滤（`_isLeadActive`）+ 同板不叠双余震（支持新手城触发）；宿主限定为 5 个正面本地主线骨架并禁用冲突微词条；前后端对称限定**仅一阶段圆满结案且无失效栏位时留种**，普通完成、失败或放弃时一律作废引信。
- **【剧情跨城多方动态博弈、分阶段动态时限与前置防隐性门槛】**（`addd748`）【需更新世界书】：
  - 将剧情任务定位升级为跨城多方动态博弈（后台 `真相` 明确 2~3 方势力或人物的诉求、彼此牵制的筹码或弱点、跨地关联与放任后果，禁止预设固定线性步骤或唯一解法），允许凭借策略、情报或实力提前解决核心矛盾，并在推进中安排关键对手直接出场交锋或交涉。
  - 剧情任务创建时按当前表象定时限，开放跨地进入新阶段时用 `replace` 动态刷新该条 `时限` 与单个当前 `地点`；`plot` 与 `update` 双侧同步补充跨城前往目标地的搁置演进豁免，避免赶路误判恶化。
  - 5 条公开约定型微词条（`精密保护`、`限损代价`、`活捉问讯`、`规则禁忌`、`善后稳控`）的明面要求直接写入 `摘要` 并豁免防剧透；其余 7 条与新骨架补全前置可见线索呈现，加固 `[善后稳控]` 防止平息主威胁当轮直接跳过善后并划除第 1 栏；`plot` 与 `all` 双模式按需注入 `门槛前置告知` 规则。
- **【经济降档、禁用虚构声望与普通/圆满分层结案】**（`b5296da`）【需更新脚本】【需更新世界书】：
  - 禁止生成声望、经验、积分等虚构数值及括号估值备注，货币全单至多占 1 栏；D 级全栏最高 `普通` 且禁用成品装备/饰品/图纸，C 级最高 `优良` 且单人禁用成品武器与防具，D~B 级一律禁用技能书；剧情与本地主线中坚栏统一降 1 档（最低 `普通`）；剧情第 1 栏 `+1 档` 仅限 `B 级及以上圆满结案`。
  - 落地客观分层结案：公开主目标与微词条门槛全达按圆满结案兑现第 1 栏核心奖励；仅完成公开主目标但未守住微词条门槛或出现客观失误时，按 `普通完成` 划除第 1 栏核心、照常发放其余有效栏位，且不附加随机态度克扣。
- **【剧情任务专属 `1 + 2 + 3` 金字塔「★ 圆满奖励」前端 UI】**（`addd748`、`0b422e8`）【需更新脚本】：
  - 在 [src/panelViews.js](src/panelViews.js) 抽出无副作用纯渲染函数 `renderQuestRewardsBox` 并在 [src/panel.js](src/panel.js) 与 [src/panel.css](src/panel.css) 为 6 栏剧情任务启用顶部通栏 `★ 圆满奖励` 横幅卡 + `2 中坚 + 3 基础` 金字塔排布（盲盒、明文、修改模式三态轮换、亮暗主题与窄屏/移动端全适配）；本地主线保持 3×1、支线保持 2×1、老存档非 6 栏自动回退原网格。

#### 优化
- **【两轮独立语体去古风审校、前端空态文案清理与模型探针实测】**（`b5296da`、`addd748`、`3f90164`）：
  - 由独立审校窗口分两轮完成世界书新增提示词的去古风、语体标准化、双模式一致性补齐与约 110+ Token 跨段冗余回收（记录见 [docs/archaic-wording-cleanup.md](docs/archaic-wording-cleanup.md)），保持 `gatingIdle` 零新增 Token 与 `plot` 模式零加粗；通过两轮 6 组 DeepSeek-V4.1-Flash 专项探针及连续 3 轮 A/B 控制变量对照实测。
  - 同步清理 [src/panelViews.js](src/panelViews.js) 与 [src/panel.js](src/panel.js) 空态页及提示中的文言腔措辞，并优化冒险日记续篇说明。

#### 修复
- **【前端代码与 UI 独立审查发现的 8 处 P1 逻辑及样式缺陷】**（`0b422e8`）【需更新脚本】：
  - [src/actions.js](src/actions.js)：`sweepClosedQuests` 统一复用 `buildReceiptRecord` 算出的 `终局` 作为单一真源并同步检查 `prevFormal.status`，阻断彻底失败退板的一阶段 `【假象余震】` 误留种；修复 `isEntryAftershockBlocked` 忽略 `!claimed` 优先级导致撤销旧失效后仍误阻断留种的问题；限定 `buildReceiptRecord` 不因普通完成误划支线与原版任务第 1 栏。
  - [src/state.js](src/state.js)、[src/panelViews.js](src/panelViews.js)：`normalizeReceiptOutcome` 补全识别 `普通完成`/`普通结案`/`有憾` 并对齐 `.is-degraded` 样式；`diaryOutcomeMeta` 调整优先级防「普通放弃」误判折损；`stripTaskTitle` 兼容 `[B 级]` 空格标签与全/半角方括号归一化，前后端统一采用 25 项精确白名单清洗后端标签以保护正常带括号标题。
  - [src/rewardDisplay.js](src/rewardDisplay.js)：收紧 `cleanRewardDisplayText` 估值括号正则须后接数字并兼容 `单件估值`/`市场估价` 前缀，避免误删正常中文定语括号。
  - [src/panel.css](src/panel.css)：修复亮暗主题下明文/修改模式 `.qh-reward-perfect-chip` 与暗色 `.qh-perfect-state` 状态样式覆写、补齐暗色盲盒失效态 `.qh-perfect-tier` 对比度与普通 chip 绿/红底色，优化 `769px~980px` 窄屏、超窄屏 `<=340px` 与矮横屏响应式布局。

#### 其他
- **【`v2.5.0` 正式打包发布与真实 DOM 回归测试】**（本次发版）【需更新脚本】【需更新世界书】：
  - 在 [test.mjs](test.mjs) 补齐 11 骨架 × 12 微词条轮盘、剧情多方博弈与动态时限、以及 1+2+3 圆满奖励金字塔真实 DOM 渲染与按钮点击三态交互等全套回归测试。
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 `.ejs @version` 至 `v2.5.0`，运行 `node build.mjs` 生成全套前端脚本产物与 [命定任务助手世界书v2.5.0.json](命定任务助手世界书v2.5.0.json)，清理旧版 `v2.4.0` 世界书交付 JSON，并同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)。

## 2026-11-30

### `v2.4.1`（`a443908` ~ 本次发版）

> **兼容提示**：本版本为纯前端交互增强补丁（未修改世界书条目），**无需重新导入世界书**，直接兼容 `v2.4.0` 世界书（远程加载版刷新页面即可自动同步）。

#### 优化
- **【支持发送下条消息前取消预约重扫并原路退还消耗】**（`a443908`）【需更新脚本】【无需更新世界书】：
  - 在 [src/actions.js](src/actions.js) 预约地区情报重扫时同步记录花费方式（普通核心记 `花费FP`，`null` 核心记 `免费重扫` 与 `原上次重扫日`），新增 `cancelQuestRescan()`：在重扫尚未随下一轮 AI 回复落地前，支持撤销预约并原路退还 `100 FP` 或恢复今日免费次数与原 `上次重扫日`；兼容升级前旧版无元数据 `待重扫`，并防止过期或重复点击重复退费。
  - 在 [src/panel.js](src/panel.js) 与 [src/panel.css](src/panel.css) 将预约后的顶栏禁用态 `已预约重扫` 升级为可点击的 `取消预约重扫` 按钮（亮/暗双皮肤区分态），并在预约横幅补充撤销指引。

#### 其他
- **【`v2.4.1` 正式打包发布】**（本次发版）【需更新脚本】【无需更新世界书】：
  - 保持 `WORLDBOOK_VERSION`（`v2.4.0`）与 [任务助手-世界书.ejs](任务助手-世界书.ejs) 不变，升级 `SCRIPT_VERSION` 至 `v2.4.1`，运行 `node build.mjs` 重新打包前端分发产物并同步更新 [README.md](README.md) 与 [使用说明.md](使用说明.md)。

### `v2.4.0`（`baa3489` ~ `8d4db9e`）

> **兼容提示**：本版本同步更新了世界书演进机制与前后端进度字段兼容，**需导入新版 `v2.4.0` 世界书（[命定任务助手世界书v2.4.0.json](命定任务助手世界书v2.4.0.json)）并升级脚本至 `v2.4.0`**。

#### 重要更新
- **【全面取消跨区直接恶化与时限联动放宽】**（`baa3489`）【需更新世界书】：
  - 移除普通剧情任务与 `【多方竞速】` 本地主线的跨区直接恶化触发（不再生成 `已跨区` / `竞速跨区`），已接取任务统一按实际连续未推进天数与时限推进。
  - 新增时限联动搁置窗口：普通剧情任务在无明确时限或剩余 ≤ 14 天时维持 `5` 天演进 1 步，剩余 > 14 天时放宽到 `10` 天；**未过时限前硬禁 `彻底失败`**，最多折损至保留 1 栏并输出 `止损警示`（不新增失效栏位、不写 `失效Patch`）。
  - `【多方竞速】` 同步接入时限联动：剩余 > 10 天时在原周期基础上放宽 `+1` 天（本地主线 `2→3` 天、历史跨城剧情 `3→4` 天），并收紧生成指引要求竞速任务匹配短周期时限（通常 `3~10` 天）。
- **【部分兑现护栏与模型层等回信/交割豁免】**（`baa3489`）【需更新世界书】：
  - 凡已兑现过任意栏位（`claimedCount > 0`）的剧情与竞速任务，硬禁触发 `彻底失败`（含竞速隔绝暂存揭晓场景）；所有未失效栏位处理完毕后不再继续触发 `待演进`。
  - 在双条目（剧情引导 + 变量更新）明确写入前置 `核对` 豁免：任务近期仍在推进，或主目标已达成、正在等待委托方审核回信或领赏交割时，跳过演进与失败处理（不扣栏、不撤案、不判失败）。

#### 修复
- **【兼容 `行动记录` 字段与历史楼层活跃日回溯】**（`baa3489`）【需更新脚本】【需更新世界书】：
  - [任务助手-世界书.ejs](任务助手-世界书.ejs) 与 [src/state.js](src/state.js) 统一兼容读取 `/任务列表` 下的 `进展 || 行动记录 || 最新进展 || 记录`。
  - 新增 `_lastTaskActivityOrd`，回扫历史楼层 `stat_data` 定位最近一次任务进展或 `已兑现` 实际发生变动的日期，修复无 `[M月-D日]` 前缀的行动记录回退到旧 `更新日` 导致误算搁置天数的问题（同时保留显式进展日期优先于 `更新日` 的既有逻辑）。

#### 优化
- **【独立审校去古风、冗余收口与模型探针验证】**（`baa3489`）：
  - 由独立审校窗口完成本轮新增提示词的语体标准化与去古风收口（清理 `若`/`放宽至`/`尚未过时限`/`剩超`/`假宽裕` 等词，补齐剧情引导侧 `竞速风声` 等回信豁免，提取共享 `核对:` 规则单轮净省 `12~56` Tokens，闲置回合保持 `0` 字节增量；记录见 [docs/archaic-wording-cleanup.md](docs/archaic-wording-cleanup.md)），并通过 3 组 DeepSeek-V4.1-Flash 实测模型探针验证。

#### 其他
- **【`v2.4.0` 正式打包发布】**（本次发版）【需更新脚本】【需更新世界书】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 `.ejs @version` 至 `v2.4.0`，运行 `node build.mjs` 生成全套前端脚本产物与 [命定任务助手世界书v2.4.0.json](命定任务助手世界书v2.4.0.json)，清理旧版 `v2.3.0` 世界书交付 JSON，并同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)。

### `v2.3.2`（`12b2412` ~ `424317b`）

> **兼容提示**：本版本为纯前端兼容加固补丁（未修改世界书条目），**无需重新导入世界书**，直接兼容 `v2.3.0` 世界书（若使用远程自动更新脚本且处于多层嵌套运行环境，建议一并重新复制更新 [⭐粘这个-远程自动更新脚本.js](⭐粘这个-远程自动更新脚本.js)）。

#### 修复
- **【祖先 `zoom` 叠乘、`visualViewport` 偏移与跨源 `win.parent` 安全加固】**（`12b2412`）【需更新脚本】【无需更新世界书】：
  - 针对 `html` 带 CSS `zoom`（如 `1.25` / `0.8`）或移动端双指缩放/软键盘推起产生的 `visualViewport.offsetLeft/offsetTop`，在 [src/frameLayout.js](src/frameLayout.js) 新增 `readHostViewportBox()` 与有效缩放倍率反算，让 `syncFrameBox()` 自动除掉叠乘倍率并对齐真实可视区（经真实 Chrome Headless CDP 五场景实测通过），同时在 [src/runtime.js](src/runtime.js) 补全 `visualViewport` 与 `window` 的 `scroll` 同步监听及卸载清理。
  - 新增 `readSafeProp()`，包裹 [src/runtime.js](src/runtime.js) 对 `win.parent.tavern_events`、`win.parent.eventOn`、`win.parent.eventRemoveListener` 与 `win.parent.SillyTavern` 的读取，避免外层跨源时抛出 `SecurityError`。
  - 同步更新 [⭐粘这个-远程自动更新脚本.js](⭐粘这个-远程自动更新脚本.js) 的 `parentWindow()` 为沿同源 `parent` 链爬升至最顶层窗口，保证多层嵌套下加载壳与本体窗口一致。
- **【移动端沉浸式安全区、独立变换重置与悬浮球视口偏移对齐】**（`12b2412`）【需更新脚本】【无需更新世界书】：
  - 在 [src/panel.css](src/panel.css) 移动端全屏模式下为 `.qh-room` 增加顶部与左右 `env(safe-area-inset-*)` 内边距，防止 `viewport-fit=cover` 沉浸式下刘海/状态栏遮挡顶栏。
  - 在 `FRAME_STYLE` 与 `FRAME_HOST_CSS` 补全 CSS 独立变换（`scale`/`translate`/`rotate: none`）与可见性/可交互（`visibility`/`opacity`/`clip-path`/`pointer-events`）`!important` 重置。
  - 在 [src/host.js](src/host.js) 导出 `helper`、`stContext`、`readLastFloor`、`readGeoData` 供 [src/runtime.js](src/runtime.js) 与 [src/panel.js](src/panel.js) 共用；在 [src/fab.js](src/fab.js) 同步接入 `visualViewport` 偏移与 `scroll` 监听。

#### 其他
- **【`v2.3.2` 正式打包发布】**（本次发版）【需更新脚本】【无需更新世界书】：
  - 保持 `WORLDBOOK_VERSION`（`v2.3.0`）与 [任务助手-世界书.ejs](任务助手-世界书.ejs) 不变，升级 `SCRIPT_VERSION` 至 `v2.3.2`，运行 `node build.mjs` 重新打包前端分发产物并同步更新 [README.md](README.md) 与 [使用说明.md](使用说明.md)。

### `v2.3.1`（`f445f06` ~ `0ced16a`）

> **兼容提示**：本版本为纯前端兼容修复补丁（未修改世界书条目），**无需重新导入世界书**，直接兼容 `v2.3.0` 世界书（仅更新前端脚本即可）。

#### 修复
- **【移动端 / TauriTavern 面板 `iframe` 尺寸防护与顶层窗口爬升】**（`f445f06`）【需更新脚本】【无需更新世界书】：
  - 针对移动端（含 TauriTavern）下外部主题美化 CSS 或嵌套运行环境可能导致面板 `<iframe id="quest-helper-studio">` 宽高被覆写并退回浏览器默认 `300×150` 的问题，新增 [src/frameLayout.js](src/frameLayout.js) 供 [src/host.js](src/host.js) 与 [src/runtime.js](src/runtime.js) 共用：
  - 将单层 `window.parent` 升级为沿同源 `parent` 链安全爬升至最顶层宿主窗口的 `resolveHostWindow()`，避免多层嵌套 iframe 限制面板尺寸。
  - 为面板 `iframe` 增加内联 `!important` 全屏样式与宿主 `<style id="quest-helper-frame-style">` 双重防护（锁定 `position: fixed`、`100vw/100dvw × 100vh/100dvh`、清除 `max-width/max-height/aspect-ratio/transform/zoom/contain`），并优先挂载到 `document.documentElement` 以绕开 `body` 上的固定/变换含块约束。
  - 在打开面板、首帧、`load` 与 `resize` / `visualViewport.resize` 时执行 `syncFrameBox()`，若实测 `getBoundingClientRect()` 仍偏离视口超过 `2px`，自动以 `!important` 强制写回当前视口像素宽高并纠正位置偏移。

#### 其他
- **【`v2.3.1` 正式打包发布】**（本次发版）【需更新脚本】【无需更新世界书】：
  - 保持 `WORLDBOOK_VERSION`（`v2.3.0`）与 [任务助手-世界书.ejs](任务助手-世界书.ejs) 不变，升级 `SCRIPT_VERSION` 至 `v2.3.1`，运行 `node build.mjs` 重新打包前端分发产物并同步更新 [README.md](README.md) 与 [使用说明.md](使用说明.md)。

### `v2.3.0`（`0e14083` ~ `6ee41a1`）

> **兼容提示**：本版本同步更新了世界书条目与配置版本号，**需导入新版 `v2.3.0` 世界书（[命定任务助手世界书v2.3.0.json](命定任务助手世界书v2.3.0.json)）并升级脚本至 `v2.3.0`**。

#### 重要更新
- **【剧情引导侧长显零剧透「在板可接」目录与公对齐/私放行】**（`0e14083`、`5720ca7`）【需更新世界书】：
  - 在 [任务助手-世界书.ejs](任务助手-世界书.ejs) 增设 `_qbBoardCatalogItems` 与共享 `_renderBoardCatalog`，在非重扫/迁区洗板轮次中对剧情引导侧常驻长显在板未接取任务的精简公开摘要与引导（严格屏蔽 `幕后真相` 与未兑现具体奖励，`gatingIdle` 保持 0 字节增量不变）。
  - 明确**公私分流**边界：出示公会或本地通用委托时直接沿用面板原标题与内容，不改名、合并或重编同区双胞胎委托；同时保留突发遭遇与同伴私事另起新任务的自由度。
- **【`【多方竞速】` 限定本地主线、分级防误扣与宽限期口吻】**（`de851af`、`d1b7ddb`、`5720ca7`）【需更新脚本】【需更新世界书】：
  - 调整 [src/data.js](src/data.js) 与 [任务助手-世界书.ejs](任务助手-世界书.ejs) 计时参数：`raceAdvanceDays` 放宽至 `2` 天，并保留 `storyRaceAdvanceDays: 3` 向后兼容历史跨城竞速存档且取消剧情任务正常跨区秒扣。
  - 在骨架轮换与生成规范中限定 `【多方竞速】` **仅限本地主线选用**（剧情任务仅从悬疑反转、灾变探索、护送破局三种骨架轮换），要求公开摘要与引导写明时间紧迫与他方争抢态势，并在首次跟踪或点名未演进竞速任务时触发 `竞速窗口`（由委托人或告示转述大致宽限期，不写出具体天数上限或失效栏号）。
- **【护送破局战前可准备抓手、灾变探索初段征兆与失败日记直白复盘】**（`df15c40`、`5720ca7`、`8b52b3e`）【需更新世界书】：
  - `【护送破局】` 公开摘要或引导应写明可见的路况隐患、物资缺口或待核实的接应节点（出发前通过委托人或路况传闻带出可准备事项，不泄露伏击安排）；`【灾变探索】` 初段抵达现场应写出异常运行迹象与强行拆解的反噬征兆，供 `<user>` 预先察觉风险。
  - `任务日记` 在发生失败或折损时，要求在第一人称视角内直接写明卡在哪个环节、为什么失手或被谁阻断，并在 `角注` 必填复盘短句点明问题所在（仍守住不泄露未公开 `真相` 与余震引信）。

#### 优化
- **【独立窗口三段式语体标准化与去古风审校】**（`7ce2536`、`5720ca7`、`8b52b3e`）：
  - 在 [AGENTS.md](AGENTS.md) 与 [prompt-style](.agents/skills/prompt-style/SKILL.md) 固化「先功能修改 → 独立干净窗口审校定稿 → 再跑探针测试」的三段隔离流程；对本版全部新增提示词完成独立冷眼审校与反回潮正则收口（记录见 [docs/archaic-wording-cleanup.md](docs/archaic-wording-cleanup.md)）。

#### 修复
- **【单条竞速任务搁置计时保护】**（`13c9b40`）：
  - 修复未单独携带 `更新日` 的已接取竞速任务受整板 `更新日` 回退与 `Math.max` 影响，导致迁区洗板或刷板后被误清零 `进展` 搁置天数的问题，改为优先读取单条自身 `ownUpdatedDay` 与 `/任务列表/.../进展` 日期。

#### 其他
- **【`v2.3.0` 正式打包发布】**（本次发版）【需更新脚本】【需更新世界书】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 `.ejs @version` 至 `v2.3.0`，运行 `node build.mjs` 生成全套前端脚本产物与 [命定任务助手世界书v2.3.0.json](命定任务助手世界书v2.3.0.json)，并同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)。

### `v2.2.0`（`0203677` ~ `8bc97dc`）

> **兼容提示**：本版本同步更新了世界书条目与前端脚本，**需导入新版 `v2.2.0` 世界书（[命定任务助手世界书v2.2.0.json](命定任务助手世界书v2.2.0.json)）并升级脚本至 `v2.2.0`**。

#### 重要更新
- **【直属省镇同区延续细化与全大陆分区泛化】**（`0203677`、`96ac89b`、`59c38e5`）【需更新脚本】【需更新世界书】：
  - 统一前后端省镇延续识别（[src/state.js](src/state.js) `isProvincePlace` / `isDirectProvinceChild` 与 [任务助手-世界书.ejs](任务助手-世界书.ejs) `_isProvincePlace` / `_isDirectProvinceChild`），支持从省级/大区级板（如 `红丘省`、诺斯加德地块、索伦蒂斯自治区/区域、精灵之森及沙漠绿洲区域等）直接进入下级聚落（如 `风车镇`）时延续原任务板与余波而不误触发跨区洗板；同时排除城镇/修道院/主城等聚落误判。
  - 在 [src/actions.js](src/actions.js) 新增 `needsProvinceRegionRefine` / `refineProvinceRegion` 并接入 `maintainQuestBoard`，后台静默把粗粒度省区标注细化为直属下级聚落名，保证后续前往同省邻城时能准确触发换区。
- **【原版 `/任务列表` 结案回执兜底与变形/宠物日记视角】**（`0203677`）：
  - 在 [src/state.js](src/state.js) 与 [src/actions.js](src/actions.js) 打通未上墙原版 `/任务列表` 任务的 AI 隐式结案回执截获与奖励自动兑现归档（`formalEntriesOf`、`findAiRemovedClosedEntries`、`buildReceiptRecord`），修复仅走原版任务列表且被直接 `remove` 后手记既无结案展示又无记录的断档问题。
  - 在 [任务助手-世界书.ejs](任务助手-世界书.ejs) `任务日记` 规则中明确包含 `<user>` 以变形、宠物或伪装身份同行或见证的重要任务，统一以 `<user>` 内心第一人称写入。
- **【任务日记按事件节点防重与客观触发门槛】**（`59c38e5`）【需更新世界书】：
  - 在 [任务助手-世界书.ejs](任务助手-世界书.ejs) 新增 `_diaryIndexMeta` 末节点摘要提取、`最近已记` 提示与末尾 `已建主篇，不重复新建` 摘要索引（严格受控于 `_qbShowDiaryRule`，零透传 `正文` 与 `角注`，`gatingIdle` 空闲回合保持 0 字节增量）。
  - 明确 `重大转折`（`真相` 当面揭开、关键人物背叛或生死反转、阶段恶化转入止损或触发二段余震追查）与重要 `支线任务`（揭露隐情、改写区域余波词条或导致关键同伴关系重大变化）门槛；实行按事件节点防重、不按自然日设限，保障同一游戏日内推进到新转折或最终结案时仍可按 `续写Patch` 追加 `续篇`。

#### 优化
- **【语体标准化与去古风收口】**（`59c38e5`）：
  - 按 [prompt-style](.agents/skills/prompt-style/SKILL.md) 清理新增日记与省区提示词中的口语及冗余词（详见 [docs/archaic-wording-cleanup.md](docs/archaic-wording-cleanup.md)），并经多轮 DS4.1f 连续接力及平实文风对比探针验证通过。

#### 修复
- **【静态审查加固与边界修复】**（`59c38e5`）：
  - 修复 `refineProvinceRegion` 在无 `region.key` 时残留旧省 `区域键` 触发维护循环的问题，并移除 `geoPlaceDepth >= 1` 限制以兼容根层行省配置。
  - 修复 `buildReceiptRecord` 因 `简介` 含失败字眼误判 `已失败` 及同槽位 `claimed`/`lost` 冲突时的终局判定不一致，同时强化世界书 `_diaryIndexMeta` 对单对象 `续篇` 与空日期/空标签的兼容回落。

#### 其他
- **【`v2.2.0` 正式打包发布】**（本次发版）【需更新脚本】【需更新世界书】：
  - 同步升级 `SCRIPT_VERSION`、`WORLDBOOK_VERSION` 与 `.ejs @version` 至 `v2.2.0`，运行 `node build.mjs` 生成全套前端脚本产物与 [命定任务助手世界书v2.2.0.json](命定任务助手世界书v2.2.0.json)，并同步更新 [README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)。

---

## 2026-11-29

### `v2.1.2`（`9b9eff7` ~ 本次发版）

> **兼容提示**：本版本仅更新前端脚本，**世界书无更新，与 `v2.1.0` 世界书（[命定任务助手世界书v2.1.0.json](命定任务助手世界书v2.1.0.json)）完全兼容**，无需重新导入世界书。

#### 修复
- **【非数组形态任务日记兼容显示与后台静默自愈】**（`9b9eff7`）【需更新脚本】【世界书无更新，兼容 `v2.1.0` 世界书】：
  - 修复 AI 首次写入 `/事件/任务情报板/任务日记/-` 导致 MVU 将 `任务日记` 创建为对象容器（如 `{ "-": { ... } }`、`{ "0": { ... } }` 或单条对象）时，前端因严格 `Array.isArray` 判空而显示空白的问题；在 [src/state.js](src/state.js) 新增 `normalizeRawDiaryItems` 即时兼容读取。
  - 在 [src/actions.js](src/actions.js) 新增 `hasMalformedDiaryContainer` / `normalizeDiaryContainer` 并接入 `maintainQuestBoard`，后台静默将异常对象容器规范化写回标准数组，防止后续 `任务日记/-` 写入覆盖旧条目。

#### 其他
- **【`v2.1.2` 正式打包发布】**（本次发版）【需更新脚本】【无需更新世界书】：
  - 仅升级 `SCRIPT_VERSION` 至 `v2.1.2`、`WORLDBOOK_VERSION` 保持 `v2.1.0` 不变，生成 `v2.1.2` 全套前端构建产物并同步更新 [README.md](README.md) 与 [使用说明.md](使用说明.md)。

### `v2.1.1`（`bed9bcc` ~ `13449ab`）

> **兼容提示**：本版本仅更新前端脚本，**世界书无更新，与 `v2.1.0` 世界书（[命定任务助手世界书v2.1.0.json](命定任务助手世界书v2.1.0.json)）完全兼容**，无需重新导入世界书。

#### 修复
- **【设置页世界书版本方向判断修复】**（`bed9bcc`）【需更新脚本】【世界书无更新，兼容 `v2.1.0` 世界书】：
  - 区分 `script_outdated`（世界书高于当前脚本）与 `worldbook_outdated`（世界书低于当前脚本）两种不匹配方向：当玩家已导入新版世界书而脚本仍停留在旧版时，徽章提示 **`脚本偏低 · 请更新脚本`**，正文文案直接引导更新或热切脚本至适配版本，不再误建议把世界书降级至旧版；同时覆盖离线下兼容提示分支并补充单测。

#### 其他
- **【`v2.1.1` 正式打包发布】**（本次发版）【需更新脚本】【无需更新世界书】：
  - 依据 [打包与发版注意事项](docs/release-guide.md) 仅升级 `SCRIPT_VERSION` 至 `v2.1.1`、`WORLDBOOK_VERSION` 保持 `v2.1.0` 不变，生成 `v2.1.1` 全套前端构建产物并同步更新 [README.md](README.md) 与 [使用说明.md](使用说明.md)。

### `v2.1.0`（`d541045` ~ `bee76c1`）

> **更新提示**：本版本同步更新了前端脚本与世界书条目，请及时重新导入 [命定任务助手世界书v2.1.0.json](命定任务助手世界书v2.1.0.json) 以启用奖励分层降档、等级与生命层级分轨、微地点精准识别及设置页兼容前端版本检测。

#### 重要更新
- **【收益栏位降档与等级分轨】收紧 `6 / 3 / 2` 奖励阶梯、D~S 等级边界并解锁 S 级剧情六至七层对手**（`c3273cc`、`3b2d27e`、`4a3ce74`）【需更新脚本】【需更新世界书】：
  - 调整 `DATA.questBoard.categories` 与 [任务助手-世界书.ejs](任务助手-世界书.ejs) 头部 `_data`：`剧情任务` 固定 `6` 栏收益且仅第 1 栏核心层可 `+1 档`（最高不超过神话），`本地主线` `3` 栏全原等级（S 级最高为传说），`支线任务` `2` 栏全原等级且 `D~B` 级封顶、最高仅涉三层精英。
  - 默认未限定等级的区域常规最高仅生成至 `A` 级，禁止生成「唯一」品质，补全 `D普通/C优良/B稀有/A史诗/S传说` 基础品质锚点；`S` 级剧情线可出现六层神话与七层成神对手且不提高奖励上限，常规接取后仍允许按客观节点推进，不以主观评价为由克扣有效栏位。
  - 对前端 `3` 列盲盒与 4 档折损剥离规则同步适配，并在「无地域图谱条目」场景增补禁止虚构域外组织与人物的防幻觉护栏。
- **【设置页世界书兼容前端检测与发版规范】自动推算适配当前世界书的最新前端版本**（`19eb27d`）【需更新脚本】：
  - 新增 [打包与发版注意事项](docs/release-guide.md) 与 [AGENTS.md](AGENTS.md) 版本递进约束：仅改前端升 PATCH（`2.0.x`），改动世界书升 MINOR（`2.x.0`）。
  - 在 [src/scriptRef.js](src/scriptRef.js) 与 [src/panel.js](src/panel.js) 增加 `resolveWorldbookVersionForScript`、`fetchRemoteScriptTags` 与 `summarizeWorldbookReleaseCompatibility`：设置页「世界书」卡片直接展示 `当前世界书`（对比 `最新`）及 `适配当前最新前端`（带一键快捷 `切至` / `切回` 按钮）。

#### 优化与规范化
- **【世界书提示词去古风与 Token 省流参考】**（`d541045`、`26ba3fd`、`4a3ce74`）【需更新世界书】：
  - 新增 [Gemini 分词器与 Token 估算参考](docs/gemini-tokenizer-estimation.md) 并纳入 [prompt-style](.agents/skills/prompt-style/SKILL.md) 审校流程，对奖励与层级规则开展二轮标准化、去除略写/口语词及冗余复述，在 [test.mjs](test.mjs) 增补反回潮正则断言。

#### 修复
- **【地理图谱微地点与短词子串防误判】修复身处子地点时误判为跨城换区**（`cc138e5`）【需更新脚本】【需更新世界书】：
  - 修复地理匹配时短词子串命中及末端微地点（如 `银帆城-金狮集市外围-白石高架街` 中的 `白石`）覆盖父级城市 `银帆城` 的问题，新增宏观父区边界与短词长度护栏，确保跨城与同城子地点切换判断准确。

#### 其他
- **【`v2.1.0` 正式打包发布】**（本次发版）【需更新脚本】【需更新世界书】：
  - 将 `SCRIPT_VERSION` 与 `WORLDBOOK_VERSION` 统一升至 `v2.1.0`，同步更新 [任务助手-世界书.ejs](任务助手-世界书.ejs)、[README.md](README.md)、[使用说明.md](使用说明.md) 与 [AGENTS.md](AGENTS.md)，清理旧版 `命定任务助手世界书v2.0.3.json` 并生成全套 `v2.1.0` 构建产物及 [命定任务助手世界书v2.1.0.json](命定任务助手世界书v2.1.0.json)。

### `v2.0.3`（`f18da25` ~ `defadeb`）

> **更新提示**：本版本同步更新了前端脚本与世界书条目，请及时重新导入 [命定任务助手世界书v2.0.3.json](命定任务助手世界书v2.0.3.json) 以启用接取阶段防剧透规则。

#### 重要更新
- **【世界书接取防剧透】方案 A 限制接取阶段提前列出未兑现具体物品**（`f18da25`、`0569d4c`）【需更新世界书】：
  - 在 [任务助手-世界书.ejs](任务助手-世界书.ejs) 的 `plot` 与 `update` 规则中明确约束：接取时的 `<task_info>` 奖励栏只写明面约定报酬与品质概括，写入 `/任务列表` 的 `奖励` 字段只写明面货币或基础报酬及「另含对应品质额外收获」，不提前列出板上未兑现的具体物品，配合前端品质盲盒保留未知惊喜。
  - 同步完成上述规则的语体标准化与去古风审校，并在 [提示词写作与古风清理](docs/archaic-wording-cleanup.md) 留档记录。
- **【全局修改模式与官方品质色】合并修改入口至「⚙ 设置」并对齐官方七档与唯一品质色系**（`f18da25`）【需更新脚本】：
  - 将「修改收益」与「修改模式」合并为「⚙ 设置」中的全局 **修改模式** 开关（合上手记自动关闭），并同步清理详情页与风物志页的多余独立按钮，开启后可直接在委托板点击收益栏三态轮换或在风物志执行词条行内删除。
  - 更新 [src/rewardDisplay.js](src/rewardDisplay.js) 与 [src/panel.css](src/panel.css) 品质映射与亮/暗双皮肤边框色彩，对齐官方七档品质色（普通 `#e4d1b0`、优良 `#64ab6d`、稀有 `#7b95dd`、史诗 `#be80f4`、传说 `#f4b330`、神话 `#f2464a`）及唯一品质（`#5ac5af`）。

#### 修复
- **【盲盒品质识别优先级与窄桌面排版收口】**（`0569d4c`）【需更新脚本】：
  - 修复 `classifyRewardSlot` 在文本包含带高阶修饰词括号说明（如 `优良级护符（含稀有微粒与唯一编号）`、`普通级魔药（传说中配方）`）时被括号内词汇误判档位的问题，改为优先匹配显式 `<品质>级` 前缀并剥离括号后再按裸词匹配，同时放宽层级加档括号空白清洗兼容。
  - 为 `769px–920px` 窄桌面视口补充 `.qh-setting-choices--3` 两列自适应回退规则，并清理 `.qh-quest-edit-toggle` 残留死样式。

#### 其他
- **【回归测试补充与 `v2.0.3` 正式打包发布】**（本次发版）【需更新脚本】【需更新世界书】：
  - 在 [test.mjs](test.mjs) 补充方案 A 规则、品质识别优先级与死样式清理回归校验。
  - 将 `SCRIPT_VERSION` 与 `WORLDBOOK_VERSION` 统一升至 `v2.0.3`，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md)、[AGENTS.md](AGENTS.md) 与 [src/panel.js](src/panel.js)，清理旧版 `命定任务助手世界书v2.0.0.json` 并生成全套 `v2.0.3` 前端构建产物及 [命定任务助手世界书v2.0.3.json](命定任务助手世界书v2.0.3.json)。

### `v2.0.2`（`6a9356c` ~ `8bbd304`）

> **兼容提示**：本版本仅更新前端脚本，**世界书无更新，与 `v2.0.0` 世界书（`命定任务助手世界书v2.0.0.json`）完全兼容**，无需重新导入世界书。

#### 重要更新
- **【预期收益神秘品质盲盒】前端默认改用品质色框 + 「？」展示，保留探索开箱惊喜**（`6a9356c`）【需更新脚本】【世界书无更新，兼容 `v2.0.0` 世界书】：
  - 新增 [src/rewardDisplay.js](src/rewardDisplay.js)（持久化键 `quest_helper_reward_display_v1`），纯前端识别 8 档复古奇幻品质与类别边框（神话 / 传说 / 史诗 / 稀有 / 优良·精良 / 普通 / 货币 / 凭证·声望），并自动清洗明文中偶尔带出的后台分层括号备注。
  - 预期收益默认展示为神秘盲盒槽位：未兑现仅示品质框与「？」，已兑现自动打绿勾并在下方揭晓战利品明细，已失效打红叉仅标品质错失而不剧透未出场物件（结案回执同步遵守该规则）；开启「修改收益」时自动临时展开明文，设置页支持在「神秘品质盲盒（默认）/ 完整明文列表」间切换。
  - 双端排版与双皮肤适配：PC 桌面端与手机矮横屏为 5 列盲盒网格，手机竖屏（`≤ 768px`）为 3 列舒展排布（`≤ 340px` 自动 2 列）；同步优化暗色皮肤下日记页序号与角注标签对比度。

### `v2.0.1`（`a3cf34f` ~ `99f5bc1`）

> **兼容提示**：本版本仅更新前端脚本，**世界书无更新，与 `v2.0.0` 世界书（`命定任务助手世界书v2.0.0.json`）完全兼容**，已安装 `v2.0.0` 世界书的用户无需重新导入。

#### 重要更新
- **【新增暗色皮肤「暮夜炭纸」】支持三档主题切换与悬浮手记外观联动**（`a3cf34f`）【需更新脚本】【世界书无更新，兼容 `v2.0.0` 世界书】：
  - 新增 [src/themePref.js](src/themePref.js)（持久化键 `quest_helper_theme_v1`），在设置页「外观与入口偏好」提供 **暖昼羊皮（默认）/ 暮夜炭纸（暗色）/ 跟随系统** 三档切换，自动监听 `prefers-color-scheme: dark` 实时响应系统深浅切换。
  - 在 [src/panel.css](src/panel.css) 中完整实现 `.qh[data-theme="dark"]` 暗色视觉体系（黑曜石皮封 + 三阶暖炭羊皮纸 + 哑光古铜与高可读柔光色阶），覆盖双端布局、四页签、结案回执、风物志剪报与冒险日记；同步联动 [src/fab.js](src/fab.js) 悬浮入口切换为暗炭皮书外观。
  - 在 [src/data.js](src/data.js)、[src/scriptRef.js](src/scriptRef.js) 与 [build.mjs](build.mjs) 引入 `WORLDBOOK_VERSION` 解耦机制，使 `v2.0.1` 脚本自动识别 `v2.0.0` 世界书为兼容匹配（零假告警、零红点提示）。

### `v2.0.0`（`b04111d` ~ `ccd3939`）

#### 重要更新
- **【冒险手记 UI 重构与更名】全面升级为立体牛皮手记悬浮入口与双端翻页手记体系**（`e89fe51` ~ 本次发版）【需更新脚本】：
  - 重构 [src/fab.js](src/fab.js) 为内联 SVG + CSS 绘制的微缩立体牛皮手记悬浮入口（带缝线书脊、指南针星芒扣与摆动发光未读丝带），新增 [src/motionPref.js](src/motionPref.js) 支持系统减动效偏好及设置页一键切换「完整翻页动效 / 零动效瞬开」。
  - 拆分重构 [src/panel.js](src/panel.js)、[src/panelViews.js](src/panelViews.js) 与 [src/panel.css](src/panel.css)：将原面板正式定名为「冒险手记」，桌面端改为胡桃棕外封 + 暖米羊皮纸双页翻页手记，按 `委托板` / `风物志` / `冒险日记` / `⚙ 设置` 四页签分治（`委托板` 左右分栏展示列表与卷宗详情、`风物志` 分页展示本区词条与世界余波剪报、`冒险日记` 按地区归档展示正文与手写角注）；手机竖屏自适应为顶边螺旋环随身便签本，短横屏收窄为单行顶栏，并确保有效阅读区占比。
- **【玩法与记录机制】落地 `【多方竞速】` 短计时隔绝延展、待阅结案回执与第一视角任务日记**（`e89fe51`、`26f1d27`）【需更新世界书】【需更新脚本】：
  - 新增 `DATA.questBoard.raceAdvanceDays = 1`，使已接取 `【多方竞速】` 按 1 日短节奏推进：在城镇与人群环境通过侧面闲谈透风声并公开落定 `[✕]`；处于荒野、地牢、密室等与外界隔绝场所时正文留白，后台将待失效栏号与风声暂存于 `/事件/任务情报板/竞速暂存`，待重返可流通环境后统一揭晓并清理暂存，前后端同时严守未揭晓 `[✕]` 与 `isRace` 不提前剧透。
  - 在 [src/actions.js](src/actions.js) 与 [src/state.js](src/state.js) 落地先看后删的「待阅结案回执」（`/事件/任务情报板/待阅回执`），覆盖后台清扫（Path A）与 AI 当回合直接移出（Path B）两条捕获路径：玩家打开手记查看的当回合保留供核对结局与收益结算，支持手动「收起」与下一 AI 回合自动清理（0 Token 注入）。
  - 世界书新增 `<user>` 第一视角「任务日记」（`/事件/任务情报板/任务日记`），按当前角色口吻写入个人经历、心境与隐约察觉的异样（`【假象余震二段】` 等二段任务支持关联追加 `续篇`），历史日记正文在后续常规回合保持零回喂。

#### 优化
- **【智能日记关联与隔绝盲演加固】跨修饰词前缀核心名匹配与隔绝留白防偷看**（`26f1d27`）【需更新世界书】【需更新脚本】：
  - 针对 DeepSeek 真实多轮实测暴露的模型越界与标题略写问题，在 [src/state.js](src/state.js) 与 [任务助手-世界书.ejs](任务助手-世界书.ejs) 同源引入日记核心专名匹配（解决如 `失窃的圣银匣` 衍生 `圣银匣·暗账追查` 时续写索引断链问题，并过滤通用任务泛词防误撞）。
  - 为 `plot` / `all` 模式补充条件注入的 `隔绝留白` 约束（仅在存在 `竞速暂存` 且处于隔绝区时生效，日常 0 Token 增量），防止模型读取 `<status_current_variables>` 中的暂存风声提前在隔绝场景吐露。

#### 修复
- **【Chrome 真机 UI 与并发状态竞态】移动端顶栏排版、FAB 帧 0 定位及回执防重刷新**（`26f1d27`）【需更新脚本】：
  - 修复 `390×844` 手机竖屏下顶栏副标题撑成 3 行并挤掉关闭按钮的问题，并在短横屏保持单行布局；修复牛皮手记悬浮入口挂载或从魔法棒切回时从 `(0,0)` 斜滑闪现的问题。
  - 为 [src/panel.js](src/panel.js)、[src/runtime.js](src/runtime.js) 与 [src/commit.js](src/commit.js) 补齐 `chatEpoch` 跨会话护栏、`receiptMarkGen` / `tailMesDigest`（解决删楼重生成同 ID 回执后缓存跳过标已读）与失败退避重试，并统一 `latestSwipeId` 跳过末尾系统消息 `is_system: true`。
- **【后端与世界书边界加固】多回执上限墓碑、地名子区与对象型别名修复**（`26f1d27`）【需更新脚本】【需更新世界书】：
  - 修复 `>=11` 并发结案时 `slice(-10)` 导致的死循环重抓（改为未阅优先保留 10 条活跃可见 + `已收起` 最小墓碑等待下回合清理）、`clearQuestRescan` 修改前透传 `prevStat`、无显式 ID 的 `q1` 位置防撞、稀疏数组与 `__proto__` 原型污染防护、`已完成` 显式状态不被进展中的「失利」字样误判为失败，以及对象型列表 `id`/`编号`/空白 `rawKey` 与孤儿字段清理。
  - 扩展 `state.js` 与 [任务助手-世界书.ejs](任务助手-世界书.ejs) 地名后缀（纳入 `地牢`/`地下城`/`下水道`/`地下水渠`/`暗牢`/`密室` 并添加 2 段宏观大区守卫），修正 `森林村`/`荒野商队驿站` 等复合聚落隔绝误判，修复 JSON Patch 引号/反斜杠转义与 0 有效收益任务的演进提示。

#### 其他
- **【全量验证与 `v2.0.0` 正式打包发布】**（`b04111d` ~ 本次发版）【需更新脚本】【需更新世界书】：
  - 新增设计备忘 [docs/roadmap.md](docs/roadmap.md)，并在 [test.mjs](test.mjs) 补全竞速隔绝、待阅回执与上述全部后端/UI 边界回归单元测试；经无头 Chrome CDP、后端对抗模糊测试与受约束 DeepSeek 多回合实测通过。
  - 将 `SCRIPT_VERSION` 升至 `v2.0.0`，同步更新 [README.md](README.md)、[使用说明.md](使用说明.md)、[AGENTS.md](AGENTS.md)、[src/data.js](src/data.js) 与 [src/panel.js](src/panel.js)，清理旧版 `命定任务助手世界书v1.4.13.json` 并生成全套 `v2.0.0` 脚本产物及 [命定任务助手世界书v2.0.0.json](命定任务助手世界书v2.0.0.json)。

---

## 2026-11-28

### `v1.4.13`（`2b03bea` ~ 本次发版）

#### 优化
- **【世界书提示词】先词条后任务生成顺序与骨架互斥强约束**（`2b03bea`）【需更新世界书】：
  - 将 [任务助手-世界书.ejs](任务助手-世界书.ejs) 中 `init` 建板示例的 `"余波"` 移至 `"列表"` 之前，并同步调整 `区域与世界词条`、`事件承接` 与 `init`/`relocate`/`rescan` 的 `本轮指令` 为「先写本区词条与区域访问日，再生成任务列表」，避免模型先写任务再将任务摘要改写为词条。
  - 强化「稀缺伏笔槽」与骨架轮换的双向互斥约束：启用伏笔槽时在 `附加` 骨架选择处要求改以 `【假象余震】` 开头并禁用 `【悬疑反转】`；明确仅可单用或搭配 `【多方竞速】`/`【灾变探索】`/`【护送破局】`，一阶段不设 `①表里落差`，并规定未以 `【假象余震】` 开头的任务（含选用 `【悬疑反转】` 的任务、全部 `剧情任务` 与 `支线任务`）均禁止附带 `｜余震引信：`。

#### 其他
- **【测试与版本打包】补充回归校验并完成 `v1.4.13` 正式打包**【需更新脚本】【需更新世界书】：
  - 在 [test.mjs](test.mjs) 新增先词条后任务与 `假象余震`/`悬疑反转` 互斥约束单元测试；同步更新 [README.md](README.md)、[使用说明.md](使用说明.md)、[AGENTS.md](AGENTS.md) 与 [src/data.js](src/data.js)，清理旧版 `命定任务助手世界书v1.4.12.json` 并生成全量构建脚本与 [命定任务助手世界书v1.4.13.json](命定任务助手世界书v1.4.13.json)。

### `v1.4.12`（`f72b0fc` ~ 本次发版）

#### 重要更新
- **【移除 MVU 额外模型支持，统一双 `[mvu_plot]` 子条目主模型注入】**（`8705a4d` ~ `2c55612`）【需更新世界书】【需更新脚本】：
  - 彻底移除 MVU「额外模型更新变量」通路，保留双子条目导出架构（`uid: 0` `[mvu_plot]任务助手-剧情引导v1.4.12`、`order: 1150` 与 `uid: 1` `[mvu_plot]任务助手-变量更新v1.4.12`、`order: 99999`），统一使用 `[mvu_plot]` 随主模型注入，彻底规避部分预设总结模块收集 `[mvu_update]` 整表内容构建正则导致 `Regular expression too large` 报错的问题。
  - `src/scriptRef.js` 调整 `detectEntryRole` 优先级（加入正文 `<任务情报板>`/`<任务情报板变量更新协议>` 结构启发式兜底）、导出 `worldbookCompatibilityBadge` 并新增 `legacy_mvu_update` 兼容告警与顺位优化，检测旧版含 `[mvu_update]` 前缀的条目时自动提醒迁移。
  - 精简 `commit.js`、`state.js`、`actions.js`、`runtime.js`、`panel.js` 及 `任务助手-世界书.ejs`，移除 `extraAnalysisActive`、`1800ms` 额外模型宽限轮询、`nc+2` 与 `isDuringExtraAnalysis()` 判定，改为轻量 1200ms 主回复防抢跑缓冲（结合 `VARIABLE_UPDATE_ENDED` / `mag_variable_update_ended` 在主模型 `<UpdateVariable>` 解析完后即刻唤醒）；`update` 子条目同步开启防剧透与「正文正面推进，不提前点破引信」限制（仅 `若本轮结案留种` 保留客观矛盾 JSON）。
- **【新增轻量「关注方向」、四大骨架避重轮盘与「假象余震 / 因果后续」导演闭环】**（`f72b0fc` ~ `f8d9758`）【需更新世界书】【需更新脚本】：
  - 重扫悬浮面板新增「仅本次 / 长期」轻量 `关注方向` 引导，支持移动端安全视口、回车/输入法防误触与单次消费自动清理。
  - 剧情任务与本地主线新增 `【悬疑反转】`/`【多方竞速】`/`【灾变探索】`/`【护送破局】` 四大骨架轮换，并引入一阶段物理盲演、隐形 `导演状态` 引信截获、3 步冷却隔离及过期自动清理。

#### 优化
- **【双 `[mvu_plot]` 去重瘦身与三轮语体标准化收口】**（`8b8c69f` ~ `2c55612`）【需更新世界书】：
  - 在 `update` 非整表重置轮省略重复词条正文、`摘要`、`幕后真相` 与三步阶梯抄写（常规维持净减百余至 350 字符），同步清理 `生成规格` 死门控并完成三轮全篇去古风、口语清理与跨路径合并提示收敛。

#### 修复
- **【前端时序防抢跑、兼容诊断与面板/导演边界修复】**（`8b8c69f` ~ `2c55612`）【需更新脚本】：
  - 修复 `runtime.js` `refreshOpenPanel` 未定义问题，恢复 `graceRetry < 60` 阶梯退避，补齐 `onSwipeRefresh` / `onPassiveRefresh` 全量待清理检查与删楼重发同 `chatCount` 防抢跑穿透清理；修复 `panel.js` 设置页 `legacy_mvu_update` 与 `缺少 [mvu_plot] 标签` 徽章展示。
  - 修复队列级 `swipe` 锁、多前缀标签剥离、顺序无关余震冷却与僵尸导演状态死循环等回归问题，在 `rescan` 写板后补充引导移除 `/事件/任务情报板/待重扫`。

#### 其他
- **【额外模型还原备份、回归测试扩展与 `v1.4.12` 正式打包】**（`8705a4d` ~ 本次发版）：
  - 新增 [额外模型支持还原参考备份](docs/archive/v1.4.12-extra-model-backup.md) 记录基线提交 `34ea146` 与还原清单，更新 [README.md](README.md)、[使用说明.md](使用说明.md)、[AGENTS.md](AGENTS.md) 与 [提示词写作与古风清理](docs/archaic-wording-cleanup.md)，清理旧版 `命定任务助手世界书v1.4.11.json` 并完成 `v1.4.12` 全量脚本及 [命定任务助手世界书v1.4.12.json](命定任务助手世界书v1.4.12.json) 打包发布。

---

### `v1.4.11`（`f8c8b47` ~ 本次发版）

#### 修复
- **【未接取任务虚假「局势变动 / 尚未接取」抑制】**（`8fd3ce6`）【需更新世界书】【需更新脚本】：
  - 在 `state.js` 与 `任务助手-世界书.ejs` 中屏蔽未接取任务的 `进展` 读取与展示（含「尚未接取」「暂无」等占位文本），避免重扫或刷新后未接取剧情任务出现「局势变动 + 最新进展：尚未接取」。
  - `rescan` 与 `生成规格` 明确禁止为未接取任务写入 `进展` 字段，并要求保留项维持原样。
- **【重扫时序对齐、隐藏消息过滤与热切换回滚】**（`3e51b9b`）【需更新世界书】【需更新脚本】：
  - 前后端统一通过 `effectiveChatCount` 排除隐藏 `is_system` 消息计数，`commit.js` 共享 `1800ms` 消息落楼宽限期并与 `panel.js`/`runtime.js` 联动防止过早清除或被动刷新遗留孤儿 `待重扫`。
  - 对齐 `任务助手-世界书.ejs` `isRescanWindowDue`（在 `nc + 1`、`nc + 2` 统一按 `_inExtraUpdateTurn` 判定并屏蔽 `swipe`/`continue`/`append`/`appendFinal`），并在 `rescan`/`relocate` 整表写回 `列表` 时保留同区 `地点`、保留项 `更新日`、已接取 `引导` 与干净的 `预期收益`。
  - 修复 `runtime.js` 的 `open()`/`hide()` 异步竞态与 `switchSelfRef` 状态/弹窗回滚；远程加载器切回 `main` 时清空持久化 `overrideRef` 并在 `eval` 异常回滚后恢复弹窗及触发 `notifyError`。

#### 优化
- **【六轮杀古风与提示词标准化】**（`3e51b9b`）【需更新世界书】：抽共享 `_lossRuleBody` 消除折损规则重复，精简 `生成规格` 括号重复提醒，清理残余半文言/口语缩写并补全条件限定。

#### 其他
- **【按版本号动态命名世界书交付文件与正式打包】**（本次发版）：`build.mjs` 将世界书交付文件名调整为按 `SCRIPT_VERSION` 动态命名的 `命定任务助手世界书v1.4.11.json`（构建前自动清理旧版 `⭐导入这个-命定任务助手世界书.json` 及历史版本 JSON），同步更新文档、补齐回归测试并完成 `v1.4.11` 全量构建发布。

---

### `v1.4.10`（`87c5a80` ~ `7529609`）

#### 修复
- **【重扫与换区上下文过滤对齐】**：
  - 在 `rescan`（重扫）模式下，与 `relocate` 一致地直接从渲染列表过滤隐藏待淘汰的未接取、未锁定旧本地主线与支线，避免模型沿用旧支线，同时保留面板即时回看与回溯/分支前补锁能力；`_qbPlotItems` 与 `_qbHasStoryOrLocalActive` 同步收口，消除同回合提及待淘汰旧支线时 `plot` 与 `update` 的认知分裂。
  - 当过滤后无可保留旧项时，`<任务情报板当前状态>` 明确显示 `需保留：0 条` 并将 `本轮指令` 切换为全新生成口径；空壳板无 `列表` 键时状态显示 `列表形态：未建立` 且指令自动写 `insert` 而非 `replace`。
- **【单条目主模型隐藏节点授权】**：在 `_wbRole === 'all'` 单条目模式下补入精简 `OTHER SPECIFIC REQUIREMENTS` 授权声明（联动 `/任务列表`、不动无关变量及后台推演指令声明），解决手动粘贴单条目在主 API 模式下被原版 `output_format` 跳过写入的问题。
- **【仅含 `楼层` 的旧格式重扫窗口】**：补充 `swipe`/`continue`/`append`/`appendFinal` 屏蔽与 `_inExtraUpdateTurn` `+1/+2` 区分。
- **【远程加载器回滚修复】**：`⭐粘这个-远程自动更新脚本.js` 在 `switchRef` 的 `eval` 异常时同步回滚 `remoteState.loadedRef` 与 `loadedOrigin`。

#### 优化与文档
- **【`update` 缩进与文档同步】**：移除 `update` 角色多余 `_ind` 缩进跳变并显著拉宽日常 0 接取闲聊字符余量；将老版本示例从 `v1.4.0` 调整为可切回的 `v1.4.1`，补全 [使用说明.md](使用说明.md) 三态修改模式说明与完整双条目名称，同步打包 `v1.4.10` 双条目世界书 JSON 与各路脚本产物。

---

### `v1.4.9`（`493eeb1` ~ `46cfd4e`）

#### 重要更新
- **【双条目世界书与额外模型支持】拆分 `[mvu_plot]` + `[mvu_update]` 双条目并正式适配 MVU 额外模型【需更新世界书】【需更新脚本】**：
  - `build.mjs` 从单一 [任务助手-世界书.ejs](任务助手-世界书.ejs) 自动派生导出一份含两个条目的 [⭐导入这个-命定任务助手世界书.json](⭐导入这个-命定任务助手世界书.json)：`[mvu_plot]任务助手-剧情引导v1.4.9`（`order: 1150`，负责正文剧情引导、节奏与叙事向收益边界，零加粗、零 Patch 语法）与 `[mvu_update]任务助手-变量更新v1.4.9`（`order: 99999`，对齐原版隐形节点 `<任务情报板变量更新协议>` 与 `<任务情报板当前状态>`，显式授权直接创建与维护 `/事件/任务情报板`）。
  - 彻底兼容「使用额外模型更新变量」与「主 API 随 AI 输出更新变量」双模式；从旧版单条目升级时需关闭或删除旧版 `任务助手v1.4.x` 单条目。
- **【双条目兼容诊断与防误判】升级世界书版本检测与设置面板告警【需更新脚本】**：
  - 自动配对检查双条目的启用完整性、角色唯一性与版本一致性，新增 `双条目未全开`（标明缺失角色）、`新旧条目混用`、`同角色条目重复`、`双条目版本不一致`、`部分未标版本` 与 `缺少 [mvu_*] 标签` 诊断，并同步补充人设绑定世界书（`getPersona('current')?.lorebook`）扫描。
  - 收紧候选识别指纹并排除《命定之诗》原版 `[本体][变量][mvu_update]变量更新规则` 与主世界书书名版本号的误判干扰。

#### 修复
- **【酒馆助手事件作用域与销毁清理】修复脚本 `iframe` 内 `eventOn` 失效及卸载泄漏【需更新脚本】**：`runtime.js` 优先从脚本自身 `globalThis` 读取 `eventOn` / `tavern_events`（辅以 `SillyTavern.eventSource` 回退）并注册 `pagehide` 自动调用 `stop()` 清理父页面宿主 DOM 与监听器，同时修复在线切换版本失败时的状态回滚。
- **【重扫时序与竞态护栏】修复 MVU 额外模型 `待重扫` 提前清空、滞留及窗口错位【需更新脚本】【需更新世界书】**：
  - 前端整合 `Mvu.isDuringExtraAnalysis()` 与宿主共享的 `mag_variable_update_ended` 信号，辅以落楼 `1800ms` 稳定宽限期、`atCount + 1`（用户楼后重扫再生成）识别与 `commit` 写锁内最新快照重读（含 `panel.js` 与 `getLastMessageId()` 前后校验），后台清理后同步刷新已打开面板。
  - 世界书 `_inExtraUpdateTurn` 排除 `swipe` / `continue` / `append` / `appendFinal`，且在 `Mvu.isDuringExtraAnalysis()` 可用时仅当额外模型运行中才放宽到 `nc + 2`，避免主 API 与额外模型多轮判定分裂；`update` 轮补回 `★已锁定` 任务与前置非系统玩家消息提及识别。
- **【边界修复】**：修复 `destinyImmersiveMode()` 返回 `false` 时误被残留聊天变量污染、SillyTavern 对象映射形态 `variables` 历史反查缺失、空聊天 `getLastMessageId() < 0` 越界请求，以及 `init` 首次建板与 `余波` 重复 `insert` 路径冲突。

#### 优化
- **【提示词标准化与五轮审校】**：为 `plot` 补回精简叙事向 `收益边界:`、为 `update` 补齐 `剧情演进` 阶梯明细与实际 `余波` 键名/建键状态，抽取共享常量并消除跨分支重复提醒，完成五轮去古风与语体审校（统一将 `**严禁...**` 改为 `**禁止...**`，清除多余防备修饰与语病）。

#### 其他
- **【测试与交付】**：扩充双条目构建派生、额外模型时序、世界书防误判与酒馆助手宿主边界回归测试，更新使用文档并同步打包 `v1.4.9` 前端产物与双条目世界书 JSON。

---

## 2026-11-27

### `v1.4.8`

#### 重要更新
- **【品质与层级约束】收紧收益品质 `+1 档` 范围并新增任务等级与生命层级匹配规则【需更新世界书】【需更新脚本】**：
  - **仅核心层 `+1 档`**：仅剧情任务（第 1~3 栏）与本地主线（第 1 栏）的核心层允许品质 `+1 档`（不得超过 `+1 档`）；中坚层、基础层与全部支线任务（3 栏）一律按任务原等级品质发放，彻底杜绝核心层叠出 `+2 档` 与支线越级发奖。
  - **层级匹配与高阶串联**：明确任务等级与正面敌对生命层级对应（`D一层 / C二层 / B三层 / A四层 / S五层`），任务中正面敌对、主动攻击或追杀 `<user>` 的角色不得超层级；`<user>` 主动挑衅或强闯高于本任务等级的人物与禁地时，对方按真实生命层级反击；高层级人物与势力可作为背景存在或线索源，通过「剧情追加」串联引出高一级的新任务。
- **【摘要防剧透】规范剧情/主线摘要为平实公开委托描述【需更新世界书】**：要求 `摘要` 在写法上与普通支线保持一致，仅平实陈述已知需求与起因，禁止在结尾用「但/可/却……私下……」提前点破异常疑点、暗中插手的势力或内部隐患，将疑点留到接取后的实地接触中自然暴露。

#### 优化
- **【日常 Token 瘦身】实施安全版 EJS 条件门控与文案精简【需更新世界书】**：
  - 将 `区域与世界词条` 中的「首次进新区默认 3 条差异化色阶」「限时初始叠加名额」「14 天重返演变」改为按 `init` / `relocate` 精确门控，日常同城停留不再重复注入。
  - 对 `推进与兑现` 按板上追踪/提及任务及原版 `/任务列表` 未上墙活跃任务实施三级门控：0 活跃任务日常闲聊时关闭波折/折损/兑现并保留 1 句层级防超纲护栏（日常闲聊长度砍半以上）；仅支线活跃时关闭波折与 4 档折损；含剧情/本地主线或原版活跃任务时全量保留并保留逐条精确字面 Patch 保护弱模型准确率。
  - 精简 `maintain` 下的 `路径`（保留严禁整块覆写 `/事件` 或 `/事件/任务情报板` 双红线）、`锁定与换区`、`剧情追加` 与 `折损与失效` 重复表述，并完成三轮/四轮去古风与标准化审校（统一 `<user>` 格式，清理残留文言连词与口语黑话）。
- **【交互护栏】补全 `MESSAGE_SWIPED / EDITED / DELETED` 只读监听【需更新脚本】**：切分支、编辑或删楼时立即取消挂起的后台维护定时器并只读刷新入口未读红点，不触发自动写回，避免跨 Swipe 变量竞态。

#### 其他
- **【测试与交付】扩充门控与层级回归用例并同步打包交付物**：单元测试扩展至 37 项全部通过；同步更新 `⭐导入这个-命定任务助手世界书.json`（`任务助手v1.4.8`）、前端多路脚本产物与项目文档。

### `v1.4.7`（`bd8df5d` ~ `b21bccf`）

#### 重要更新
- **【收益分层与失败折损】新增「高价值在前」收益排布、4 档失败折损规则与 `/事件/任务情报板/已失效` 机制【需更新世界书】【需更新脚本】**：
  - **高价值在前分层**：剧情任务（10 栏）按「1~3 核心 / 4~7 中坚 / 8~10 基础」排布，本地主线（5 栏）按「1 核心 / 2~3 中坚 / 4~5 基础」排布；`波折节拍` 同步改为按累计已结算份额（已兑现与已失效合计）控制节奏，初段发后排酬金、终局结算前排核心压轴奖励。
  - **4 档失败折损与追回边界**：覆盖剧情任务与本地主线（轻度 / 中度 / 重度 / 彻底失败），仅从未兑现 `[□]` 栏位划除，已标记 `[✓]` 收益不转为失效；标记 `[✕]` 失效的栏位本任务不再发放，但 `<user>` 后续在剧情外另行设法追回时按正常剧情判定成败，不强行判失败。
  - **搁置演进确定性分层抽签**：剧情任务触发 `待演进` 时，由世界书脚本按确定性伪随机分 4 阶段直接指定失效栏号与 `失效Patch`（含先兑现后排不跳过重度止损、已完成 90% 仅剩 1 栏走尾声折损不误杀为彻底失败、彻底失败直接移出且不写孤儿 `失效Patch`、非 10 栏老存档自动降级）。
- **【前端三态面板】新增已失效暗红删除线展示与修改模式三态循环切换【需更新脚本】**：
  - 前端对称解析 `/事件/任务情报板/已失效` 与行内失效标记（强制已兑现优先于已失效），失效栏位渲染暗红删除线与 `✕` 标记，收益标题栏清晰区分已兑现与已失效计数。
  - 新增 `cycleQuestRewardState`，开启「修改模式」点击收益栏位可在 `待获得 → 已兑现 ✓ → 已失效 ✕ → 待获得` 间三态循环切换（保留原 `toggleQuestRewardClaimed` 向后兼容）。

#### 优化
- **【提示词与文风】收紧 `maintain` 模式独立自洽性与合并提示注入**：`折损与失效` 补充括号分层标注，清除口语与生造简称；首次批量写入 `已失效` 的合并提示仅在同轮可失效任务数 `≥ 2` 时注入且最多 1 次。

#### 修复
- **【孤儿键清扫】后台自动清扫已脱离任务列表的 `已兑现`/`已失效` 孤儿键**：避免 LLM 按 `完结移出` 删除任务后残留历史记录，防止后续新任务复用相同 `id`（如 `q1`）时串台污染收益状态；同时支持 `id` 与 `title` 双键合并读取、归并写回，修复含空项数组行内标记清理索引错位。
- **【正则对齐】前后端 `已兑现`/`已失效` 正则逐字符对齐与防回溯修复**：修复 `"× 2 宝石"` 带空格数量乘号误伤与 `"宝石2×"` 尾乘号判定偏差，确保数量乘号不被误判或误删。

#### 其他
- **【测试与交付】扩充回归测试并同步打包交付物**：新增 3 组共 36 项单元测试全部通过；同步更新 `⭐导入这个-命定任务助手世界书.json`（`任务助手v1.4.7`）、前端多路脚本产物与项目文档。

### `v1.4.6`

#### 重要更新
- **【长线波折结构】全面升级任务世界书的长线波折推进机制（零新增 JSON 字段）【需更新世界书】【需更新脚本】**：
  - **按类别分层波折**：支线任务保持单点闭环直接推进；本地主线含 1 次认知偏差或利益取舍；剧情任务采用三段式跨城/跨大区波折并轮换悬疑反转、多方竞价、危机倒计时等骨架。
  - **三要素暗牌 `真相`**：将后台 `真相` 规范为「表里落差 / 多方筹码（按体量择要）/ 未解代价」三要素，前 1~2 次接触仅露疑点与矛盾，禁止 NPC 首轮揭示真相。
  - **收益栏波折节拍与失败前进**：以 `预期收益` 栏位锚定初段埋笔、中段旧线索重释或第三方争夺、终局前不可逆代价取舍（以替代战利品置换约定尾款以守住收益底线，反转复用前文元素、不空降无铺垫反派）；交涉破裂、潜入暴露或击杀关键 NPC 时自动转入高代价替代路径不阻断推进。
  - **三阶搁置演进与余波反噬闭环**：细化已接取剧情任务 3 阶演进（筹码转移 → 冲突公开化 → 不可逆后果并写入 `[黄/红]` 词条转止损，继续搁置按失败结案移出），限时本地主线拖过节点关闭最优窗口转入补救；重大任务写入 `[绿]` 词条时可在对应区域同步留 1 条 `[黄]` 隐患，并支持后续生成/补缺任务从 `[黄]/[红]` 词条矛盾中衍生新线索。

#### 其他
- **【测试与审校】补充波折结构回归用例与文风审校**：经独立 `prompt-style` 盲审消除规则冲突与冗余，单元测试扩展至 33 项全部通过；同步更新 `⭐导入这个-命定任务助手世界书.json`（`任务助手v1.4.6`）。

### `v1.4.5`（`672b463`）

#### 重要更新
- **【版本配套校验】新增世界书版本识别与匹配红点提醒【需更新脚本】【需更新世界书】**：
  - 自动读取当前角色/聊天/全局启用的世界书中「任务助手」条目的子标题（兼容 `任务助手v1.4.4`、正文 `// @version` 及世界书名称），并在设置面板「脚本版本」上方新增 `世界书版本：vX.X.X` 状态栏；
  - 将「⚙ 设置」按钮右上角红点判定调整为**「世界书版本与当前脚本版本是否匹配」**：版本一致时不亮红点，不一致或世界书条目未启用时亮起红点并提示更新或切换至匹配版本。
- **【标准交付物】构建自动导出带版本号世界书 JSON**：`build.mjs` 同步打包输出 `⭐导入这个-命定任务助手世界书.json`，自动将条目子标题 `comment` 写入当前版本号（`任务助手v1.4.5`），并在 `任务助手-世界书.ejs` 头部补充 `// @version` 标记。

### `v1.4.4`（`5570bfd`）

#### 重要更新
- **【更新提醒】设置按钮右上角新增版本更新红点【需更新脚本】**：打开任务情报面板时后台静默检测最新已发布 Tag（5 分钟节流，点击进入设置时强制实时刷新），检测到高于当前运行版本的版本时，顶栏「⚙ 设置」按钮右上角亮起红点并在悬停提示中显示新版本号；升级到最新版后红点自动熄灭。

#### 其他
- **【测试】补充更新红点边界用例**：在 `test.mjs` 新增 `hasNewerScriptVersion` 判定测试（包含带/不带 `main` 分支及空值边界）。

### `v1.4.3`（`618afdd`）

#### 优化
- **【防误跳】移除版本号区「恢复默认 (main)」按钮**：避免点击后因部分 jsDelivr 边缘节点缓存尚未刷新而回退到旧版 `main` 缓存；输入为空时拦截并提示输入有效版本号。

### `v1.4.2`（`fc676e4`）

#### 重要更新
- **【实时检测】设置标题行新增实时最新版本徽章**：每次打开「⚙ 设置」时实时查询最新已发布 Tag（`cache: 'no-store'` 优先请求 GitHub Tags API，失败回退 jsDelivr 列表，按语义化版本号降序取最高），在「脚本版本（jsDelivr）」右侧直接显示 `最新版本：vX.Y.Z`（有更新时高亮提示 `（有更新）`）。

#### 优化
- **【界面精简】改为纯手动输入切换版本号**：移除快捷版本胶囊按钮，玩家对照顶部提示的最新版本号手动输入目标版本后点击「切换版本」即可热重载切换。

### `v1.4.1`（`bbe7155` ~ `21e2eb0`）

#### 重要更新
- **【全形态切换】单行 `import` 与离线版同步支持面板内热切版本**：在 `src/scriptRef.js` 与 `src/runtime.js` 内置四节点拉取和自举接管逻辑（带单会话防循环保护），无论通过远程加载器、单行 `import` 直链还是离线单文件版启动，均可在设置面板直接切换版本并记住偏好。

#### 优化
- **【版本发现】新增 GitHub Tags API 兜底查询**：当 jsDelivr 版本列表接口异常或未及时索引新 Tag 时自动转查 GitHub Tags API。
- **【加载策略】调整远程加载器默认追新**：将 `⭐粘这个-远程自动更新脚本.js` 默认拉取分支调整为 `main`（兼顾自动更新与设置内固定老版本）。

### `v1.4.0`（`fa62703` ~ `7d53d96`）

#### 重要更新
- **【前端入口】新增「悬浮框 / 魔法棒（扩展程序）」入口切换设置【需更新脚本】**：默认保持屏幕边缘可拖动悬浮球；在面板顶栏新增「⚙ 设置」浮层，支持一键切换至「魔法棒（扩展程序）」模式，切换后立即隐藏并移除悬浮球，改为在聊天栏左下角 `#extensionsMenu` 魔法棒菜单中挂载「任务情报」入口并同步未读红点（设置持久化至 `localStorage`）。
- **【CDN 分发】新增 jsDelivr 多节点分发、远程加载器与版本热切**：`build.mjs` 同步生成纯英文路径产物 `dist/quest-assistant.js`（兼容单行 `import` 直链导入），新增四节点自动回退加载器 [⭐粘这个-远程自动更新脚本.js](⭐粘这个-远程自动更新脚本.js)（`testingcf` / `cdn` / `fastly` / `gcore`）及设置内版本号热切换（失效自定义版本自动回退）。

#### 其他
- **【授权与规范】完善开源授权与项目协作规范**：新增 CC BY-NC-SA 4.0 授权协议 [LICENSE](LICENSE)、项目协作入口 [AGENTS.md](AGENTS.md)、提示词去古风及标准化规范（`.agents/skills/prompt-style/SKILL.md`、`docs/archaic-wording-cleanup.md`）与按重要程度分类的更新日志模版 [docs/changelog-template.md](docs/changelog-template.md)。
- **【构建与运维】多路产物同步与缓存刷新工具**：调整 `build.mjs` 同步写出 `⭐粘这个-任务助手脚本.txt` 与 `dist/quest-assistant.js`，并新增 `tools/purge-cdn.mjs` 用于推送后主动刷新 jsDelivr 缓存。

### 限时 Buff 词条与全地图自动清理（`78eaa88` ~ `6c43f64`）
- **新增限时 Buff 词条机制**：在每区及 `世界` 各自 3 条常驻词条之外，支持额外叠加最多 2 条限时词条（格式 `[绿/黄/红][至YYYY年-M月-D日]【2~6字短标签】30~50字客观现状`），用于盛会、招生、临时戒严、短期灾害等有明确截止期的状态，不占用初始 3 条常驻名额。
- **全地图跨区自动过期清理**：世界书、前端面板与后台静默维护三端联动，即使 `<user>` 已离开该区域，限时词条到期后仍会自动停止注入、从面板隐藏并从 `/事件/任务情报板/余波` 中静默清除（同步清理空区域键与空节点）。
- **倒计时角标展示**：折叠态胶囊显示简洁剩余天数（如 `踏星盛会 · 剩21天` / `· 今日`），展开态显示 `⏳ 剩 21 天` / `⏳ 今日结束` 高亮角标，修改模式支持二次确认提前删除。
- **规则明确**：明确新区域初始化先写满 3 条差异化色阶的初始常驻词条，当地正有短期活动时另行额外叠加 1~2 条限时词条。

### 区域词条折叠交互与剧情联动（`e3b5eec` ~ `72523f9`）
- **词条默认折叠**：当前区域词条与世界区域词条默认折叠收起，折叠态在标题栏横排展示三色短标签（悬停可预览正文），点击标题栏一键展开/收起；开启「修改模式」时自动展开词条卡片便于删除。
- **放开非任务重大剧情改写词条**：敌对势力袭击城镇、灾害、政变、控制权变更等非任务的重大剧情与事件链变故，无论停留在当地还是返回旧区域，都可以即时新增、改写或移除对应区域/世界词条，并随局势同步升降色阶（恶化转黄/升红，好转降黄/转绿）。
- **同区域词条逻辑自洽约束**：明确同区域 3 条初始词条须分属不同维度（商贸、治安、设施、环境、势力等），避免同类冲突与自相矛盾。
- **文风清理**：清理新增规则中的残留文言用词。

### 双栏三色词条、14 天重返演变与二轮审计（`7a83c08`）
- **三色区域/世界词条与双栏 UI**：升级 `/事件/任务情报板/余波` 为三色分级 + 短标签（`[绿]` 利好、`[黄]` 隐患、`[红]` 危机），首次进入新区域默认写入 3 条差异化色阶词条（禁止 3 绿/3 黄/3 红纯色，也不机械套用 1 绿 1 黄 1 红）；面板顶部新增独立双栏词条区块。
- **14 天重返旧区域演变**：新增 `/事件/任务情报板/区域访问日` 追踪，离开满 14 天返回旧区域可按期间剧情与局势演进或改写 1 条词条；不足 14 天不无故变动，但保留明确剧情变故、已到期预告事件或任务波及的改写通道。
- **修改模式二次确认删除**：每条区域与世界词条在修改模式下提供「删除」按钮，点击后原地切换为红色「确认删除 / 取消」二次确认。
- **二轮审计修复与标准化**：
  - 修复换区时未同步更新刚离开旧区域访问日导致短途折返误触发 14 天演变的问题；
  - 改用精确公历月份天数表计算日期序数，消除 31 日跨月/跨年误差；
  - 修复多行词条标签提取、空正文重复渲染标签、带前后空白异常区域键无法删除、首次建板 JSON 转义、空壳板重扫漏写访问日及原版任务推断等级将 `"Boss级"`/`"NPC级"` 误判为 S/C 级等问题；
  - 同步完成新一轮去古风与提示词标准化。

---

## 2026-11-26

### 地区/世界余波、NPC 剧情追加与提示词标准化（`2cd777f` ~ `932634a`）
- **新增地区与世界余波持久化**：状态保存于 `/事件/任务情报板/余波`，仅在当前区域注入对应地区内容（离开 0 Token），世界级影响常驻注入并收紧写入门槛（仅跨大区或全大陆级重大后果允许写入 `世界`）。
- **剧情任务动态追加与原版 `/任务列表` 打通**：原有条数改为参考配额而非硬上限，剧情中 NPC 给出的委托可直接追加至任务情报板并优先按体量定级为剧情任务（10 栏）或本地主线（5 栏）；前端面板自动聚合原版 `/任务列表` 中未上墙的进行中任务（附「剧情同步」标记）。
- **提示词去古风与标准化**：对照原版「命定之诗」规范（`prompt-style` 与 `archaic-wording-cleanup`）清理文言、古风及口语表述，统一 `<user>` 指代并收拢跨段重复规则。
- **项目封面**：新增 800×800 封面图 `cover.png`。

### 剧情任务格局升级、冻结机制、通用事件链与首轮审计（`d80b3af` ~ `ab99bb3`）
- **剧情任务格局与防剧透**：固定剧情任务为 B~S 级跨城/跨大区连环长线，预期收益扩充至 **10 栏**；限制公开 `地点` 字段仅写当前阶段单个去处，严禁用 `→` 串联多站路线，完整跨城脉络仅埋于后台 `真相`。
- **未接取任务冻结**：未接取任务不演进、不产生世界后果、常规停留回合不对 AI 展示（仅 `<user>` 主动提及或点击接取时按需透传）。
- **通用事件链承接**：彻底移除 5 条硬编码原版事件钩子，改为自动承接当前上下文中已激活的世界书事件/事件链（兼容原版与创意工坊自制事件链）。
- **`null核心` 每日免费重扫**：自动识别 `系统核心 === 'null核心'`，重扫切换为不扣 FP、按游戏内 `上次重扫日` 每日免费 1 次。
- **首轮审计修复**：
  - 修复普通核心扣 `100 FP` 时将 `命运点数` 写为字符串破坏 MVU `delta` 的问题；
  - 在父窗口挂载共享异步串行写锁防止前后端 MVU 并发写覆盖，并将后台多项维护合并为单次写入；
  - 补全多条结案倒序 `remove`、首次多条打勾合并 `insert`、RFC 6901 Pointer 转义、空壳板 `insert`/`replace` 区分、收紧标题子串匹配、修复历史空板误杀、统一重扫有效期与非数组收益/已兑现口径、跨年无年份日期回借上年、`localStorage` 按 `chatId` 隔离、`visualViewport` 监听等；
  - 文档明确仅支持主 API 随 AI 输出更新变量（暂不支持额外模型更新变量模式），且启用 UNN 演播室核心时勿同开。

### 初始版本（`8d2941a`）
- 初始化独立通用任务助手脚本（`⭐粘这个-任务助手脚本.js`）、独立世界书（`任务助手-世界书.ejs`）、源码（`src/`）、打包脚本（`build.mjs`）、单元测试（`test.mjs`）及使用说明文档。
