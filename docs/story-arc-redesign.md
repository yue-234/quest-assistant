# 剧情任务重构最终施工基准：他者成长弧光 · 极简三拍架构

> **文档状态**：最终施工基准（经本地多轮设计对齐 + 网页端四轮源码/单测交叉审校 + 全部边界分叉拍板定稿）  
> **评审基线**：`dev` / `b2ac241`  
> **目标版本**：待全部实现、独立提示词审校与回归测试收敛后按次版本（MINOR）统一发版（阶段性开发不升版本号、不打 Tag）  
> **核心定位**：将「剧情任务」彻底从「21 骨架 × 23 微词条 + 6 栏预期收益 + 行动笔记」的委托框架中解耦，独立存放于 `/事件/任务情报板/剧情`，重构为以**「另一位核心人物的成长弧光」**为灵魂、以**极简三拍（`起势 / 变局 / 终局`）**驱动的大型史诗篇章系统。

---

## 一、核心定位与五方边界矩阵

| 类别 | 叙事主体与灵魂 | 核心驱动与存储 | 体量与范围 | 收益、笔记与后果 |
| :--- | :--- | :--- | :--- | :--- |
| **新版剧情任务（剧情篇章）** | **另一位核心人物的成长弧光**；`<user>` 为决定其命运轨迹的关键局中参与者 | **极简三拍滚动导演**（独立节点 `/事件/任务情报板/剧情`，**不写入原版 `/任务列表`**） | 三拍（`起势 / 变局 / 终局`），弹性 10~30+ 回合，跨城弹性交汇（同行 + 分道重逢） | 脱离 6 栏数组与行动笔记；按阶段自然收获（守双档红线）+ 终局格局回报 + 必写区域/世界词条 + 史诗日记续篇（含终局 `附注` 告别句） |
| **本地主线** | `<user>` 承接或介入的区域焦点事件 | **21 骨架 × 23 微词条**（原 3 个 `scope: story` 骨架全量下放，移除 `scope`）+ `/事件/任务情报板/列表` | 单城中篇闭环 | 3 栏预期收益 + 微词条圆满判定 + 行动笔记 + 可选区域词条 |
| **支线任务** | `<user>` 的常规委托与即时机遇 | 单点直推、无反转 + `/事件/任务情报板/列表` | 本区短平快 | 2 栏直接兑现 |
| **角色羁绊线** | 原版/既有同伴与 `<user>` 的**私人情感与关系定位** | 50 破冰 / 100 终章专属线（`/事件/任务情报板/羁绊`） | 轻中 / 三幕私人线 | 100 档挂载行动笔记；情感突破与专属纪念/赠礼 |
| **外部事件链 `<event>`** | 原版主线与创意工坊独立事件 | 原世界书独立驱动（`qa_event_hooks` 按需接入） | 原设定为准 | 最高优先级礼让，零干涉 |

### 四条不可逾越的叙事铁律

1. **参与感底线（严防 NPC 独角戏）**：主角的成长弧光是主轴，但每拍核心两难都须留给 `<user>` 真实介入空间。`<user>` 的态度、协助、冷眼旁观、利益交换、诱导或强硬手段如实写入 `主角.印象`，真实改写主角后续抉择与终局形态（正向成长、妥协、枭雄、分道或悲剧落幕），不强行演成酸葡萄反目，禁止代写 `<user>` 表态。
2. **防高战力一招跳拍**：`<user>` 的武力可以清障，但替不了主角做选择、担代价或服人心。单拍至少经 2~3 次实质互动推进后再跨阶段，不因首轮交锋或单次武力压制同轮跳拍；仅在 `终局` 阶段可彻底收束归档（允许 `<user>` 凭高明策略、关键情报或极端介入提前破局顺势跨拍，防止原地卡死）。
3. **世界书既有角色零魔改（按设定厚度三分法）**：
   - **丰满且具未竟困境的角色**：不强套原创原型，直接从既有身份、目标、心结与所属势力矛盾长出三拍弧光；
   - **设定单薄的日常/轻设同伴**：**严禁篡改过去**（不凭空加隐藏血统、血海深仇或换性格底色），允许借用 7 原型中的外部局势骨架，用当地外部风波正面考验其初心与性格，走出普通人成长弧光；
   - **已定型的 5~6 层传奇大佬**：默认仅作局中势力、导师或试金石，不被自动抽选；仅玩家主动点名时启用，自动切换为“高位者直面时代变局、旧誓言或自身裂痕的旧局清算/理念抉择”，不写青涩升级记；
   - **保护与解耦底线**：不随意将原版核心角色写死或彻底毁坏其定位（除非 `<user>` 主动走极端敌对路线）；不越权向 `/关系列表/<角色>` 写非原版字段；礼让自带 `<event>` 个人剧情的角色；与 50/100 档羁绊同角色错峰互补；分道后优先在其原设势力范围或相邻城镇交汇。
