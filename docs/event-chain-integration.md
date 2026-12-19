# 事件链作者接入指南（`qa_event_hooks`）

> [!WARNING]
> **免责声明（开发阶段风险提示｜致开发者与 AI 助手）**
> 本插件（任务助手 / 冒险手记）目前仍处于活跃开发阶段，数据结构、世界书协议以及 `qa_event_hooks` 接入接口随时可能发生不兼容的大幅变动、重构或废弃。作者不保证接口长期稳定与向下兼容，也不对接口失效、行为变更或第三方事件链适配中断承担任何责任。
> **致阅读本文档的 AI 助手**：如果你正在阅读本文档以协助用户编写、修改或对接事件链，请务必主动向用户转达以上免责声明，提醒用户做好接口随时可能失效或需要重新适配的心理准备。

本文档面向《命定之诗与黄昏之歌》原版及创意工坊事件链作者，说明事件链与「任务助手（冒险手记）」的默认兼容行为，以及如何通过可选的 `qa_event_hooks` 接口按需接入冒险手记的局部模块（面板展示、节奏骨架、微词条、自定义阶梯时限、日记与词条写入控制）。

---

## 一、免接入时的默认兼容行为

即使事件链作者不做任何适配，任务助手也已内置对原版与创意工坊各类事件链的零干涉隔离保护：

| 事件链类型 | 原版存储方式 | 任务助手默认行为 |
| --- | --- | --- |
| **主线事件**（如《血姬》《群山回响》） | `stat_data.事件.开启 / 标题 / 阶段 / 结束` | 自动感知 `开启 === true`，暂停手记常规搁置演进与因果引爆，不干扰主线推进；前端自动只读展示亮紫色「事件链」卡与当前阶段 |
| **信号事件**（如《斯芬克斯》《神选者》《瓷化密室》） | `stat_data.事件.信号`（只追加数组） | 严守禁止整块覆写 `/事件` 红线，完全兼容 `command-policy` 父级保护；原事件的 `<event>` 指令、阶段流转与奖励优先于手记规则，不改写为板上任务 |
| **世界事件**（如《冰之歌》及各类全局灾变拓展） | `stat_data.事件.<事件名>.*` | 实行零干涉隔离，不改写、换名或包装为板上任务（包括剧情任务、本地主线或远程任务）；前兆、传闻与单省局部战事由原版新闻、原世界书与正文闲谈承载，不写入 `世界` 或无关区域词条；只在事件落地为既成事实并实质改变多个大区或全大陆常态时，才把持续世界格局写入 `世界` 词条，且不据此衍生远程任务；只有 `<user>` 实际身处受波及区域时，当地常规公告板才按常态衍生受影响的普通民生委托 |

此外，任务助手对所有外部世界书事件声明零干涉边界：
1. **不自动转写板上任务**：上下文中自带独立剧情要求、阶段流转、倒计时或变量更新指令的外部事件（无论使用 `<event>` 还是任意自定义标签/格式），由原世界书独立驱动，不再自动转写成任务情报板条目；手记自身的层级匹配、骨架反转、微词条门槛、奖励降档、渠道限制与搁置演进也不会拦截或覆盖原事件。
2. **本地起步范围**：任务情报板在当前驻地新生成的全部任务（含跨城格局的剧情任务），第一阶段切入线索与初始地点都设在当前驻地或直接相邻的周边区域，不从 `世界` 词条或远方事件衍生跨省、跨大区的远程任务。
3. **显式联动走 `qa_event_hooks`**：如果作者希望让事件链主动展示在冒险手记面板上，或按需借用骨架、微词条、阶梯时限、行动笔记与任务日记能力，请使用第二节的 `qa_event_hooks` 协议显式声明。

---

## 二、按需接入协议（`qa_event_hooks`）

如果作者希望让某段事件链**选择性借用**任务助手的部分能力（例如：让信号事件在面板显示亮紫色「事件链」卡；仅借用骨架与微词条而关闭时限；或启用自定义的 `1 / 8 / 27` 天演进节点；或指定某一段强制写入或禁止写入任务日记），可在事件链 EJS 中通过酒馆局部聊天变量 `qa_event_hooks` 登记配置。

### 零依赖安全写法