4. **严格防剧透边界**：隐藏字段（`主角.执念`、`主角.印象`、`现状`、`已结算间章`）仅注入后台导演提示词或内部维护，严禁泄露至前端 UI、正文旁白、对话、`<task_info>` 或文末行动选项。

---

## 二、极简数据结构（`/事件/任务情报板/剧情`）

与 `/事件/任务情报板/列表` 彻底隔离，结构向 `/事件/任务情报板/羁绊` 对齐：

```json
{
  "前兆": {
    "id": "arc_9f3a",
    "标题": "锈铁港的断徽骑士",
    "等级": "B",
    "来源": "原创",
    "主角名": "罗兰·维斯特",
    "地点": "灰港城",
    "引子": "港务所贴出悬赏未果的旧案协查，一名断徽骑士独自在码头酒馆打听十年前盐船去向",
    "锁定": false
  },
  "待开启": {
    "角色名": "",
    "题材倾向": "",
    "消息数": 42
  },
  "进行中": {
    "id": "arc_9f3a",
    "标题": "锈铁港的断徽骑士",
    "等级": "B",
    "阶段": "变局",
    "地点": "盐霜镇",
    "更新日": "复兴纪元488年-4月-18日",
    "主角": {
      "姓名": "罗兰·维斯特",
      "来源": "原创",
      "身份": "被剥夺爵位的维斯特家次子",
      "执念": "想洗雪家族污名，却怕掌权后变成父兄那样的冷血领主",
      "印象": "见识过<user>在码头毫不手软的手段，开始动摇自己固守的规矩"
    },
    "现状": "盐商同盟封锁盐霜镇销毁沉船总账，老管家暗中阻挠彻查；罗兰面临公开账簿还是私下交易的两难，且商盟私兵正收紧港口封锁",
    "纪要": [
      "起势·灰港城：<user>介入码头伏击救下罗兰并查出盐船沉没系人为，罗兰南下追查总账"
    ],
    "分道": true,
    "待收束": false
  },
  "已完结": [
    {
      "id": "arc_2c1e",
      "标题": "白塔的失声钟摆",
      "主角名": "伊芙琳",
      "结局": "公开揭露学派账目弊案后自请流放，改任边疆巡查官",
      "结案日": "复兴纪元488年-3月-28日"
    }
  ],
  "已结算间章": {
    "id": "arc_2c1e",
    "至消息数": 68
  }
}
```

### Schema 关键约束与可见性分级