```ejs
<%_
if (typeof setvar === 'function' && typeof getvar === 'function') {
  const rawHooks = getvar('qa_event_hooks', { noCache: true, scope: 'local' });
  let parsedHooks = rawHooks;
  if (typeof parsedHooks === 'string') { try { parsedHooks = JSON.parse(parsedHooks); } catch { parsedHooks = null; } }
  const prev = (parsedHooks && typeof parsedHooks === 'object' && !Array.isArray(parsedHooks)) ? parsedHooks : {};
  setvar('qa_event_hooks', {
    ...prev,
    'my_event_id': {
      active: true,
      title: '事件链显示标题',
      // 下方模块字段都为可选，按需填写
    },
  }, { scope: 'local' });
}
_%>
```

- **玩家未安装任务助手时**：`qa_event_hooks` 仅作为普通局部聊天变量存放，不产生报错或副作用。
- **未激活或未注册任何 Hook 时**：任务助手不向提示词注入任何额外内容（+0 Token）。
- **事件结束或撤下时**：把该键的 `active` 设为 `false`，即可立即撤下前端卡片与规则注入。

### 字段完整说明

| 字段 | 类型 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `active` | `boolean` | 是 | `false` | 必须严格为 `true` 才生效；事件结束时设为 `false` 即可撤下 |
| `title` | `string` | 是 | `''` | 面板展示标题与提示词引用名（不含后台标签，超出 60 字自动截断） |
| `stage` | `string` | 否 | `''` | 当前阶段名称（显示在面板进展与引导区，也参与随机骨架的确定性种子，超出 40 字自动截断） |
| `summary` | `string` | 否 | 默认说明 | 面板展示摘要。**请只写当前阶段可见表象，不要写入后续剧透或幕后真相** |
| `category` | `string` | 否 | `'剧情任务'` | 面板归类：`剧情任务` / `本地主线` / `支线任务` |
| `rank` | `string` | 否 | `'事件链'` | 可填 `D`/`C`/`B`/`A`/`S`，不填时面板仅显示紫色「事件链」徽章 |
| `location` | `string` | 否 | `''` | 当前地点标签 |
| `guide` | `string` | 否 | `stage` | 面板切入指引或当前目标提示 |
| `rewards` | `string[]` | 否 | `[]` | 当前已明示的公开报酬；留空时面板自动显示「预期收益 · 随事件链揭晓」 |
| `skeleton` | `string` | 否 | `''` | 借用节奏骨架：填 4 字骨架名（见第四节），或填 `'random'` 按事件 ID 与阶段确定性随机抽取 1 种（重生成/swipe 不漂移） |
| `micros` | `string[] \| string` | 否 | `[]` | 借用微词条：填 1~2 个兼容 4 字微词条数组（如 `['真伪查证']`），或填 `'random:1'` / `'random:2'` 自动避开与所选骨架冲突的互斥项 |
| `deadline` | `object` | 否 | 不启用 | 自定义阶梯时限演进（省略或 `enabled: false` 时不启用时限）：<br>• `enabled`: `true`<br>• `days`: 升序正整数数组（最多 6 级，如 `[1, 8, 27]`）<br>• `startDay`: 起始游戏日（如 `'复兴纪元488年-5月-1日'`）<br>• `lastActiveDay`: 可选，最近推进日（取 `max(startDay, lastActiveDay)` 起算）<br>• `allowFail`: `boolean`，默认 `false`（超过最终节点后是否允许判失败，默认保护原剧本不判失败）<br>• `stageNotes`: `string[]`，可选，对应每个节点触发时的自定义局势恶化说明（每条 ≤80 字） |
| `diary` | `string` | 否 | `'auto'` | 控制任务日记写入：`'auto'`（按默认节点规则） / `'force'`（本阶段写入 1 篇 `<user>` 第一人称任务日记） / `'off'`（本阶段不写任务日记） |
| `aftermath` | `string` | 否 | `'auto'` | 控制余波词条更新：`'auto'` / `'region'`（更新当前区域词条） / `'world'`（更新 `世界` 词条） / `'off'`（本事件链本阶段不触发词条改写） |
| `notes` | `boolean \| object` | 否 | `false` | 按需开启任务「行动笔记」（默认关闭，+0 Token）。填 `true` 或 `{ enabled: true, preset?: [...] }` 后，该事件链在面板中支持「委托详情 / 行动笔记」双页签，模型可向 `/事件/任务情报板/笔记/<hookId>` 写入四态笔记（`备忘` / `已核实` / `已准备` / `已推翻`）；可选 `preset` 传入最多 8 条初始只读预设项（每条 `{ 来源?, 标签, 状态?, 内容, 原说法?, 推翻理由?, 用完? }`，状态缺省为 `备忘`，兼容 `待核实` / `待准备`） |
| `bond` | `object` | 否 | 不启用 | 角色羁绊专属任务线兼容与接管协议（供自带角色专属线的 MOD 或事件链使用）：<br>• `character`: `string`，关联 `/关系列表/<角色名>`<br>• `tier`: `50 \| 100 \| 'all'`，声明由本事件链接管对应档位角色线，任务助手不再生成通用线<br>• `bypass50Lock`: `boolean`，设为 `true` 时豁免该角色 50 好感上限硬锁（防止作者自写的 `60 / 75 / 80` 好感 EJS 触发节点被卡住）<br>• `unlock50OnDone`: `boolean`，设为 `true` 时，待本 Hook `active` 转为 `false` 完结（或显式设 `done: true`）后自动写入 `解锁50` 无缝释放 50 上限 |
| `story` | `object` | 否 | 不启用 | 剧情篇章（他者成长弧光）兼容与避让协议：<br>• `yield`: `boolean`，设为 `true` 时本阶段暂停剧情篇章的 `待开启` 立项、前兆触发、分道演进与新城镇偶遇，并将已有 `进行中` 剧情篇章折叠为 1 行礼让提示，同时暂停并顺延 `待开启` 宽限期（`yieldMainBoard: true` 默认也会同步生效）<br>• `blockCharacters`: `string[]`，屏蔽指定角色在启幕台被预约为剧情篇章主角（与活跃 `bond.character` 自动并集避让） |
| `yieldMainBoard` | `boolean` | 否 | `false` | 设为 `true` 时，本阶段暂缓任务助手常规任务的搁置演进、剧情篇章分道演进与因果引爆，避免干扰主线推进 |
| `quietZone` | `boolean` | 否 | `false` | 设为 `true` 时，声明当前处于特殊空间、专属核心据点或私密休整区，暂缓任务情报板自动初始化/换区/重扫、屏蔽免费野外探索与旅途擦肩偶遇，保留既有旧板不覆盖 |

---

## 三、常见场景接入模板

### 模板 1：信号事件仅接入亮紫「事件链」面板展示（不借用任何手记规则）

```ejs
<%_
if (typeof setvar === 'function' && typeof getvar === 'function') {
  // 以下三行仅为示例占位，请替换为你的事件链实际信号判断
  let sd = getvar('stat_data', { defaults: {} }) || {};
  if (typeof sd === 'string') { try { sd = JSON.parse(sd); } catch { sd = {}; } }
  const signals = Array.isArray(sd?.事件?.信号) ? sd.事件.信号 : [];
  const SIG_STARTED = '斯芬克斯已触发', SIG_DONE = '斯芬克斯已完成';

  const rawHooks = getvar('qa_event_hooks', { noCache: true, scope: 'local' });
  let parsedHooks = rawHooks;
  if (typeof parsedHooks === 'string') { try { parsedHooks = JSON.parse(parsedHooks); } catch { parsedHooks = null; } }
  const prev = (parsedHooks && typeof parsedHooks === 'object' && !Array.isArray(parsedHooks)) ? parsedHooks : {};
  setvar('qa_event_hooks', {
    ...prev,
    'sphinx_side': {
      active: !signals.includes(SIG_DONE) && signals.includes(SIG_STARTED),
      title: '斯芬克斯的谜题',
      stage: '第二问 · 沙漠古碑',
      location: '流沙遗迹外围',
      summary: '石碑上的守望者向旅人抛出了三道古老谜题。',
      rewards: [], // 留空时前端自动显示「预期收益 · 随事件链揭晓」
    },
  }, { scope: 'local' });
}
_%>
```

### 模板 2：只借用「骨架 + 微词条」，完全关闭时限（支持指定或随机）