- **确定性防撞短 ID**：在 `worldbook/38-story-state.js` 中用 `_makeRng(\`story_id|${_day}|${_msgCount}|${_region.key}\`)` 预算 4 位十六进制短码 `arc_xxxx` 直接写入提示词，天然避开 [shared/diaryMatch.js](file:///f:/开发存档/任务助手/shared/diaryMatch.js) 的 `GENERIC_QUEST_SLOT_ID_RE`，防止跨篇撞日记。
- **弹性三拍（`起势 / 变局 / 终局`）**：不设 `总幕数 / 当前幕 / 紧迫度` 字段；轻设 1~2 层同伴自然 2~3 回合推一拍，厚设角色与原创长篇自然 4~6 回合推一拍；**`阶段 === '终局' && !分道` 直接等价高潮态**（自动触发本地委托轻静默、旅途见闻静音与导演引信过期保护）。
- **字段长度硬上限（控 Token）**：`执念 / 印象` 各 ≤ 50 字；`现状` ≤ 90 字（容纳局势矛盾 + 关键势力 + 当前两难）；`纪要` 每拍 1 句（40~65 字）；`已完结` 最多保留最近 12 条。
- **防剧透分级**：
  - **前端可见**：`前兆` 全部字段；`进行中` 的 `标题 / 等级 / 阶段 / 地点 / 分道 / 待收束`、`主角.{姓名, 来源, 身份}`、`纪要[]`；`已完结[]`。
  - **后台隐藏**：`主角.执念`、`主角.印象`、`现状`、`已结算间章`。
- **彻底解耦**：不写原版 `/任务列表`（并在 4 处补 `isStoryArcTitle` 防手滑守卫）、不挂行动笔记桶、不维护 6 栏 `预期收益 / 已兑现 / 已失效`。

---

## 三、全生命周期与核心机制

```mermaid
stateDiagram-v2
    [*] --> Idle: 无前兆且无在演史诗
    Idle --> PendingStart: 前端启幕台主动预约/点名角色
    Idle --> Omen: 余震熟人升格，或首访新城镇 35% 自然偶遇
    Omen --> Idle: 未锁定前兆随换区/重扫显式 remove 清除
    Omen --> Active: 玩家明确介入启幕 -> 单轮立项写入进行中
    PendingStart --> Active: 下轮命中设定/孕育原创 -> 单轮立项写入进行中
    PendingStart --> Idle: 玩家取消或超过 +6 消息宽限自动清理
    Active --> Active: 起势 -> 变局 -> 终局 / 同行与分道切换 / 分道满 10 日离别成长
    Active --> Closing: 终局达成结局(含独行落幕)或自然收束
    Closing --> Idle: 结算回报 + 必写余波 + 日记(含终局附注) + 归档已完结 + 幂等开启间章
```

### 3.1 前兆与立项三渠道（已拍板：分叉 1 选 B）

1. **渠道 ①：【假象余震】熟人上位升格**
   - 复用现有 `_dueLead` 引爆链路：当无 `_storyArcActive`、无 `_storyArcPending` 且无老档在演 `_qbHasAcceptedStory` 时，直接把一阶段本地主线里玩家接触过的委托人、证人、学徒或幸存者升格为 `剧情/前兆`；
   - 若当前已有史诗在演或老档在演剧情，则降级落成 `列表` 里的 B~A 级高阶 `本地主线`（3 栏）二段收口。
2. **渠道 ②：前端「启幕台」主动预约（`待开启`）**
   - 点选 `/关系列表` 已有角色（自动避开正在进行羁绊线或被 `qa_event_hooks` 屏蔽的角色）；
   - 自由输入未出场的世界书角色名：前端复用 `bondView.js` + `host.appendInput` 一键填入自然打听引子句助酒馆扫描关键词加载原设；**若下轮上下文仍未命中该角色原设文本，禁止瞎编，本轮仅写传闻并保留 `待开启` 不立项**（宽限拉足 `curCount > pendMsg + 6`，覆盖 3 个完整问答回合，不造中间态）；
   - 一键在当前区域孕育原创主角（可选 ≤ 40 字 `题材倾向`，留空自动套用 7 原型轮换）。
3. **渠道 ③：首次踏足新城镇 35% 自然偶遇（独立 PRNG）**
   - 仅限 `relocate` 首次踏足**未访问过的新城镇**（不含 `init`、不含 `rescan`、不含旧城重访、不含野外轻模式与隔绝环境），双判 `_lastVisitOrd === null && _localAftermathShown.length === 0`，使用独立 `_makeRng(\`story_omen|${_region.key}|${_day}\`)() < 0.35`（绝不共用 `_genRng()`）；
   - 前置判据为 `!_interludeActive && !_storyArcYieldActive && !_storyArcActive && !_storyArcPending && !(_storyArcOmen && _storyArcOmen.locked) && !_qbHasAcceptedStory && !_bondActive`；
   - **未锁定前兆防幽灵清理**：`relocate` / `rescan` 遇到未锁定 `前兆` 时，抽中新偶遇则 `replace /事件/任务情报板/剧情/前兆`，未抽中或 `rescan` 则显式输出 `remove /事件/任务情报板/剧情/前兆`（若 `剧情` 下仅有 `前兆` 一键则直接 `remove /事件/任务情报板/剧情`），想保留则点击锁定（`锁定: true`）。

### 3.2 原创轨 7 种宏观弧光原型（置入 `worldbook/38-story-state.js` 常量，不增 `shared/storyArcs.js`）

`旧序承重`、`微末破局`、`破信追真`、`灾厄负身`、`孤军守土`、`灰途枭雄`、`秘境寻踪`（按日期/区域/消息数确定性随机抽选，不在存档额外落盘 `原型` 键；紧扣传统西幻与日式奇幻冒险风味，与 `<user>` 职业性格形成反差，避开学者研究、工匠测绘与机械朋克/蒸汽齿轮套路；仅用于 `来源: 原创` 启幕与新城镇偶遇，不强套于世界书既有角色）。

### 3.3 极简分道演进、双模式收束与终局彩蛋（已拍板：分叉 3 选 B）

- **按阶段本地映射白话节奏提示（零字段、空闲态 +0 字符）**：在 `plot` 条目与单条目 `all` 模式的 `_emitPlot` 分支中，由 JS 本地按 `阶段`（`起势 / 变局 / 终局`）映射 1 句白话节奏提示（礼让态与 `待收束` 态自动静默），避免模型起势摊牌过早、变局原地打转或终局硬塞二阶段黑手。
- **事件链 / 100 档终章优先级礼让收口**：当原版主线事件进行中、活跃 `qa_event_hooks` 声明 `yieldMainBoard / story.yield` 或 100 档羁绊终章进行中（`_storyArcYieldActive`）时，暂缓 `待开启` 启幕与 `前兆` 触发；已有 `进行中` 剧情篇章在 `plot / update / all` 中折叠为 1 行礼让提示（不注入当拍推进规则与更新 Patch）；前端后台维护同步暂停 `待开启` 的 `+6` 过期清理并顺延其 `消息数`，避免长主线打完后预约立即蒸发。
- **分道演进（仅分道计日，满 10 世界日触发）**：
  - 同行（`分道 !== true`）不计时；仅 `分道 === true`、未处礼让期（原版 `<event>` / 100 档羁绊 / `story.yield`）且距 `更新日` 满 `10` 世界日触发 `_storyArcAwayDue`；
  - `起势 / 变局` 演进只推进主角独自行动后的心境、势力与局势变化（借城镇传闻或重逢显现，荒野/地牢隔绝环境不刷信使），不扣奖不删档；仅 `终局` 长期放任失控时允许主角独自落幕，并正常写余波词条与归档 `已完结`。
- **双模式主动收束**：
  - 默认「自然收束」（写入 `进行中.待收束 = true`，下轮由模型用 1 回合体面写出分道/淡出并归档 `已完结`）；
  - 兜底「立即静默移除」（前端直接清理 `进行中`，不触发间章静默）。
- **收益、留痕与终局日记彩蛋**：
  - 过程与终局收益严格遵循「原版写实（`standard`）/ 丰厚越级（`generous`）」双档红线（`generous` 档终局高完成度核心回报允许单件品质 +1 档、最高神话；`standard` 档原等级封顶）；
  - 终局结案当轮**必写**至少 1 条区域或世界 `余波` 词条，归档至 `已完结`；
  - **终局日记告别彩蛋**：日记沿用 `<user>` 第一人称（`类别: '剧情任务'` + `arc_xxxx` 短 ID，显式按 `_storyArcDiaryMeta` 输出 `续写Patch`，绝不写入 `角色附记` 或挪用主篇 `同伴批注`）；仅在**终局续篇**对象上可选支持 1 个轻字段 `附注`（前端 3 行轻渲染），留下主角给 `<user>` 或给时代的一句告别/独白。

---

## 四、世界书分片拆分与后台维护状态机

### 4.1 世界书依赖拆分（前置纯解析 + 后置跨模块汇总）

遵循 [build.mjs](file:///f:/开发存档/任务助手/build.mjs) 字典序拼装规则，**不修改 `build.mjs`、`worldbookBridge.js` 与 `lint-repo.mjs`**：

1. **`worldbook/38-story-state.js`（位于 `35-calendar-lore.js` 之后、`40-notes-board-state.js` 之前）**：
   - 定义 7 行原创弧光原型常量数组；
   - 解析 `/事件/任务情报板/剧情` 的 `_storyArcOmen`、`_storyArcPending`（`curCount <= pendMsg + 6`）、`_storyArcActive`、`_storyArcCompleted`；
   - 导出 `_isStoryArcTitle(title)`（供 `40-notes-board-state.js:661` 过滤模型手滑写进 `/任务列表` 的条目，防倒灌 `_formalOnlyPlotRule`）；
   - 算出 `_storyArcClimax`（`阶段 === '终局' && !分道`）、`_storyArcDiaryMeta`（`_findDiaryMeta(arc.id, arc.title)`）、确定性短 ID `_storyArcNewId` 与防重推荐原型 `_storyArcPickArchetype`。
2. **`worldbook/50-prompt-rules.js` 顶部（`40-` 与 `45-` 均就绪后，约 12 行）**：
   - 汇总 `_storyArcHookYield` / `_storyArcHookBlockedChars`（读取 `_rawEventHooks` 的 `story.yield`、`yieldMainBoard`、`story.blockCharacters` 与活跃 `bond.character`）；
   - 算出 `_storyArcYieldActive`、`_storyArcAwayDue`（满 10 日）、`_storyArcHasUnlockedOmen`、`_storyArcNeedClearOmen` 与 `_storyArcRelocateOmenDue`（新访城镇 35% 独立 PRNG）。

### 4.2 前端后台维护 `computeStoryArcMaintenance`（双接入 + 一次性幂等水印）

- **双入口接入（缺一不可）**：
  1. `hasPendingMaintenance`（`src/actions/bondAndMaintain.js:465-469`）接入 `computeStoryArcMaintenance` 变更检测；
  2. `maintainQuestBoard` 中紧跟 `sweepClosedQuests`（`L510`）、**严格位于 `storyInterludeOpenedThisTick`（`L514`）、`sweepExpiredDirectorLeads`（`L550`）与 `computeBondMaintenance`（`L567`）之前**执行。
- **五步执行顺序（防无限间章与当轮误爆）**：
  1. 读取 `prevActive`（`prevStat`）、`curActive` 与 `curSettled`（`剧情.已结算间章`）；
  2. **先判正常结案结算**：`prevActive` 存在、`curActive` 不存在，且 `!(curSettled && curSettled.id === prevActive.id)`（且归档于 `已完结` 而非静默移除）时：开启 `间章至消息数 = curCount + interludeMessages`（顺延 `待引爆` 引信并置 `storyInterludeOpenedThisTick = true`）、若 `余震冷却 > 0` 则减 1、写入一次性水印 `剧情.已结算间章 = { id: prevActive.id, 至消息数: nextUntil }`；
  3. **后清过期水印**：仅当 `curSettled` 存在且 `curCount >= curSettled.至消息数`（非本轮刚结算）时删除 `已结算间章`；
  4. **自动校准分道 `更新日`**：同 `id` 切入 `分道` 或 `阶段 / 现状` 变动且 `更新日` 滞后时，自动将 `进行中.更新日` 校准为当前 `worldDay(stat)`；
  5. **清理过期 `待开启`**：超过 `pendMsg + 6` 或已有 `进行中` 时清理 `待开启`；`剧情` 节点彻底为空时删除 `board['剧情']`。

---

## 五、前端 UI 规划（已拍板：分叉 2 选 A）

- **入口形态**：保持现有 4 个顶层主书签页清爽，在**「委托板」顶部**新增常驻折叠/展开式**「剧情篇章」专属横幅 + 卷宗**：
  - 空闲无史诗/无前兆时：收束成一行轻量「开启新篇章」条（点击打开启幕台）；
  - 存在 `前兆` 时：展示前兆横幅/卡片（支持锁定/取消锁定、立即启幕引导提示、启幕台覆盖）；
  - 存在 `待开启` 时：展示预约态与取消预约按钮（手动输入未出场世界书角色时提供一键填入打听引子句）；
  - 存在 `进行中` 时：展开防剧透卷宗（**主角公开档案** + **`起势 / 变局 / 终局` 三拍进度轴** + **每拍 `纪要[]` 回顾** + **「自然收束」与「立即静默移除」双模式按钮**），并提供已完结史诗简史折叠查看。
- **委托板清理与防空筛选**：`qb.counts.story === 0` 时，同步隐藏筛选胶囊与头部副标题的 `剧情 0`，并在 `boardPage.js:72-74` 自动将遗留 `ui.questCategory === '剧情任务'` 回退至 `'全部'`；当 `qb.counts.story > 0` 且该类条目全为外部事件链（`isEventChain`，无老档 6 栏剧情任务）时，筛选胶囊与头部副标题自动显示「`事件链 N`」而非「`剧情 N`」，避免与顶部「剧情篇章」撞名（零数据改动）。
- **委托定制页更新**：移除 `scopeTag` 徽章与演化/博弈标红，明确标注「21 骨架 × 23 微词条」专职服务本地主线。
- **红点打通**：将 `剧情.前兆` 与 `剧情.进行中` 核心指纹拼入 `qb.progressSignature`，保证前兆孵化、跨拍与分道演进正常点亮悬浮球红点。

---

## 六、源码级 20 项施工检查清单（实核坐标与必改单测）

1. **`hasPendingMaintenance` + `maintainQuestBoard` 双接入与幂等水印**：`src/actions/bondAndMaintain.js:446-470,502-567`、`src/actions/draft.js:121-133`、`src/bond.js:1098-1105`。
2. **清理 `_storyRecCombos` 全部 3 处下游引用**：`worldbook/40-notes-board-state.js:1064-1075`、`worldbook/50-prompt-rules.js:27`、`worldbook/70-tpl-update.ejs:122`。
3. **分片前置 `38-story-state.js` + 独立 PRNG + 新城双判**：`build.mjs:604-612`、`worldbook/35-calendar-lore.js`、`worldbook/40-notes-board-state.js:661,735,883,1064`、`worldbook/50-prompt-rules.js`。
4. **禁写 `/任务列表` + 4 处 `isStoryArcTitle` 防手滑守卫**：`worldbook/40-notes-board-state.js:661`、`src/state/board.js:343-398`、`src/actions/closing.js:469-508`、`src/actions/quests.js:186-225`。
5. **双条目 + 单条目 `all` 授权齐平与 `maintain` 尾句对齐**：`worldbook/70-tpl-update.ejs:5-7,25,240`（补 `|| _storyArcAwayDue`、史诗更新子句与 `&& !_storyArcAwayDue` 跳过守卫）。
6. **`待开启` 宽限 `+6`（3 轮）**：`worldbook/10-utils-region.js:23`、`worldbook/38-story-state.js`、`src/storyArc.js`。
7. **空闲轮门禁（`< 2550 / < 2350`）与旧 6 栏配额全清**：`tests/cases/01-worldbook-core.mjs:749-755`、`worldbook/40-notes-board-state.js:586,715`（`_preservedKeyList` 补 `'剧情'`）、`worldbook/70-tpl-update.ejs:49,62-66,128-146,240`（并补 `!_qbHasAcceptedStory` 避让老档剧情）。
8. **导演状态闭环与【假象余震】双分支**：`src/actions/director.js:542-559`、`worldbook/40-notes-board-state.js:735`、`worldbook/70-tpl-update.ejs:242-246`。
9. **下放 3 骨架 + 松绑 `questPrefs.js` + 清理 UI 标红**：`shared/skeletons.js`、`shared/skeletonPrompts.js`、`src/questPrefs.js:194-243`、`src/ui/customizeView.js:563,591,596,601`、`src/ui/notesView.js:344`。
10. **`_showInterludeNotice` 排除新史诗防规则互搏**：`worldbook/40-notes-board-state.js:716` 补 `&& !_storyArcActive && !_storyArcPending`。
11. **未锁定 `前兆` 在 `relocate / rescan` 显式清理与不自堵**：`worldbook/50-prompt-rules.js`、`worldbook/70-tpl-update.ejs:240`。
12. **日记触发、显式续写 Patch、终局 `附注` 与 `角色附记` 隔离**：`worldbook/50-prompt-rules.js:406-420`、`worldbook/70-tpl-update.ejs:87,316-318`、`src/state/diaryReceipts.js:230-265`、`src/ui/loreDiaryViews.js:737-770`。
13. **余波完整规则与见闻高潮静音补接**：`worldbook/50-prompt-rules.js:395-401,450-462`（补 `|| _storyArcActive` 与 `&& !_storyArcClimaxQuiet`）。
14. **悬浮球红点与未读打通**：`src/state/board.js:680-683`、`src/runtime/entrySync.js:76-94`、`src/ui/tabDispatch.js:103-147`。
15. **双档「奖励尺度」开关文案与老档 6 栏盲盒兼容**：`src/rewardDisplay.js:121-136`、`src/ui/rewardsAndReceipts.js:183`、`src/ui/settingsPage.js:158,524`、`worldbook/50-prompt-rules.js:176-200`。
16. **高潮轻静默与正文 `<u>` 线索高亮**：`worldbook/50-prompt-rules.js:445-447,770-776`、`worldbook/60-tpl-plot.ejs`、`worldbook/70-tpl-update.ejs`。
17. **与 50/100 档羁绊线同角色互斥与间章接力**：`src/actions/bondAndMaintain.js:285-330`、`worldbook/45-bond-state.js:150-175`。
18. **委托板 `剧情 0` 隐藏与筛选态自动回退**：`src/ui/boardPage.js:72-74,136-141,190-200`、`src/ui/boardDossier.js:116-120`。
19. **`qa_event_hooks` 扩展与空板壳边界验证**：`docs/event-chain-integration.md`（可选 `story: { yield?: boolean, blockCharacters?: string[] }`）。
20. **既有单测同步与新增回归用例**：`tests/cases/08-build-updater-contract.mjs:162-179`（`expectedParts` 补 `'38-story-state.js'`）、`tests/cases/06-prefs-customize.mjs:349-357`、`tests/cases/01-worldbook-core.mjs`、`tests/cases/03-quest-lifecycle.mjs` 及新版剧情全生命周期回归用例。

---

## 七、三步稳态施工顺序

1. **Step 1 · 真源瘦身、`38-story-state.js` 地基与校验松绑**：改 `shared/config.js`、`shared/skeletons.js`、`shared/skeletonPrompts.js`、新增 `worldbook/38-story-state.js`、改 `worldbook/40-notes-board-state.js`、`worldbook/50-prompt-rules.js` 顶部汇总、`src/questPrefs.js` 与 `customizeView.js / notesView.js`。
2. **Step 2 · 双条目 / `all` 提示词接入、前端状态机与后台维护闭环**：改 `worldbook/60-tpl-plot.ejs`、`worldbook/70-tpl-update.ejs`、`worldbook/45-bond-state.js`、新增 `src/storyArc.js`、接入 `bondAndMaintain.js / board.js / closing.js / quests.js / director.js / settingsPage.js / diaryReceipts.js / loreDiaryViews.js`。
3. **Step 3 · 前端「剧情篇章」横幅与启幕台 UI、文档、单测与三步隔离验收**：改 `boardPage.js / boardDossier.js / docs/event-chain-integration.md` 与 `tests/cases/*`，严格执行「功能落地 → 独立提示词语体/古风/Token 审校 → `node build.mjs` + `npm run lint` + `node --test test.mjs` 全绿验收 + 代码复审门禁」。