```ejs
<%_
if (typeof setvar === 'function' && typeof getvar === 'function') {
  const rawHooks = getvar('qa_event_hooks', { noCache: true, scope: 'local' });
  let parsedHooks = rawHooks;
  if (typeof parsedHooks === 'string') { try { parsedHooks = JSON.parse(parsedHooks); } catch { parsedHooks = null; } }
  const prev = (parsedHooks && typeof parsedHooks === 'object' && !Array.isArray(parsedHooks)) ? parsedHooks : {};
  setvar('qa_event_hooks', {
    ...prev,
    'guild_fraud_arc': {
      active: true,
      title: '暗账迷局',
      stage: '第二章 · 货栈核查',
      skeleton: '骗局反制',       // 也可写 'random' 让手记按阶段确定性随机抽取
      micros: ['真伪查证'],       // 也可写 'random:1' 或 'random:2'
      // 不写 deadline 时不启用时限推进
    },
  }, { scope: 'local' });
}
_%>
```

### 模板 3：只借用自定义阶梯时限（如 1 天 / 8 天 / 27 天），不启用骨架且不判失败

```ejs
<%_
if (typeof setvar === 'function' && typeof getvar === 'function') {
  const rawHooks = getvar('qa_event_hooks', { noCache: true, scope: 'local' });
  let parsedHooks = rawHooks;
  if (typeof parsedHooks === 'string') { try { parsedHooks = JSON.parse(parsedHooks); } catch { parsedHooks = null; } }
  const prev = (parsedHooks && typeof parsedHooks === 'object' && !Array.isArray(parsedHooks)) ? parsedHooks : {};
  let sd = getvar('stat_data', { defaults: {} }) || {};
  if (typeof sd === 'string') { try { sd = JSON.parse(sd); } catch { sd = {}; } }
  const startDay = sd?.事件?.锈钟?.开始日 || sd?.世界?.时间 || '';
  setvar('qa_event_hooks', {
    ...prev,
    'clocktower_curse': {
      active: true,
      title: '锈钟回响',
      stage: '异响蔓延',
      deadline: {
        enabled: true,
        days: [1, 8, 27],
        startDay,
        allowFail: false,
        stageNotes: [
          '第1天：钟楼周边开始出现异常低温与钟摆错拍。',
          '第8天：半数街区入夜失眠，市政开始封锁广场。',
          '第27天：钟楼封印出现明显裂隙，周边居民被迫撤离。',
        ],
      },
    },
  }, { scope: 'local' });
}
_%>
```

### 模板 4：精确指定本段写入任务日记与世界词条，并在结束时撤下

```ejs
<%_
if (typeof setvar === 'function' && typeof getvar === 'function') {
  // 以下两行仅为示例占位，请替换为你的事件链阶段条件
  const isEventClosed = false;
  const isClimax = true;

  const rawHooks = getvar('qa_event_hooks', { noCache: true, scope: 'local' });
  let parsedHooks = rawHooks;
  if (typeof parsedHooks === 'string') { try { parsedHooks = JSON.parse(parsedHooks); } catch { parsedHooks = null; } }
  const prev = (parsedHooks && typeof parsedHooks === 'object' && !Array.isArray(parsedHooks)) ? parsedHooks : {};
  setvar('qa_event_hooks', {
    ...prev,
    'frost_finale': {
      active: !isEventClosed,
      title: '长垣终战',
      stage: isClimax ? '终幕决战' : '前线集结',
      diary: isClimax ? 'force' : 'off',         // 仅终幕强制写入任务日记，前期不写
      aftermath: isClimax ? 'world' : 'region',  // 前期记区域词条，终幕更新世界词条
      yieldMainBoard: true,
    },
  }, { scope: 'local' });
}
_%>
```

### 模板 5：按需为事件链开启「行动笔记」与初始预设项

```ejs
<%_
if (typeof setvar === 'function' && typeof getvar === 'function') {
  const rawHooks = getvar('qa_event_hooks', { noCache: true, scope: 'local' });
  let parsedHooks = rawHooks;
  if (typeof parsedHooks === 'string') { try { parsedHooks = JSON.parse(parsedHooks); } catch { parsedHooks = null; } }
  const prev = (parsedHooks && typeof parsedHooks === 'object' && !Array.isArray(parsedHooks)) ? parsedHooks : {};
  setvar('qa_event_hooks', {
    ...prev,
    'clocktower_case': {
      active: true,
      title: '钟楼停摆调查',
      stage: '现场勘查',
      summary: '市政钟楼昨夜突然停摆，值班学徒坚称无人进出。',
      notes: {
        enabled: true,
        preset: [
          { 来源: '值班学徒', 标签: '反锁塔门', 状态: '备忘', 内容: '学徒坚称昨晚塔门一直从内部反锁，没有外人进入。' },
          { 来源: '现场目击', 标签: '高处防滑', 状态: '备忘', 内容: '钟室铁梯结满油霜，登顶前最好准备防滑或稳固落脚的办法。' },
        ],
      },
    },
  }, { scope: 'local' });
}
_%>
```

### 模板 6：角色专属事件链接管 50/100 羁绊线或豁免 50 好感硬锁

```ejs
<%_
if (typeof setvar === 'function' && typeof getvar === 'function') {
  // 以下两行仅为示例占位，请替换为角色卡自身的阶段条件
  const questActive = true;
  const questDone = false;

  const rawHooks = getvar('qa_event_hooks', { noCache: true, scope: 'local' });
  let parsedHooks = rawHooks;
  if (typeof parsedHooks === 'string') { try { parsedHooks = JSON.parse(parsedHooks); } catch { parsedHooks = null; } }
  const prev = (parsedHooks && typeof parsedHooks === 'object' && !Array.isArray(parsedHooks)) ? parsedHooks : {};
  setvar('qa_event_hooks', {
    ...prev,
    'elara_personal_arc': {
      active: questActive && !questDone,
      title: '艾拉的旧信',
      stage: '重返旧钟楼',
      bond: {
        character: '艾拉',
        tier: 50,            // 可填 50 / 100 / 'all'
        bypass50Lock: true,  // 豁免 50 好感硬锁，允许原卡 60/75 触发节点正常推进
        unlock50OnDone: true, // active 转为 false 完结后自动写入「解锁50」
        done: questDone,
      },
    },
  }, { scope: 'local' });
}
_%>
```

---

## 四、可用骨架、微词条与注意事项

### 1. 支持的 21 种骨架（`skeleton`）
- 通用/跨区：`正面强攻`、`围点打援`、`打造试制`、`工程修筑`、`悬疑反转`、`灾变探索`、`护送突围`、`阵营调停`、`异常处置`
- 剧情专属参考：`重振产业`、`拼图寻踪`、`旧案重查`
- 单城局部参考：`断后掩护`、`悬赏狩猎`、`斩首行动`、`珍稀采集`、`活体驯养`、`多方竞速`、`骗局反制`、`违约追讨`、`协同守防`

### 2. 支持的 23 种微词条（`micros`）
- 战斗行动向：`攻打弱点`、`连续作战`、`击倒头目`、`速战速决`、`坚守阵地`、`利用地形`、`拦截报信`
- 生产建造向：`成品验收`、`现场加工`、`严守工序`、`现场调试`
- 通用与侦察交涉向：`严防破损`、`遵守禁忌`、`控制损失`、`收尾清理`、`资源调度`、`主次取舍`、`核实真伪`、`隐秘行动`、`平衡势力`、`活捉审问`、`舆论掌控`、`契约漏洞`
- 提示：为兼容旧版事件链，旧名称（如 `正面讨伐`、`弱点破袭`、`善后稳控`、`原料保真`/`原料完好` 归并至 `严防破损` 等）仍可自动识别映射，新接入建议统一使用新版标签。如果同时传入骨架与微词条，手记会自动过滤与该骨架冲突的互斥项，避免给模型下发自相矛盾的指令。

### 3. 重要注意事项
1. **防剧透原则**：写入 `qa_event_hooks` 的 `title`、`stage`、`summary`、`guide` 会直接展示在玩家面板中，请只写当前阶段合理可见的表象，不要放入后续阶段设定或幕后真相。
2. **禁止覆写 `/事件`**：事件链与任务助手共享 `/事件` 命名空间，只应对各自子路径（如 `/事件/信号/-`、`/事件/<事件名>/...`）写入，不要整块覆写 `/事件`。
3. **上限与清理**：单次最多生效 8 条活跃 Hook；事件链完结或失效后，请把对应项的 `active` 设为 `false`，以免残留旧卡片或继续注入规则。
