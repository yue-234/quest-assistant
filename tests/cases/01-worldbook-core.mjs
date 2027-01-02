import {
  test,
  assert,
  fs,
  path,
  __dirname,
  readPanelCss,
  readPanelSources,
  ejs,
  ejsSource,
  renderEjs,
  assertCleanOutput,
  WORLDBOOK_VERSION,
  questBoardState,
  stripQuestBackendTags,
  normalizeQuestStance,
  readState,
  stripTaskTitle,
  classifyQuestChannel,
  setQuestStance,
  setQuestGenPrefs,
  requestQuestRescan,
  sweepClosedQuests,
  hasPendingMaintenance,
  maintainQuestBoard,
  cleanRewardDisplayText,
  classifyRewardSlot,
  buildWorldbookJson,
  renderQuestRewardsBox,
  renderPrefsResetModal,
  renderQuestCustomizeView,
  MICRO_ROLES,
  QUEST_PREF_VERSION,
  QUEST_PREF_STORAGE_KEY,
  QUEST_PREF_LEGACY_SEED_PREFIX,
  QUEST_PREF_MIGRATION_V2_KEY,
  QUEST_PREF_RESET_NOTICE_KEY,
  QUEST_PREF_RESET_NOTICE_DISMISSED,
  SKELETON_CATALOG,
  MICRO_CATALOG,
  PREF_PRESETS,
  QUEST_CUSTOM_PRESETS_STORAGE_KEY,
  QUEST_PREF_EXPORT_FORMAT,
  countEnabledMicroRoles,
  defaultQuestGenPrefs,
  dismissQuestPrefsResetNotice,
  hasCurrentGenPrefsVersion,
  hasQuestPrefsResetNotice,
  isLegacyBoardGenPrefsValue,
  isQuestPrefsResetNoticeDismissed,
  markQuestPrefsResetNotice,
  migrateLegacyQuestPrefsStorage,
  isDefaultQuestGenPrefs,
  serializeQuestGenPrefs,
  validateQuestGenPrefs,
  parseImportedQuestPrefs,
  readStoredQuestPrefs,
} from '../helpers/env.mjs';
import { LIFE_TIER_QUALITY_MAP, parseLifeTier } from '../../shared/statusRules.js';
import { OPPORTUNITY_SKELETON_BAN, OPPORTUNITY_MICRO_BAN, QUEST_TOWN_OPP_SEEDS } from '../../shared/skeletonPrompts.js';
import { qualityCapForLifeTier, readRelationsList } from '../../src/bond.js';
import { renderReceiptsStrip } from '../../src/ui/rewardsAndReceipts.js';

test('EJS init 模式：首次初始化任务情报板 + 外部事件隔离与本地起步提示词', () => {
  const stat = {
    主角: { 等级: 5 },
    世界: { 地点: '艾尔登大陆-巨龙山脉-铁炉堡-铁砧酒馆', 时间: '复兴纪元488年-3月-10日-12:00' },
    事件: {},
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'init');
  assert.match(out, /首次初始化任务情报板/);
  assert.match(out, /"op": "insert", "path": "\/事件\/任务情报板"/);
  assert.match(out, /外部事件隔离:/);
  assert.match(out, /含原版与创意工坊事件/);
  assert.match(out, /禁止改写、换名或包装为板上任务（包括剧情任务、本地主线或远程任务）/);
  assert.match(out, /不从 `世界` 词条或远方事件衍生远程任务/);
  assert.match(out, /未在上下文中激活的外部事件不得凭空捏造/);
  assert.doesNotMatch(out, /本区事件钩子|艾波丽斯|莉莉娅丝|素瓷密室|斯芬克斯|至多承接 1 条/);
  assert.match(out, /生成规格（薄引子架构；品质与禁项沿用<任务与委托规则>；按当地世界书任务层级与危险度上限生成，未标上限时常规最高 A 级；在上限内贴合 <user> 第 2 层级实力选档，优先 C 级；下列条数为参考配额，剧情追加不受上限限制）:/);
  assert.match(out, /字段（极简薄引子，禁止预写 `真相`、`预期收益`、`阶段`、`现状`、`进展`）:/);
  assert.match(out, /本地主线（2~3 条，D~S 级，起始本区）:[\s\S]*供 <user> 介入后在原条目内原地生长为中长篇故事（常规 `列表` 不新建 `剧情任务`）/);
  assert.match(out, /常规 `列表` 不新建 `剧情任务`/);
  assert.match(out, /设在当前驻地或直接相邻的周边区域，禁止用 `→` 串联多站路线或生成远在其他大区的任务/);
});

test('EJS maintain 模式：常规停留 + 已接取透传打勾Patch与结案移出', () => {
  const stat = {
    主角: { 等级: 8 },
    世界: { 地点: '雾晶港-北码头', 时间: '复兴纪元488年-3月-12日-09:00' },
    任务列表: {
      '雾港走私案（个人）': { 状态: '进行中', 进展: '[3月-12日] 已追踪到仓库' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-3月-11日',
        列表: [
          {
            id: 'q1',
            类别: '剧情任务',
            等级: 'B',
            标题: '雾港走私案',
            方式: '调查',
            摘要: '港口货船夜间异动',
            真相: '商盟幕后转移禁运魔导核',
            预期收益: ['史诗级武器 ×1', '稀有级材料 ×3'],
            更新日: '复兴纪元488年-3月-11日',
          },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '灯塔熄灭', 方式: '探索', 预期收益: ['金币 ×500'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '失踪渔船', 方式: '委托', 预期收益: ['药剂 ×2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '码头鼠患', 方式: '悬赏', 预期收益: ['金币 ×200'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '修补渔网', 方式: '委托', 预期收益: ['金币 ×100'] },
        ],
      },
    },
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'maintain');
  assert.match(out, /同区域常规停留/);
  assert.match(out, /已接取:雾港走私案（个人）/);
  assert.match(out, /"path": "\/事件\/任务情报板\/已兑现"/);
  assert.match(out, /"op": "remove", "path": "\/事件\/任务情报板\/列表\/0"/);
  assert.doesNotMatch(out, /生成规格/);
});

test('EJS relocate 模式：跨城迁移保留剧情任务与已锁定项', () => {
  const stat = {
    主角: { 等级: 6 },
    世界: { 地点: '瓦伦蒂亚-城门广场', 时间: '复兴纪元488年-3月-15日-14:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-3月-10日',
        意向: ['q2'],
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'A', 标题: '群山远征', 方式: '委托', 预期收益: ['传说武器 ×1'], 更新日: '复兴纪元488年-3月-10日' },
          { id: 'q2', 类别: '本地主线', 等级: 'B', 标题: '熔炉异变', 方式: '危机', 预期收益: ['史诗护甲 ×1'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '酒馆杂务', 方式: '委托', 预期收益: ['金币 ×80'] },
        ],
      },
    },
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'relocate');
  assert.match(out, /已跨区域迁入「瓦伦蒂亚」/);
  assert.match(out, /群山远征/);
  assert.match(out, /熔炉异变/);
  assert.doesNotMatch(out, /酒馆杂务/);
  assert.match(out, /外部事件隔离:/);
  assert.doesNotMatch(out, /本区事件钩子|艾波丽斯|莉莉娅丝|素瓷密室|斯芬克斯/);

  const outWithAftermath = renderEjs({
    ...stat,
    事件: {
      任务情报板: {
        ...stat.事件.任务情报板,
        余波: { 铁炉堡: ['[绿]【矿炉平稳】旧矿道检修完成，铁矿供应正常。'] },
      },
    },
  });
  assert.match(
    outWithAftermath,
    /对已有区域键用 `replace`、新区域键用 `insert` 更新 `\/事件\/任务情报板\/余波\/<区域名或世界>`（值为字符串数组，禁止整块覆写 `\/事件\/任务情报板\/余波`）/,
    '跨区迁入且已有旧区余波时应显式禁止整块覆写 /余波',
  );
});

test('EJS refill 模式：未接取不足 3 条时触发补足空缺，满 3 条保持常规停留', () => {
  const stat = {
    主角: { 等级: 5 },
    世界: { 地点: '铁炉堡-商业街', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-3月-10日',
        忽略: ['讨伐哥布林'],
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '修补矿车', 方式: '委托', 预期收益: ['金币 ×100'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '护送矿石', 方式: '委托', 预期收益: ['金币 ×150'] },
        ],
      },
    },
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'refill');
  assert.match(out, /补足空缺/);
  assert.match(out, /已忽略（不重复生成同类任务）: 讨伐哥布林/);

  // 满 3 条未接取时不触发 refill，保持 maintain 常规停留
  const threeOpenStat = JSON.parse(JSON.stringify(stat));
  threeOpenStat.事件.任务情报板.列表.push(
    { id: 'q3', 类别: '本地主线', 等级: 'C', 标题: '矿井排水', 方式: '委托', 预期收益: ['金币 ×200'] },
  );
  const outThree = renderEjs(threeOpenStat);
  assertCleanOutput(outThree, 'refill-three-open');
  assert.match(outThree, /同区域常规停留/);
  assert.doesNotMatch(outThree, /补足空缺/);
});

test('EJS rescan 模式：100 FP 地区情报重扫（仅保留已接取/锁定，未接取未锁定旧剧情与旧任务一并隐藏刷新）', () => {
  const stat = {
    主角: { 等级: 5 },
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-3月-11日-10:00' },
    任务列表: {
      '进行中主线': { 状态: '进行中', 进展: '[3月-10日] 已调查一半' },
    },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-3月-10日',
        意向: ['q3'],
        待重扫: { 楼层: '4', 消息数: '5' },
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'A', 标题: '群山远征', 方式: '委托', 预期收益: ['传说武器 ×1'], 更新日: '复兴纪元488年-3月-10日' },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '旧委托', 方式: '委托', 预期收益: ['金币 ×50'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '已锁定支线', 方式: '委托', 预期收益: ['金币 ×80'] },
          { id: 'q4', 类别: '本地主线', 等级: 'C', 标题: '进行中主线', 方式: '调查', 预期收益: ['稀有装备 ×1'] },
        ],
      },
    },
  };
  const out = renderEjs(stat, { chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assertCleanOutput(out, 'rescan');
  assert.match(out, /已支付 100 FP 启动地区情报重扫/);
  const rescanBoardSection = (out.split('板上任务')[1] || '').split('已忽略')[0] || '';
  assert.doesNotMatch(rescanBoardSection, /群山远征/, '未接取且未锁定的旧剧情任务在主动重扫时应从保留列表隐藏刷新');
  assert.doesNotMatch(rescanBoardSection, /旧委托/, '未接取且未锁定的旧委托应从保留列表移除');
  assert.match(out, /本轮避重（刚替换的旧任务，不换名重出同类题材）:[^\n]*群山远征[^\n]*旧委托/);
  assert.match(out, /按当前区域重新生成 2~3 条本地主线薄引子 \+ 2~3 条支线任务/);
  // 当保留的本地主线已达 2 条时，重扫与跨城自动收敛为新建 1~2 条本地主线防面板爆仓
  const twoLocalRescanStat = {
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-3月-11日-10:00' },
    任务列表: {
      '进行中主线一': { 状态: '进行中' },
    },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-3月-10日',
        待重扫: { 楼层: '5', 消息数: '5', 花费FP: 100 },
        意向: ['l2'],
        列表: [
          { id: 'l1', 类别: '本地主线', 等级: 'B', 标题: '进行中主线一', 地点: '铁炉堡', 预期收益: ['100银币', '矿石', '补给'] },
          { id: 'l2', 类别: '本地主线', 等级: 'B', 标题: '已锁定主线二', 地点: '铁炉堡', 预期收益: ['100银币', '矿石', '补给'] },
          { id: 's1', 类别: '支线任务', 等级: 'C', 标题: '旧委托', 地点: '铁炉堡', 预期收益: ['20银币', '药水'] },
        ],
      },
    },
  };
  const twoLocalOut = renderEjs(twoLocalRescanStat, { chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assert.match(twoLocalOut, /本地主线（1~2 条，D~S 级，起始本区）:/);
  assert.match(twoLocalOut, /按当前区域重新生成 1~2 条本地主线薄引子 \+ 2~3 条支线任务/);
  assert.match(out, /已锁定支线/);
  assert.match(out, /进行中主线/);
  assert.match(out, /下方列出的保留项原样保留原 `id`\/等级\/内容\/更新日与已有 `阶段`\/`定调`\/`阻力`\/`人物`\/`现状`\/`纪要`（老档带 `真相`\/`预期收益` 的同样原样保留，写回 `预期收益` 时去掉 `\[n□\]`\/`\[n✓\]`\/`\[n✕\]` 前缀），不重编、不丢字段/);
  assert.match(out, /未列出的旧未接取未锁定任务不保留，整个列表用 `replace` 写入 `列表`/);
  assert.match(out, /未接取任务冻结（不写 `进展`\/`阶段`\/`现状`）/);
  assert.match(out, /本地主线附 `更新日`（填 `复兴纪元488年-3月-11日`）/);
  const noDayInitOut = renderEjs({ 世界: { 地点: '铁炉堡-东区' }, 事件: {} });
  assert.match(noDayInitOut, /本地主线附 `更新日`（填当前世界日期）/);
  assert.doesNotMatch(out, /进展（接取后演进填写）/);
  assert.match(out, /OTHER SPECIFIC REQUIREMENTS/);

  // 无任何需保留旧任务 + 同回合提及待淘汰旧支线：plot/update 同步不展示，状态栏注明 需保留：0 条，指令直接全新生成
  const allDroppedRescanStat = {
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-3月-10日',
        待重扫: { 楼层: '4', 消息数: '5' },
        列表: [
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '校准风向仪', 方式: '委托', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  };
  const chatMentionUserTurn = [
    ...new Array(5).fill({ is_user: false, mes: '' }),
    { is_user: true, is_system: false, mes: '我想顺手看看校准风向仪的任务。' },
  ];
  const allDropAll = renderEjs(allDroppedRescanStat, { chat: chatMentionUserTurn, lastUserMessageId: 5 });
  const allDropPlot = renderEjs(allDroppedRescanStat, {
    chat: chatMentionUserTurn,
    lastUserMessageId: 5,
    source: ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'plot';").replace('// @role all', '// @role plot'),
  });
  const allDropUpdate = renderEjs(allDroppedRescanStat, {
    chat: chatMentionUserTurn,
    lastUserMessageId: 5,
    source: ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update'),
  });
  assert.doesNotMatch(allDropPlot, /校准风向仪/);
  assert.doesNotMatch(allDropUpdate.split('本轮指令')[1] || '', /校准风向仪/);
  assert.doesNotMatch(allDropAll.split('本轮指令')[1] || '', /校准风向仪/);
  assert.match(allDropUpdate, /本轮避重（刚替换的旧任务，不换名重出同类题材）: 校准风向仪/);
  assert.match(allDropUpdate, /在板任务：1 条（需保留：0 条）/);
  assert.match(allDropUpdate, /当前没有需保留的旧任务，按当前区域全新生成/);
});

test('EJS 未接取冻结：未接取任务不演进且常规仅长显零剧透在板可接目录，用户主动提及后按需透传真相与收益', () => {
  const stat = {
    主角: { 等级: 5 },
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-16日-10:00' },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        更新日: '复兴纪元488年-3月-10日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 摘要: '远方商路异动', 真相: '教团跨城筹备仪式', 预期收益: ['史诗护符 ×1'], 更新日: '复兴纪元488年-3月-10日' },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '商队失联', 方式: '调查', 预期收益: ['金币 ×300'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '草药采集', 方式: '委托', 预期收益: ['药剂 ×2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '信件投递', 方式: '委托', 预期收益: ['金币 ×80'] },
        ],
      },
    },
  };
  const frozenOut = renderEjs(stat);
  assertCleanOutput(frozenOut, 'frozen');
  assert.match(frozenOut, /同区域常规停留/);
  assert.doesNotMatch(frozenOut, /待演进/);
  // 常规长显仅输出无剧透的公开摘要目录，绝不泄露幕后真相与未兑现具体收益，且豁免高阶同伴与高阶队伍
  assert.match(frozenOut, /在板可接（仅面向 <user> 的常规本地委托，沿用原标题与内容，不改名、合并或重编/);
  assert.match(frozenOut, /实力明显高于板上等级的同伴或高阶队伍可按自身层级另接外部高阶委托或组织调令，不写入本板，也不强行安排他们接取板上低阶委托；突发遭遇或同伴私事也可另起任务/);
  assert.match(frozenOut, /白石暗潮：远方商路异动/);
  assert.match(frozenOut, /商队失联/);
  assert.doesNotMatch(frozenOut, /教团跨城筹备仪式|史诗护符|金币 ×300/);
  assert.doesNotMatch(frozenOut, /板上任务(?:（[^）]+）)?:/);

  const mentionedOut = renderEjs(stat, {
    chat: [{ mes: '根据手头的地区情报，我顺着线索动身前往「白石暗潮」。' }],
    lastUserMessageId: 0,
  });
  assertCleanOutput(mentionedOut, 'mentioned');
  assert.match(mentionedOut, /板上任务（后台 `定调`\/`阻力`\/`实情` 仅作幕后参考，不提前泄露；未兑现 `\[□\]` 与已错失 `\[✕\]`\/`本步失效` 非货币 `预期收益` 仅兑现当轮揭晓，`摘要` 已写明除外，不提前写入正文、`<task_info>` 或选项）:/);
  assert.match(mentionedOut, /白石暗潮/);
  assert.match(mentionedOut, /教团跨城筹备仪式/);
  assert.match(mentionedOut, /史诗护符/);
  assert.doesNotMatch(mentionedOut, /金币 ×300/);
});

test('EJS advance 模式：已接取剧情任务搁置满 5 日自动演进', () => {
  const stat = {
    主角: { 等级: 5 },
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-16日-10:00' },
    任务列表: {
      '白石暗潮': { 状态: '进行中', 进展: '[488年-3月-10日] 取得初步线索' },
    },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        更新日: '复兴纪元488年-3月-10日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 预期收益: ['史诗护符 ×1'], 更新日: '复兴纪元488年-3月-10日' },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '商队失联', 方式: '调查', 预期收益: ['金币 ×300'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '草药采集', 方式: '委托', 预期收益: ['药剂 ×2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '信件投递', 方式: '委托', 预期收益: ['金币 ×80'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '修缮栅栏', 方式: '委托', 预期收益: ['金币 ×60'] },
        ],
      },
    },
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'advance');
  assert.match(out, /剧情任务搁置演进/);
  assert.match(out, /待演进:已搁置 6 天/);
  assert.match(out, /静默同步至 `\/任务列表`（不双写任务情报板），需要时在正文中通过当地传闻或情报渠道自然带出一句/);
  assert.doesNotMatch(out, /\[q2｜本地主线｜C级/);
  assert.doesNotMatch(out, /金币 ×300/);
});

// ---------------------------------------------------------------------------
// 2. actions 与 state 全流程测试
// ---------------------------------------------------------------------------

test('空壳任务情报板（仅含 待重扫）时区分 insert/replace，不对不存在键输出 replace', () => {
  const shellStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-3月-11日-09:00' },
    事件: {
      任务情报板: {
        待重扫: { 楼层: '4', 消息数: '5' },
      },
    },
  };
  const out = renderEjs(shellStat, { chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assertCleanOutput(out, 'shell-rescan');
  assert.match(out, /仅含控制字段（禁止对其执行 `insert` 或 `replace`，无需再建空对象），分别用 `insert` 写入 `\/事件\/任务情报板` 下的 `区域键`/);
  assert.doesNotMatch(out, /分别用 `replace` 更新 `\/事件\/任务情报板`/);

  const partialStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-3月-11日-09:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        待重扫: { 楼层: '4', 消息数: '5' },
      },
    },
  };
  const outPartial = renderEjs(partialStat, { chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assertCleanOutput(outPartial, 'partial-shell');
  assert.match(outPartial, /对已存在键（`区域键`）用 `replace`、对缺失键（`区域`、`更新日`、`列表`）用 `insert`/);
});

test('剧情追加规则与参考配额非硬上限断言', () => {
  const stat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-10日-12:00' },
    事件: {},
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'story-on-wall');
  assert.match(out, /剧情追加/);
  assert.match(out, /不受参考配额限制/);
  assert.match(out, /对象型列表用 `insert \/事件\/任务情报板\/列表\/<新短键>`（数组型用 `\/-`）/);
  assert.match(out, /只写薄引子字段 `id`\/`类别`（本地主线 D~S 级 \/ 支线任务 D~B 级）\/`等级`\/`标题`/);
  assert.match(out, /省略 `真相` 与 `预期收益`），本地主线附 `更新日`/);
  assert.match(out, /下列条数为参考配额，剧情追加不受上限限制/);
});

test('EJS 长线波折结构（init）：分级波折、三要素暗牌真相与余波衍生任务', () => {
  const stat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日-12:00' },
    事件: {},
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'twist-init');
  assert.match(out, /字段（极简薄引子，禁止预写 `真相`、`预期收益`、`阶段`、`现状`、`进展`）:/);
  assert.doesNotMatch(out, /本轮剧情推荐：|本轮本地主线推荐：|骨架与词条:|稀缺伏笔槽/);
  assert.doesNotMatch(out, /悬疑反转、灾变探索、护送破局等骨架/);
  assert.match(out, /条件字段（`时限`）: 仅当存在明确外部截止节点（挂接当前区域限时活动、急件或突发紧急事件）时填写绝对日期.*同批带 `时限` 的总数控制在 0~2 条/);
  assert.match(out, /风土与差异: 每条 `本地主线` 扎根当前城邦或野外独有的地貌、物产、节令、行规、种族生态或本区 `余波` 词条.*后续走向留待 <user> 介入后随出场人物与选择自然展开/);
  assert.match(out, /本地主线（2~3 条，D~S 级，起始本区）:[\s\S]*供 <user> 介入后在原条目内原地生长为中长篇故事/);
  assert.match(out, /支线任务（2~3 条，D~B 级，限本区｜默认不设时限）:[\s\S]*达成单次目标后直接完结移出，不衍生后续/);
  assert.match(out, /维护与排查视角优先取 `\[黄\]\/\[红\]` 词条矛盾；地下、反派或掠夺视角可以把 `\[绿\]` 词条作为掠夺或渗透目标/);
  assert.doesNotMatch(out, /本区与世界现有/);
  assert.match(out, /完结写 `\[绿\]` 且 `真相` 留有受损势力或权力真空时可同步写 1 条 `\[黄\]` 隐患词条/);
});

test('EJS 长线波折结构（maintain）：波折节拍、失败前进、禁空降反派且不引入选择题', () => {
  const stat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: {
      '暗潮港湾': { 状态: '进行中', 进展: '[488年-6月-12日] 刚接触码头工团。' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '488年-6月-12日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'A', 标题: '暗潮港湾', 方式: '调查', 摘要: '港口账册失窃', 真相: '三方争夺潮闸钥匙', 更新日: '488年-6月-12日', 预期收益: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
          { id: 'q2', 类别: '本地主线', 等级: 'B', 标题: '仓库暗影', 方式: '探索', 摘要: '旧仓库异响', 真相: '走私与商会共谋', 预期收益: ['1', '2', '3', '4', '5'] },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '找回商船日志', 方式: '委托', 摘要: '船长丢了日志', 预期收益: ['1', '2', '3'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '清理水鬼', 方式: '悬赏', 摘要: '南码头出现水鬼', 预期收益: ['1', '2', '3'] },
          { id: 'q5', 类别: '支线任务', 等级: 'C', 标题: '运送灯油', 方式: '委托', 摘要: '灯塔缺油', 预期收益: ['1', '2', '3'] },
        ],
      },
    },
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'twist-maintain');
  assert.doesNotMatch(out, /生成规格/);
  assert.match(out, /防早泄与步幅: 单轮至多推进 1 个场面节点，不代写 <user> 跨地转场、观察推理与决策/);
  assert.match(out, /各角色仅按知情范围与公开局势反应，未查实前不借 NPC 自曝、旁白或行动选项点破后台设定/);
  assert.match(out, /有感阻力不卡关: 即使高战力或强队友同行，本条「阻力」也要先正面面对 1 次/);
  assert.match(out, /自由生长: 任务是旅途的一部分，推进中自然融入当地风土、人物私心与同伴互动/);
  assert.match(out, /本地主线顺 <user> 行动与选择自然演进（不锁定回合数，不强行转向幕后阴谋：`起势`接洽启程与探查→`变局`由计划受阻、第三方介入或实质转折触发，单纯抵达不算→`终局`核心决断收尾）/);
  assert.match(out, /演化与完结: 按 <user> 介入顺序围绕各方诉求与现场实情实时演化；交涉破裂、潜入暴露或击杀关键人物时不阻断推进、不靠巧合化解/);
  assert.doesNotMatch(out, /选择题|决策卡|quest_choice/);
});

test('EJS 长线波折结构（advance）与全模式去古风/语体回归', () => {
  const initOut = renderEjs({ 世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' }, 事件: {} });
  const advOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-20日' },
    任务列表: {
      '暗潮港湾': { 状态: '进行中', 进展: '[488年-6月-10日] 刚拿到第一份证词。' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '488年-6月-10日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'A', 标题: '暗潮港湾', 方式: '调查', 摘要: '港口账册失窃', 真相: '三方争夺潮闸钥匙', 更新日: '488年-6月-10日', 预期收益: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
          { id: 'q2', 类别: '本地主线', 等级: 'B', 标题: '仓库暗影', 方式: '探索', 摘要: '旧仓库异响', 真相: '走私与商会共谋', 预期收益: ['1', '2', '3', '4', '5'] },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '找回商船日志', 方式: '委托', 摘要: '船长丢了日志', 预期收益: ['1', '2', '3'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '清理水鬼', 方式: '悬赏', 摘要: '南码头出现水鬼', 预期收益: ['1', '2', '3'] },
          { id: 'q5', 类别: '支线任务', 等级: 'C', 标题: '运送灯油', 方式: '委托', 摘要: '灯塔缺油', 预期收益: ['1', '2', '3'] },
        ],
      },
    },
  });
  assertCleanOutput(advOut, 'twist-advance');
  assert.match(advOut, /第 1 步筹码转移或原路失效；第 2 步冲突公开化、中间站恶化；第 3 步造成不可逆后果/);
  assert.match(advOut, /继续搁置按失败结案并移出 `\/任务列表` 与任务情报板，未过时限不判失败/);
  assert.match(advOut, /静默同步至 `\/任务列表`（不双写任务情报板），需要时在正文中通过当地传闻或情报渠道自然带出一句/);

  for (const sample of [initOut, advOut]) {
    assert.doesNotMatch(sample, /玩家|白嫖|刷好感|一口气|找乐子|不主动下场|井口传闻/);
    assert.doesNotMatch(sample, /皆|亦|乃|均可|血气|斗气|以太|灵气|渡劫|飞升|统一置|视格局|待重返|既往委托|不添 `进展`|剩余无可兑现|若对某条|若为 1 条|其 `真相`/);
    assert.doesNotMatch(sample, /选择题|决策卡|quest_choice/);
  }
});

test('EJS 收益高→低分层、4 档失败折损、追回边界与 [n✓]/[n✕]/[n□] 渲染', () => {
  // 1) init 输出：薄引子自然结算品质封顶红线（不再预写 3 栏/2 栏账单）与未限定等级区域常规最高 A 级
  const initStat = {
    世界: { 地点: '雾晶港-主城', 时间: '复兴纪元488年-6月-10日-12:00' },
    事件: {},
  };
  const initOut = renderEjs(initStat);
  assertCleanOutput(initOut, 'reward-tier-init');
  assert.match(initOut, /生成规格（薄引子架构；品质与禁项沿用<任务与委托规则>；按当地世界书任务层级与危险度上限生成，未标上限时常规最高 A 级；在上限内贴合 <user> 实力选档；未登记或公会、行会评级低于实力时，高阶与 S 级事务通过势力直接委托、私下托付、异象或主动探索引出；下列条数为参考配额/);
  assert.match(initOut, /支线任务（2~3 条，D~B 级，限本区｜默认不设时限）:/);
  assert.match(initOut, /本批新建本地主线与支线一律省略 `预期收益` 字段，不预设 3 栏\/2 栏账单，也不写 `兑现Patch` 或 `失效Patch`/);
  assert.match(initOut, /品质按任务等级封顶（D普通\/C优良\/B稀有\/A史诗\/S传说；D 级禁用武器、防具、饰品与图纸，C 级禁用武器、防具与装备图纸，D~B 级禁用技能书；单条本地主线成品装备至多 1 件，支线禁用武器、防具与饰品）/);
  assert.match(initOut, /单处地点全程只结算 1 批核心收获，反复搜查未预设的暗格或密室时不凭空追加高价值物品/);
  assert.match(initOut, /禁止生成「唯一」品质及声望、经验、积分等虚构数值/);
  assert.match(initOut, /D普通\/C优良\/B稀有\/A史诗\/S传说/);
  assert.match(initOut, /语体: 标题、引导、摘要与词条使用自然现代白话与西幻语境，避免半文言公文腔（如须\/若\/则\/将至\/三百步\/五日内）、中式古代称谓（如老汉\/脚夫\/掌柜\/衙门）、职场黑话（如排期\/窗口期\/统筹交付）及「一层\/二层\/C级」等系统等级或生命层级术语/);
  assert.match(initOut, /平实陈述起因、当地风土\/行规切口、委托方或主动机会的明面诉求与定额货币\/大致报酬方向；不预写幕后阴谋或未查实的作案定性，不在结尾用「但\/可\/却……私下……」点破疑点/);
  assert.match(initOut, /层级匹配: 任务等级与正面敌对生命层级对应（D一层\/C二层\/B三层\/A四层\/S五层及以上）/);
  assert.match(initOut, /仅 S 级任务可出现六层神话与七层成神对手/);
  assert.match(initOut, /任务中更高层级的敌对角色与幕后势力只作为背景存在、幕后授意者或线索来源，留作后续高阶任务引子，不限制高阶同伴的真实实力与独立事务/);
  const initPlotOut = renderEjs(initStat, { source: buildWorldbookJson(ejsSource, WORLDBOOK_VERSION).entries['0'].content });
  assert.match(initPlotOut, /层级匹配:[\s\S]*任务中更高层级的敌对角色与幕后势力只作为背景存在、幕后授意者或线索来源，留作后续高阶任务引子，不限制高阶同伴的真实实力与独立事务/);
  assert.doesNotMatch(initOut, /禁塞|精选小件|上探|可开 S|不靠主观|不使用主观|未限区域|止于|大区声望|当地声望人情/);

  // 2) maintain 输出：4 档折损与失效、已兑现不倒扣、追回边界、失效Patch 范围（剧情+主线有，支线无）与三态标记渲染
  const maintainStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: {
      '潮汐密钥': { 状态: '进行中', 进展: '[488年-6月-12日] 刚拿到码头密信。' },
      '旧仓库谜案': { 状态: '进行中', 进展: '[488年-6月-12日] 发现密室暗门。' },
      '清点海盐': { 状态: '进行中', 进展: '[488年-6月-12日] 清点第一批货箱。' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '488年-6月-12日',
        意向: ['q4', 'q5'],
        已兑现: { q1: [1, 2] },
        已失效: { q1: [2, 5] },
        列表: [
          {
            id: 'q1',
            类别: '剧情任务',
            等级: 'A',
            标题: '潮汐密钥',
            方式: '调查',
            摘要: '潮闸钥匙失窃',
            真相: '三方势力竞逐控制权',
            更新日: '488年-6月-12日',
            预期收益: [
              '传说潮汐权杖 ×1',
              '古龙鳞片 ×2',
              '[已失效] 暗影典籍 ×1',
              '[✕] 秘银锭 ×3',
              '星辉药水×3',
              '金币 ×500',
              '药水×3',
              '精炼盐晶 ×4',
              '港务通行证 ×1',
              '商会声望 +15',
            ],
          },
          {
            id: 'q2',
            类别: '本地主线',
            等级: 'B',
            标题: '旧仓库谜案',
            方式: '探索',
            摘要: '旧仓库深夜响动',
            真相: '走私商与港口官员勾结',
            预期收益: ['史诗短刀 ×1', '秘银甲片 ×2', '稀有图纸 ×1', '金币 ×240', '补给包 ×2'],
          },
          {
            id: 'q3',
            类别: '支线任务',
            等级: 'D',
            标题: '清点海盐',
            方式: '委托',
            摘要: '帮商行核对海盐仓单',
            预期收益: ['金币 ×80', '药水×2', '码头好感 +5'],
          },
          {
            id: 'q4',
            类别: '本地主线',
            等级: 'B',
            标题: '灯塔熄火',
            方式: '危机',
            摘要: '外港主灯塔突然熄灭',
            真相: '海雾教团破坏镜片',
            预期收益: ['史诗棱镜 ×1', '魔导透镜 ×2', '秘银灯油 ×3', '金币 ×200', '港务嘉奖 ×1'],
          },
          {
            id: 'q5',
            类别: '支线任务',
            等级: 'D',
            标题: '修补渔网',
            方式: '委托',
            摘要: '帮老渔夫修补破网',
            预期收益: ['金币 ×50', '海鱼干 ×4', '渔村声望 +3'],
          },
          { id: 'q6', 类别: '支线任务', 等级: 'D', 标题: '搬运缆绳', 方式: '委托', 摘要: '搬运码头缆绳', 预期收益: ['金币 ×40', '麻绳 ×3', '体力药水×1'] },
          { id: 'q7', 类别: '支线任务', 等级: 'D', 标题: '送达信件', 方式: '委托', 摘要: '给灯塔守望者送信', 预期收益: ['金币 ×45', '草药×2', '声望 +2'] },
        ],
      },
    },
  };
  // 用户消息主动提及已锁定的本地主线「灯塔熄火」与已锁定支线「修补渔网」，使两者一并在 maintain 中展示
  const maintainOut = renderEjs(maintainStat, {
    chat: [{ is_user: true, mes: '我想先顺路打听一下灯塔熄火和修补渔网的事。' }],
  });
  assertCleanOutput(maintainOut, 'reward-loss-maintain');

  // 4 档折损规则与边界口径
  assert.match(maintainOut, /折损与失效: 剧情任务与本地主线（剧情 1 核心 \/ 2~3 中坚 \/ 4~6 基础，本地主线 1 \/ 2 \/ 3）/);
  assert.match(maintainOut, /已标记 `\[✓\]` 不转为失效/);
  assert.match(maintainOut, /轻度折损划除剧情 2 栏（中坚 1 \+ 基础 1）或本地主线 1 栏（中坚优先）/);
  assert.match(maintainOut, /层级与串联: 任务中正面敌对、阻拦、主动攻击或追杀 <user> 的角色，生命层级不得超过任务对应层级（D一层\/C二层\/B三层\/A四层\/S五层及以上；仅 S 级任务可出现六层神话与七层成神对手，且不提高奖励上限）/);
  assert.doesNotMatch(maintainOut, /未限区域|止于|不使用主观|不靠主观/);
  assert.match(maintainOut, /如果 <user> 主动挑衅、袭击或强闯高于本任务等级的人物与核心禁地，对方按真实生命层级反击/);
  assert.match(maintainOut, /任务中高于对应等级的敌对角色与幕后势力只作为远景存在或线索来源（不主动出面攻击），不限制高阶同伴的真实实力与独立事务；<user> 主动追查后续时，可自然延伸至邻镇或相邻区域并按「剧情追加」引出后续，休整或无意深入时直接收束，不强行无限拔高/);
  assert.match(maintainOut, /中度折损划除剧情 2 栏或本地主线 1~2 栏（核心层尽量保留至少 1 栏）/);
  assert.match(maintainOut, /重度折损（濒临失败转入止损）划至剧情仅留 1~2 栏、本地主线仅留 1 栏，优先剥离核心与大部分中坚，仅留基础栏位或次要补给/);
  assert.match(maintainOut, /彻底失败将剩余 `\[□\]` 全部视为失效，零新收益结案、直接移出 `\/任务列表` 与任务情报板并写入 `\[黄\/红\]` 词条，无需更新进展或写 `失效Patch`/);
  assert.match(maintainOut, /标记 `\[✕\]` 的栏位本任务不再发放，剩余有效 `\[□\]` 照常兑现/);
  assert.match(maintainOut, /如果 <user> 后续在剧情外另行设法追回对应物件，按正常剧情判定成败，不得因曾标记 `\[✕\]` 而强行判定失败/);
  assert.match(maintainOut, /无需写 `兑现Patch` 或 `失效Patch`/);
  assert.match(maintainOut, /发生折损失效时按 `失效Patch` 写入/);

  const lines = maintainOut.split('\n');
  const q1Line = lines.find((l) => l.includes('[q1｜剧情任务'));
  const q2Line = lines.find((l) => l.includes('[q2｜本地主线'));
  const q3Line = lines.find((l) => l.includes('[q3｜支线任务'));
  const q4Line = lines.find((l) => l.includes('[q4｜本地主线'));
  const q5Line = lines.find((l) => l.includes('[q5｜支线任务'));
  assert.ok(q1Line && q2Line && q3Line && q4Line && q5Line, '5 条相关任务均应展示');

  // [n✓] / [n✕] / [n□] 渲染，同栏位同时在已兑现与已失效时强制 [2✓]，行内 [已失效]/[✕] 剥离，且不误伤 ×500 / ×3
  assert.match(q1Line, /\[1✓\]传说潮汐权杖 ×1/);
  assert.match(q1Line, /\[2✓\]古龙鳞片 ×2/);
  assert.doesNotMatch(q1Line, /\[2✕\]/);
  assert.match(q1Line, /\[3✕\]暗影典籍 ×1/);
  assert.match(q1Line, /\[4✕\]秘银锭 ×3/);
  assert.match(q1Line, /\[5✕\]星辉药水×3/);
  assert.match(q1Line, /\[6□\]金币 ×500/);
  assert.match(q1Line, /\[7□\]药水×3/);
  assert.doesNotMatch(q1Line, /\[已失效\]|\[✕\]/);

  // 失效Patch：已接取剧情(replace)、已接取本地主线(insert)、★已锁定本地主线(insert)均带，支线（已接取与已锁定）均不带
  assert.match(q1Line, /｜失效Patch：\{ "op": "replace", "path": "\/事件\/任务情报板\/已失效\/q1", "value": \[累计失效栏号\] \}/);
  assert.match(q2Line, /｜失效Patch：\{ "op": "insert", "path": "\/事件\/任务情报板\/已失效\/q2", "value": \[累计失效栏号\] \}/);
  assert.match(q4Line, /｜★已锁定\].*｜失效Patch：\{ "op": "insert", "path": "\/事件\/任务情报板\/已失效\/q4", "value": \[累计失效栏号\] \}/);
  assert.doesNotMatch(q3Line, /失效Patch/);
  assert.doesNotMatch(q5Line, /失效Patch/);

  // 3) _qbLostMergeNote 在 maintain 模式下：无 已失效 且 >= 2 条可失效非支线任务时恰好出现 1 次
  const maintainNoLost = JSON.parse(JSON.stringify(maintainStat));
  delete maintainNoLost.事件.任务情报板.已失效;
  const maintainNoLostOut = renderEjs(maintainNoLost);
  const mergeNoteRe = /同轮首次记录多条任务时，合并写入同一个 `insert \/事件\/任务情报板\/已失效` 对象，不要重复 `insert` 同一路径/g;
  assert.equal((maintainNoLostOut.match(mergeNoteRe) || []).length, 1, 'maintain 有 2 条可失效非支线任务且无 已失效 时应恰好提示 1 次合并写入');

  // 4) 正则防回溯与前后端对齐：× 2 宝石 / [已作废] / × 宝石 / 宝石 × / [✓] 在 EJS 与前端一致
  const alignStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: { '对齐校验任务': { 状态: '进行中', 进展: '[488年-6月-12日] 测试中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '488年-6月-12日',
        已兑现: { qAlign: [8], '对齐校验任务': [9] },
        已失效: { qAlign: [10] },
        列表: [
          {
            id: 'qAlign',
            类别: '剧情任务',
            等级: 'A',
            标题: '对齐校验任务',
            方式: '调查',
            摘要: '校验两端解析一致性',
            真相: '内部测试',
            更新日: '488年-6月-12日',
            预期收益: [
              '× 2 宝石',
              '[已作废] 龙晶',
              '× 宝石',
              '宝石 ×',
              '[✓] 圣杯',
              '金币 ×500',
              '药水×3',
              '双键兑现甲',
              '双键兑现乙',
              '双键失效丙',
            ],
          },
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '支线一', 方式: '委托', 预期收益: ['金币 ×10'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '支线二', 方式: '委托', 预期收益: ['金币 ×20'] },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '支线三', 方式: '委托', 预期收益: ['金币 ×30'] },
          { id: 's4', 类别: '支线任务', 等级: 'D', 标题: '支线四', 方式: '委托', 预期收益: ['金币 ×40'] },
        ],
      },
    },
  };
  const alignEjsOut = renderEjs(alignStat);
  assertCleanOutput(alignEjsOut, 'reward-align-ejs');
  const alignLine = alignEjsOut.split('\n').find((l) => l.includes('[qAlign｜剧情任务'));
  assert.ok(alignLine);
  assert.match(alignLine, /\[1□\]× 2 宝石/);
  assert.match(alignLine, /\[2✕\]龙晶/);
  assert.match(alignLine, /\[3✕\]宝石/);
  assert.match(alignLine, /\[4✕\]宝石/);
  assert.match(alignLine, /\[5✓\]圣杯/);
  assert.match(alignLine, /\[6□\]金币 ×500/);
  assert.match(alignLine, /\[7□\]药水×3/);
  assert.match(alignLine, /\[8✓\]双键兑现甲/);
  assert.match(alignLine, /\[9✓\]双键兑现乙/);
  assert.match(alignLine, /\[10✕\]双键失效丙/);

  const alignFrontItem = questBoardState(alignStat).items.find((x) => x.id === 'qAlign');
  assert.deepEqual(
    alignFrontItem.rewardItems.map((r) => `[${r.slot}${r.claimed ? '✓' : (r.lost ? '✕' : '□')}]${r.text}`),
    [
      '[1□]× 2 宝石',
      '[2✕]龙晶',
      '[3✕]宝石',
      '[4✕]宝石',
      '[5✓]圣杯',
      '[6□]金币 ×500',
      '[7□]药水×3',
      '[8✓]双键兑现甲',
      '[9✓]双键兑现乙',
      '[10✕]双键失效丙',
    ],
  );
});

test('EJS 安全版日常条件门控：0 接取/仅支线/原版活跃任务护栏与 Token 瘦身验证', () => {
  const boardItems = [
    { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '银月长线', 方式: '危机', 摘要: '港口传闻', 真相: '暗中转运', 更新日: '488年-6月-24日', 预期收益: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
    { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '防波堤蟹潮', 方式: '委托', 摘要: '清理巨钳蟹', 真相: '泄漏晶簇', 预期收益: ['1', '2', '3', '4', '5'] },
    { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '校准风向仪', 方式: '委托', 摘要: '灯塔校准', 预期收益: ['1', '2', '3'] },
    { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '收集旧图谱', 方式: '探索', 摘要: '补全图谱', 预期收益: ['1', '2', '3'] },
    { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '清点货箱', 方式: '委托', 摘要: '核对货单', 预期收益: ['1', '2', '3'] },
    { id: 'q6', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 方式: '委托', 摘要: '修补绳索', 预期收益: ['1', '2', '3'] },
  ];
  const baseStat = (formalTasks = {}) => ({
    世界: { 地点: '雾晶港-巨浪港区', 时间: '复兴纪元488年-6月-24日' },
    任务列表: formalTasks,
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '488年-6月-24日',
        区域访问日: { 雾晶港: '488年-6月-24日' },
        列表: boardItems,
        余波: {
          雾晶港: [
            '[绿]【法环护持】城墙魔导法环稳定运行。',
            '[黄]【海雾残渣】外港残留偏高。',
            '[黄]【黑市暗涌】旧货交易增多。',
          ],
        },
      },
    },
  });

  // 1) 0 接取、无提及闲聊：进一步瘦身，关闭层级护栏/波折/折损/默认3条/14天重返/锁定与换区，切入轻守门词条档，保留防覆写与完结红线
  const outIdle = renderEjs(baseStat({}));
  assertCleanOutput(outIdle, 'gating-idle');
  const outIdleLen = outIdle.replace(/\r/g, '').length;
  assert.ok(outIdleLen < 2550, `0 接取日常渲染（见闻开放态）应控制在 2550 字符以内，实际为 ${outIdleLen}`);
  const mutedIdleStat = baseStat({});
  mutedIdleStat.事件.任务情报板.见闻 = { 雾晶港: [{ 日期: '复兴纪元488年-6月-24日', 分类: '风貌', 标题: '潮雾钟楼', 正文: '今早雾气很重。' }] };
  const outIdleMuted = renderEjs(mutedIdleStat);
  const outIdleMutedLen = outIdleMuted.replace(/\r/g, '').length;
  assert.ok(outIdleMutedLen < 2350, `0 接取日常渲染（见闻静音态）应瘦身至 2350 字符以内，实际为 ${outIdleMutedLen}`);
  assert.doesNotMatch(outIdle, /层级护栏:/, '0 接取闲聊轮不应冗余输出层级护栏');
  assert.match(outIdle, /禁止整块覆写 `\/事件` 或 `\/事件\/任务情报板`/);
  assert.match(outIdle, /剧情追加:/);
  assert.match(outIdle, /未接取支线单回合接取并完结时从 `\/事件\/任务情报板\/列表` 移除/);
  assert.doesNotMatch(outIdle, /波折节拍:|折损与失效:|默认写入 3 条常驻词条|离开满 14 天|锁定与换区:|风物取材:/);

  // 2) 仅 1 条支线已接取：关闭波折/演化/4档折损，但保留支线节奏、层级与串联及收益兑现
  const outSideOnly = renderEjs(baseStat({ 校准风向仪: { 状态: '进行中' } }));
  assertCleanOutput(outSideOnly, 'gating-side-only');
  assert.match(outSideOnly, /支线任务限本区单点闭环直接推进，不设反转/);
  assert.match(outSideOnly, /层级与串联:/);
  assert.match(outSideOnly, /收益兑现:/);
  assert.doesNotMatch(outSideOnly, /波折节拍:|演化与完结:|折损与失效:/);

  // 3) 板上 0 接取但原版 /任务列表 有未上墙进行中任务：走轻量「外部任务推进」，不再强套情报板波折/折损/收益兑现
  const outFormalOnly = renderEjs(baseStat({ 学院突发委托: { 状态: '进行中', 进展: '正在调查' } }));
  assertCleanOutput(outFormalOnly, 'gating-formal-only');
  assert.match(outFormalOnly, /外部任务推进:/);
  assert.match(outFormalOnly, /单轮只推进 1 个场面或行动节点/);
  assert.doesNotMatch(outFormalOnly, /波折节拍:|折损与失效:|收益兑现:/);
});

test('EJS 待演进确定性分层抽签：4 阶段全覆盖、Patch 分支与非 10 栏老存档降级', () => {
  const storyRewards10 = [
    '传说圣剑 ×1',
    '神话核心 ×1',
    '古龙心核 ×1',
    '史诗护甲 ×1',
    '秘银配方 ×1',
    '稀有魔晶 ×4',
    '星辉锻石 ×3',
    '金币 ×600',
    '治疗药水×5',
    '公会声望 +20',
  ];
  const makeAdvanceStat = ({ claimedMap, lostMap, extraStory, rewards = storyRewards10 } = {}) => ({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-20日-12:00' },
    任务列表: {
      '暗潮港湾': { 状态: '进行中', 进展: '[488年-6月-10日] 拿到初步证词。' },
      ...(extraStory ? { [extraStory.标题]: { 状态: '进行中', 进展: '[488年-6月-10日] 刚介入调查。' } } : {}),
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '488年-6月-10日',
        ...(claimedMap ? { 已兑现: claimedMap } : {}),
        ...(lostMap ? { 已失效: lostMap } : {}),
        列表: [
          {
            id: 'q1',
            类别: '剧情任务',
            等级: 'A',
            标题: '暗潮港湾',
            方式: '调查',
            摘要: '港口账册失窃',
            真相: '三方争夺潮闸钥匙',
            更新日: '488年-6月-10日',
            预期收益: rewards,
          },
          ...(extraStory ? [extraStory] : []),
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '搬运货箱', 方式: '委托', 摘要: '搬货', 预期收益: ['金币 ×50'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '巡查码头', 方式: '委托', 摘要: '巡查', 预期收益: ['金币 ×60'] },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '清理藤壶', 方式: '委托', 摘要: '清理', 预期收益: ['金币 ×70'] },
          { id: 's4', 类别: '支线任务', 等级: 'D', 标题: '运送灯油', 方式: '委托', 摘要: '运油', 预期收益: ['金币 ×80'] },
        ],
      },
    },
  });

  const parseAdvLine = (out, id) => {
    const line = out.split('\n').find((l) => l.includes(`[${id}｜剧情任务`));
    assert.ok(line, `应存在任务 ${id} 的输出行`);
    const patchMatch = line.match(/｜失效Patch：(\{[^｜]+\})/);
    const patch = patchMatch ? JSON.parse(patchMatch[1]) : null;
    const lossMatch = line.match(/｜本步失效（(轻度演进|中度演进|重度止损|尾声折损)）：([^｜]+)/);
    if (lossMatch) {
      const slots = [...lossMatch[2].matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
      return { line, failClose: false, stageLabel: lossMatch[1], newlyLost: slots, patch };
    }
    const failMatch = line.match(/｜本步演进：彻底失败（([^）]+)）/);
    if (failMatch) {
      const slots = [...failMatch[1].matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
      return { line, failClose: true, stageLabel: '彻底失败', newlyLost: slots, failDetail: failMatch[1], patch };
    }
    assert.fail(`未能解析 ${id} 的演进失效片段: ${line}`);
  };

  const mergeNoteRe = /同轮首次记录多条任务时，合并写入同一个 `insert \/事件\/任务情报板\/已失效` 对象，不要重复 `insert` 同一路径/g;

  // 阶段 1（lostCount=0）：抽 2 栏 = 中坚 1（4~7）+ 基础 1（8~10），不动核心（1~3）；确定性一致；单条可失效任务时 _qbLostMergeNote 为 0 次
  const statS1 = makeAdvanceStat();
  const outS1A = renderEjs(statS1);
  const outS1B = renderEjs(statS1);
  const outS1C = renderEjs(statS1);
  assertCleanOutput(outS1A, 'adv-stage1');
  assert.equal(outS1A, outS1B, '同状态多次渲染必须完全一致（确定性 RNG）');
  assert.equal(outS1B, outS1C, '同状态多次渲染必须完全一致（确定性 RNG）');
  assert.equal((outS1A.match(mergeNoteRe) || []).length, 0, '单条可失效任务时不应注入合并写入提示');

  const s1 = parseAdvLine(outS1A, 'q1');
  assert.equal(s1.stageLabel, '轻度演进');
  assert.equal(s1.newlyLost.length, 2);
  assert.equal(s1.newlyLost.filter((n) => n >= 1 && n <= 3).length, 0, '阶段 1 不动核心层（1~3）');
  assert.equal(s1.newlyLost.filter((n) => n >= 4 && n <= 7).length, 1, '阶段 1 应抽中 1 栏中坚层（4~7）');
  assert.equal(s1.newlyLost.filter((n) => n >= 8 && n <= 10).length, 1, '阶段 1 应抽中 1 栏基础层（8~10）');
  assert.deepEqual(s1.patch, {
    op: 'insert',
    path: '/事件/任务情报板/已失效',
    value: { q1: s1.newlyLost },
  });

  // 2 条可失效任务且无 已失效 时，_qbLostMergeNote 恰好出现 1 次（不会在 折损与失效 与 剧情演进 重复出现）
  const extraStory = {
    id: 'q2',
    类别: '剧情任务',
    等级: 'B',
    标题: '霜脉裂隙',
    方式: '异象',
    摘要: '北境地脉异常',
    真相: '封印柱松动',
    更新日: '488年-6月-10日',
    预期收益: storyRewards10,
  };
  const outTwoNoLost = renderEjs(makeAdvanceStat({ extraStory }));
  assertCleanOutput(outTwoNoLost, 'adv-two-no-lost');
  assert.equal((outTwoNoLost.match(mergeNoteRe) || []).length, 1, '2 条可失效任务且无 已失效 时合并提示应恰好出现 1 次');

  // 2 条待演进任务但其中 1 条彻底失败（不写失效Patch）时，可写失效Patch任务数仅 1，合并提示为 0 次
  const outOneFailOneAdv = renderEjs(makeAdvanceStat({
    rewards: ['唯一遗物 ×1'],
    extraStory,
  }));
  assert.equal((outOneFailOneAdv.match(mergeNoteRe) || []).length, 0, '仅有 1 条非彻底失败任务需写 失效Patch 时不注入合并提示');

  // 阶段 2（lostCount=2，沿用阶段 1 抽出的 1 中 1 基）：抽 2 栏含核心 1（1~3），且已有 已失效 时区分 replace/insert
  const outS2 = renderEjs(makeAdvanceStat({ lostMap: { q1: s1.newlyLost }, extraStory }));
  assertCleanOutput(outS2, 'adv-stage2');
  const s2 = parseAdvLine(outS2, 'q1');
  assert.equal(s2.stageLabel, '中度演进');
  assert.equal(s2.newlyLost.length, 2);
  assert.equal(s2.newlyLost.filter((n) => n >= 1 && n <= 3).length, 1, '阶段 2 应抽中 1 栏核心层（1~3）且不清空核心');
  const expectedS2Next = [...new Set([...s1.newlyLost, ...s2.newlyLost])].sort((a, b) => a - b);
  assert.deepEqual(s2.patch, {
    op: 'replace',
    path: '/事件/任务情报板/已失效/q1',
    value: expectedS2Next,
  });
  const s2Extra = parseAdvLine(outS2, 'q2');
  assert.equal(s2Extra.patch.op, 'insert', '已存在 已失效 对象但缺少 q2 键时应使用 insert');
  assert.equal(s2Extra.patch.path, '/事件/任务情报板/已失效/q2');
  assert.deepEqual(s2Extra.patch.value, s2Extra.newlyLost);

  // 阶段 2 边界（lostCount=2，仅剩 1 栏核心 [3] 且非核心充足时，核心层至少保留 1 栏不清空）
  const outS2KeepCore = renderEjs(makeAdvanceStat({ lostMap: { q1: [1, 2] } }));
  const s2KeepCore = parseAdvLine(outS2KeepCore, 'q1');
  assert.equal(s2KeepCore.stageLabel, '中度演进');
  assert.equal(s2KeepCore.newlyLost.length, 2);
  assert.equal(s2KeepCore.newlyLost.includes(3), false, '阶段 2 非空核心在非核心充足时应至少保留 1 栏');

  // 阶段 3（lostCount=4）：累计划至仅留 2~3 栏，优先剥离剩余核心
  const outS3 = renderEjs(makeAdvanceStat({ lostMap: { q1: expectedS2Next } }));
  assertCleanOutput(outS3, 'adv-stage3');
  const s3 = parseAdvLine(outS3, 'q1');
  assert.equal(s3.stageLabel, '重度止损');
  const remainingAfterS3 = 10 - s3.patch.value.length;
  assert.ok(remainingAfterS3 === 2 || remainingAfterS3 === 3, `阶段 3 结束后应仅留 2~3 栏，实际剩 ${remainingAfterS3} 栏`);
  const remainingCoreBeforeS3 = [1, 2, 3].filter((n) => !expectedS2Next.includes(n));
  for (const coreSlot of remainingCoreBeforeS3) {
    assert.equal(s3.newlyLost.includes(coreSlot), true, `阶段 3 应优先剥离剩余核心栏位 ${coreSlot}`);
  }
  assert.deepEqual(
    s3.patch.value,
    [...new Set([...expectedS2Next, ...s3.newlyLost])].sort((a, b) => a - b),
    '阶段 3 Patch value 应为历史+本步去重升序',
  );

  // 阶段 4（lostCount=7，剩余 3 栏无核心继续搁置）：彻底失败且不再输出 失效Patch，直接移出两板
  const s4PrevLost = [1, 2, 3, 4, 5, 6, 8];
  const outS4 = renderEjs(makeAdvanceStat({ lostMap: { q1: s4PrevLost } }));
  assertCleanOutput(outS4, 'adv-stage4');
  const s4 = parseAdvLine(outS4, 'q1');
  assert.equal(s4.failClose, true);
  assert.match(s4.failDetail, /剩余全失效/);
  assert.match(s4.failDetail, /确认搁置且不在等待回信或交割阶段时直接移出 \/任务列表 并执行完结移出，无需再写兑现Patch或失效Patch/);
  assert.deepEqual(s4.newlyLost, [7, 9, 10]);
  assert.equal(s4.patch, null, '彻底失败不应再输出 失效Patch，避免留下孤儿 已失效 键');
  assert.doesNotMatch(s4.line, /｜失效Patch：/);

  // 阶段 4 兜底（已全失效无剩余开放栏位）：同样无 失效Patch
  const outS4Empty = renderEjs(makeAdvanceStat({ lostMap: { q1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] } }));
  const s4Empty = parseAdvLine(outS4Empty, 'q1');
  assert.equal(s4Empty.failClose, true);
  assert.match(s4Empty.failDetail, /没有剩余可兑现栏位，确认搁置且不在等待回信或交割阶段时直接移出 \/任务列表 并执行完结移出，无需再写兑现Patch或失效Patch/);
  assert.equal(s4Empty.patch, null);

  // P0 回归：10 栏先兑现 8~10（剩 1~7）完整经过 S1 → S2 → S3（剥离核心保留非核心）→ S4（无 失效Patch），绝不跳过 S3
  const claimedBase = { q1: [8, 9, 10] };
  const cS1 = parseAdvLine(renderEjs(makeAdvanceStat({ claimedMap: claimedBase })), 'q1');
  assert.equal(cS1.stageLabel, '轻度演进');
  assert.equal(cS1.newlyLost.length, 2);
  assert.equal(cS1.newlyLost.every((n) => n >= 4 && n <= 7), true, '先兑现 8~10 后 S1 应只划中坚 4~7，不动核心 1~3');

  const cS2 = parseAdvLine(renderEjs(makeAdvanceStat({ claimedMap: claimedBase, lostMap: { q1: cS1.patch.value.q1 } })), 'q1');
  assert.equal(cS2.stageLabel, '中度演进');
  assert.equal(cS2.newlyLost.length, 2);
  assert.equal(cS2.newlyLost.filter((n) => n >= 1 && n <= 3).length, 1, 'S2 应抽 1 核心 + 1 中坚');
  assert.equal(cS2.newlyLost.filter((n) => n >= 4 && n <= 7).length, 1);

  const cS3 = parseAdvLine(renderEjs(makeAdvanceStat({ claimedMap: claimedBase, lostMap: { q1: cS2.patch.value } })), 'q1');
  assert.equal(cS3.stageLabel, '重度止损', '剩 2 核心 + 1 中坚时必须进入 S3 重度止损，绝不跳过 S3');
  assert.equal(cS3.failClose, false);
  const remainCoreAfterCS2 = [1, 2, 3].filter((n) => !cS2.patch.value.includes(n));
  assert.deepEqual(cS3.newlyLost, remainCoreAfterCS2, 'S3 应剥离全部剩余核心并保留最后 1 栏非核心');
  assert.ok(cS3.patch, 'S3 仍应输出 失效Patch');

  const cS4 = parseAdvLine(renderEjs(makeAdvanceStat({ claimedMap: claimedBase, lostMap: { q1: cS3.patch.value } })), 'q1');
  assert.equal(cS4.failClose, false, '已兑现过栏位时，即使仅剩最后 1 栏非核心也绝不触发彻底失败');
  assert.equal(cS4.stageLabel, '尾声折损');
  assert.equal(cS4.newlyLost.length, 1);
  assert.ok(cS4.patch, '尾声折损仍应输出 失效Patch');
  const outCS4Done = renderEjs(makeAdvanceStat({ claimedMap: claimedBase, lostMap: { q1: cS4.patch.value } }));
  assert.doesNotMatch(outCS4Done, /待演进:/, '已兑现过栏位且无剩余未兑现栏位时不再触发待演进或彻底失败');

  // 非 10 栏老存档（5 栏、2 栏、1 栏）安全降级：不报错、不越界、不一步清零、无僵尸态
  const outLegacy5 = renderEjs(makeAdvanceStat({
    rewards: ['核心神器 ×1', '中坚护符 ×1', '中坚宝石 ×2', '金币 ×200', '药水×3'],
  }));
  assertCleanOutput(outLegacy5, 'adv-legacy-5');
  const leg5 = parseAdvLine(outLegacy5, 'q1');
  assert.equal(leg5.stageLabel, '轻度演进');
  assert.equal(leg5.newlyLost.length, 2);
  assert.ok(leg5.newlyLost.every((n) => n >= 1 && n <= 5));
  assert.equal(leg5.newlyLost.includes(1), false, '5 栏老存档阶段 1 不动第 1 栏核心');

  // 2 栏老存档（open.length === 2 && lostCount === 0）：S1 仅划 1 栏不一步清零；再推进（open.length === 1）直接进 S4 无 失效Patch
  const legacy2Rewards = ['核心遗物 ×1', '金币 ×100'];
  const outLegacy2Step1 = renderEjs(makeAdvanceStat({ rewards: legacy2Rewards }));
  assertCleanOutput(outLegacy2Step1, 'adv-legacy-2-s1');
  const leg2S1 = parseAdvLine(outLegacy2Step1, 'q1');
  assert.equal(leg2S1.stageLabel, '轻度演进');
  assert.equal(leg2S1.failClose, false);
  assert.equal(leg2S1.newlyLost.length, 1, 'open.length === 2 且 lostCount === 0 时 S1 应仅划 1 栏，不一步清零');
  assert.deepEqual(leg2S1.newlyLost, [2], '应优先划除基础/非核心栏位 2');
  assert.deepEqual(leg2S1.patch, {
    op: 'insert',
    path: '/事件/任务情报板/已失效',
    value: { q1: [2] },
  });

  const outLegacy2Step2 = renderEjs(makeAdvanceStat({ rewards: legacy2Rewards, lostMap: { q1: [2] } }));
  assertCleanOutput(outLegacy2Step2, 'adv-legacy-2-s4');
  const leg2S2 = parseAdvLine(outLegacy2Step2, 'q1');
  assert.equal(leg2S2.failClose, true, 'open.length === 1 应直接进入 S4 彻底失败，避免 rem=0 僵尸态');
  assert.deepEqual(leg2S2.newlyLost, [1]);
  assert.equal(leg2S2.patch, null, 'open.length === 1 彻底失败不应输出 失效Patch');

  // 1 栏老存档（open.length === 1 && lostCount === 0 && claimedCount === 0）：直接进入 S4 彻底失败且无 失效Patch
  const outLegacy1 = renderEjs(makeAdvanceStat({ rewards: ['唯一宝物 ×1'] }));
  assertCleanOutput(outLegacy1, 'adv-legacy-1');
  const leg1 = parseAdvLine(outLegacy1, 'q1');
  assert.equal(leg1.failClose, true);
  assert.deepEqual(leg1.newlyLost, [1]);
  assert.equal(leg1.patch, null);

  // 回归：已完成 9/10 栏（claimed=2..10, lost=0）仅剩 1 栏压轴核心时搁置，不直接误杀为彻底失败，先走尾声折损保留任务收尾；再次搁置才彻底失败结案
  const claimedNine = { q1: [2, 3, 4, 5, 6, 7, 8, 9, 10] };
  const outNineStep1 = renderEjs(makeAdvanceStat({ claimedMap: claimedNine }));
  assertCleanOutput(outNineStep1, 'adv-nine-claimed-s1');
  const nineS1 = parseAdvLine(outNineStep1, 'q1');
  assert.equal(nineS1.failClose, false, '已完成 9/10 且从未折损时，首次搁置不得直接误判彻底失败');
  assert.equal(nineS1.stageLabel, '尾声折损');
  assert.deepEqual(nineS1.newlyLost, [1]);
  assert.deepEqual(nineS1.patch, {
    op: 'insert',
    path: '/事件/任务情报板/已失效',
    value: { q1: [1] },
  });
  const outNineStep2 = renderEjs(makeAdvanceStat({ claimedMap: claimedNine, lostMap: { q1: [1] } }));
  assertCleanOutput(outNineStep2, 'adv-nine-claimed-done');
  assert.doesNotMatch(outNineStep2, /待演进:/, '已完成 9/10 且尾声折损后无剩余未兑现栏位，不应误判彻底失败');

  // 新版 6 栏剧情完整四阶段演进（1 核心 / 2~3 中坚 / 4~6 基础）：6 -> 4 -> 2 -> 1(剥离[1]) -> 0
  const storyRewards6 = ['传说圣剑 ×1', '史诗护甲 ×1', '秘银配方 ×1', '金币 ×300', '药水×2', '公会声望 +10'];
  const n6S1 = parseAdvLine(renderEjs(makeAdvanceStat({ rewards: storyRewards6 })), 'q1');
  assert.equal(n6S1.stageLabel, '轻度演进');
  assert.equal(n6S1.newlyLost.length, 2);
  assert.equal(n6S1.newlyLost.includes(1), false, '6 栏剧情阶段 1 不动第 1 栏核心');
  assert.equal(n6S1.newlyLost.filter((n) => n === 2 || n === 3).length, 1, '6 栏阶段 1 抽 1 中坚');
  assert.equal(n6S1.newlyLost.filter((n) => n >= 4 && n <= 6).length, 1, '6 栏阶段 1 抽 1 基础');
  const n6S2 = parseAdvLine(renderEjs(makeAdvanceStat({ rewards: storyRewards6, lostMap: { q1: n6S1.newlyLost } })), 'q1');
  assert.equal(n6S2.stageLabel, '中度演进');
  assert.equal(n6S2.newlyLost.length, 2);
  assert.equal(n6S2.newlyLost.includes(1), false, '6 栏阶段 2 应保留唯一核心栏 1');
  const n6S2All = [...n6S1.newlyLost, ...n6S2.newlyLost];
  const n6S3 = parseAdvLine(renderEjs(makeAdvanceStat({ rewards: storyRewards6, lostMap: { q1: n6S2All } })), 'q1');
  assert.equal(n6S3.stageLabel, '重度止损');
  assert.deepEqual(n6S3.newlyLost, [1], '6 栏阶段 3 应剥离唯一核心并保留最后 1 栏基础');
  const n6S4 = parseAdvLine(renderEjs(makeAdvanceStat({ rewards: storyRewards6, lostMap: { q1: [...n6S2All, ...n6S3.newlyLost] } })), 'q1');
  assert.equal(n6S4.failClose, true);
  assert.equal(n6S4.patch, null);

  // 新版 3 栏本地主线（非竞速降级时轻度/中度均逐栏扣减：3 -> 2 -> 1 -> 0，不一次扣 2 栏）
  const localRewards3 = ['史诗盾牌 ×1', '秘银甲片 ×2', '金币 ×150'];
  const l3S1 = parseAdvLine(renderEjs(makeAdvanceStat({ rewards: localRewards3 })), 'q1');
  assert.equal(l3S1.stageLabel, '轻度演进');
  assert.deepEqual(l3S1.newlyLost, [2], '3 栏主线阶段 1 应先仅划 1 栏中坚 [2]，不动核心 [1]');
  const l3S2 = parseAdvLine(renderEjs(makeAdvanceStat({ rewards: localRewards3, lostMap: { q1: [2] } })), 'q1');
  assert.equal(l3S2.stageLabel, '中度演进');
  assert.deepEqual(l3S2.newlyLost, [3], '3 栏主线阶段 2 保留核心 [1] 并划除基础 [3]');
});

test('11 骨架 × 12 微词条预计算轮盘、白名单清洗、经济降档去声望与普通/圆满结案防偷种余震', () => {
  const wbJson = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = wbJson.entries['0'].content;
  const updateSrc = wbJson.entries['1'].content;

  // 1) 25 词精确白名单清洗：剥除新骨架与微词条，但完整保留玩家正常带方括号的任务名（如 [残卷] 灰港密信）
  assert.equal(stripQuestBackendTags('【阵营调停】[派系制衡] 灰港停战协议'), '灰港停战协议');
  assert.equal(stripQuestBackendTags('【假象余震】【收容干预】[规则禁忌] 古塔封印核查'), '古塔封印核查');
  assert.equal(stripQuestBackendTags('[残卷] 灰港密信'), '[残卷] 灰港密信');
  assert.notEqual(stripTaskTitle('[残卷] 密信'), stripTaskTitle('[密匙] 密信'), '非白名单方括号前缀不得被通配剥除导致撞名');
  assert.equal(stripTaskTitle('【错案翻查】[活捉问讯] 旧港旧案（团队）'), '旧港旧案');

  // 2) rewardDisplay 经济降档与估值括号防污染：原版写实默认 0/-1/-2，丰厚越级恢复剧情 +1/0/-1，括号内 (估值: 400Z) 不漏显且不误判货币
  assert.equal(cleanRewardDisplayText('优良秘银短匕（估值: 400Z） ×1'), '优良秘银短匕 ×1');
  assert.equal(classifyRewardSlot('优良秘银短匕（估值: 400Z） ×1').tier, 'uncommon');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'uncommon', '默认原版写实 C 级剧情第 1 栏按原等级为优良');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'C', totalSlots: 6, rewardScale: 'generous' }).tier, 'rare', '丰厚越级 C 级剧情第 1 栏可+1档至稀有');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '本地主线', rank: 'C', totalSlots: 3 }).tier, 'uncommon', 'C 级本地主线第 1 栏不升档');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'B', totalSlots: 6 }).tier, 'rare', '默认原版写实 B 级剧情第 1 栏按原等级为稀有');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'B', totalSlots: 6, rewardScale: 'generous' }).tier, 'epic', '丰厚越级 B 级剧情第 1 栏可+1档');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'A', totalSlots: 6 }).tier, 'rare', '默认原版写实 A 级剧情中坚降 1 档为稀有');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'A', totalSlots: 6, rewardScale: 'generous' }).tier, 'epic', '丰厚越级 A 级剧情中坚按原等级为史诗');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 4, category: '剧情任务', rank: 'A', totalSlots: 6 }).tier, 'uncommon', '默认原版写实 A 级剧情基础降 2 档为优良');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 4, category: '剧情任务', rank: 'A', totalSlots: 6, rewardScale: 'generous' }).tier, 'rare', '丰厚越级 A 级剧情基础降 1 档为稀有');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '本地主线', rank: 'B', totalSlots: 3 }).tier, 'uncommon', 'B 级主线中坚降 1 档为优良');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 3, category: '本地主线', rank: 'A', totalSlots: 3 }).tier, 'uncommon', 'A 级主线基础降 2 档为优良');

  // 3) 薄引子架构 15 轮采样：不再输出旧骨架轮盘与稀缺伏笔槽，稳定产出题材破框、自然结算品质禁令且无古风回潮
  for (let d = 1; d <= 15; d += 1) {
    const out = renderEjs({
      世界: { 地点: '雾晶港', 时间: `复兴纪元488年-7月-${d}日` },
      事件: {},
    }, { source: updateSrc });
    assert.doesNotMatch(out, /骨架与词条:|本轮剧情推荐：|本轮本地主线推荐：|稀缺伏笔槽/);
    assert.match(out, /字段（极简薄引子，禁止预写 `真相`、`预期收益`、`阶段`、`现状`、`进展`）:/);
    assert.match(out, /题材破框: 新建任务中至少 2 条脱离当前推进中的剧情/);
    assert.doesNotMatch(out, /大区声望|当地声望人情|须[留封择交写给]|虽可|平事|硬打|硬扛|硬撑|打完即走|全拿|踩罚则|罚则则|降冷(?![却])|B\+|禁成品|禁技能书|禁声望|均禁止|主患|另法|活棋|打卡|按头|暗坑|明说|摊明|摆到台面|堵死|亮明|利落|照面|活口|扣栏/);
    assert.match(out, /禁止生成「唯一」品质及声望、经验、积分等虚构数值/);
    assert.match(out, /D 级禁用武器、防具、饰品与图纸，C 级禁用武器、防具与装备图纸，D~B 级禁用技能书/);
  }

  // 4) 推进期内联微词条归属与 _stripPlotTruth 剥离微词条防剧透；plot 侧 0 加粗
  const activeStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-7月-5日' },
    任务列表: {
      '旧案重审': { 状态: '进行中', 进展: '[7月-5日] 已拿到旧卷宗' },
      '海堤协防': { 状态: '进行中', 进展: '[7月-5日] 开始分配石料' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          {
            id: 'q_s1',
            类别: '剧情任务',
            等级: 'B',
            标题: '旧案重审',
            真相: '【旧案重查】[活捉审问][核实真伪] 当年证词被伪造',
            预期收益: ['史诗核心 ×1', '优良材料 ×2', '优良线索 ×1', '帝冕币 ×5万', '伤药 ×2', '商会引荐信 ×1'],
          },
          {
            id: 'q_l1',
            类别: '本地主线',
            等级: 'C',
            标题: '海堤协防',
            真相: '【假象余震】【协同守防】[控制损失] 石料短缺｜余震引信：南段基石内有空蚀',
            预期收益: ['优良工具 ×1', '普通材料 ×2', '帝冕币 ×2500'],
          },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '送盐', 预期收益: ['帝冕币 ×300', '干粮 ×2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '抄账', 预期收益: ['帝冕币 ×350', '灯油 ×2'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '巡码', 预期收益: ['帝冕币 ×400', '药水 ×1'] },
        ],
      },
    },
  };
  const plotActive = renderEjs(activeStat, { source: plotSrc });
  const updActive = renderEjs(activeStat, { source: updateSrc });
  assert.equal((plotActive.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.match(plotActive, /戏剧骨架: 【旧案重查】/);
  assert.match(plotActive, /戏剧骨架: 【协同守防】/);
  const s1PlotBlock = (plotActive.split('[q_s1｜')[1] || '').split('- [q_l1｜')[0] || '';
  const l1PlotBlock = (plotActive.split('[q_l1｜')[1] || '').split('在板可接')[0] || '';
  assert.doesNotMatch(s1PlotBlock, /后台实情:[^\n]*(?:\[活捉审问\]|\[核实真伪\])/, '后台实情中应剥离微词条标签改由必碰阻力独立行注入');
  assert.match(s1PlotBlock, /必碰阻力（强推留瑕疵并划除第 1 栏）：\[核实真伪\].*\[活捉审问\]/);
  assert.match(l1PlotBlock, /必碰阻力（强推留瑕疵并划除第 1 栏）：\[控制损失\]/);
  assert.doesNotMatch(l1PlotBlock, /假象余震|余震引信|空蚀/, '老档一阶段假象余震仍须对 plot 侧剥离假象标签与引信');
  const l1UpdLine = updActive.split('\n').find((l) => l.includes('[q_l1｜')) || '';
  assert.match(l1UpdLine, /｜结案核对（触发时按普通完成划除第 1 栏）：\[控制损失\]/);

  // 5) 一阶段假象余震若以「普通完成 / 第 1 栏失效」结案：前端绝不偷种余震引信，且回执判为 折损结案 而非 已失败
  const partialAftershockStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-7月-6日' },
    任务列表: { '海堤协防': { 状态: '普通完成', 进展: '[7月-6日] 勉强挡住潮汐但南段民房超损' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已失效: { q_l1: [1] },
        列表: [
          {
            id: 'q_l1',
            类别: '本地主线',
            等级: 'C',
            标题: '海堤协防',
            真相: '【假象余震】【防线共建】[限损代价] 石料短缺｜余震引信：南段基石内有空蚀',
            预期收益: ['优良工具 ×1', '普通材料 ×2', '帝冕币 ×2500'],
          },
        ],
      },
    },
  };
  const partialSwept = sweepClosedQuests(partialAftershockStat, { chatCount: 10 }).stat;
  assert.equal(partialSwept['事件']['任务情报板']['导演状态'], undefined, '普通完成的一阶段假象余震严禁留种余震引信');
  const partialReceipt = partialSwept['事件']['任务情报板']['待阅回执']?.[0];
  assert.ok(partialReceipt, '应留存待阅回执');
  assert.equal(partialReceipt['终局'], '折损结案', '仅第 1 栏失效仍有其余栏位时不得误判为已失败');

  // 6) 假象余震下线后，老档残留过期/待引爆引信均静默跳过，不输出稀缺伏笔槽或因果引爆，正常完成跨区建板
  const expiredLeadInitOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-7月-8日' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        导演状态: {
          余震冷却: 0,
          待引爆: [{ 标题: '过期旧案', 类型: '假象余震', 引信: '旧痕', 触发后消息数: '2', 过期消息数: '5' }],
        },
        列表: [],
      },
    },
  }, {
    chat: Array.from({ length: 10 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'm' })),
    lastUserMessageId: 9,
    source: updateSrc,
  });
  assert.match(expiredLeadInitOut, /首次初始化任务情报板/);
  assert.doesNotMatch(expiredLeadInitOut, /稀缺伏笔槽|因果引爆/, '假象余震下线后不得再输出稀缺伏笔槽或因果引爆');
});

test('剧情多方活棋、动态刷新时限/地点、前置防暗坑与剧情专属 1+2+3 圆满奖励金字塔 UI', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updateSrc = dual.entries['1'].content;

  // 1) 闲置状态零膨胀：不注入门槛前置告知，不注入剧情动态刷新子句
  const idleStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-7月-10日' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-7月-10日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '潮汐旧案', 预期收益: ['1', '2', '3', '4', '5', '6'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '码头税约', 预期收益: ['1', '2', '3'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '送盐', 预期收益: ['1', '2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '修灯', 预期收益: ['1', '2'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '巡夜', 预期收益: ['1', '2'] },
        ],
      },
    },
  };
  const idlePlot = renderEjs(idleStat, { source: plotSrc });
  const idleUpd = renderEjs(idleStat, { source: updateSrc });
  assert.doesNotMatch(idlePlot, /门槛前置告知:/);
  assert.doesNotMatch(idleUpd, /跨地进入新阶段更新/);
  const idleUpdLen = idleUpd.replace(/\r/g, '').length;
  assert.ok(idleUpdLen < 2900, `闲置 update（见闻开放态）长度应保持 <2900，当前 ${idleUpdLen}`);
  const idleStatMuted = JSON.parse(JSON.stringify(idleStat));
  idleStatMuted.事件.任务情报板.见闻 = { 雾晶港: [{ 日期: '复兴纪元488年-7月-10日', 分类: '风貌', 标题: '码头灯雾', 正文: '今早码头起雾。' }] };
  const idleUpdMuted = renderEjs(idleStatMuted, { source: updateSrc });
  const idleUpdMutedLen = idleUpdMuted.replace(/\r/g, '').length;
  assert.ok(idleUpdMutedLen < 2700, `闲置 update（见闻静音态）长度应保持 <2700，当前 ${idleUpdMutedLen}`);

  // 2) 活跃带微词条剧情任务：按需注入门槛前置告知、多方活棋、动态刷新时限/地点与赶路防误杀
  const activeStoryStat = {
    世界: { 地点: '灰港', 时间: '复兴纪元488年-7月-20日' },
    任务列表: {
      '潮汐旧案': { 状态: '进行中', 进展: '[7月-10日] 在雾晶港查到第一份伪造水单。' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-7月-10日',
        列表: [
          {
            id: 'q1',
            类别: '剧情任务',
            等级: 'B',
            标题: '潮汐旧案',
            时限: '复兴纪元488年-7月-18日',
            真相: '【悬疑反转】[真伪查证][善后稳控] 港务官、商会与走私团互持筹码。',
            预期收益: ['史诗核心 ×1', '优良证物 ×1', '优良调阅函 ×1', '银币 ×80', '伤药 ×2', '引荐信 ×1'],
          },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '码头税约', 预期收益: ['1', '2', '3'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '送盐', 预期收益: ['1', '2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '修灯', 预期收益: ['1', '2'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '巡夜', 预期收益: ['1', '2'] },
        ],
      },
    },
  };
  const activePlot = renderEjs(activeStoryStat, { source: plotSrc });
  const activeUpd = renderEjs(activeStoryStat, { source: updateSrc });
  const activeAll = renderEjs(activeStoryStat);
  assert.match(activePlot, /有感阻力不卡关:/);
  assert.match(activePlot, /防早泄与步幅:/);
  assert.match(activePlot, /自由生长:/);
  assert.match(activePlot, /正在跨城赶路前往新目标地/);
  assert.match(activePlot, /必碰阻力（强推留瑕疵并划除第 1 栏）：[^\n]*\[核实真伪\]/);
  assert.match(activeAll, /有感阻力不卡关:/, '单条目 all 模式同样应按需注入阻力铁律');
  assert.match(activeUpd, /已接取后进展、状态、目标与时限只更新 `\/任务列表\/<任务名>` 既有字段/);
  assert.match(activeUpd, /正在跨城前往目标地/, 'update 侧剧情演进核对应同步跨城前往目标地豁免');
  assert.doesNotMatch(activePlot, /活棋|打卡|按头|暗坑|明说|摊明|摆到台面|堵死|亮明|利落|照面|活口|扣栏/);
  assert.doesNotMatch(activeUpd, /活棋|打卡|按头|暗坑|明说|摊明|摆到台面|堵死|亮明|利落|照面|活口|扣栏/);
  // 事件链单独挂微词条（无主线/剧情活跃）时仍保留 门槛前置告知:
  const hookMicroPlot = renderEjs(idleStat, {
    source: plotSrc,
    eventHooks: { ev_micro: { active: true, title: '灰港试炼', micros: ['遵守禁忌'] } },
  });
  assert.match(hookMicroPlot, /门槛前置告知:/, '事件链单独挂微词条时 plot 侧须按需注入门槛前置告知');

  // 3) 前端源码契约：6 栏剧情任务与 3 栏本地主线均渲染「★ 圆满奖励」通栏横幅，亮暗主题与响应式齐全
  const panelJsSrc = readPanelSources();
  const panelViewsSrc = readPanelSources();
  const panelCssSrc = readPanelCss();
  assert.match(panelJsSrc, /renderQuestRewardsBox/);
  assert.match(panelViewsSrc, /const hasPerfectBanner = !item\.fromFormalOnly[\s\S]*item\.category === '本地主线' && rewardItems\.length === 3/);
  assert.match(panelViewsSrc, /qh-reward-perfect-banner/);
  assert.match(panelViewsSrc, /★ 圆满奖励/);
  assert.match(panelViewsSrc, /qh-reward-pyramid is-mystery/);
  assert.match(panelViewsSrc, /qh-reward-pyramid is-plain/);
  assert.match(panelCssSrc, /\.qh-mystery-slot\.qh-reward-perfect-banner/);
  assert.match(panelCssSrc, /\.qh\[data-theme="dark"\] \.qh-mystery-slot\.qh-reward-perfect-banner/);
  assert.match(panelCssSrc, /\.qh\[data-theme="dark"\] \.qh-reward-perfect-banner\.is-lost \.qh-perfect-tier/);
  assert.match(panelCssSrc, /\.qh\[data-theme="dark"\] \.qh-perfect-state\.is-claimed/);
  assert.match(panelCssSrc, /\.qh\[data-theme="dark"\] \.qh-perfect-state\.is-lost/);
  assert.match(panelCssSrc, /\.qh\[data-theme="dark"\] \.qh-quest-reward-chip\.qh-reward-perfect-chip\.is-claimed/);
  assert.match(panelCssSrc, /\.qh\[data-theme="dark"\] \.qh-quest-reward-chip\.qh-reward-perfect-chip\.is-lost/);
  assert.match(panelCssSrc, /\.qh-reward-pyramid \.qh-quest-reward-grid\.is-plain-mid/);
  assert.match(panelCssSrc, /\.qh-reward-pyramid \.qh-quest-reward-grid\.is-plain-base/);
});

test('任务渠道分流（公开告示 vs 非公开线索）：前后端同源判定、在板目录禁贴规则、建板骨架推荐渠道与反回潮回归', () => {
  // 1) 前端 classifyQuestChannel 全分支真值表
  assert.deepEqual(
    classifyQuestChannel('委托', '风车镇冒险者公会公告板接单', '清理南坡麦田灰爪地鼠。'),
    { channelType: 'public', channelLabel: '公开告示' },
  );
  assert.deepEqual(
    classifyQuestChannel('公会委托', '公会公告板接单，出发前可向车夫打听北道风声', '护送麦酒商队前往北坡驿站。'),
    { channelType: 'public', channelLabel: '公开告示' },
    '带显式公告板载体时，弱线索词不应误伤正常公开护送委托',
  );
  assert.deepEqual(
    classifyQuestChannel('市政悬赏', '公告板悬赏，目击者称矿道外围岩甲野猪伤人', '驱赶或猎杀矿道口岩甲野猪。'),
    { channelType: 'public', channelLabel: '公开告示' },
  );
  assert.deepEqual(
    classifyQuestChannel('护送', '商队在东门驿站公开招募护卫', '押送铜齿轮前往风车镇。'),
    { channelType: 'public', channelLabel: '公开告示' },
  );
  assert.deepEqual(
    classifyQuestChannel('周旋', '橡木桶酒馆老板娘在后门低声打听可靠生面孔', '酒馆里外人多眼杂，想找生面孔暗中核对假麦酒账目。'),
    { channelType: 'private', channelLabel: '非公开线索' },
  );
  assert.deepEqual(
    classifyQuestChannel('委托', '橡木桶酒馆老板娘在后门低声打听可靠生面孔', '清理假麦酒。'),
    { channelType: 'private', channelLabel: '非公开线索' },
    '即使方式误填委托，强私密引导词也应兜底判为非公开',
  );
  assert.deepEqual(
    classifyQuestChannel('私下委托', '公会柜台转交', '核对往来账目。'),
    { channelType: 'private', channelLabel: '非公开线索' },
  );
  assert.deepEqual(
    classifyQuestChannel('委托', '风车镇北街商行办事处', '货栈丢了关键凭证，此事切勿声张。'),
    { channelType: 'private', channelLabel: '非公开线索' },
  );
  assert.deepEqual(
    classifyQuestChannel('委托', '酒馆邻桌闲谈提起矿场旧事', '矿场旧坑道近期常有异响。'),
    { channelType: 'private', channelLabel: '非公开线索' },
    '无显式公告板载体且引导仅为酒馆闲谈时应判为非公开',
  );
  assert.deepEqual(
    classifyQuestChannel('调查', '冒险者公会公告栏驰原省东线驿站悬赏', '近期有多名旅客在候车时丢失钱袋，驿站希望雇人协助留意可疑人员。'),
    { channelType: 'public', channelLabel: '公开告示' },
    '模型将公开公告栏悬赏的方式写为调查时，显式公告栏载体应兜底识别为公开告示',
  );
  assert.deepEqual(
    classifyQuestChannel('探索', '冒险者公会前台登记招募', '撬开废弃石砌地窖并回报内部安全状况。'),
    { channelType: 'public', channelLabel: '公开告示' },
    '显式公会前台招募且无私密信号时，即使方式为探索也应判为公开告示',
  );
  assert.deepEqual(
    classifyQuestChannel('调查', '冒险者公会公告栏挂名，实则老板在后门低声叮嘱避开耳目', '此事切勿声张。'),
    { channelType: 'private', channelLabel: '非公开线索' },
    '带强私密引导或摘要信号时，即便提及公告栏仍应判为非公开',
  );

  // 2) 剧情引导条在板可接输出：准确标注公开/非公开且附带禁贴规则
  const channelStat = {
    主角: { 等级: 4 },
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-3月-14日' },
    事件: {
      任务情报板: {
        区域: '风车镇',
        区域键: '风车镇',
        更新日: '复兴纪元488年-3月-14日',
        区域访问日: { 风车镇: '复兴纪元488年-3月-14日' },
        列表: [
          {
            id: 's1',
            类别: '支线任务',
            等级: 'D',
            标题: '南坡麦田驱鼠杂务',
            方式: '委托',
            地点: '风车镇南门外',
            引导: '公会公告板揭榜后前往农夫协会报到',
            时限: '3天内',
            摘要: '清理休耕麦田里的灰爪地鼠。',
            预期收益: ['450Z 帝冕币', '普通杂物 ×1'],
          },
          {
            id: 'l1',
            类别: '本地主线',
            等级: 'D',
            标题: '暗账里的假麦酒坊',
            方式: '周旋',
            地点: '风车镇东侧橡木桶酒馆',
            引导: '风味酒馆主街东侧的橡木桶酒馆老板娘在后门低声打听可靠生面孔',
            时限: '6天内',
            摘要: '橡木桶酒馆怀疑有人冒用徽记私酿劣酒，但酒馆里外人多眼杂，想找生面孔暗中摸清来源并对上账目。',
            预期收益: ['优良道具 ×1', '普通材料 ×1', '600Z 帝冕币'],
          },
          {
            id: 'l2',
            类别: '本地主线',
            等级: 'C',
            标题: '风磨工坊的铜齿轮竞标',
            方式: '公会委托',
            地点: '巴伦磨坊',
            引导: '公会公告板接单，出发前可向车夫打听矿区运料风声',
            时限: '5天内',
            摘要: '巴伦磨坊公开征召铁匠与炼金助手抢修传动轴铜齿轮。',
            预期收益: ['优良工具 ×1', '普通素材 ×1', '1200Z 帝冕币'],
          },
        ],
      },
    },
  };
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updateSrc = dual.entries['1'].content;
  const plotOut = renderEjs(channelStat, { source: plotSrc });
  assert.doesNotMatch(plotOut, /undefined|NaN|\/事件\/任务情报板/);
  assert.match(plotOut, /仅「公开」项可出现在公会、市政或集市公告板，「非公开」项禁止公开张贴并按引导自然引出/);
  assert.match(plotOut, /\[支线\|D\|公开\|风车镇南门外\|时限3天内\] 南坡麦田驱鼠杂务/);
  assert.match(plotOut, /\[主线\|D\|非公开\|风车镇东侧橡木桶酒馆\|时限6天内\] 暗账里的假麦酒坊/);
  assert.match(plotOut, /\[主线\|C\|公开\|巴伦磨坊\|时限5天内\] 风磨工坊的铜齿轮竞标/);
  assert.doesNotMatch(plotOut, /\*\*[^*]+\*\*/, 'plot 剧情引导条应保持 0 加粗');

  // 3) 变量更新条建板轮：推荐组合携带渠道短签且无口语/古风回潮
  const initOut = renderEjs({
    主角: { 等级: 4 },
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-3月-14日' },
    事件: {},
  }, { source: updateSrc });
  assertCleanOutput(initOut, 'channel-init-update');
  assert.match(initOut, /单选 1 项：公开告示、车队急招等明面招募选委托或悬赏；非公开的私下托付、黑市悬赏、查证、探索或主动机会选悬赏、周旋、调查、探索、危机或异象/);
  assert.doesNotMatch(initOut, /｜(?:公开（委托\/悬赏）|公开或非公开（委托或周旋\/调查）|非公开·(?:私下接洽|传闻线索|实地异象)（[^）]+）)/);
  const archaicChannelRe = /挂板|招贴|体面措辞|暗账敏感线|中间人牵线|按其「引导」所示|皆可|官府|酒馆耳目|领赏交割|商都|盛会|惊走|错手|搅局方|恶化控损|侧面半截传闻|全知播报|全单|写板|口供|建单|委托单|微词条扣栏|不重复堆叠|不强凑栏位|均无/;
  assert.doesNotMatch(plotOut, archaicChannelRe, 'plot 输出不得出现审校已清理的中式古装、口语或半文言');
  assert.doesNotMatch(initOut, archaicChannelRe, 'update 建板输出不得出现审校已清理的中式古装、口语或半文言');

  // 4) readState 返回的任务对象携带同源 channelType / channelLabel
  const st = readState(channelStat);
  const ratItem = st.questBoard.items.find((x) => x.id === 's1');
  const aleItem = st.questBoard.items.find((x) => x.id === 'l1');
  const gearItem = st.questBoard.items.find((x) => x.id === 'l2');
  assert.equal(ratItem.channelType, 'public');
  assert.equal(ratItem.channelLabel, '公开告示');
  assert.equal(aleItem.channelType, 'private');
  assert.equal(aleItem.channelLabel, '非公开线索');
  assert.equal(gearItem.channelType, 'public');
  assert.equal(gearItem.channelLabel, '公开告示');
});

test('单轮步幅、防代演精明与 8 处骨架/微词条防抢跑回归', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const baseStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-3月-12日-09:40' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: 'windmill_town',
        区域: '风车镇',
        更新日: '复兴纪元488年-3月-12日',
        列表: [
          {
            id: 'main_windmill_02',
            类别: '本地主线',
            等级: 'D',
            标题: '酒馆地下室的漏水阀',
            方式: '调查',
            引导: '风味酒馆后巷杂货商抱怨地窖麦酒发酸。',
            摘要: '冷泉引水渠水量忽大忽小，新酿黑麦酒接连发酸。',
            真相: '【骗局反制】[真伪查证] 冰窖新合伙人趁夜加装抽水铜管并掺入井水。',
            预期收益: ['试纸 ×2', '麦芽糖 ×3', '450Z 帝冕币'],
          },
          {
            id: 'side_windmill_01',
            类别: '支线任务',
            等级: 'D',
            标题: '采集晨露白屈菜',
            方式: '委托',
            摘要: '炼金铺收购清晨新鲜白屈菜。',
            预期收益: ['400Z 帝冕币', '九折券 ×1'],
          },
          {
            id: 'side_windmill_02',
            类别: '支线任务',
            等级: 'D',
            标题: '林务哨站的野猪驱赶',
            方式: '悬赏',
            摘要: '清理赤叶林带南缘游荡的野猪。',
            预期收益: ['500Z 帝冕币', '肉干面包券 ×1'],
          },
          {
            id: 'main_windmill_01',
            类别: '本地主线',
            等级: 'C',
            标题: '麦仓夜盗与焦痕',
            方式: '委托',
            摘要: '西郊备用麦仓夜间频频丢粮。',
            真相: '【多方竞速】误食矿渣的巨獾夜间钻管偷吃。',
            预期收益: ['行囊挂件 ×1', '兽皮料 ×2', '2000Z 帝冕币'],
          },
          {
            id: 'plot_windmill_01',
            类别: '剧情任务',
            等级: 'C',
            标题: '焦黑的封蜡麦车',
            方式: '委托',
            摘要: '补发车队八日内送往金谷城哨站。',
            真相: '【护送破局】赤红封蜡箱内实为未登记不稳定火油结晶。',
            预期收益: ['护身饰品 ×1', '素材 ×2', '草药包 ×1', '1500Z 帝冕币', '通行凭证 ×1', '商会人情 ×1'],
          },
        ],
      },
    },
  };

  // 1) 日常闲逛（未提及任务）严格 +0 Token：plot / all / update 均不注入防早泄与步幅或后台定调/阻力/实情锚点
  const idlePlot = renderEjs(baseStat, { source: plotTpl });
  const idleAll = renderEjs(baseStat, { source: ejsSource });
  const idleUpd = renderEjs(baseStat, { source: updTpl });
  for (const out of [idlePlot, idleAll, idleUpd]) {
    assert.doesNotMatch(out, /防早泄与步幅:|后台 `定调`\/`阻力`\/`实情`/);
  }

  // 2) 纯支线活跃（含叠加【事件链】与 qa_event_hooks）且无主线/剧情时严格 +0 Token
  const sideStat = {
    ...baseStat,
    任务列表: {
      采集晨露白屈菜: { 状态: '进行中', 进展: '刚出东门' },
      铁钟密谈: { 状态: '进行中', 进展: '已约定夜探' },
    },
    事件: {
      任务情报板: {
        ...baseStat.事件.任务情报板,
        列表: [
          ...baseStat.事件.任务情报板.列表,
          { id: 'ec_bell', 类别: '剧情任务', 等级: 'B', 标题: '【事件链】铁钟密谈', 方式: '委托', 摘要: '钟楼密会', 预期收益: [] },
        ],
      },
    },
  };
  const sideHooks = { bell_arc: { title: '铁钟密谈', stage: '初遇', active: true } };
  const sidePlot = renderEjs(sideStat, { source: plotTpl, eventHooks: sideHooks });
  const sideAll = renderEjs(sideStat, { source: ejsSource, eventHooks: sideHooks });
  const sideUpd = renderEjs(sideStat, { source: updTpl, eventHooks: sideHooks });
  for (const out of [sidePlot, sideAll]) {
    assert.doesNotMatch(out, /防早泄与步幅:|后台 `定调`\/`阻力`\/`实情`/);
    assert.match(out, /单轮至多推进 1 个场面节点，遇到新阻碍或抉择就停下，不代写 <user> 应对与直接结案/);
  }
  assert.doesNotMatch(sideUpd, /单轮至多推进 1 个场面节点/, '纯支线变量更新条不得泄露剧情步幅规则');

  // 3) 点名本地主线前往调查（问题5同款情形）：plot 与 all 均注入防早泄与步幅、轻锚点与防代演精明规则，update 不重复输出
  const mentionedChat = [{ is_user: true, mes: '艾登查看了酒馆地下室的漏水阀线索，动身前往风味酒馆后巷看看情况。' }];
  const mentionPlot = renderEjs(baseStat, { source: plotTpl, chat: mentionedChat, lastUserMessageId: 0 });
  const mentionAll = renderEjs(baseStat, { source: ejsSource, chat: mentionedChat, lastUserMessageId: 0 });
  const mentionUpd = renderEjs(baseStat, { source: updTpl, chat: mentionedChat, lastUserMessageId: 0 });

  for (const out of [mentionPlot, mentionAll]) {
    assert.match(out, /防早泄与步幅:/);
    assert.match(out, /有感阻力不卡关:/);
    assert.match(out, /自由生长:/);
    assert.match(out, /单轮至多推进 1 个场面节点，不代写 <user> 跨地转场、观察推理与决策/);
    assert.match(out, /各角色仅按知情范围与公开局势反应，未查实前不借 NPC 自曝、旁白或行动选项点破后台设定/);
    assert.match(out, /\[核实真伪\][\s\S]*不替 <user> 当场点破真假，也不由 NPC 主动找出或出示证据，由 <user> 主动查验或委托同行成员核对确认/);
  }
  assert.match(mentionPlot, /【骗局反制】初段先给出具体可追问的说辞出入、异常举止或切入空隙（不替 <user> 当轮查实、点破或查出核心物证）/);
  assert.match(mentionPlot, /也不把未查实的作案定性或未出现的特定证据形态提前写进委托目标、角色对话或行动选项/);
  assert.doesNotMatch(mentionUpd, /选项与选项思考/, '变量更新条不得注入行动选项规则');
  assert.match(mentionUpd, /`详情` 与 `目标` 禁止写后台 `定调`\/`阻力`\/`真相`、机制原话或未查实定性/);
  assert.match(mentionPlot, /已跟踪任务（后台 `定调`\/`阻力`\/`实情` 仅作幕后参考，不提前泄露；未兑现 `\[□\]` 与已错失 `\[✕\]` 非货币项仅兑现当轮揭晓，不提前写入正文、`<task_info>` 或选项）:/);
  assert.match(mentionAll, /板上任务（后台 `定调`\/`阻力`\/`实情` 仅作幕后参考，不提前泄露；未兑现 `\[□\]` 与已错失 `\[✕\]`\/`本步失效` 非货币 `预期收益` 仅兑现当轮揭晓，`摘要` 已写明除外，不提前写入正文、`<task_info>` 或选项）:/);
  assert.doesNotMatch(mentionUpd, /防早泄与步幅:|后台 `定调`\/`阻力`\/`实情`/, '变量更新条不得重复注入防早泄与步幅或锚点');

  // 3.5) relocate 换区轮：保留的未接取剧情任务在正文被提及时，plot 与 all 必须同步激活防早泄与步幅、自由生长与委托权责
  const relocateStoryMentionStat = {
    ...baseStat,
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-3月-14日-10:00' },
  };
  const storyMentionChat = [{ is_user: true, mes: '我在暮林城门口问了问焦黑的封蜡麦车那批货的去向。' }];
  const relPlot = renderEjs(relocateStoryMentionStat, { source: plotTpl, chat: storyMentionChat, lastUserMessageId: 0 });
  const relAll = renderEjs(relocateStoryMentionStat, { source: ejsSource, chat: storyMentionChat, lastUserMessageId: 0 });
  for (const out of [relPlot, relAll]) {
    assert.match(out, /防早泄与步幅:/, 'relocate 提及保留剧情任务时必须激活防早泄与步幅');
    assert.match(out, /自由生长:/, 'relocate 提及保留剧情任务时必须激活自由生长');
    assert.match(out, /委托权责:/, 'relocate 提及保留剧情任务时必须激活委托权责');
  }
  assert.match(relPlot, /已跟踪任务（后台 `定调`\/`阻力`\/`实情` 仅作幕后参考，不提前泄露；未兑现 `\[□\]` 与已错失 `\[✕\]` 非货币项仅兑现当轮揭晓，不提前写入正文、`<task_info>` 或选项）:/);
  assert.match(relAll, /板上任务（后台 `定调`\/`阻力`\/`实情` 仅作幕后参考，不提前泄露；未兑现 `\[□\]` 与已错失 `\[✕\]`\/`本步失效` 非货币 `预期收益` 仅兑现当轮揭晓，`摘要` 已写明除外，不提前写入正文、`<task_info>` 或选项）:/);

  // 4) 验证其余修改的骨架与微词条（阵营调停、违约追讨、护送突围、协同守防、平衡势力、契约漏洞）
  const multiComboStat = {
    ...baseStat,
    任务列表: {
      三镇契约与押运纠纷: { 状态: '进行中' },
      抵押账目与哨墙防线: { 状态: '进行中' },
    },
    事件: {
      任务情报板: {
        ...baseStat.事件.任务情报板,
        列表: [
          {
            id: 'q_s1',
            类别: '剧情任务',
            等级: 'B',
            标题: '三镇契约与押运纠纷',
            方式: '周旋',
            真相: '【阵营调停】【护送突围】[契约漏洞][平衡势力] 各方互相牵制。',
            预期收益: ['1', '2', '3', '4', '5', '6'],
          },
          {
            id: 'q_l1',
            类别: '本地主线',
            等级: 'C',
            标题: '抵押账目与哨墙防线',
            方式: '调查',
            真相: '【违约追讨】【协同守防】需要追回抵押线索并守住防线。',
            预期收益: ['1', '2', '3'],
          },
        ],
      },
    },
  };
  const multiPlot = renderEjs(multiComboStat, { source: plotTpl });
  assert.match(multiPlot, /【阵营调停】初段先说明委托方公开诉求/);
  assert.match(multiPlot, /【护送突围】[\s\S]*进入途中行进节点时再遭遇截击或接应变故/);
  assert.match(multiPlot, /【违约追讨】接取时提供争议条款、明面账目及抵押物初步追查线索（不直接透露最终去向）/);
  assert.match(multiPlot, /【协同守防】[\s\S]*各方人手与物资短缺（袭扰按时间窗或推进节点触发）/);
  assert.match(multiPlot, /\[平衡势力\]初段接触或交涉中显露各方互握的筹码与牵制关系（压制一方会导致另一方断供或敌对），基于委托诉求或 <user> 自身利益才维持各方共存并留有可行的让步、交换或担保路径，消灭一方或毁约会断绝渠道/);
  assert.match(multiPlot, /\[契约漏洞\][\s\S]*不直接写出隐藏条款内容，也不替 <user> 当场点破），由 <user> 主动追问、翻看或委托同行成员核对确认/);
  assert.doesNotMatch(multiPlot, /当场核验|初段交锋|严禁|务必|切勿|实锤|交底|直给|暗款|抖出|查核|待 <user>/);
});

test('建板防错增强回归：动态保留控制键、断后掩护本地化、灾变探索互斥击倒头目、奖励防具与基础品质及防矛盾规则', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updSrc = dual.entries['1'].content;

  // 1) 空壳板仅含 待重扫 时，进入仅含控制字段分支、不列出未触发控制键且末尾移除待重扫
  const emptyShellOut = renderEjs({
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: { 任务情报板: { 待重扫: { 楼层: '1', 消息数: '2' } } },
  }, { chat: new Array(3).fill({}), lastUserMessageId: 2, source: updSrc });
  assert.match(emptyShellOut, /仅含控制字段（禁止对其执行 `insert` 或 `replace`，无需再建空对象），分别用 `insert` 写入 `\/事件\/任务情报板` 下的 `区域键`/);
  assert.match(emptyShellOut, /未触发的控制键不预先创建空字段/);
  assert.match(emptyShellOut, /"op": "remove", "path": "\/事件\/任务情报板\/待重扫"/);
  assert.doesNotMatch(emptyShellOut, /「意向」|「忽略」|「已兑现」|「已失效」|「上次重扫日」/);

  // 2) 混合 replace/insert 分支：自动保留 事件链配置 与未知扩展键，同时排除同轮消费的单次 关注方向（防与 remove 冲突）
  const mixedCtrlOut = renderEjs({
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: {
      任务情报板: {
        区域键: '艾瑟嘉德',
        关注方向: { 文本: '清理下水道', 模式: 'once' },
        事件链配置: { ev_demo: { active: true, title: '旧城暗涌' } },
        自定义扩展: { v: 1 },
      },
    },
  }, { source: updSrc });
  assert.match(mixedCtrlOut, /对已存在键（`区域键`）用 `replace`、对缺失键（`区域`、`更新日`、`列表`）用 `insert`/);
  assert.match(mixedCtrlOut, /已有控制键「事件链配置」「自定义扩展」未涉及本轮定向更新时保持原样（禁止覆写或误删），其余未触发控制键不预先创建空字段/);
  assert.doesNotMatch(mixedCtrlOut, /已有控制键[^；]*「关注方向」/, '同轮消费移除的单次关注方向不得再出现在保留清单中');
  assert.match(mixedCtrlOut, /"op": "remove", "path": "\/事件\/任务情报板\/关注方向"/);

  // 3) 全新 init 同样提醒不预先创建空控制字段，且包含薄引子自然结算品质上限、禁系统层级术语、禁跨镇串联与防词条矛盾约束
  const freshInitOut = renderEjs({
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: {},
  }, { source: updSrc });
  assert.match(freshInitOut, /未触发的控制键不预先创建空字段/);
  assert.match(freshInitOut, /品质按任务等级封顶（D普通\/C优良\/B稀有\/A史诗\/S传说；D 级禁用武器、防具、饰品与图纸，C 级禁用武器、防具与装备图纸，D~B 级禁用技能书；单条本地主线成品装备至多 1 件，支线禁用武器、防具与饰品）/);
  assert.match(freshInitOut, /条件字段（`时限`）: 仅当存在明确外部截止节点.*同批带 `时限` 的总数控制在 0~2 条/);
  // 老档支线任务 1/2 栏品质推断与前端兼容保持一致（第 1 栏原等级、第 2 栏降 1 档最低普通）
  assert.equal(classifyRewardSlot('未知素材×1', { rank: 'B', category: '支线任务', slot: 1, totalSlots: 2 }).tier, 'rare');
  assert.equal(classifyRewardSlot('药剂补给×2', { rank: 'B', category: '支线任务', slot: 2, totalSlots: 2 }).tier, 'uncommon');
  assert.equal(classifyRewardSlot('未知素材×1', { rank: 'C', category: '支线任务', slot: 1, totalSlots: 2 }).tier, 'uncommon');
  assert.equal(classifyRewardSlot('药剂补给×2', { rank: 'C', category: '支线任务', slot: 2, totalSlots: 2 }).tier, 'common');
  assert.equal(classifyRewardSlot('药剂补给×2', { rank: 'D', category: '支线任务', slot: 2, totalSlots: 2 }).tier, 'common');
  assert.match(freshInitOut, /及「一层\/二层\/C级」等系统等级或生命层级术语/);
  assert.match(freshInitOut, /新建任务不得复述词条内容，也不得与已有词条现状相矛盾/);
  assert.match(freshInitOut, /设在当前驻地或直接相邻的周边区域，禁止用 `→` 串联多站路线或生成远在其他大区的任务/);

  // 4) 骨架/微词条目录同步（21 骨架无 scope、灾变探索与击倒头目互斥），且建板轮不再输出旧骨架轮盘
  const rearSk = SKELETON_CATALOG.find((s) => s.tag === '断后掩护');
  const disasterSk = SKELETON_CATALOG.find((s) => s.tag === '灾变探索');
  assert.equal(rearSk?.scope, undefined);
  assert.equal(disasterSk?.incompatMicros.includes('击倒头目'), true);
  assert.doesNotMatch(freshInitOut, /骨架与词条:|本轮本地主线推荐：/);

  // 确定性互斥过滤：通过 qa_event_hooks 传入 灾变探索 + [击倒头目, 遵守禁忌]，必须剔除 击倒头目、保留 遵守禁忌
  const hookMutexOut = renderEjs({
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: {
      任务情报板: {
        区域键: '艾瑟嘉德',
        区域: '艾瑟嘉德',
        列表: [
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '杂务一', 预期收益: ['50Z'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '杂务二', 预期收益: ['50Z'] },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '杂务三', 预期收益: ['50Z'] },
          { id: 's4', 类别: '支线任务', 等级: 'D', 标题: '杂务四', 预期收益: ['50Z'] },
        ],
      },
    },
  }, {
    eventHooks: {
      ev_crack: {
        active: true,
        title: '裂隙涌动',
        skeleton: '灾变探索',
        micros: ['击倒头目', '遵守禁忌'],
      },
    },
    source: updSrc,
  });
  assert.match(hookMutexOut, /「裂隙涌动」：微词条核对：\[遵守禁忌\]/);
  assert.doesNotMatch(hookMutexOut, /「裂隙涌动」[^\n]*\[击倒头目\]/, '事件链定制接入同样必须过滤灾变探索与击倒头目互斥项');
  // 非建板轮 剧情追加 统一走薄引子规格（对象/数组路径、短标题、省略真相与预期收益）
  assert.match(hookMutexOut, /剧情追加:[\s\S]*按目标地（限邻近区域）上限定级（未标上限时最高 A 级），只写薄引子字段 `id`\/`类别`（本地主线 D~S 级 \/ 支线任务 D~B 级）\/`等级`\/`标题`（5~10 字日式西幻白话短语，禁用古风四字格与「与\/和\/及\/、」并列）\/`方式`\/`引导`\/`地点`\/`摘要`（写清起因、当地切口与明面报酬方向，不预写幕后结局，省略 `真相` 与 `预期收益`），本地主线附 `更新日`/);
  const activeHookOut = renderEjs({
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    任务列表: { 杂务一: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '艾瑟嘉德',
        区域: '艾瑟嘉德',
        列表: [
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '杂务一', 预期收益: ['50Z', '面包'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '杂务二', 预期收益: ['50Z', '面包'] },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '杂务三', 预期收益: ['50Z', '面包'] },
          { id: 's4', 类别: '支线任务', 等级: 'D', 标题: '杂务四', 预期收益: ['50Z', '面包'] },
        ],
      },
    },
  }, { source: updSrc });
  assert.match(activeHookOut, /剧情追加:[\s\S]*只写薄引子字段 `id`\/`类别`（本地主线 D~S 级 \/ 支线任务 D~B 级）/);

  // 5) 前端脏 生成偏好 自愈（historyStats 按真实运行顺序：新→旧倒序）：
  //    支持原始非对象 / null / [] / 数字 / 空对象 / 未知键对象 / 非法校验对象，支持跨多轮跳过脏层无损还原，且不复活已清空默认态
  const pureAdvObj = serializeQuestGenPrefs(PREF_PRESETS.find((p) => p.key === 'pure_adventure').prefs);
  const actionCraftPrefs = PREF_PRESETS.find((p) => p.key === 'action_craft').prefs;
  const actionCraftObj = serializeQuestGenPrefs(actionCraftPrefs);
  const prevWithPrefs = {
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-14日' },
    事件: { 任务情报板: { 生成偏好: pureAdvObj } },
  };
  const makeCorrupted = (badVal, day = '复兴纪元488年-3月-15日') => ({
    世界: { 地点: '艾瑟嘉德', 时间: day },
    事件: {
      任务情报板: {
        区域键: '艾瑟嘉德',
        区域: '艾瑟嘉德',
        生成偏好: badVal,
        列表: [{ id: 's1', 类别: '支线任务', 等级: 'D', 标题: '采草', 预期收益: ['100Z'] }],
      },
    },
  });
  const corruptedStat = makeCorrupted('明面目标直推');
  // 真实新→旧倒序 [corruptedStat, prevWithPrefs]：还原上一楼层偏好且不被默认播种覆盖
  assert.equal(hasPendingMaintenance(corruptedStat, { historyStats: [corruptedStat, prevWithPrefs] }), true);
  const restored = maintainQuestBoard(corruptedStat, {
    historyStats: [corruptedStat, prevWithPrefs],
    defaultGenPrefs: actionCraftPrefs,
    seedGenPrefs: true,
  });
  assert.deepEqual(restored.stat['事件']['任务情报板']['生成偏好'], pureAdvObj, '应从上一楼层无损恢复原生成偏好对象，不被本地默认覆盖');

  // 跨两轮脏偏好（中间夹一层同样脏值）：应跳过脏层还原再上一层的合法偏好
  const midCorrupted = makeCorrupted({ 风格: '明面直推' }, '复兴纪元488年-3月-15日');
  const latestCorrupted = makeCorrupted('明面目标直推', '复兴纪元488年-3月-16日');
  const restoredAcrossTwo = maintainQuestBoard(latestCorrupted, {
    historyStats: [latestCorrupted, midCorrupted, prevWithPrefs],
  });
  assert.deepEqual(restoredAcrossTwo.stat['事件']['任务情报板']['生成偏好'], pureAdvObj, '应跨过连续脏层还原更早合法偏好');

  // 中间存在用户已清空默认态层时，不得越过该层复活更久远的旧偏好
  const prevDefault = { 世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' }, 事件: {} };
  const cleanedNotRevived = maintainQuestBoard(latestCorrupted, {
    historyStats: [latestCorrupted, prevDefault, prevWithPrefs],
    defaultGenPrefs: actionCraftPrefs,
    seedGenPrefs: false,
  });
  assert.equal(Object.prototype.hasOwnProperty.call(cleanedNotRevived.stat['事件']['任务情报板'], '生成偏好'), false, '遇到已清空默认态层应停止回溯并删除脏值');

  // 各类脏值（null / [] / 数字 / {} / 未知键对象 / 四类全 off 非法对象）在无历史偏好 + seedGenPrefs=true 时清脏并自动播种
  const allOffBad = { groups: { combat: 'off', craft: 'off', explore: 'off', mystery: 'off' } };
  for (const badVal of [null, [], 123, {}, { 风格: '明面直推' }, allOffBad]) {
    const sBad = makeCorrupted(badVal);
    assert.equal(hasPendingMaintenance(sBad, { historyStats: [sBad] }), true, `脏值 ${JSON.stringify(badVal)} 必须触发维护`);
    const seeded = maintainQuestBoard(sBad, {
      historyStats: [sBad],
      defaultGenPrefs: actionCraftPrefs,
      seedGenPrefs: true,
    });
    assert.deepEqual(seeded.stat['事件']['任务情报板']['生成偏好'], actionCraftObj, `脏值 ${JSON.stringify(badVal)} 清理后应允许播种本地默认`);
  }

  // 无历史层（仅当前层）且前序维护会改写 cur（如补齐区域访问日）时，不得误把原始 stat 当成 prevStat
  const soloBad = makeCorrupted('明面目标直推');
  const soloCleaned = maintainQuestBoard(soloBad, { historyStats: [soloBad], seedGenPrefs: false });
  assert.equal(Object.prototype.hasOwnProperty.call(soloCleaned.stat['事件']['任务情报板'], '生成偏好'), false, '无历史层时不得自引用且应清除脏值');
});

test('Token 精简与精准门控全覆盖回归（第1~10项）：词条两档、日记三分流、三档主线支线、强沉浸紧凑目录、笔记单路径、预计算折损、100档契约裁剪与refill伏笔门控', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updSrc = dual.entries['1'].content;
  const countBold = (txt) => (txt.match(/\*\*[^*\n]+\*\*/g) || []).length;

  const baseItems = [
    { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '黑潮商路的断链', 方式: '调查', 引导: '在码头旧账房私下打听', 摘要: '两艘运银船失踪。', 真相: '【悬疑反转】[核实真伪] 副会长偷换舱单。', 更新日: '复兴纪元488年-4月-10日', 预期收益: ['史诗罗盘 ×1', '稀有海图 ×1', '稀有印章 ×1', '800Z', '干粮 ×3', '人情 ×1'] },
    { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '旧磨坊的夜半钟声', 方式: '委托', 引导: '公告板张贴', 摘要: '水力磨坊午夜自行启动。', 真相: '【异常处置】[遵守禁忌] 地下晶脉波动。', 更新日: '复兴纪元488年-4月-12日', 预期收益: ['优良扳手 ×1', '晶砂 ×2', '300Z'] },
    { id: 'q3', 类别: '本地主线', 等级: 'C', 标题: '失踪的测绘员', 方式: '调查', 引导: '灯塔酒馆打听', 摘要: '测绘师未按期归来。', 真相: '【拼图寻踪】困在南岬暗礁洞。', 更新日: '复兴纪元488年-4月-12日', 预期收益: ['海图尺 ×1', '药膏 ×2', '260Z'] },
    { id: 'q4', 类别: '支线任务', 等级: 'C', 标题: '采集潮间带银藻', 方式: '委托', 引导: '炼金铺柜台', 摘要: '收集六束新鲜银藻。', 预期收益: ['200Z', '药水 ×2'] },
    { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '清剿码头仓鼠群', 方式: '悬赏', 引导: '南区公告板', 摘要: '清理粮仓鼠患。', 预期收益: ['120Z', '面粉券 ×1'] },
  ];

  const makeStat = (overrides = {}) => ({
    主角: { 等级: 5 },
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {},
    关系列表: {
      林薇: { 好感度: 100, 在场: true, 命定契约: false, 生命层级: '三层', 背景故事: '并肩同行。' },
      艾拉: { 好感度: 100, 在场: true, 命定契约: true, 生命层级: '四层', 背景故事: '曾立契约。' },
    },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        更新日: '复兴纪元488年-4月-14日',
        区域访问日: { 风语港: '复兴纪元488年-4月-14日' },
        列表: JSON.parse(JSON.stringify(baseItems)),
        余波: { 风语港: ['[绿]【商船云集】货栈供应充裕。', '[黄]【海运延误】北线保费上浮。'] },
      },
    },
    ...overrides,
  });

  // 1) 日常 0 任务闲聊：协议省略后台推演句、状态省略默认数组与0键、词条走轻守门档、plot无层级护栏
  const idleStat = makeStat();
  const idlePlot = renderEjs(idleStat, { source: plotSrc });
  const idleUpd = renderEjs(idleStat, { source: updSrc });
  assert.equal(countBold(idlePlot), 0);
  assert.equal(countBold(idleUpd), 1);
  assert.doesNotMatch(idlePlot, /层级护栏:/);
  assert.doesNotMatch(idleUpd, /都属于后台推演指令/);
  assert.doesNotMatch(idleUpd, /列表形态：数组|已兑现键：0|已失效键：0/);
  assert.match(idleUpd, /绿安定\/黄隐患或暗面渗透\/红危机动荡；限时在色阶后附 `\[至YYYY年-M月-D日\]`/);
  assert.match(idleUpd, /常驻最多 3 条、超出替换最旧项/);
  assert.match(idleUpd, /支线任务、日常琐事与局部单点的短期异动不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);
  assert.doesNotMatch(idleUpd, /传闻、前兆、倒计时预告、征召令/);
  assert.doesNotMatch(idleUpd, /无需口头声明即|仅遇|按实结算/, '审校收口后不得出现半文言或公文缩略回潮');

  // 1b) all 角色 0 任务闲聊 + 非默认对象列表与非零已兑现/已失效键状态栏恢复显示
  const idleAll = renderEjs(idleStat, { source: ejsSource });
  assert.equal(countBold(idleAll), 1);
  assert.doesNotMatch(idleAll, /层级护栏:/);
  const nonDefaultMetaStat = makeStat({
    事件: {
      任务情报板: {
        ...makeStat().事件.任务情报板,
        列表: { q4: baseItems[3], q5: baseItems[4], q2: baseItems[1], q3: baseItems[2] },
        已兑现: { q2: [3] },
        已失效: { q2: [2] },
      },
    },
  });
  const nonDefaultMetaUpd = renderEjs(nonDefaultMetaStat, { source: updSrc });
  assert.match(nonDefaultMetaUpd, /列表形态：对象/);
  assert.match(nonDefaultMetaUpd, /已兑现键：1/);
  assert.match(nonDefaultMetaUpd, /已失效键：1/);

  // 2) 纯支线推进：支线轻版收益边界/委托权责/完结移出 + side_only 日记 + 轻守门词条
  const sideStat = makeStat({ 任务列表: { 采集潮间带银藻: { 状态: '进行中' } } });
  const sidePlot = renderEjs(sideStat, { source: plotSrc });
  const sideUpd = renderEjs(sideStat, { source: updSrc });
  assert.equal(countBold(sidePlot), 0);
  assert.equal(countBold(sideUpd), 1);
  assert.match(sidePlot, /支线按原等级封顶（D普通\/C优良\/B稀有）/);
  assert.doesNotMatch(sidePlot, /第 1 栏核心品质可\+1 档|划除第 1 栏核心奖励/);
  assert.match(sidePlot, /委托权责: 个人装备、常规药水与采集耗费默认自备或计入报酬.*按实际花费结算/);
  assert.doesNotMatch(sidePlot, /指定赊账、调拨凭证/);
  assert.match(sideUpd, /任务日记: 普通采集交付、常规移动或一般战斗支线不写日记/);
  assert.doesNotMatch(sideUpd, /带 `日记续写索引` 时改为按该条 `续写Patch` 追加续篇|以变形、宠物或伪装身份/);
  assert.match(sideUpd, /完结移出: 支线任务完结或彻底失败移出/);
  assert.doesNotMatch(sideUpd, /如果剧情或本地主线按普通完成结案/);
  assert.match(sideUpd, /品质与货币沿用<技能装备道具生成规则>与<经济价格指南>/, '双条目常规轮须保留装备与经济规则引用');
  assert.match(sideUpd, /支线任务、日常琐事与局部单点的短期异动不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);

  // 2b) 支线 + 板上事件链同场活跃时，完结移出不走纯支线分支
  const sidePlusChainStat = makeStat({
    任务列表: { 采集潮间带银藻: { 状态: '进行中' }, 钟楼暗语: { 状态: '进行中' } },
  });
  sidePlusChainStat.事件.任务情报板.列表.push({
    id: 'ec1',
    类别: '剧情任务',
    等级: 'B',
    标题: '【事件链】钟楼暗语',
    方式: '调查',
    预期收益: [],
  });
  const sidePlusChainUpd = renderEjs(sidePlusChainStat, { source: updSrc });
  assert.match(sidePlusChainUpd, /完结移出: 任务圆满完结/);

  // 3) 纯本地主线推进（无历史笔记、无历史日记）：允许自然延伸至邻镇或相邻区域并跨地更新地点，但仍跳过旧剧情5天/10天/+1档，笔记走首轮无改判/单支新建路径，日记省略续写Patch，完整档词条
  const localStat = makeStat({ 任务列表: { 旧磨坊的夜半钟声: { 状态: '进行中' } } });
  localStat.事件.任务情报板.笔记 = { other_old: { c1: { 来源: '旧人', 标签: '旧线索', 状态: '备忘', 内容: '旧记录' } } };
  const localPlot = renderEjs(localStat, { source: plotSrc });
  const localUpd = renderEjs(localStat, { source: updSrc });
  assert.equal(countBold(localPlot), 0);
  assert.equal(countBold(localUpd), 1);
  assert.match(localPlot, /防早泄与步幅:/);
  assert.match(localPlot, /自由生长:/);
  assert.match(localPlot, /演化与完结:/);
  assert.doesNotMatch(localPlot, /已接取的剧情任务跨城多线推进|放宽到 10 天|动态刷新该条 `时限` 与 `地点`|第 1 栏核心品质可\+1 档/);
  assert.match(localUpd, /已接取后进展、状态、目标与时限只更新 `\/任务列表\/<任务名>` 既有字段/);
  assert.match(localUpd, /折损与失效: 本地主线（1 核心 \/ 2 中坚 \/ 3 基础）/);
  assert.doesNotMatch(localUpd, /剧情 1 核心 \/ 2~3 中坚|剧情外另行设法追回/);
  assert.match(localUpd, /本轮新建笔记用 `insert \/事件\/任务情报板\/笔记\/<笔记键>` 写入 `\{ "c1": \{ \.\.\. \} \}`/);
  assert.doesNotMatch(localUpd, /已有任务键时禁止整块 `replace`|实际用完后标注 `用完: true`|后续出现反证仍可改判/);
  assert.doesNotMatch(localUpd, /带 `日记续写索引` 时改为按该条 `续写Patch` 追加续篇/);
  assert.match(localUpd, /传闻、前兆、倒计时预告、征召令/, '本地主线活跃必须升级为完整档词条规则');

  // 3b) 行动笔记全已有桶（含已有行恢复完整四态）与混合桶（有桶 + 无桶）分支覆盖
  const allBucketsNotesStat = makeStat({ 任务列表: { 旧磨坊的夜半钟声: { 状态: '进行中' } } });
  allBucketsNotesStat.事件.任务情报板.笔记 = {
    q2: { c1: { 来源: '老磨坊主', 标签: '午夜钟响', 状态: '备忘', 内容: '半月来每逢午夜水车自转' } },
  };
  const allBucketsUpd = renderEjs(allBucketsNotesStat, { source: updSrc });
  assert.match(allBucketsUpd, /路径：已有任务键时禁止整块 `replace`/);
  assert.doesNotMatch(allBucketsUpd, /未建立任务键时 `insert` 写入/);
  assert.match(allBucketsUpd, /实际用完后标注 `用完: true`/);
  assert.match(allBucketsUpd, /后续出现反证仍可改判 `已推翻`/);

  const mixedBucketsNotesStat = makeStat({
    任务列表: { 旧磨坊的夜半钟声: { 状态: '进行中' }, 失踪的测绘员: { 状态: '进行中' } },
  });
  mixedBucketsNotesStat.事件.任务情报板.笔记 = {
    q2: { c1: { 来源: '老磨坊主', 标签: '午夜钟响', 状态: '备忘', 内容: '半月来每逢午夜水车自转' } },
  };
  const mixedBucketsUpd = renderEjs(mixedBucketsNotesStat, { source: updSrc });
  assert.match(mixedBucketsUpd, /未建立任务键时 `insert` 写入 `\{ "c1": \{ \.\.\. \} \}`；已有任务键时禁止整块 `replace`/);

  // 4) 纯羁绊 100 档进行中（未缔结契约 vs 已缔结契约）：bond_only 日记 + 强沉浸紧凑目录 + 暂缓见闻 + 契约分支裁剪 + 轻守门词条
  const bondUncontracted = makeStat();
  bondUncontracted.事件.任务情报板.羁绊 = {
    解锁50: ['林薇'],
    进行中: { 角色: '林薇', 档位: 100, 类型: '终章', 标题: '星轨之约', 阶段: '开端' },
  };
  const bondPlotNoC = renderEjs(bondUncontracted, { source: plotSrc });
  const bondUpdNoC = renderEjs(bondUncontracted, { source: updSrc });
  assert.equal(countBold(bondPlotNoC), 0);
  assert.equal(countBold(bondUpdNoC), 1);
  assert.match(bondPlotNoC, /在板可接（当前优先角色终章，不主动展开；仅 <user> 主动查问时按原标题与渠道回应，不改名重编）: \[剧情\|B\|非公开\] 黑潮商路的断链/);
  assert.doesNotMatch(bondPlotNoC, /两艘运银船失踪/, '强沉浸紧凑目录不展开未提及任务摘要');
  assert.match(bondPlotNoC, /与原版「命定契约」解耦（不得把命定契约设为 true）/);
  assert.doesNotMatch(bondPlotNoC, /已缔结契约时只单向追加专属演出|通过外力或契约升到 100/);
  assert.match(bondUpdNoC, /行动笔记: 仅面向下方列出的角色羁绊终章线；/, '纯 100 档羁绊轮行动笔记适用范围须与下方羁绊对象一致');
  assert.match(bondUpdNoC, /任务日记: 仅在角色「林薇」的 100 档羁绊专属线正式结案时写入/);
  assert.doesNotMatch(bondUpdNoC, /普通采集交付支线不写日记|以变形、宠物或伪装身份/);
  assert.doesNotMatch(bondUpdNoC, /旅途见闻:/, '100 档羁绊进行中应暂缓旅途见闻');
  assert.match(bondUpdNoC, /支线任务、日常琐事与局部单点的短期异动不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);

  // 已缔结契约的 100 档应保留契约专属分支；且提及具体在板任务时自动升格展示完整详情
  const bondContracted = makeStat();
  bondContracted.事件.任务情报板.羁绊 = {
    解锁50: ['艾拉'],
    进行中: { 角色: '艾拉', 档位: 100, 类型: '终章', 标题: '晨光誓言', 阶段: '代价与抉择' },
  };
  const mentionChat = [{ is_user: true, mes: '顺便打听一下黑潮商路的断链。' }];
  const bondPlotC = renderEjs(bondContracted, { source: plotSrc, chat: mentionChat, lastUserMessageId: 0 });
  assert.match(bondPlotC, /已缔结契约时只单向追加专属演出/);
  assert.match(bondPlotC, /如果好感度是通过外力或契约升到 100/);
  assert.match(bondPlotC, /黑潮商路的断链[\s\S]*两艘运银船失踪/, '强沉浸期主动提及在板任务时仍自动升格展示详情');

  // 4b) 支线 + 羁绊同场活跃时，任务日记升格为 full（同时覆盖常规支线与角色羁绊结案）
  const bondPlusSideStat = JSON.parse(JSON.stringify(bondUncontracted));
  bondPlusSideStat.任务列表 = { 采集潮间带银藻: { 状态: '进行中' } };
  const bondPlusSideUpd = renderEjs(bondPlusSideStat, { source: updSrc });
  assert.match(bondPlusSideUpd, /常规任务以 <user> 第一人称及人设口吻书写；「林薇」羁绊线结案见后文/);

  // 4c) 城镇 100 档羁绊期间用户泛问公告板/委托时，当轮自动豁免紧凑折叠并展开完整目录
  const askBoardChat = [{ is_user: true, mes: '我去公会看看公告板上最近有什么委托。' }];
  const bondAskBoardPlot = renderEjs(bondUncontracted, { source: plotSrc, chat: askBoardChat, lastUserMessageId: 0 });
  assert.match(bondAskBoardPlot, /两艘运银船失踪/, '城镇强沉浸期主动查公告板应临时展开完整目录防止脑补');
  assert.doesNotMatch(bondAskBoardPlot, /当前优先角色终章，不主动展开/);

  // 5) 外部主线事件、yieldMainBoard Hook 与隔绝环境：均启用紧凑在板目录，主线事件暂停旅途见闻；间章期保持完整在板目录
  const mainEvStat = makeStat();
  mainEvStat.事件.开启 = true;
  mainEvStat.事件.结束 = false;
  mainEvStat.事件.标题 = '猩红潮汐之夜';
  mainEvStat.事件.阶段 = '第二阶段';
  const mainEvPlot = renderEjs(mainEvStat, { source: plotSrc });
  const mainEvUpd = renderEjs(mainEvStat, { source: updSrc });
  assert.match(mainEvPlot, /在板可接（当前优先进行中主线事件，不主动展开/);
  assert.doesNotMatch(mainEvUpd, /旅途见闻:/, '外部主线事件进行中应暂缓旅途见闻');

  const hookYieldPlot = renderEjs(makeStat(), {
    source: plotSrc,
    eventHooks: { crimson_arc: { active: true, title: '绯红祭典', stage: '初夜', yieldMainBoard: true } },
  });
  assert.match(hookYieldPlot, /在板可接（当前优先进行中主线事件，不主动展开/);

  const isolatedStat = makeStat({ 世界: { 地点: '风语港-地下密室', 时间: '复兴纪元488年-4月-14日 深夜' } });
  const isolatedPlot = renderEjs(isolatedStat, { source: plotSrc, chat: askBoardChat, lastUserMessageId: 0 });
  assert.match(isolatedPlot, /在板可接（当前处于隔绝环境，不主动展开；仅回到城镇或 <user> 主动查问时按原标题与渠道回应，不改名重编）:/);
  assert.doesNotMatch(isolatedPlot, /两艘运银船失踪/, '隔绝环境即使提及公告板字眼也保持紧凑目录');

  const interludeStat = makeStat();
  interludeStat.事件.任务情报板.导演状态 = { 间章至消息数: 20 };
  const interludePlot = renderEjs(interludeStat, { source: plotSrc, chat: [{ is_user: true, mes: '休息会儿' }], lastUserMessageId: 0 });
  assert.match(interludePlot, /两艘运银船失踪/, '间章期不得折叠在板可接目录');

  // 6) 全部活跃任务均已输出预抽定失效Patch时省略手工比例表；若处于 failClose/warningOnly（无预抽定失效Patch）则回落到完整折损表避免空洞回指
  const advStat = makeStat({
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-22日 上午' },
    任务列表: { 黑潮商路的断链: { 状态: '进行中', 进展: '[复兴纪元488年-4月-10日] 刚接下线索。' } },
  });
  const advUpd = renderEjs(advStat, { source: updSrc });
  assert.match(advUpd, /都属于后台推演指令/, 'advance 轮协议必须恢复后台推演指令句');
  assert.match(advUpd, /按下方预抽定的 `失效Patch` 写入/);
  assert.match(advUpd, /如果本轮跳过搁置演进但正文发生实时失误，按轻重划除相应未兑现栏位/);
  assert.doesNotMatch(advUpd, /轻度折损划除|中度折损划除|重度折损/, '全部活跃任务已预抽定失效栏号时省略手工比例表');

  const advFailCloseStat = makeStat({
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-5月-20日 上午' },
    任务列表: { 黑潮商路的断链: { 状态: '进行中', 进展: '[复兴纪元488年-4月-10日] 一直搁置。' } },
  });
  advFailCloseStat.事件.任务情报板.列表[0].时限 = '复兴纪元488年-4月-28日';
  advFailCloseStat.事件.任务情报板.已失效 = { q1: [1, 2, 3, 4] };
  const advFailCloseUpd = renderEjs(advFailCloseStat, { source: updSrc });
  assert.match(advFailCloseUpd, /彻底失败（剩余全失效：/);
  assert.match(advFailCloseUpd, /轻度折损划除/, '处于彻底失败/无预抽定失效Patch演进态时必须回落完整折损表，防止空洞回指');
  assert.doesNotMatch(advFailCloseUpd, /按下方预抽定的 `失效Patch` 写入/);

  // 6b) warningOnly（未过时限进入止损边缘）与多条活跃主线仅部分待演进，均须回落完整折损表
  const advWarnOnlyStat = makeStat({
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-22日 上午' },
    任务列表: { 黑潮商路的断链: { 状态: '进行中', 进展: '[复兴纪元488年-4月-10日] 一直搁置。' } },
  });
  advWarnOnlyStat.事件.任务情报板.列表[0].时限 = '复兴纪元488年-4月-28日';
  advWarnOnlyStat.事件.任务情报板.已失效 = { q1: [1, 2, 3, 4, 6] };
  const advWarnOnlyUpd = renderEjs(advWarnOnlyStat, { source: updSrc });
  assert.match(advWarnOnlyUpd, /局势已到止损边缘但未过时限，暂不新增失效栏位/);
  assert.match(advWarnOnlyUpd, /轻度折损划除/, 'warningOnly 未输出失效Patch时必须回落完整折损表');

  const advPartialStat = makeStat({
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-22日 上午' },
    任务列表: {
      黑潮商路的断链: { 状态: '进行中', 进展: '[复兴纪元488年-4月-10日] 刚接下线索。' },
      旧磨坊的夜半钟声: { 状态: '进行中', 进展: '[复兴纪元488年-4月-21日] 正在排查水车。' },
    },
  });
  const advPartialUpd = renderEjs(advPartialStat, { source: updSrc });
  assert.match(advPartialUpd, /轻度折损划除/, '存在未到演进节点的另一条活跃主线时必须保留完整折损表');

  // 7) 第 10 项：假象余震下线后 refill 永不输出稀缺伏笔槽，且按板上保留主线数量动态收敛配额（>=2 条收敛为 1~2 条，<2 条给 2~3 条）
  const refill2LocalStat = makeStat();
  refill2LocalStat.事件.任务情报板.列表 = [
    JSON.parse(JSON.stringify(baseItems[1])),
    JSON.parse(JSON.stringify(baseItems[2])),
  ];
  const refill2LocalUpd = renderEjs(refill2LocalStat, { source: updSrc });
  assert.match(refill2LocalUpd, /补足空缺/);
  assert.match(refill2LocalUpd, /本地主线（1~2 条，D~S 级，起始本区）:/);
  assert.doesNotMatch(refill2LocalUpd, /稀缺伏笔槽/);

  const refill1LocalStat = makeStat();
  refill1LocalStat.事件.任务情报板.列表 = [
    JSON.parse(JSON.stringify(baseItems[1])),
    JSON.parse(JSON.stringify(baseItems[3])),
  ];
  const refill1LocalUpd = renderEjs(refill1LocalStat, { source: updSrc });
  assert.match(refill1LocalUpd, /补足空缺/);
  assert.match(refill1LocalUpd, /本地主线（2~3 条，D~S 级，起始本区）:/);
  assert.doesNotMatch(refill1LocalUpd, /稀缺伏笔槽/, '假象余震下线后 refill 均不再输出稀缺伏笔槽');
});

test('行动立场三档隔离、双向词条棋盘、渠道松绑与 rescan 刷新未接取旧剧情回归', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updSrc = dual.entries['1'].content;

  // 1) normalizeQuestStance & setQuestStance 仅存当前存档，默认态清键不留脏字段
  assert.equal(normalizeQuestStance(undefined), 'auto');
  assert.equal(normalizeQuestStance(''), 'auto');
  assert.equal(normalizeQuestStance('地下与反派'), 'underworld');
  assert.equal(normalizeQuestStance('反派'), 'underworld');
  assert.equal(normalizeQuestStance('常规秩序'), 'order');
  assert.equal(normalizeQuestStance('未知乱写'), 'auto');

  const baseStat = {
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-4月-14日' },
    命运点数: 300,
    事件: { 任务情报板: { 区域键: '铁炉堡', 区域: '铁炉堡', 列表: [] } },
  };
  const setUnder = setQuestStance(baseStat, 'underworld');
  assert.equal(setUnder.stat.事件.任务情报板.行动立场, 'underworld');
  assert.equal(readState(setUnder.stat).questBoard.stance, 'underworld');
  const setAuto = setQuestStance(setUnder.stat, 'auto');
  assert.equal(Object.prototype.hasOwnProperty.call(setAuto.stat.事件.任务情报板, '行动立场'), false, '恢复随人设自动时应移除冗余键');
  assert.equal(readState(setAuto.stat).questBoard.stance, 'auto');

  // 2) 三档立场（auto / order / underworld）建板渲染对比：渠道切换、双向词条、支线解放与 plot 轻透传
  const initOrderUpd = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: { 任务情报板: { 行动立场: 'order' } },
  }, { source: updSrc });
  const initOrderPlot = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: { 任务情报板: { 行动立场: 'order' } },
  }, { source: plotSrc });
  assertCleanOutput(initOrderUpd, 'stance-order-upd');
  assert.match(initOrderUpd, /立场视角（常规秩序）:/);
  assert.match(initOrderUpd, /至多 1 条从当前驻地现有 `\[黄\]\/\[红\]` 词条矛盾中衍生委托或线索/);
  assert.doesNotMatch(initOrderUpd, /｜黑市\/地下或主动机会/);
  assert.doesNotMatch(initOrderPlot, /刷新情报板，正文氛围自然呼应/);

  const initAutoUpd = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: {},
  }, { source: updSrc });
  assertCleanOutput(initAutoUpd, 'stance-auto-upd');
  assert.match(initAutoUpd, /立场视角（随人设自动）:/);
  assert.match(initAutoUpd, /地下、反派或掠夺视角可以把 `\[绿\]` 词条作为掠夺或渗透目标/);
  assert.match(initAutoUpd, /不限品类，结合上方立场视角、当地风土与独立切面自由取材（不堆砌同类采集或跑腿）/);
  assert.doesNotMatch(initAutoUpd, /｜常规公开（/, 'auto 档不应在每条推荐组合重复膨胀短签');

  const initUnderUpd = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: { 任务情报板: { 行动立场: 'underworld' } },
  }, { source: updSrc });
  const initUnderPlot = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: { 任务情报板: { 行动立场: 'underworld' } },
  }, { source: plotSrc });
  assertCleanOutput(initUnderUpd, 'stance-underworld-upd');
  assert.doesNotMatch(initUnderPlot, /\/事件\/任务情报板/, 'plot 剧情引导条不应泄漏变量路径');
  assert.match(initUnderUpd, /立场视角（地下与反派）:/);
  assert.doesNotMatch(initUnderUpd, /｜黑市\/地下或主动机会（悬赏\/周旋\/探索\/危机）|｜黑市接洽或主动机会（周旋\/悬赏\/探索\/危机）/);
  assert.match(initUnderUpd, /已有控制键「行动立场」未涉及本轮定向更新时保持原样/);
  assert.match(initUnderPlot, /本轮按地下与反派立场刷新情报板，正文氛围自然呼应/);
  assert.equal((initUnderPlot.match(/\*\*[^*]+\*\*/g) || []).length, 0);

  // 非建板轮（maintain）下 plot 严格 0 额外立场透传
  const maintainUnderPlot = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        行动立场: 'underworld',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '黑市秘藏', 方式: '周旋', 引导: '码头地下渠道中间人', 摘要: '暗中交易。', 预期收益: ['金币 ×100'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '城门巡查', 方式: '委托', 引导: '地下城入口公告板', 摘要: '常规巡逻。', 预期收益: ['金币 ×40'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '夜探旧墓', 方式: '探索', 引导: '墓园西墙戒备漏洞', 摘要: '无人看守。', 预期收益: ['骨粉 ×2'] },
        ],
      },
    },
  }, { source: plotSrc });
  assert.doesNotMatch(maintainUnderPlot, /刷新情报板，正文氛围自然呼应/);
  // 渠道前后端同源校验：地下渠道/戒备漏洞/summary 黑市中间人判非公开；显式公开告示（地下城入口公告板、市政布告清剿黑市、公告板清理暗渠）不被误杀
  assert.match(maintainUnderPlot, /\[主线\|C\|非公开\] 黑市秘藏/);
  assert.match(maintainUnderPlot, /\[支线\|D\|公开\] 城门巡查/);
  assert.match(maintainUnderPlot, /\[支线\|D\|非公开\] 夜探旧墓/);
  assert.equal(classifyQuestChannel('悬赏', '码头地下渠道中间人', '黑市悬赏').channelType, 'private');
  assert.equal(classifyQuestChannel('委托', '地下城入口公告板', '清理史莱姆').channelType, 'public');
  assert.equal(classifyQuestChannel('悬赏', '墓园西墙戒备漏洞', '趁夜潜入').channelType, 'private');
  assert.equal(classifyQuestChannel('悬赏', '市政布告：悬赏清剿黑市团伙', '协助治安队端掉城西黑市据点').channelType, 'public');
  assert.equal(classifyQuestChannel('委托', '公会公告板招募清理城下暗渠', '清理排水暗渠魔物').channelType, 'public');
  assert.equal(classifyQuestChannel('悬赏', '码头旧货栈', '黑市中间人找人截货').channelType, 'private');
  assert.equal(classifyQuestChannel('悬赏', '旧墓巷冷窖看门人捎话', '收一批无名坟骨料，不问来路').channelType, 'private');
  assert.equal(classifyQuestChannel('悬赏', '下水道口附近的掮客木牌', '高价收腐鼬腺体').channelType, 'private');
  assert.equal(classifyQuestChannel('悬赏', '熄灯香料铺后间贴出私活', '试制压尸臭的骨胶').channelType, 'private');
  assert.equal(classifyQuestChannel('悬赏', '市政公告板通缉黑市掮客', '协助治安队查抄非法收赃窝点').channelType, 'public');
  // underworld 外部事件隔离不出现「普通民生委托」矛盾；关注方向明确保留已接取与 ★已锁定项
  assert.doesNotMatch(initUnderUpd, /普通民生委托/, 'underworld 档外部事件隔离不得再要求衍生普通民生委托');
  assert.match(initUnderUpd, /暗面控制下的表面稳定仍记 `\[黄\]`/);
  assert.match(initUnderUpd, /单点闭环委托或主动机会/);
  const underWithFocusUpd = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: { 任务情报板: { 行动立场: 'underworld', 关注方向: { 文本: '黑市盗掘', 模式: 'long' } } },
  }, { source: updSrc });
  assert.match(underWithFocusUpd, /已接取与 `★已锁定` 项照常保留/);

  // 3) underworld 档无隐式过程阻力黑名单：新版本地主线待立项态保留全量阻力候选池（含坚守阵地/控制损失/严防破损），且建板走非公开/主动机会向切面
  const underworldDynamicPendingUpd = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    任务列表: { 黑市码头货箱: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        更新日: '复兴纪元488年-4月-14日',
        行动立场: 'underworld',
        列表: [
          { id: 'u1', 类别: '本地主线', 等级: 'C', 标题: '黑市码头货箱', 方式: '周旋', 引导: '码头地下中间人', 摘要: '截获一批无主暗货。' },
          { id: 'u2', 类别: '支线任务', 等级: 'D', 标题: '暗巷摸排', 方式: '探索', 摘要: '踩点旧仓。' },
          { id: 'u3', 类别: '支线任务', 等级: 'D', 标题: '收账试探', 方式: '周旋', 摘要: '打听货主。' },
          { id: 'u4', 类别: '支线任务', 等级: 'D', 标题: '黑市销赃', 方式: '悬赏', 摘要: '转手杂物。' },
        ],
      },
    },
  }, { source: updSrc });
  assert.match(underworldDynamicPendingUpd, /原地立项[\s\S]*坚守阵地[\s\S]*严防破损[\s\S]*控制损失/, 'underworld 档下过程阻力候选池不得硬禁用守防/控损/护物类词条');
  assert.match(initUnderUpd, /本地主线（2~3 条，D~S 级，起始本区）:[\s\S]*按地下\/反派立场取材/);
  assert.match(initUnderUpd, /题材破框:[\s\S]*非公开或主动机会向/);

  // 4) rescan vs relocate 区分验证：relocate 保留未接取旧剧情，rescan 刷新未接取未锁定旧剧情但保留已锁定/已接取剧情
  const storyItems = [
    { id: 's_open', 类别: '剧情任务', 等级: 'B', 标题: '圣殿护送旧线', 方式: '委托', 预期收益: ['稀有药剂 ×1'] },
    { id: 's_lock', 类别: '剧情任务', 等级: 'A', 标题: '已锁定暗线', 方式: '周旋', 预期收益: ['史诗法器 ×1'] },
    { id: 's_acc', 类别: '剧情任务', 等级: 'A', 标题: '进行中秘仪', 方式: '探索', 预期收益: ['史诗符文 ×1'] },
  ];
  const relocateOut = renderEjs({
    世界: { 地点: '霜语城', 时间: '复兴纪元488年-4月-16日' },
    任务列表: { 进行中秘仪: { 状态: '进行中', 进展: '[4月-15日] 已启程' } },
    事件: { 任务情报板: { 区域键: '风语港', 区域: '风语港', 意向: ['s_lock'], 列表: storyItems } },
  }, { source: updSrc });
  assert.match(relocateOut, /圣殿护送旧线/, '跨区 relocate 仍应保留未接取剧情任务');
  assert.match(relocateOut, /已锁定暗线/);
  assert.match(relocateOut, /进行中秘仪/);

  const rescanKeepLockedOut = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-16日' },
    任务列表: { 进行中秘仪: { 状态: '进行中', 进展: '[4月-15日] 已启程' } },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        意向: ['s_lock'],
        待重扫: { 楼层: '4', 消息数: '5' },
        列表: storyItems,
      },
    },
  }, { chat: new Array(6).fill({}), lastUserMessageId: 5, source: updSrc });
  const rescanKeepBoardSec = rescanKeepLockedOut.split('板上任务')[1] || '';
  assert.doesNotMatch(rescanKeepBoardSec, /圣殿护送旧线/, '主动 rescan 应从保留列表刷新未接取且未锁定的旧剧情任务');
  assert.match(rescanKeepLockedOut, /本轮避重（刚替换的旧任务，不换名重出同类题材）:[^\n]*圣殿护送旧线/);
  assert.match(rescanKeepLockedOut, /已锁定暗线/, '主动 rescan 应保留 ★已锁定 剧情任务');
  assert.match(rescanKeepLockedOut, /进行中秘仪/, '主动 rescan 应保留已接取剧情任务');
  assert.doesNotMatch(rescanKeepLockedOut, /没有保留剧情任务时全新生成 1 条剧情任务/, '仍有已锁定/已接取剧情任务时不重复补剧情');

  // 5) relocate 下仅被提及的事件链剧情任务应计入活跃事件链（触发事件链豁免）
  const relocateChainPlot = renderEjs({
    世界: { 地点: '霜语城', 时间: '复兴纪元488年-4月-16日' },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        列表: [
          { id: 'ec1', 类别: '剧情任务', 等级: 'A', 标题: '古神回响', 方式: '事件链', 来源: '事件链', 预期收益: ['史诗遗物 ×1'] },
        ],
      },
    },
  }, { chat: [{ is_user: true, mes: '我想打听古神回响的最新线索' }], lastUserMessageId: 0, source: plotSrc });
  assert.match(relocateChainPlot, /事件链豁免/, 'relocate 保留的未接取但被提及的事件链剧情任务须在剧情引导条激活事件链豁免');
  const relocateChainUpd = renderEjs({
    世界: { 地点: '霜语城', 时间: '复兴纪元488年-4月-16日' },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        列表: [
          { id: 'ec1', 类别: '剧情任务', 等级: 'A', 标题: '古神回响', 方式: '事件链', 来源: '事件链', 预期收益: ['史诗遗物 ×1'] },
        ],
      },
    },
  }, { chat: [{ is_user: true, mes: '我想打听古神回响的最新线索' }], lastUserMessageId: 0, source: updSrc });
  assert.match(relocateChainUpd, /任务日记:/, 'relocate 保留的未接取但被提及的事件链剧情任务须在变量更新条同步激活任务日记规则');

  // 6) requestQuestRescan 四个失败分支原子性回归（FP 不足 / nullCore 缺世界时间 / 重复预约 / genPrefs 非法）
  const failCases = [
    {
      name: 'FP不足',
      stat: { 世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' }, 命运点数: 50, 事件: { 任务情报板: { 行动立场: 'underworld' } } },
      opts: { focusText: '黑市', focusMode: 'once' },
    },
    {
      name: 'nullCore缺世界时间',
      stat: { 世界: { 地点: '风语港' }, 命运点数: 0, 事件: { 任务情报板: { 行动立场: 'underworld' } } },
      opts: { nullCore: true, focusText: '黑市', focusMode: 'once' },
    },
    {
      name: '重复预约',
      stat: { 世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' }, 命运点数: 300, 事件: { 任务情报板: { 行动立场: 'underworld', 待重扫: { 楼层: '2', 消息数: '3' } } } },
      opts: { focusText: '黑市', focusMode: 'once' },
    },
    {
      name: 'genPrefs非法全关',
      stat: { 世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' }, 命运点数: 300, 事件: { 任务情报板: { 行动立场: 'underworld' } } },
      opts: { focusText: '黑市', focusMode: 'once', genPrefs: { groups: { combat: 'off', craft: 'off', explore: 'off', mystery: 'off' } } },
    },
  ];
  for (const fc of failCases) {
    const before = JSON.parse(JSON.stringify(fc.stat));
    const res = requestQuestRescan(fc.stat, 2, 3, fc.opts);
    assert.ok(res.error, `${fc.name} 应返回 error`);
    assert.equal(res.stat, undefined, `${fc.name} 失败时不应返回 stat`);
    assert.deepEqual(fc.stat, before, `${fc.name} 失败时严禁就地污染原 stat（含命运点数/待重扫/关注方向/行动立场）`);
  }
});

test('微词条演出强化与 1+1 搭配升级：剧情 1 演 + 1 博抽选防饿死、每边 ≥ 5 及跨城 1+1 校验、版本 2 防复活与旧预设全清迁移', () => {
  const updSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');
  const microRoleByTag = new Map(MICRO_CATALOG.map((m) => [m.tag, m.role]));

  // 1) 薄引子原地生长架构下「生成偏好（版本 2）」建板风格引导与原地立项过程阻力池过滤验证
  const makeDynPendingStat = (genPrefs) => ({
    世界: { 地点: '铁壁堡', 时间: '复兴纪元488年-9月-5日-10:00' },
    任务列表: { 哨塔补给异动: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '铁壁堡',
        区域: '铁壁堡',
        更新日: '复兴纪元488年-9月-5日',
        ...(genPrefs ? { 生成偏好: genPrefs } : {}),
        列表: [
          { id: 'd1', 类别: '本地主线', 等级: 'C', 标题: '哨塔补给异动', 方式: '委托', 摘要: '北门哨塔近两日补给延误。' },
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '巡查仓门', 方式: '委托', 摘要: '巡查粮仓。' },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '清理碎石', 方式: '委托', 摘要: '清理官道。' },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '检修灯油', 方式: '委托', 摘要: '补充灯油。' },
        ],
      },
    },
  });
  const extractObstaclePool = (out) => {
    const m = out.match(/`阻力`="<原样取自 ([^ ]+) 任一词条名/);
    return m ? m[1].split('/').filter(Boolean) : [];
  };

  // 默认态建板不再输出旧骨架轮盘，原地立项输出全量 23 项阻力池
  const defaultInitOut = renderEjs({
    世界: { 地点: '霜语城', 时间: '复兴纪元488年-8月-1日-10:00' },
    事件: {},
  }, { source: updSrc });
  assert.doesNotMatch(defaultInitOut, /骨架与词条:|本轮本地主线推荐：/);
  const defaultPool = extractObstaclePool(renderEjs(makeDynPendingStat(), { source: updSrc }));
  assert.equal(defaultPool.length, MICRO_CATALOG.length, '默认偏好下原地立项应暴露全部 23 项过程阻力');

  // 战斗偏好 + 关闭悬疑交涉与探索守防：建板输出风格偏好禁令，原地立项保留 [控制损失] 并自动过滤悬疑大类阻力
  const combatPref = serializeQuestGenPrefs({
    groups: { combat: 'prefer', craft: 'normal', explore: 'off', mystery: 'off' },
    disabledSkeletons: ['打造试制', '工程修筑', '重振产业'],
    disabledMicros: [],
  });
  const combatInitOut = renderEjs({
    世界: { 地点: '铁壁堡', 时间: '复兴纪元488年-9月-1日-10:00' },
    事件: { 任务情报板: { 生成偏好: combatPref } },
  }, { source: updSrc });
  assert.match(combatInitOut, /委托风格偏好: 偏好「战斗对抗」[\s\S]*当前已关闭悬疑交涉[\s\S]*当前已停用「探索守防」风格/);
  const combatDynUpd = renderEjs(makeDynPendingStat(combatPref), { source: updSrc });
  const combatPool = extractObstaclePool(combatDynUpd);
  assert.ok(combatPool.includes('控制损失'), '战斗偏好下过程阻力池应保留 [控制损失]');
  assert.ok(!combatPool.includes('核实真伪') && !combatPool.includes('契约漏洞'), '关闭悬疑交涉后过程阻力池应自动剔除悬疑类阻力');
  assert.match(combatDynUpd, /已关闭悬疑交涉：禁止将委托或事态改写为雇主骗局、幕后黑手或连环查案/);

  // 悬疑偏好 + 关闭战斗/生产：建板输出悬疑偏好，原地立项保留 [遵守禁忌]
  const mysteryPref = serializeQuestGenPrefs({
    groups: { combat: 'off', craft: 'off', explore: 'normal', mystery: 'prefer' },
    disabledSkeletons: ['灾变探索', '护送突围', '异常处置'],
    disabledMicros: [],
  });
  const mysteryInitOut = renderEjs({
    世界: { 地点: '白塔城', 时间: '复兴纪元488年-9月-1日-10:00' },
    事件: { 任务情报板: { 生成偏好: mysteryPref } },
  }, { source: updSrc });
  assert.match(mysteryInitOut, /委托风格偏好: 偏好「悬疑交涉」[\s\S]*当前已停用「战斗对抗、生产建造」风格/);
  const mysteryPool = extractObstaclePool(renderEjs(makeDynPendingStat(mysteryPref), { source: updSrc }));
  assert.ok(mysteryPool.includes('遵守禁忌'), '悬疑偏好下过程阻力池应保留 [遵守禁忌]');

  // 1.5) 合法单轨本地主线偏好（含孤立「隐秘行动」）通过校验
  const stealthIsolated5v5 = {
    groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'normal' },
    disabledSkeletons: ['悬疑反转', '旧案重查', '阵营调停'],
    disabledMicros: MICRO_CATALOG
      .filter((m) => ![
        '击倒头目', '速战速决', '坚守阵地', '遵守禁忌', '严防破损',
        '隐秘行动', '核实真伪', '平衡势力', '活捉审问', '控制损失',
      ].includes(m.tag))
      .map((m) => m.tag),
  };
  assert.equal(validateQuestGenPrefs(stealthIsolated5v5).ok, true, '合法的 10 微词条本地主线配置必须通过校验');

  // 1.6) 世界书强认 版本: 2：传入不带 版本: 2 的旧 v1 生成偏好时必须按全默认处理，绝不按旧偏好生效
  const legacyV1RawPrefs = {
    大类: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' },
    禁用微词条: MICRO_CATALOG.map((m) => m.tag),
  };
  const legacyV1EjsOut = renderEjs({
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-10月-18日-12:00' },
    事件: { 任务情报板: { 生成偏好: legacyV1RawPrefs } },
  }, { source: updSrc });
  assert.doesNotMatch(legacyV1EjsOut, /委托风格偏好:/, '世界书遇到不带版本 2 的旧生成偏好时不应输出自定义偏好规则');
  const legacyV1Pool = extractObstaclePool(renderEjs(makeDynPendingStat(legacyV1RawPrefs), { source: updSrc }));
  assert.equal(legacyV1Pool.length, MICRO_CATALOG.length, '世界书忽略旧版全禁偏好后原地立项应恢复全量默认阻力池');

  // 1.7) 版本 2 极端全禁微词条时：原地立项阻力池安全回退兜底列表，不产生空池或报错
  const allBannedV2Prefs = {
    版本: 2,
    禁用微词条: MICRO_CATALOG.map((m) => m.tag),
  };
  const allBannedDynOut = renderEjs(makeDynPendingStat(allBannedV2Prefs), { source: updSrc });
  assertCleanOutput(allBannedDynOut, 'all-banned-v2-dyn');
  const fallbackPool = extractObstaclePool(allBannedDynOut);
  assert.deepEqual(
    fallbackPool,
    ['攻打弱点', '控制损失', '严守工序', '遵守禁忌', '隐秘行动', '活捉审问', '核实真伪', '主次取舍'],
    '版本 2 全禁微词条时原地立项应安全回退 8 项兜底阻力池',
  );

  // 2) 单轨本地主线校验：不再强卡演出/博弈各 ≥ 5 及跨城 1+1，保留总数 ≥ 10 + 兼容 ≥ 4
  for (const preset of PREF_PRESETS) {
    const rc = countEnabledMicroRoles(preset.prefs);
    assert.ok(rc.total >= 10, `内置预设 [${preset.key}] 须满足微词条总数 ≥ 10`);
    assert.equal(validateQuestGenPrefs(preset.prefs).ok, true, `内置预设 [${preset.key}] 须通过完整校验`);
  }

  // 演 4 博 10（总数 14 ≥ 10）在解耦后应正常放行
  const perfTags = MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.PERFORMANCE).map((m) => m.tag);
  const tactTags = MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.TACTICAL).map((m) => m.tag);
  const lowPerfRes = validateQuestGenPrefs({
    groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
    disabledMicros: perfTags.slice(4),
  });
  assert.equal(lowPerfRes.ok, true, '解耦后演 4 博 10（总数 14）应通过单轨校验');

  // 演 10 博 4（总数 14 ≥ 10）在解耦后应正常放行
  const lowTactRes = validateQuestGenPrefs({
    groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
    disabledMicros: tactTags.slice(4),
  });
  assert.equal(lowTactRes.ok, true, '解耦后演 10 博 4（总数 14）应通过单轨校验');

  // 即使仅保留 2 个启用大类下的少数骨架，只要满足总数 ≥ 10、覆盖 ≥ 2 阶段且至少 4 个微词条可搭配启用骨架，单轨校验即可放行
  const minimalTwoGroup = {
    groups: { combat: 'off', craft: 'off', explore: 'normal', mystery: 'normal' },
    disabledSkeletons: ['灾变探索', '异常处置', '多方竞速', '协同守防', '悬疑反转', '骗局反制', '违约追讨', '拼图寻踪', '阵营调停'],
    disabledMicros: MICRO_CATALOG
      .filter((m) => ![
        '成品验收', '现场调试', '严守工序', '现场加工', '核实真伪',
        '契约漏洞', '收尾清理', '坚守阵地', '严防破损', '控制损失',
      ].includes(m.tag))
      .map((m) => m.tag),
  };
  assert.equal(validateQuestGenPrefs(minimalTwoGroup).ok, true, '2 大类 2 骨架且有 ≥ 4 兼容微词条时单轨校验应放行');

  // 3) 旧预设全清一次性迁移 + 全默认不打扰 + 清理旧 seed 前缀键
  const cleanMap = new Map();
  const makeStorage = (m) => ({
    read: (k) => m.get(k) || '',
    write: (k, v) => { if (!v) m.delete(k); else m.set(k, String(v)); },
    raw: {
      get length() { return m.size; },
      key: (i) => Array.from(m.keys())[i] ?? null,
      removeItem: (k) => m.delete(k),
    },
  });
  const sDefault = makeStorage(cleanMap);
  const migDefault = migrateLegacyQuestPrefsStorage(sDefault.read, sDefault.write, { rawStorage: sDefault.raw });
  assert.deepEqual(migDefault, { migrated: true, hadLegacyData: false });
  assert.equal(hasQuestPrefsResetNotice(sDefault.read), false, '原本全默认玩家不应弹出重置提示');
  assert.equal(cleanMap.get(QUEST_PREF_MIGRATION_V2_KEY), '1');

  const legacyMap = new Map([
    [QUEST_PREF_STORAGE_KEY, JSON.stringify({ 大类: { combat: 'prefer', craft: 'normal', explore: 'off', mystery: 'off' } })],
    [QUEST_CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify([{ id: 'old1', name: '旧爽刷', prefs: { 大类: { combat: 'prefer', craft: 'prefer', explore: 'off', mystery: 'off' } } }])],
    [`${QUEST_PREF_LEGACY_SEED_PREFIX}chat_old`, '1'],
  ]);
  const sLegacy = makeStorage(legacyMap);
  const migLegacy = migrateLegacyQuestPrefsStorage(sLegacy.read, sLegacy.write, { rawStorage: sLegacy.raw });
  assert.deepEqual(migLegacy, { migrated: true, hadLegacyData: true });
  assert.equal(legacyMap.has(QUEST_PREF_STORAGE_KEY), false, '迁移后应清空旧默认偏好');
  assert.equal(legacyMap.has(QUEST_CUSTOM_PRESETS_STORAGE_KEY), false, '迁移后应清空旧自定义方案列表');
  assert.equal(legacyMap.has(`${QUEST_PREF_LEGACY_SEED_PREFIX}chat_old`), false, '迁移后应清理旧 seeded_v1:* 键');
  assert.equal(hasQuestPrefsResetNotice(sLegacy.read), true, '原本有旧偏好或方案的玩家应写入一次性重置提示标记');
  // 二次调用幂等 + dismissed 永久防重弹（后台晚到落盘或切回其他老存档均不得覆写复活）
  dismissQuestPrefsResetNotice(sLegacy.write);
  assert.equal(hasQuestPrefsResetNotice(sLegacy.read), false);
  assert.equal(isQuestPrefsResetNoticeDismissed(sLegacy.read), true);
  assert.equal(legacyMap.get(QUEST_PREF_RESET_NOTICE_KEY), QUEST_PREF_RESET_NOTICE_DISMISSED);
  assert.equal(markQuestPrefsResetNotice(sLegacy.write, sLegacy.read), false, '已 dismissed 后后台维护或其他老存档再次置位不得覆盖');
  assert.equal(hasQuestPrefsResetNotice(sLegacy.read), false, '被阻断后提示状态应仍为关闭');
  const migAgain = migrateLegacyQuestPrefsStorage(sLegacy.read, sLegacy.write, { rawStorage: sLegacy.raw });
  assert.deepEqual(migAgain, { migrated: false, hadLegacyData: false });
  assert.equal(hasQuestPrefsResetNotice(sLegacy.read), false, '关闭提示后再跑迁移不得重复弹出');

  // 4) 版本: 2 校验、防历史楼层捞回复活旧偏好、以及手动导入外部 JSON 免版本字段
  const legacyV1BoardPrefs = {
    大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' },
    禁用微词条: ['核实真伪', '平衡势力', '舆论掌控', '契约漏洞'],
  };
  assert.equal(hasCurrentGenPrefsVersion(legacyV1BoardPrefs), false);
  assert.equal(isLegacyBoardGenPrefsValue(legacyV1BoardPrefs), true);

  const v1HistoryStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-1日' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [], 生成偏好: legacyV1BoardPrefs } },
  };
  const v1CurStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-2日' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [], 生成偏好: legacyV1BoardPrefs } },
  };
  const v1StateRead = readState(v1CurStat);
  assert.equal(v1StateRead.questBoard.hasLegacyPrefs, true, 'readState 应识别老存档不带版本 2 的旧偏好');
  assert.equal(v1StateRead.questBoard.hasCustomPrefs, false, '老存档旧偏好不应作为当前自定义偏好生效');
  assert.equal(hasPendingMaintenance(v1CurStat), true, '老存档旧偏好应触发后台清理维护');
  const cleanedV1 = maintainQuestBoard(v1CurStat, { historyStats: [v1HistoryStat] });
  assert.equal(cleanedV1.clearedLegacyGenPrefs, true, '清理老存档旧偏好应返回 clearedLegacyGenPrefs 标记');
  assert.equal(
    Object.prototype.hasOwnProperty.call(cleanedV1.stat['事件']['任务情报板'], '生成偏好'),
    false,
    '清理旧存档时严禁从历史楼层把不带版本 2 的旧偏好捞回复活',
  );
  // 尚未等到后台维护落盘时直接点击重扫（genPrefs=undefined），也须顺手清掉残留的 v1 旧生成偏好
  const rescanV1Stat = { ...v1CurStat, 命运点数: 300 };
  const rescanV1Res = requestQuestRescan(rescanV1Stat, 2, 3);
  assert.ok(!rescanV1Res.error, rescanV1Res.error);
  assert.equal(
    Object.prototype.hasOwnProperty.call(rescanV1Res.stat['事件']['任务情报板'], '生成偏好'),
    false,
    '未传 genPrefs 直接重扫老存档时须顺手清掉不带版本 2 的残留旧偏好',
  );
  // readStoredQuestPrefs 防护：即使存储层残留不带版本 2 的旧串或非法底线数据，也安全回退前端默认偏好（纯正冒险）
  const dirtyStore = new Map([
    [QUEST_PREF_STORAGE_KEY, JSON.stringify(legacyV1BoardPrefs)],
  ]);
  const pureAdvExpected = PREF_PRESETS.find((p) => p.key === 'pure_adventure').prefs;
  assert.deepEqual(readStoredQuestPrefs((k) => dirtyStore.get(k) || ''), pureAdvExpected, 'readStoredQuestPrefs 遇到无版本 2 旧存储必须回退默认纯正冒险');
  dirtyStore.set(QUEST_PREF_STORAGE_KEY, JSON.stringify({ 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } }));
  assert.deepEqual(readStoredQuestPrefs((k) => dirtyStore.get(k) || ''), pureAdvExpected, 'readStoredQuestPrefs 遇到未通过新底线的脏存储必须回退默认纯正冒险');

  // 新版带 版本: 2 的存档若被 AI 写坏，仍可从历史楼层中的 版本: 2 记录无损自愈
  const v2ValidPrefs = serializeQuestGenPrefs(PREF_PRESETS.find((p) => p.key === 'pure_adventure').prefs);
  assert.equal(v2ValidPrefs['版本'], QUEST_PREF_VERSION);
  const v2HistStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-3日' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [], 生成偏好: v2ValidPrefs } },
  };
  const v2BrokenCur = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-4日' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [], 生成偏好: 'AI写坏的字符串' } },
  };
  const healedV2 = maintainQuestBoard(v2BrokenCur, { historyStats: [v2HistStat] });
  assert.equal(healedV2.clearedLegacyGenPrefs, undefined, '恢复新版偏好不应误标 clearedLegacyGenPrefs');
  assert.deepEqual(healedV2.stat['事件']['任务情报板']['生成偏好'], v2ValidPrefs, '新版带版本 2 的偏好应可从历史楼层无损自愈');

  // 手动导入外部 JSON 不要求带 版本: 2，只要通过新每边 ≥ 5 校验即接收，保存时自动补 版本: 2
  const importedNoVersion = parseImportedQuestPrefs(JSON.stringify({
    format: QUEST_PREF_EXPORT_FORMAT,
    name: '外部导入方案',
    prefs: {
      groups: { combat: 'prefer', craft: 'normal', explore: 'normal', mystery: 'off' },
      disabledMicros: ['核实真伪', '平衡势力', '舆论掌控', '契约漏洞'],
    },
  }));
  assert.equal(importedNoVersion.ok, true, '外部导入 JSON 无版本字段但满足新底线时应正常放行');
  const savedImported = setQuestGenPrefs({ 世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' }, 事件: {} }, importedNoVersion.prefs);
  assert.equal(savedImported.stat['事件']['任务情报板']['生成偏好']['版本'], QUEST_PREF_VERSION, '导入后保存入存档应自动补上 版本: 2');

  const importedLowTotal = parseImportedQuestPrefs(JSON.stringify({
    name: '不达标旧方案',
    prefs: {
      groups: { combat: 'prefer', craft: 'prefer', explore: 'off', mystery: 'off' },
      disabledMicros: MICRO_CATALOG.slice(6).map((m) => m.tag),
    },
  }));
  assert.equal(importedLowTotal.ok, false, '微词条总数不足 10 的外部导入方案应被拦截');
  assert.match(importedLowTotal.error, /过程阻力至少保留 10 项/);

  // 5) 委托定制 DOM：演出/博弈标识与实时计数 + 首次点开重置提示条展示与关闭
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const clsSet = new Set();
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      className: '',
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      classList: {
        add: (...xs) => { xs.forEach((x) => clsSet.add(x)); node.className = Array.from(clsSet).join(' '); },
        remove: (...xs) => { xs.forEach((x) => clsSet.delete(x)); node.className = Array.from(clsSet).join(' '); },
        contains: (x) => clsSet.has(x),
      },
      setAttribute: (k, v) => {
        attrs.set(k, String(v));
        if (k === 'class') { clsSet.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); node.className = Array.from(clsSet).join(' '); }
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (t, fn) => { if (!listeners.has(t)) listeners.set(t, []); listeners.get(t).push(fn); },
      appendChild: (it) => {
        if (it !== null && it !== undefined && it !== false) {
          node.children.push(typeof it === 'object' ? it : { textContent: String(it), children: [] });
        }
        return it;
      },
      append: (...items) => {
        for (const it of items) node.appendChild(it);
      },
      click: () => { for (const fn of (listeners.get('click') || [])) fn({ target: node, preventDefault() {}, stopPropagation() {} }); },
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
    });
    return node;
  };
  const findAll = (root, pred, out = []) => {
    if (!root || typeof root !== 'object') return out;
    if (pred(root)) out.push(root);
    for (const c of root.children || []) findAll(c, pred, out);
    return out;
  };
  const collectText = (n) => (!n ? '' : `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`);
  globalThis.document = { createElement: makeNode, createTextNode: (t) => ({ textContent: String(t), children: [] }) };
  try {
    let dismissed = false;
    const modalNode = renderPrefsResetModal({
      onConfirm: () => { dismissed = true; },
    });
    assert.equal(modalNode.classList.contains('qh-prefs-reset-dialog'), true, '应渲染居中大弹窗根节点');
    assert.equal(modalNode.getAttribute('role'), 'alertdialog');
    assert.equal(modalNode.getAttribute('aria-modal'), 'true');
    assert.match(collectText(modalNode), /委托定制规则已升级，原有偏好已重置/);
    assert.match(collectText(modalNode), /仅用于本地主线.*演出.*博弈.*≥ 10/);
    const confirmBtn = findAll(modalNode, (n) => n.classList?.contains('qh-prefs-reset-confirm'))[0];
    assert.ok(confirmBtn, '大弹窗应包含确认主按钮');
    assert.equal(confirmBtn.classList.contains('qh-btn--teal'), true, '确认按钮应带彩色主按钮样式');
    assert.equal(collectText(confirmBtn).trim(), '我知道了', '确认按钮文案应为「我知道了」');
    confirmBtn.click();
    assert.equal(dismissed, true, '点击「我知道了」应触发关闭弹窗回调');

    const panelSrc = readPanelSources();
    assert.match(panelSrc, /el\('div',\s*'qh-modal-layer'/, '冒险手记外壳应挂载居中模态弹窗层');
    assert.match(panelSrc, /renderPrefsResetModal\(\{/, '进入冒险手记渲染时应直接弹出居中重置大弹窗');

    const detailRoleTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: defaultQuestGenPrefs(),
      prefsDetailOpen: true,
    });
    assert.equal(findAll(detailRoleTree, (n) => n.classList?.contains('qh-cust-reset-notice')).length, 0, '委托定制页顶部不应再残留旧细提示条');
    const rightCol = findAll(detailRoleTree, (n) => n.classList?.contains('qh-page-right'))[0];
    assert.match(collectText(rightCol), /演出 11\/11/);
    assert.match(collectText(rightCol), /博弈 12\/12/);
    assert.equal(findAll(rightCol, (n) => n.classList?.contains('qh-cust-tag-role') && n.classList?.contains('is-performance')).length, 11);
    assert.equal(findAll(rightCol, (n) => n.classList?.contains('qh-cust-tag-role') && n.classList?.contains('is-tactical')).length, 12);

    // 解耦后单轨校验：总数 14 ≥ 10 且演出 4 < 5 时不标红、允许保存
    const lowPerfTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: {
        groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
        disabledMicros: perfTags.slice(4),
      },
      prefsDetailOpen: true,
    });
    const lowPerfRight = findAll(lowPerfTree, (n) => n.classList?.contains('qh-page-right'))[0];
    const lowPerfBadges = findAll(lowPerfRight, (n) => n.classList?.contains('qh-cust-count-badge'));
    assert.equal(lowPerfBadges[0].classList.contains('is-warn'), false, '解耦后演 4 博 10 主徽章不应高亮 is-warn');
    assert.equal(lowPerfBadges[1].classList.contains('is-warn'), false, '演出角标不再因 < 5 高亮 is-warn');
    assert.equal(lowPerfBadges[2].classList.contains('is-warn'), false);
    assert.equal(findAll(lowPerfTree, (n) => n.classList?.contains('qh-cust-save-btn'))[0].disabled, false);

    // 负例：微词条总数不足 10 时主徽章高亮 is-warn 且保存按钮禁用
    const lowTotalTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: {
        groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
        disabledMicros: MICRO_CATALOG.slice(8).map((m) => m.tag),
      },
      prefsDetailOpen: true,
    });
    const lowTotalRight = findAll(lowTotalTree, (n) => n.classList?.contains('qh-page-right'))[0];
    const lowTotalBadges = findAll(lowTotalRight, (n) => n.classList?.contains('qh-cust-count-badge'));
    assert.equal(lowTotalBadges[0].classList.contains('is-warn'), true, '微词条总数不足 10 时主徽章应高亮 is-warn');
    assert.equal(lowTotalBadges[1].classList.contains('is-warn'), false);
    assert.equal(lowTotalBadges[2].classList.contains('is-warn'), false);
    assert.equal(findAll(lowTotalTree, (n) => n.classList?.contains('qh-cust-save-btn'))[0].disabled, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('任务闭环二选一自洽、防死锁词条前提与可行收尾出口回归（不误伤地下反派与野外轻模式）', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const closedAntiArchaicRe = /有主托付|钱币酬金|保渠道|无处收尾|纯旁观|事后善后|直接挂钩|严禁|务必|切勿/;

  // 1) 常规建板：悬疑偏好触发委托风格偏好与薄引子自然结算规则，且不触犯反古风黑名单
  const mysteryInitStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: 2,
          大类: { combat: 'off', craft: 'off', explore: 'off', mystery: 'prefer' },
          禁用骨架: ['骗局反制', '违约追讨', '拼图寻踪', '旧案重查', '阵营调停'],
          禁用微词条: MICRO_CATALOG.filter((m) => m.tag !== '平衡势力').map((m) => m.tag),
        },
      },
    },
  };
  const mysteryInitUpd = renderEjs(mysteryInitStat, { source: updTpl });
  assertCleanOutput(mysteryInitUpd, 'quest-closure-mystery-init');
  assert.match(mysteryInitUpd, /委托风格偏好: 偏好「悬疑交涉」[\s\S]*当前已停用「战斗对抗、生产建造、探索守防」风格/);
  assert.match(mysteryInitUpd, /平实陈述起因、当地风土\/行规切口、委托方或主动机会的明面诉求与定额货币\/大致报酬方向；不预写幕后阴谋或未查实的作案定性/);
  assert.match(mysteryInitUpd, /本批新建本地主线与支线一律省略 `预期收益` 字段，不预设 3 栏\/2 栏账单/);
  assert.doesNotMatch(mysteryInitUpd, closedAntiArchaicRe);

  // 2) 地下反派立场：黑市悬赏与无雇主主动机会照常保留，按地下/反派立场取材
  const underworldStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日-12:00' },
    事件: { 任务情报板: { 行动立场: 'underworld' } },
  };
  const underworldUpd = renderEjs(underworldStat, { source: updTpl });
  assertCleanOutput(underworldUpd, 'quest-closure-underworld-init');
  assert.match(underworldUpd, /立场视角（地下与反派）:[\s\S]*主体任务取自黑市悬赏、地下密托、同行交易或无雇主的主动机会/);
  assert.match(underworldUpd, /本地主线（2~3 条，D~S 级，起始本区）:[\s\S]*按地下\/反派立场取材/);
  assert.doesNotMatch(underworldUpd, closedAntiArchaicRe);

  // 3) 野外轻模式：不被常规城镇有委托分流误伤，保持无雇主生态与自然结算
  const wildScanStat = {
    世界: { 地点: '永寂雷林', 时间: '复兴纪元488年-4月-8日-12:00' },
    事件: {
      任务情报板: {
        区域键: '永寂雷林',
        区域: '永寂雷林',
        待重扫: { 触发: true, 野外免费探索: true, 消息数: 5 },
        列表: [],
      },
    },
  };
  const wildScanUpd = renderEjs(wildScanStat, { source: updTpl, chat: [{ is_user: true, mes: '探索森林' }] });
  assertCleanOutput(wildScanUpd, 'quest-closure-wild-rescan');
  assert.match(wildScanUpd, /野外探索配额（共 2~3 条，全部非公开、无固定报酬）: 1~2 条 `本地主线`（D~S 级薄引子，供 <user> 介入后原地长成多节点中长篇探索）\+ 1~2 条 `支线任务`/);
  assert.match(wildScanUpd, /平实交代当地独有异象、势力动向、危险征兆与介入切口，不设雇主赏金，不在结尾用「但\/可\/却……」点破幕后黑手/);
  assert.match(wildScanUpd, /本批新建本地主线与支线一律省略 `预期收益` 字段/);
  assert.match(wildScanUpd, /野外与机遇探索不设固定雇主赏金/);
  assert.doesNotMatch(wildScanUpd, /有委托或收购方时/);
  assert.doesNotMatch(wildScanUpd, /明确由谁兑现或如何变现第 1 栏核心奖励/);
  assert.doesNotMatch(wildScanUpd, closedAntiArchaicRe);

  // 4) 活跃平衡势力微词条剧情引导与日常闲置零增量边界
  const activeBalancePlotStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日-14:00' },
    任务列表: { 河道商船密约: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-8日',
        列表: [{
          id: 'p_bal',
          类别: '剧情任务',
          等级: 'C',
          标题: '河道商船密约',
          方式: '周旋',
          引导: '商会副管事私下托付核对',
          地点: '风车镇',
          摘要: '受商会副管事委托调停河道货船争议并回报结果。',
          真相: '【悬疑反转】[遵守禁忌][平衡势力] 暗市与公会牵制。',
          预期收益: ['1', '2', '3', '4', '5', '6'],
        }],
      },
    },
  };
  const activeBalancePlot = renderEjs(activeBalancePlotStat, { source: plotTpl });
  assert.match(activeBalancePlot, /\[平衡势力\]初段接触或交涉中显露各方互握的筹码与牵制关系（压制一方会导致另一方断供或敌对），基于委托诉求或 <user> 自身利益才维持各方共存并留有可行的让步、交换或担保路径，消灭一方或毁约会断绝渠道/);
  assert.doesNotMatch(activeBalancePlot, /\*\*[^*]+\*\*/);
  assert.doesNotMatch(activeBalancePlot, closedAntiArchaicRe);

  const idleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日-14:00' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-8日',
        列表: [
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '送达磨坊账单', 方式: '委托', 引导: '公告板', 地点: '风车镇', 摘要: '送达账单。', 预期收益: ['银币 ×10', '黑麦面包 ×2'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '南坡采集草药', 方式: '委托', 引导: '公告板', 地点: '风车镇', 摘要: '采集草药。', 预期收益: ['银币 ×15', '绷带 ×2'] },
          { id: 's3', 类别: '本地主线', 等级: 'C', 标题: '修理西渠木槽', 方式: '委托', 引导: '公告板', 地点: '风车镇', 摘要: '清理浮木并更换闸板。', 真相: '【工程修筑】水渠年久失修。', 预期收益: ['银币 ×50', '木料 ×2', '面包 ×2'] },
        ],
      },
    },
  };
  const idlePlot = renderEjs(idleStat, { source: plotTpl });
  const idleUpd = renderEjs(idleStat, { source: updTpl });
  assert.match(idleUpd, /同区域常规停留/);
  assert.doesNotMatch(idlePlot, /\*\*[^*]+\*\*/, 'plot 剧情引导条应维持 0 加粗');
  assert.doesNotMatch(idlePlot, /基于委托诉求或 <user> 自身利益才维持各方共存|自洽二选一/);
  assert.doesNotMatch(idleUpd, /基于委托诉求或 <user> 自身利益才维持各方共存|自洽二选一|避免只列限制却缺少收尾方案/);
});

test('问题12回归与提示词确定性红线门禁：本地单城悬疑反转防串味、知情范围分流与渲染态卫生校验', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;

  // 1) 本地单城【悬疑反转】（无跨城剧情）：不得注入多方动态博弈、跨地态势、直接介入暗线或不可逆代价取舍
  const localMysteryStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-1日-10:50' },
    任务列表: {
      失踪的黑麦陈酿: { 状态: '进行中', 进展: '老板娘委托私下查明地窖两桶陈酿变为酸麦芽水的原因。' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-1日',
        列表: [{
          id: 'WT-MAIN-02',
          类别: '本地主线',
          等级: 'C',
          标题: '失踪的黑麦陈酿',
          方式: '调查',
          引导: '橡木桶酒馆老板娘在后门卸货区低声托付的口信',
          地点: '风车镇',
          摘要: '酒馆昨晚清点地窖发现两桶陈年麦酒变成发酸麦芽水，老板娘私下出钱请人查明并追回真酒。',
          真相: '【悬疑反转】酒桶并非外人偷运，而是老学徒误贴标签后把真酒藏进旧磨坊堆草间，顺着油渍和编号找回并当面说清即可和平结案。',
          预期收益: ['优良酿酒秘方 ×1', '酒馆信用凭证 ×1', '金币 ×50'],
        }],
      },
    },
  };
  const localPlot = renderEjs(localMysteryStat, { source: plotTpl });
  const localUpd = renderEjs(localMysteryStat, { source: updTpl });
  assert.match(localPlot, /^<任务情报板>[\s\S]*<\/任务情报板>\n?$/);
  assertCleanOutput(localUpd, 'local-mystery-upd');

  assert.match(localPlot, /防早泄与步幅: 单轮至多推进 1 个场面节点，不代写 <user> 跨地转场、观察推理与决策/);
  assert.match(localPlot, /各角色仅按知情范围与公开局势反应，未查实前不借 NPC 自曝、旁白或行动选项点破后台设定/);
  assert.match(localPlot, /戏剧骨架: 【悬疑反转】初段通过物证、时间差或证词出入呈现客观微矛盾，知情 NPC 不首轮揭示 `真相`；随调查推进触发旧线索重解并推翻表面认知，终局复用前文线索完成揭示并按 `真相` 作出处置或取舍/);
  assert.match(localPlot, /已跟踪任务（后台 `定调`\/`阻力`\/`实情` 仅作幕后参考，不提前泄露；未兑现 `\[□\]` 与已错失 `\[✕\]` 非货币项仅兑现当轮揭晓，不提前写入正文、`<task_info>` 或选项）:/);
  assert.match(localPlot, /自由生长: 任务是旅途的一部分，推进中自然融入当地风土、人物私心与同伴互动/);
  assert.match(localPlot, /演化与完结: 按 <user> 介入顺序围绕各方诉求与现场实情实时演化.*核心平息或既定目标完成后直接收束结算，结案当轮用自然白话写出至少 1 处当场可见变化、在场人物态度反馈或留下的实体痕迹，不强行续段/);
  assert.match(localPlot, /仅当本轮正文出现新的未查实客观异常、物证特征或关键言行矛盾时，用 `<u>\.\.\.<\/u>` 标记 1~2 处短语或半句（不标常规神态反应，不暗示真假）；无新异常或核心真相已查明进入收尾时不标，禁止为凑标注给清白人物或已招认对象编造心虚举动与假疑点/);
  assert.match(localUpd, /已接取后进展、状态、目标与时限只更新 `\/任务列表\/<任务名>` 既有字段/);
  assert.doesNotMatch(localPlot, /多方动态博弈|跨地态势|直接介入暗线|不可逆代价取舍|各方隐秘动机与真实意图/);

  // 2) 跨城【悬疑反转】老档剧情任务：同样遵守防早泄、自由生长、演化与完结及层级与串联
  const crossStoryStat = {
    ...localMysteryStat,
    任务列表: { 失踪的商队密信: { 状态: '进行中', 进展: '已接手跨城追查。' } },
    事件: {
      任务情报板: {
        ...localMysteryStat.事件.任务情报板,
        列表: [{
          id: 'ST-01',
          类别: '剧情任务',
          等级: 'B',
          标题: '失踪的商队密信',
          方式: '调查',
          地点: '风车镇',
          摘要: '发往暮林城的商队密信失踪，牵涉两城商会。',
          真相: '【悬疑反转】两城商会各怀算盘。',
          预期收益: ['1', '2', '3', '4', '5', '6'],
        }],
      },
    },
  };
  const crossPlot = renderEjs(crossStoryStat, { source: plotTpl });
  assert.match(crossPlot, /防早泄与步幅:/);
  assert.match(crossPlot, /戏剧骨架: 【悬疑反转】/);
  assert.match(crossPlot, /层级与串联:[\s\S]*可自然延伸至邻镇或相邻区域并按「剧情追加」引出后续/);

  // 3) 渲染态提示词卫生与 Token 体积预算门禁（防禁词回潮、冗余空行与提示词静默膨胀）
  const freshInitUpd = renderEjs({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-1日-08:00' },
    事件: {},
  }, { source: updTpl });
  const forbiddenPromptTermsRe = /血气|斗气|以太|建单|委托单|官府|暗牌|口供|酒馆耳目|白嫖|刷好感|找乐子|吃掉点击|务必|再次强调|绝对禁止|千万不要|切勿|实锤|交底|直给|玩家|盲盒/;
  for (const [label, text] of [
    ['localPlot', localPlot],
    ['localUpd', localUpd],
    ['crossPlot', crossPlot],
    ['freshInitUpd', freshInitUpd],
  ]) {
    assert.doesNotMatch(text, forbiddenPromptTermsRe, `${label} 不得包含禁用黑话/口语/情绪堆叠词或「玩家」指代`);
    assert.doesNotMatch(text, /\n[ \t]*\n/, `${label} 渲染产物不得包含浪费 Token 的冗余空行`);
  }
  const estGeminiTokens = (s) => {
    let tok = 0;
    for (const ch of String(s || '')) {
      if (ch === '\n' || /[0-9]/.test(ch)) tok += 1;
      else if (/[\u4e00-\u9fff]/.test(ch)) tok += 0.43;
      else tok += 0.45;
    }
    return Math.ceil(tok);
  };
  assert.ok(estGeminiTokens(localPlot) <= 2200, `常规单本地悬疑剧情引导条估算 Token 过高: ${estGeminiTokens(localPlot)}`);
  assert.ok(estGeminiTokens(crossPlot) <= 2400, `单跨城悬疑剧情引导条估算 Token 过高: ${estGeminiTokens(crossPlot)}`);
});

test('未兑现 [□] 与已错失 [✕] 非货币收益防提前剧透全链路回归（双条目/单条目/纯支线/竞速/DLC/静默门控）', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const secretRuleRe = /`预期收益` 中未兑现 `\[□\]` 与已错失 `\[✕\]`（含 `本步失效`）的非货币项，除 `摘要` 已公开写明外，在接洽、推进、折损传闻与转场全程都按未公开的额外收获处理：只提明面定额货币、已公开报酬或品质概括，禁止在正文（对话、旁白与告示）、`<task_info>` 奖励栏或行动选项（含选项思考与转场选项）中报出具体名称或品类，也不得借「约定」、传闻或错失惋惜点破，仅在实际交付、拾取或兑现揭晓当轮再按预设栏位具象化发放/;
  const plotAnchorRe = /未兑现 `\[□\]` 与已错失 `\[✕\]` 非货币项仅兑现当轮揭晓，不提前写入正文、`<task_info>` 或选项/;
  const updAnchorRe = /未兑现 `\[□\]` 与已错失 `\[✕\]`\/`本步失效` 非货币 `预期收益` 仅兑现当轮揭晓，`摘要` 已写明除外，不提前写入正文、`<task_info>` 或选项/;

  // 1) 双条目主线全链路：含 [□]、[✕] 与竞速本步失效
  const raceMainStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: { 老矿场暗水渗漏: { 状态: '进行中', 进展: '[488年-1月-4日] 已勘察井口。' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-4日',
        已兑现: { 'MINE-01': [2] },
        已失效: { 'MINE-01': [3] },
        列表: [
          {
            id: 'MINE-01',
            类别: '本地主线',
            等级: 'C',
            标题: '老矿场暗水渗漏',
            方式: '探索',
            地点: '风车镇',
            摘要: '矿主悬赏下井排查暗水渗漏并清理堵塞水眼。',
            真相: '【多方竞速】另一支小队正赶往三号矿道抢先清理。',
            更新日: '复兴纪元488年-1月-4日',
            预期收益: ['优良防潮护符×1', '优质寒铁矿锭×3', '3500Z帝冕币'],
          },
          { id: 'PAD-1', 类别: '支线任务', 等级: 'D', 标题: '南坡拾柴', 预期收益: ['普通松枝×2', '50Z'] },
          { id: 'PAD-2', 类别: '支线任务', 等级: 'D', 标题: '西桥巡查', 预期收益: ['普通提灯×1', '50Z'] },
          { id: 'PAD-3', 类别: '支线任务', 等级: 'D', 标题: '谷仓防潮', 预期收益: ['普通石灰袋×2', '50Z'] },
        ],
      },
    },
  };
  const racePlot = renderEjs(raceMainStat, { source: plotTpl });
  const raceUpd = renderEjs(raceMainStat, { source: updTpl });
  assert.match(racePlot, secretRuleRe);
  assert.match(racePlot, /正文、`<task_info>` 与文末行动选项（如有）只用游戏内自然表述，禁止泄露后台 `定调`、`阻力`、`真相`、骨架名、微词条名或机制规则原话/);
  assert.match(racePlot, new RegExp(`已跟踪任务（后台 \`定调\`\/\`阻力\`\/\`实情\` 仅作幕后参考，不提前泄露；${plotAnchorRe.source}）:`));
  assert.doesNotMatch(racePlot, /已跟踪任务（[^）]*（[^）]*）[^）]*）:/, '列表头不得出现双层全角括号嵌套');
  assert.match(raceUpd, new RegExp(`板上任务（${updAnchorRe.source}）:`));
  assert.doesNotMatch(raceUpd, /防早泄与步幅:|后台 `定调`\/`阻力`\/`实情`|文末行动选项|选项与选项思考/, '变量更新条不得泄漏剧情规则或选项思考');
  assert.doesNotMatch(raceUpd, /板上任务（[^）]*（[^）]*）[^）]*）:/, 'order:101500 列表头不得出现双层全角括号嵌套');

  // 2) 纯支线活跃兜底（无单轮步幅、无幕后真相）
  const sideOnlyStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: { 城西草药补采: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          {
            id: 'SD-01',
            类别: '支线任务',
            等级: 'D',
            标题: '城西草药补采',
            方式: '委托',
            地点: '风车镇',
            摘要: '药房急缺两捆止血草。',
            预期收益: ['普通急救草药包×2', '120Z帝冕币'],
          },
          { id: 'PAD-1', 类别: '支线任务', 等级: 'D', 标题: '南坡拾柴', 预期收益: ['普通松枝×2', '50Z'] },
          { id: 'PAD-2', 类别: '支线任务', 等级: 'D', 标题: '西桥巡查', 预期收益: ['普通提灯×1', '50Z'] },
          { id: 'PAD-3', 类别: '支线任务', 等级: 'D', 标题: '谷仓防潮', 预期收益: ['普通石灰袋×2', '50Z'] },
        ],
      },
    },
  };
  const sidePlot = renderEjs(sideOnlyStat, { source: plotTpl });
  const sideUpd = renderEjs(sideOnlyStat, { source: updTpl });
  assert.doesNotMatch(sidePlot, /防早泄与步幅:/);
  assert.match(sidePlot, secretRuleRe, '纯支线无防早泄与步幅铁律时仍须由通用规则完整兜底正文与选项防剧透');
  assert.match(sidePlot, new RegExp(`已跟踪任务（${plotAnchorRe.source}）:`));
  assert.doesNotMatch(sidePlot, /已跟踪任务（[^）]*后台 `定调`/);
  assert.match(sideUpd, new RegExp(`板上任务（${updAnchorRe.source}）:`));

  // 3) mentioned 统一 [n□] 格式、refill 全量旧任务联动与公会 DLC 委托板封口
  const mentionedAndDlcStat = {
    世界: { 地点: '风车镇-冒险者公会大厅', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: {},
    事件: {
      冒险者扩展: { 冒险者公会: { 启用: true } },
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          {
            id: 'PUB-01',
            类别: '支线任务',
            等级: 'C',
            标题: '南坡林道清障',
            方式: '委托',
            引导: '冒险者公会公告板',
            地点: '风车镇',
            摘要: '公会张贴悬赏清理倒伏枯木。',
            预期收益: ['优良伐木手斧×1', '500Z帝冕币'],
          },
          {
            id: 'PUB-02',
            类别: '支线任务',
            等级: 'D',
            标题: '河岸石灯巡检',
            方式: '委托',
            引导: '冒险者公会公告板',
            地点: '风车镇',
            摘要: '镇公所请人补点河岸石灯。',
            预期收益: ['普通灯油瓶×2', '150Z帝冕币'],
          },
        ],
      },
    },
  };
  const mentionChat = [{ is_user: true, mes: '我在公会委托板前打听南坡林道清障的详情。' }];
  const dlcPlot = renderEjs(mentionedAndDlcStat, { source: plotTpl, chat: mentionChat, lastUserMessageId: 0 });
  const dlcUpd = renderEjs(mentionedAndDlcStat, { source: updTpl, chat: mentionChat, lastUserMessageId: 0 });
  assert.match(dlcUpd, /\[1□\]优良伐木手斧×1/, 'mentioned 项在 order:101500 中必须带 [1□] 标记而非裸明文');
  assert.match(dlcPlot, secretRuleRe, 'refill 轮与 mentioned 场景下剧情引导条须展开完整保密规则');
  assert.match(dlcPlot, /不泄露后台定调、阻力或真相；并入条目的明面报酬沿用摘要定额货币或同级委托基准（可附「另含对应品质额外收获」）/, '公会委托板看榜态须封堵后台设定与未兑现非货币明细');

  // 4) 静默门控（全 [✓]、0 跟踪空闲、纯事件链）vs 仅剩 [✕] 保持激活
  const allClaimedStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: { 城西草药补采: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        已兑现: { 'SD-01': [1, 2] },
        列表: [
          {
            id: 'SD-01',
            类别: '支线任务',
            等级: 'D',
            标题: '城西草药补采',
            方式: '委托',
            地点: '风车镇',
            摘要: '药房急缺两捆止血草。',
            预期收益: ['普通急救草药包×2', '120Z帝冕币'],
          },
          { id: 'PAD-1', 类别: '支线任务', 等级: 'D', 标题: '南坡拾柴', 预期收益: ['普通松枝×2', '50Z'] },
          { id: 'PAD-2', 类别: '支线任务', 等级: 'D', 标题: '西桥巡查', 预期收益: ['普通提灯×1', '50Z'] },
          { id: 'PAD-3', 类别: '支线任务', 等级: 'D', 标题: '谷仓防潮', 预期收益: ['普通石灰袋×2', '50Z'] },
        ],
      },
    },
  };
  const allClaimedPlot = renderEjs(allClaimedStat, { source: plotTpl });
  const allClaimedUpd = renderEjs(allClaimedStat, { source: updTpl });
  assert.doesNotMatch(allClaimedPlot, secretRuleRe, '全部已兑现时剧情引导条应退回轻兜底');
  assert.match(allClaimedPlot, /`<task_info>` 奖励栏只写明面定额货币、`摘要` 已公开报酬或品质概括，不提前列出未兑现的具体物品/);
  assert.doesNotMatch(allClaimedPlot, plotAnchorRe, '全部已兑现时剧情列表头不得输出保密锚点');
  assert.doesNotMatch(allClaimedUpd, updAnchorRe, '全部已兑现时变量列表头不得输出保密锚点');

  const onlyLostStat = {
    ...allClaimedStat,
    事件: {
      任务情报板: {
        ...allClaimedStat.事件.任务情报板,
        已兑现: { 'SD-01': [2] },
        已失效: { 'SD-01': [1] },
      },
    },
  };
  const onlyLostPlot = renderEjs(onlyLostStat, { source: plotTpl });
  const onlyLostUpd = renderEjs(onlyLostStat, { source: updTpl });
  assert.match(onlyLostPlot, secretRuleRe, '仅剩已错失 [✕] 栏位时仍须保持保密规则激活');
  assert.match(onlyLostPlot, plotAnchorRe);
  assert.match(onlyLostUpd, updAnchorRe);

  const chainOnlyStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: { 失落圣印: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [{
          id: 'EC-01',
          类别: '剧情任务',
          等级: 'B',
          标题: '【事件链】失落圣印',
          方式: '调查',
          地点: '风车镇',
          摘要: '追查旧圣印下落。',
          预期收益: ['稀有圣印碎片×1'],
        }],
      },
    },
  };
  const chainPlot = renderEjs(chainOnlyStat, { source: plotTpl });
  const chainUpd = renderEjs(chainOnlyStat, { source: updTpl });
  assert.doesNotMatch(chainPlot, secretRuleRe, '纯事件链豁免情报板收益保密长句');
  assert.doesNotMatch(chainPlot, plotAnchorRe);
  assert.doesNotMatch(chainUpd, updAnchorRe);

  // 5) 单条目模式（all）动静分离
  const idleAllStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { id: 'I-1', 类别: '支线任务', 等级: 'D', 标题: '杂务甲', 预期收益: ['普通绳索×1', '50Z'] },
          { id: 'I-2', 类别: '支线任务', 等级: 'D', 标题: '杂务乙', 预期收益: ['普通火把×2', '50Z'] },
          { id: 'I-3', 类别: '支线任务', 等级: 'D', 标题: '杂务丙', 预期收益: ['普通干粮×2', '50Z'] },
        ],
      },
    },
  };
  const idleAllOut = renderEjs(idleAllStat, { source: ejsSource });
  assert.doesNotMatch(idleAllOut, secretRuleRe, '单条目 0 跟踪空闲轮不得注入长保密规则');
  assert.doesNotMatch(idleAllOut, updAnchorRe);
  const activeAllOut = renderEjs(raceMainStat, { source: ejsSource });
  assert.match(activeAllOut, secretRuleRe, '单条目活跃轮须展开与双条目一致的共享保密规则');
  assert.match(activeAllOut, new RegExp(`板上任务（后台 \`定调\`\/\`阻力\`\/\`实情\` 仅作幕后参考，不提前泄露；${updAnchorRe.source}）:`));

  // 6) 上游薄引子省略预期收益封口（城镇 init、野外 rescan、非生成轮剧情追加）
  const townInitUpd = renderEjs({ 世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-1日' }, 事件: {} }, { source: updTpl });
  assert.match(townInitUpd, /本批新建本地主线与支线一律省略 `预期收益` 字段/);
  assert.match(townInitUpd, /不预写幕后阴谋或未查实的作案定性，不在结尾用「但\/可\/却……私下……」点破疑点/);
  const wildRescanUpd = renderEjs({
    世界: { 地点: '永寂雷林', 时间: '复兴纪元488年-1月-1日' },
    事件: { 任务情报板: { 区域键: '永寂雷林', 区域: '永寂雷林', 待重扫: { 触发: true, 野外免费探索: true, 消息数: 5 }, 列表: [] } },
  }, { source: updTpl });
  assert.match(wildRescanUpd, /本批新建本地主线与支线一律省略 `预期收益` 字段/, '野外探索合流为薄引子无固定报酬');
  assert.match(raceUpd, /剧情追加:[\s\S]*写清起因、当地切口与明面报酬方向，不预写幕后结局，省略 `真相` 与 `预期收益`/);
  assert.match(allClaimedUpd, /剧情追加:[\s\S]*省略 `真相` 与 `预期收益`/);
  assert.match(idleAllOut, /剧情追加:[\s\S]*省略 `真相` 与 `预期收益`/);
});

test('组队赏金分账兼容：城镇放开（团队）后缀、建板份额格式、结算松绑与原地条件注入', () => {
  const wb = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = wb.entries['0'].content;
  const updTpl = wb.entries['1'].content;
  const teamShareLine = '；团队委托按<任务与委托规则>分账，货币按 <user> 份额结算，非货币栏位默认归 <user>';
  const settleClaimLine = '仅付定金或未结清约定份额的金钱栏不标记';

  // 1) 建板轮分流：常规城镇放开（团队）后缀且薄引子自然交代明面报酬；野外轻模式不带个人/团队后缀且无固定赏金
  const townInitUpd = renderEjs(
    { 世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-1日' }, 事件: {} },
    { source: updTpl },
  );
  assertCleanOutput(townInitUpd, 'team-town-init-upd');
  assert.match(townInitUpd, /不带 `（个人）` 后缀，团队任务可附 `（团队）`/);
  assert.match(townInitUpd, /城镇委托在 `摘要` 中自然交代明面定额货币或大致报酬方向/);

  const wildRescanUpd = renderEjs({
    世界: { 地点: '永寂雷林', 时间: '复兴纪元488年-1月-1日' },
    事件: { 任务情报板: { 区域键: '永寂雷林', 区域: '永寂雷林', 待重扫: { 触发: true, 野外免费探索: true, 消息数: 5 }, 列表: [] } },
  }, { source: updTpl });
  assertCleanOutput(wildRescanUpd, 'team-wild-rescan-upd');
  assert.match(wildRescanUpd, /不带 `（个人\/团队）` 后缀/, '野外探索标题规则保持原样');
  assert.match(wildRescanUpd, /本批新建本地主线与支线一律省略 `预期收益` 字段/, '野外探索不生成固定赏金与分栏规则');
  assert.match(wildRescanUpd, /野外与机遇探索不设固定雇主赏金/);

  // 2) 0 接取空闲、单人活跃、DLC 队长独行单人支线均零注入 _teamShareBit，无双分号；单人活跃 update 命中松绑文案
  const baseSingleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: { 城西草药补采: { 状态: '进行中' } },
    事件: {
      冒险者扩展: { 冒险者等级: 'C', 团队系统: { 模式: '队长', 团队名: '微风小队' } },
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-10日',
        列表: [
          {
            id: 'SD-01',
            类别: '支线任务',
            等级: 'C',
            标题: '城西草药补采',
            方式: '委托',
            地点: '风车镇',
            摘要: '药房急缺止血草。',
            预期收益: ['普通急救草药包×2', '2500Z帝冕币'],
          },
          { id: 'PAD-1', 类别: '支线任务', 等级: 'D', 标题: '南坡拾柴', 预期收益: ['普通松枝×2', '300Z'] },
          { id: 'PAD-2', 类别: '支线任务', 等级: 'D', 标题: '西桥巡查', 预期收益: ['普通提灯×1', '300Z'] },
          { id: 'PAD-3', 类别: '支线任务', 等级: 'D', 标题: '谷仓防潮', 预期收益: ['普通石灰袋×2', '300Z'] },
        ],
      },
    },
  };
  const singlePlot = renderEjs(baseSingleStat, { source: plotTpl });
  const singleUpd = renderEjs(baseSingleStat, { source: updTpl });
  const singleAll = renderEjs(baseSingleStat, { source: ejsSource });
  assert.doesNotMatch(singlePlot, /undefined|NaN|<%|%>/, 'team-single-plot 不得出现未定义或 EJS 残留');
  assertCleanOutput(singleUpd, 'team-single-upd');
  assertCleanOutput(singleAll, 'team-single-all');
  assert.ok(!singlePlot.includes(teamShareLine), '装有 DLC 团队档案但独行做单人支线时，plot 不得误注团队分账句');
  assert.ok(!singleAll.includes(teamShareLine), '单条目单人支线不得误注团队分账句');
  assert.ok(!singlePlot.includes('；；') && !singleAll.includes('；；'), '单人模式拼接不得出现双分号');
  assert.ok(singleUpd.includes(settleClaimLine), '单人活跃 update 须命中松绑后的打钩门槛');
  assert.ok(!singleUpd.includes('未发足额的金钱栏不标记'));

  // 3) 团队触发 3 路径（标题含（团队）、预期收益含团队总赏金/按人数分账、/任务列表 键名含（团队））在 plot 与 all 均精准激活，且无括号嵌套与双分号
  const teamCases = [
    {
      name: 'title-team',
      formalKey: '矿坑魔狼清剿（团队）',
      item: { id: 'T1', 类别: '本地主线', 等级: 'C', 标题: '矿坑魔狼清剿（团队）', 方式: '悬赏', 摘要: '清剿狼群。', 预期收益: ['优良猎刃×1', '普通兽牙×2', '12000Z 帝冕币'] },
    },
    {
      name: 'reward-share',
      formalKey: '废矿道护航',
      item: { id: 'T2', 类别: '本地主线', 等级: 'C', 标题: '废矿道护航', 方式: '委托', 摘要: '护送车队。', 预期收益: ['优良护符×1', '普通油灯×1', '团队总赏金 12000Z 帝冕币（个人份额 3000Z）'] },
    },
    {
      name: 'reward-headcount',
      formalKey: '沼泽清淤',
      item: { id: 'T3', 类别: '支线任务', 等级: 'C', 标题: '沼泽清淤', 方式: '悬赏', 摘要: '清剿水妖。', 预期收益: ['普通净水草×2', '团队总赏金 10000Z 帝冕币（按人数分账）'] },
    },
    {
      name: 'formal-key-team',
      formalKey: '港口货栈夜守（团队）',
      item: { id: 'T4', 类别: '支线任务', 等级: 'C', 标题: '港口货栈夜守', 方式: '委托', 摘要: '协同守夜。', 预期收益: ['普通火油瓶×2', '2500Z 帝冕币'] },
    },
  ];
  for (const tc of teamCases) {
    const stat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
      任务列表: { [tc.formalKey]: { 状态: '进行中' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-1月-10日',
          列表: [
            tc.item,
            { id: 'P1', 类别: '支线任务', 等级: 'D', 标题: '杂务一', 预期收益: ['普通绳索×1', '100Z'] },
            { id: 'P2', 类别: '支线任务', 等级: 'D', 标题: '杂务二', 预期收益: ['普通火把×1', '100Z'] },
            { id: 'P3', 类别: '支线任务', 等级: 'D', 标题: '杂务三', 预期收益: ['普通干粮×1', '100Z'] },
          ],
        },
      },
    };
    const pOut = renderEjs(stat, { source: plotTpl });
    const uOut = renderEjs(stat, { source: updTpl });
    const aOut = renderEjs(stat, { source: ejsSource });
    assert.doesNotMatch(pOut, /undefined|NaN|<%|%>/, `team-plot-${tc.name} 不得出现未定义或 EJS 残留`);
    assertCleanOutput(uOut, `team-upd-${tc.name}`);
    assertCleanOutput(aOut, `team-all-${tc.name}`);
    assert.ok(pOut.includes(teamShareLine), `${tc.name}：plot 应命中团队分账边界`);
    assert.ok(!uOut.includes(teamShareLine), `${tc.name}：双条目 update 角色不得重复注入 _teamShareBit`);
    assert.ok(aOut.includes(teamShareLine), `${tc.name}：单条目 all 应命中团队分账边界`);
    assert.ok(!pOut.includes('；；') && !aOut.includes('；；'), `${tc.name}：拼接不得产生双分号`);
    assert.ok(!aOut.includes('（非货币栏位默认归 <user>）'), `${tc.name}：不得出现全角括号嵌套`);
  }

  // 4) 纯事件链即使标题含「团队」也不误触发 _teamShareBit
  const teamChainStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
    任务列表: { '灰塔团队远征': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [{
          id: 'EC-T',
          类别: '剧情任务',
          等级: 'B',
          标题: '【事件链】灰塔团队远征',
          方式: '探索',
          摘要: '随队探索灰塔。',
          预期收益: ['团队总赏金 30000Z 帝冕币（个人份额 7500Z）'],
        }],
      },
    },
  };
  assert.ok(!renderEjs(teamChainStat, { source: plotTpl }).includes(teamShareLine), '纯事件链条目须豁免 _teamShareBit');
  assert.ok(!renderEjs(teamChainStat, { source: ejsSource }).includes(teamShareLine), '单条目纯事件链须豁免 _teamShareBit');

  // 5) 前端盲盒归类与文本清洗对新团队赏金写法完全兼容
  const shareRaw = '团队总赏金 12000Z 帝冕币（个人份额 3000Z）';
  const headRaw = '团队总赏金 12000Z 帝冕币（按人数分账）';
  assert.equal(cleanRewardDisplayText(shareRaw), shareRaw, 'cleanRewardDisplayText 不得误删（个人份额 3000Z）');
  assert.equal(cleanRewardDisplayText(headRaw), headRaw, 'cleanRewardDisplayText 不得误删（按人数分账）');
  const shareCls = classifyRewardSlot(shareRaw, { slot: 3, category: '本地主线', rank: 'C', totalSlots: 3 });
  const headCls = classifyRewardSlot(headRaw, { slot: 2, category: '支线任务', rank: 'C', totalSlots: 2 });
  assert.equal(shareCls.tier, 'currency');
  assert.equal(shareCls.fullLabel, '货币赏金');
  assert.equal(headCls.tier, 'currency');
  assert.equal(headCls.fullLabel, '货币赏金');
});

test('奖励尺度双档单分支隔离、新档首轮 localStorage 回退、relocate 保护与空闲轮门禁', () => {
  const wbJson = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = wbJson.entries['0'].content;
  const updTpl = wbJson.entries['1'].content;

  // 1) 建板轮（init）：默认原版写实 vs 丰厚越级（薄引子自然结算双档单分支隔离）
  const initStd = renderEjs({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    事件: {},
  }, { source: updTpl });
  assertCleanOutput(initStd, 'reward-scale-init-std');
  assert.match(initStd, /本批新建本地主线与支线一律省略 `预期收益` 字段/);
  assert.match(initStd, /D 级禁用武器、防具、饰品与图纸，C 级禁用武器、防具与装备图纸，D~B 级禁用技能书；单条本地主线成品装备至多 1 件，支线禁用武器、防具与饰品/);
  assert.match(initStd, /单处地点全程只结算 1 批核心收获，反复搜查未预设的暗格或密室时不凭空追加高价值物品/);
  assert.doesNotMatch(initStd, /丰厚越级|可\+1 档|最高神话|支线仅 B 级可给至多 1 件实用装备或道具|剧情任务（6 栏/);

  const initGen = renderEjs({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 奖励尺度: 'generous', 待重扫: { 触发日: '复兴纪元488年-4月-12日' } } },
  }, { source: updTpl });
  assertCleanOutput(initGen, 'reward-scale-init-gen');
  assert.match(initGen, /高危秘藏或强敌巢穴圆满收束时核心秘藏可\+1 档，最高神话/);
  assert.match(initGen, /D 级禁用武器、防具、饰品与图纸，C 级禁用武器与防具，D~B 级禁用技能书；单条本地主线成品装备至多 1 件，支线仅 B 级可给至多 1 件实用装备或道具/);
  assert.doesNotMatch(initGen, /C 级禁用武器、防具与装备图纸|支线禁用武器、防具与饰品|剧情任务（6 栏/);

  // 2) 全新未建板首轮 init 安全回退 localStorage；既有存档严格单源不读 localStorage
  const prevStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: { getItem: (k) => (k === 'quest_helper_reward_scale_v1' ? 'generous' : null) },
    });
    const freshInitWithLs = renderEjs({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
      事件: {},
    }, { source: updTpl });
    assert.match(freshInitWithLs, /核心秘藏可\+1 档，最高神话/, '全新未建板首轮 init 应安全回退读取全局 localStorage');
    assert.match(freshInitWithLs, /"奖励尺度": "generous"/, '丰厚越级首轮建板 insert 模板应同步写入 奖励尺度 键，避免次轮回落 standard');
    assert.doesNotMatch(initStd, /"奖励尺度"/, '默认原版写实首轮建板模板不得写入多余的 奖励尺度 键');

    const round2AfterInit = renderEjs({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-13日-12:00' },
      任务列表: { 古渠暗流: { 状态: '进行中' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          奖励尺度: 'generous',
          列表: [
            { id: 'q_s', 类别: '剧情任务', 等级: 'C', 标题: '古渠暗流', 方式: '调查', 预期收益: ['神秘核心 ×1'] },
            { id: 'q_p1', 类别: '支线任务', 等级: 'D', 标题: '南坡采草', 方式: '委托', 预期收益: ['60Z 帝冕币'] },
            { id: 'q_p2', 类别: '支线任务', 等级: 'D', 标题: '磨坊清灰', 方式: '委托', 预期收益: ['60Z 帝冕币'] },
            { id: 'q_p3', 类别: '支线任务', 等级: 'D', 标题: '巡查旧篱', 方式: '委托', 预期收益: ['60Z 帝冕币'] },
          ],
        },
      },
    }, { source: plotTpl });
    assert.match(round2AfterInit, /仅剧情任务圆满结案时第 1 栏核心品质可\+1 档/, '首轮落盘 奖励尺度 后次轮推进须持续命中丰厚越级');

    const existingBoardNoKey = renderEjs({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
      事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 待重扫: { 触发日: '复兴纪元488年-4月-12日' } } },
    }, { source: updTpl });
    assert.match(existingBoardNoKey, /C 级禁用武器、防具与装备图纸/, '已有情报板且未写奖励尺度键时须严格走原版写实，不得回退读 localStorage');
    assert.doesNotMatch(existingBoardNoKey, /可\+1 档|最高神话/);
  } finally {
    if (prevStorageDesc) Object.defineProperty(globalThis, 'localStorage', prevStorageDesc);
    else delete globalThis.localStorage;
  }

  // 3) 活跃推进轮（plot 与单条目 all 分别校验）
  const makeActiveStat = ({ scale, category = '剧情任务', rank = 'C', title = '古渠暗流' }) => ({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    任务列表: { [title]: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        ...(scale ? { 奖励尺度: scale } : {}),
        列表: [
          {
            id: 'q_act',
            类别: category,
            等级: rank,
            标题: title,
            方式: '调查',
            摘要: '调查旧水渠异常。',
            预期收益: category === '支线任务'
              ? ['300Z 帝冕币', '普通止血草 ×2']
              : ['优良炼金滤剂 ×1', '普通原料 ×2', '300Z 帝冕币'],
          },
          { id: 'q_pad1', 类别: '支线任务', 等级: 'D', 标题: '南坡采草', 方式: '委托', 预期收益: ['60Z 帝冕币', '绷带 ×2'] },
          { id: 'q_pad2', 类别: '支线任务', 等级: 'D', 标题: '磨坊清灰', 方式: '委托', 预期收益: ['60Z 帝冕币', '干粮 ×2'] },
          { id: 'q_pad3', 类别: '支线任务', 等级: 'D', 标题: '巡查旧篱', 方式: '委托', 预期收益: ['60Z 帝冕币', '火把 ×2'] },
        ],
      },
    },
  });

  const stdStoryPlot = renderEjs(makeActiveStat({}), { source: plotTpl });
  const stdStoryAll = renderEjs(makeActiveStat({}), { source: ejsSource });
  for (const [lbl, out] of [['std-story-plot', stdStoryPlot], ['std-story-all', stdStoryAll]]) {
    assert.match(out, /D普通\/C优良\/B稀有\/A史诗\/S传说封顶/, `${lbl}: 默认档活跃剧情须写明五档封顶`);
    assert.match(out, /仅秘藏、缴获、工坊试制或权贵重赏可发放成品装备，按 `预期收益` 栏位具象化结算且不额外加赠/, `${lbl}: 默认档活跃剧情须禁临场加赠`);
    assert.doesNotMatch(out, /可\+1 档|最高神话/, `${lbl}: 默认档活跃剧情不得出现 +1 档或最高神话`);
  }

  const genStoryPlot = renderEjs(makeActiveStat({ scale: 'generous' }), { source: plotTpl });
  const genStoryAll = renderEjs(makeActiveStat({ scale: 'generous' }), { source: ejsSource });
  for (const [lbl, out] of [['gen-story-plot', genStoryPlot], ['gen-story-all', genStoryAll]]) {
    assert.match(out, /仅剧情任务圆满结案时第 1 栏核心品质可\+1 档/, `${lbl}: 丰厚越级活跃剧情须命中 +1 档`);
    assert.match(out, /最高神话/, `${lbl}: 丰厚越级活跃剧情须命中最高神话`);
  }

  const genLocalPlot = renderEjs(makeActiveStat({ scale: 'generous', category: '本地主线', title: '风车修缮' }), { source: plotTpl });
  const genLocalAll = renderEjs(makeActiveStat({ scale: 'generous', category: '本地主线', title: '风车修缮' }), { source: ejsSource });
  const genLocalAllClaimLine = genLocalAll.split('\n').find((l) => l.includes('收益兑现:')) || '';
  assert.doesNotMatch(genLocalPlot, /可\+1 档|最高神话/, '丰厚越级仅本地主线活跃时 plot 不得出现 +1 档或最高神话');
  assert.match(genLocalAllClaimLine, /品质按原等级封顶/, '丰厚越级仅本地主线活跃时 all 收益兑现应写明品质按原等级封顶');
  assert.doesNotMatch(genLocalAllClaimLine, /可\+1 档|最高神话/, '丰厚越级仅本地主线活跃时 all 收益兑现不得出现 +1 档或最高神话');

  const stdSidePlot = renderEjs(makeActiveStat({ category: '支线任务', title: '麦田除虫' }), { source: plotTpl });
  const stdSideAll = renderEjs(makeActiveStat({ category: '支线任务', title: '麦田除虫' }), { source: ejsSource });
  assert.match(stdSidePlot, /总值匹配委托基准与委托人财力，不发放武器、防具与饰品/);
  assert.match(stdSideAll, /总值匹配委托基准与委托人财力，不发放武器、防具与饰品/);

  // 4) relocate 时 _preservedKeysText 保留「奖励尺度」
  const relocOut = renderEjs({
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-4月-14日-12:00' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        奖励尺度: 'generous',
        列表: [],
      },
    },
  }, { source: updTpl });
  assert.match(relocOut, /「奖励尺度」/, '换区重建列表时须保护既有「奖励尺度」控制键');

  // 5) 空闲轮字符长度门禁（默认与 generous 均无膨胀）
  for (const scale of [undefined, 'generous']) {
    const idleBase = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
      任务列表: {},
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-12日',
          ...(scale ? { 奖励尺度: scale } : {}),
          列表: [
            { id: 'q1', 类别: '剧情任务', 等级: 'C', 标题: '古渠暗流', 方式: '调查', 预期收益: ['400Z'] },
            { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '粮仓盘点', 方式: '委托', 预期收益: ['300Z'] },
            { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '药草采摘', 方式: '委托', 预期收益: ['50Z'] },
            { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '夜巡守望', 方式: '委托', 预期收益: ['50Z'] },
          ],
        },
      },
    };
    const idleUpd = renderEjs(idleBase, { source: updTpl });
    const idleAll = renderEjs(idleBase, { source: ejsSource });
    assert.ok(idleAll.length < 2400, `scale=${scale || 'std'} 空闲 all 长度 ${idleAll.length} 须 < 2400`);
    assert.ok(idleUpd.length < 2900, `scale=${scale || 'std'} 空闲 upd 长度 ${idleUpd.length} 须 < 2900`);
    assert.doesNotMatch(idleUpd, /低阶红线与分栏|总值与来源红线/);
  }
});

test('生命层级解析单一真源、5 档建板定级引导、野外隔离与冒险者 DLC 未登记门控', () => {
  // 1) parseLifeTier & qualityCapForLifeTier 全边界
  assert.equal(parseLifeTier('第七层级/登神'), 7);
  assert.equal(parseLifeTier('第七层级 (神祇)'), 7);
  assert.equal(parseLifeTier('神祇', 1), 7);
  assert.equal(parseLifeTier('唯一神祇', 1), 7);
  assert.equal(parseLifeTier('登神长阶'), 0);
  assert.equal(parseLifeTier('第四层级 (登神长阶)'), 4);
  assert.equal(parseLifeTier('三要素史诗'), 4);
  assert.equal(parseLifeTier('第五层级 (LV.19)'), 5);
  assert.equal(parseLifeTier('三阶'), 3);
  assert.equal(parseLifeTier('七'), 7);
  assert.equal(parseLifeTier('', 'Lv.25'), 7);
  assert.equal(parseLifeTier('', 5), 2);
  assert.equal(parseLifeTier('', '-5'), 0);
  assert.equal(parseLifeTier(0), 0);
  assert.equal(LIFE_TIER_QUALITY_MAP[7], '神话');
  assert.equal(qualityCapForLifeTier(7), '神话');
  assert.equal(qualityCapForLifeTier(0), '稀有');

  // 2) 关系列表 NPC 7 层/LV.19 与默认 { 等级: 1, 生命层级: "" } 回归
  const rels = readRelationsList({
    关系列表: {
      缇娅: { 好感度: 100, 在场: true, 生命层级: '第七层级 (神祇)' },
      库尔嘎: { 好感度: 50, 在场: true, 生命层级: '第五层级 (LV.19)' },
      普通路人: { 好感度: 50, 在场: true, 等级: 1, 生命层级: '' },
    },
  });
  const byName = Object.fromEntries(rels.map((r) => [r.name, r]));
  assert.equal(byName['缇娅'].lifeTier, 7);
  assert.equal(byName['缇娅'].qualityCap, '神话');
  assert.equal(byName['库尔嘎'].lifeTier, 5);
  assert.equal(byName['库尔嘎'].qualityCap, '传说');
  assert.equal(byName['普通路人'].lifeTier, 0);
  assert.equal(byName['普通路人'].qualityCap, '稀有');

  const wb = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updTpl = wb.entries['1'].content;
  const plotTpl = wb.entries['0'].content;
  const bondRelPlot = renderEjs({
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-6月-24日-12:00' },
    关系列表: {
      缇娅: { 好感度: 100, 在场: true, 生命层级: '第七层级/登神', 背景故事: '神祇化身。' },
      普通路人: { 好感度: 50, 在场: true, 等级: 1, 生命层级: '' },
    },
    事件: {
      任务情报板: {
        区域键: '诺瓦·瓦伦蒂亚城',
        区域: '诺瓦·瓦伦蒂亚城',
        列表: [],
        羁绊: { 进行中: { 角色: '缇娅', 档位: 100, 类型: '终章', 标题: '神座余光', 阶段: '启幕' } },
      },
    },
  }, { source: plotTpl });
  assert.match(bondRelPlot, /7层→上限神话/, '世界书羁绊侧也须识别 7 层级上限神话');
  const bondDefaultNpcPlot = renderEjs({
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-6月-24日-12:00' },
    关系列表: { 普通路人: { 好感度: 50, 在场: true, 等级: 1, 生命层级: '' } },
    事件: {
      任务情报板: {
        区域键: '诺瓦·瓦伦蒂亚城',
        区域: '诺瓦·瓦伦蒂亚城',
        列表: [],
        羁绊: { 进行中: { 角色: '普通路人', 档位: 50, 类型: '破冰', 标题: '街角偶遇', 阶段: '启幕' } },
      },
    },
  }, { source: plotTpl });
  assert.match(bondDefaultNpcPlot, /上限稀有/, '世界书羁绊侧对缺省生命层级 NPC 不得用等级:1 降档为普通');
  assert.doesNotMatch(bondDefaultNpcPlot, /1层→上限普通/);

  // 3) 建板 5 档分层（1~7 层与 0 层）与常规城镇 / 野外轻模式门控
  const t1Out = renderEjs({
    主角: { 生命层级: '第一层级/普通', 等级: 2 },
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {},
  }, { source: updTpl });
  assert.match(t1Out, /在上限内贴合 <user> 第 1 层级实力选档，优先 D~C 级；/);
  assert.doesNotMatch(t1Out, /普通低危村镇严守当地上限|未登记或公会、行会评级低于实力时/);

  const t2Out = renderEjs({
    主角: { 生命层级: '第二层级/中坚', 等级: 5 },
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {},
  }, { source: updTpl });
  assert.match(t2Out, /在上限内贴合 <user> 第 2 层级实力选档，优先 C 级；/);
  assert.doesNotMatch(t2Out, /普通低危村镇严守当地上限|未登记或公会、行会评级低于实力时/);

  const t3Out = renderEjs({
    主角: { 生命层级: '第三层级/精英', 等级: 10 },
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {},
  }, { source: updTpl });
  assert.match(t3Out, /在上限内贴合 <user> 第 3 层级实力选档，优先 C~B 级；/);
  assert.doesNotMatch(t3Out, /普通低危村镇严守当地上限|未登记或公会、行会评级低于实力时/);

  const t4Out = renderEjs({
    主角: { 生命层级: '第四层级/史诗', 等级: 14 },
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {},
  }, { source: updTpl });
  assert.match(t4Out, /在上限内贴合 <user> 第 4 层级实力选档，优先 B~A 级，普通低危村镇严守当地上限；未登记或公会、行会评级低于实力时，高阶与 S 级事务通过势力直接委托、私下托付、异象或主动探索引出；/);

  const t7TownOut = renderEjs({
    主角: { 生命层级: '第七层级/登神', 等级: 25 },
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {},
  }, { source: updTpl });
  assertCleanOutput(t7TownOut, 'tier7-town-init');
  assert.match(t7TownOut, /在上限内贴合 <user> 第 7 层级实力选档，优先 A~S 级或当地高阶，普通低危村镇严守当地上限；未登记或公会、行会评级低于实力时，高阶与 S 级事务通过势力直接委托、私下托付、异象或主动探索引出；/);
  assert.match(t7TownOut, /本地主线（2~3 条，D~S 级，起始本区）:[\s\S]*优先非公开渠道，多条时留 1 条在公会板公开展示/);
  assert.doesNotMatch(t7TownOut, /支线任务（2~3 条/, '第 4 层级及以上高阶生态建板应跳过低阶支线配额');
  assert.match(t7TownOut, /仅 S 级任务可出现六层神话与七层成神对手/);
  assert.doesNotMatch(t7TownOut, /常规城镇 D~C 级为主|常规城镇以 D~C 级为主|4 层登神及以上/);

  // 野外轻模式：7 层跳过支线全为本地主线，0 层保留 1~2 主线 + 1~2 支线；均不得注入低危村镇句、公会渠道句或档案参考
  for (const hero of [{ 生命层级: '第七层级/登神', 等级: 25 }, {}]) {
    const wildOut = renderEjs({
      ...(Object.keys(hero).length ? { 主角: hero } : {}),
      世界: { 地点: '艾尔登大陆-永寂雷林', 时间: '复兴纪元488年-6月-24日-12:00' },
      事件: {
        冒险者扩展: { 冒险者等级: 'C', 团队系统: { 模式: '个人' } },
        任务情报板: {
          区域键: '诺瓦·瓦伦蒂亚城',
          区域: '诺瓦·瓦伦蒂亚城',
          列表: [],
          待重扫: { 消息数: '0', 野外免费探索: true, 免费重扫: true },
        },
      },
    }, { source: updTpl });
    assert.match(wildOut, /野外探索配额/);
    if (hero['等级']) {
      assert.match(wildOut, /野外探索配额（共 2~3 条，全部非公开、无固定报酬）: 2~3 条 `本地主线`（D~S 级薄引子/);
      assert.match(wildOut, /在上限内贴合 <user> 第 7 层级实力选档，优先 A~S 级或当地高阶；/);
    } else {
      assert.match(wildOut, /野外探索配额（共 2~3 条，全部非公开、无固定报酬）: 1~2 条 `本地主线`（D~S 级薄引子[\s\S]*\+ 1~2 条 `支线任务`/);
      assert.match(wildOut, /在上限内贴合 <user> 实力选档；/);
    }
    assert.doesNotMatch(wildOut, /普通低危村镇严守当地上限|未登记或公会、行会评级低于实力时|档案参考:/, '野外轻模式严禁污染城镇村镇句、公会渠道句或档案参考');
  }

  // 4) 冒险者扩展 & 狩猎行会未登记全变体跳过档案参考；已登记低牌高战自然分流
  const unregVariants = ['', '未登记', '无', '暂无', '未加入公会', '尚未注册', '没有', '非会员', '-', 'N/A', 'none'];
  for (const rawRank of unregVariants) {
    const advUnregOut = renderEjs({
      主角: { 生命层级: '第七层级 (神祇)', 等级: 25 },
      世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
      事件: { 冒险者扩展: { 冒险者等级: rawRank, 团队系统: { 模式: '个人' } } },
    }, { source: updTpl });
    assert.match(advUnregOut, /生成规格/, `冒险者等级="${rawRank}" 须真实命中建板态`);
    assert.doesNotMatch(advUnregOut, /冒险者公会档案参考:/, `冒险者等级="${rawRank}" 不得输出档案参考压低等级`);

    const huntUnregOut = renderEjs({
      主角: { 生命层级: '第七层级 (神祇)', 等级: 25 },
      世界: { 地点: '兽族联盟-风语草原-风信子城', 时间: '复兴纪元488年-6月-24日-12:00' },
      事件: { 狩猎行会: { 猎手阶位: rawRank, 团队系统: { 模式: '个人' } } },
    }, { source: updTpl });
    assert.match(huntUnregOut, /生成规格/, `猎手阶位="${rawRank}" 须真实命中建板态`);
    assert.doesNotMatch(huntUnregOut, /狩猎行会档案参考:/, `猎手阶位="${rawRank}" 不得输出档案参考压低等级`);
  }

  const lowCardHighTierOut = renderEjs({
    主角: { 生命层级: '第七层级/登神', 等级: 25 },
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: { 冒险者扩展: { 冒险者等级: 'C', 团队系统: { 模式: '个人' } } },
  }, { source: updTpl });
  assert.match(lowCardHighTierOut, /冒险者公会档案参考:[\s\S]*冒险者等级：C[\s\S]*新建公开委托/);
  assert.match(lowCardHighTierOut, /未登记或公会、行会评级低于实力时，高阶与 S 级事务通过势力直接委托、私下托付、异象或主动探索引出/);

  // 5) 假象余震下线后，老档残留 导演状态.待引爆（假象余震 / 因果后续）均静默跳过不引爆，正常落入常规停留态
  const dueLeadBase = {
    主角: { 生命层级: '第七层级/登神', 等级: 25 },
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-24日',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'A', 标题: '灯塔异象', 方式: '探索', 预期收益: ['1000Z'] },
          { id: 'q2', 类别: '支线任务', 等级: 'B', 标题: '潮汐采样', 方式: '探索', 预期收益: ['300Z'] },
          { id: 'q3', 类别: '支线任务', 等级: 'B', 标题: '码头巡视', 方式: '委托', 预期收益: ['300Z'] },
        ],
        导演状态: {
          余震冷却: 0,
          待引爆: [{ 标题: '旧港密信', 区域: '雾晶港', 类型: '假象余震', 引信: '封蜡暗纹遇海雾显现异光', 触发后消息数: '1' }],
        },
      },
    },
  };
  const dueLeadChat = [{ is_user: true, mes: '继续逛逛港口。' }, { is_user: false, mes: '海风阵阵。' }, { is_user: true, mes: '再去码头看看。' }];
  const dueLeadOmenOut = renderEjs(dueLeadBase, { source: updTpl, chat: dueLeadChat });
  assertCleanOutput(dueLeadOmenOut, 'legacy-due-lead-aftershock');
  assert.match(dueLeadOmenOut, /同区域常规停留/);
  assert.doesNotMatch(dueLeadOmenOut, /因果引爆/);

  const dueLeadLocalOut = renderEjs({
    ...dueLeadBase,
    事件: {
      任务情报板: {
        ...dueLeadBase.事件.任务情报板,
        导演状态: {
          余震冷却: 0,
          待引爆: [{ 标题: '旧港密信', 区域: '雾晶港', 类型: '因果后续', 引信: '封蜡暗纹遇海雾显现异光', 触发后消息数: '1' }],
        },
      },
    },
  }, { source: updTpl, chat: dueLeadChat });
  assertCleanOutput(dueLeadLocalOut, 'legacy-due-lead-causal');
  assert.match(dueLeadLocalOut, /同区域常规停留/);
  assert.doesNotMatch(dueLeadLocalOut, /因果引爆/);
});

test('#021 Option 1-Clean：真随机、plot 零抽签隔离、分桶旧板避重、立场感知种子池、无骨架中性推进与低级惯性收口', () => {
  const wbJson = buildWorldbookJson(ejsSource);
  const plotTpl = wbJson.entries['0'].content;
  const updTpl = wbJson.entries['1'].content;

  // 1) 真随机（qaDeterministicGen: false）连续渲染产出差异，默认 true 稳定；plot 侧在 init/rescan 下零报错、零抽签副作用
  const baseInitStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {},
  };
  const detA = renderEjs(baseInitStat, { source: updTpl });
  const detB = renderEjs(baseInitStat, { source: updTpl });
  assert.equal(detA, detB, '默认 qaDeterministicGen=true 下同参渲染应保持确定性');
  const seenSparks = new Set();
  for (let i = 0; i < 12; i += 1) {
    const out = renderEjs(baseInitStat, {
      source: updTpl,
      qaDeterministicGen: false,
      chat: [{ is_user: true, mes: '看一眼情报板' }, { is_user: false, mes: '好的', swipes: new Array(i + 1).fill('x') }],
    });
    const spark = (out.match(/题材破框:[^\n]+/) || [''])[0];
    assert.ok(spark, '建板输出必须包含题材破框参考切面');
    seenSparks.add(spark);
  }
  assert.ok(seenSparks.size >= 2, 'qaDeterministicGen=false 连续渲染应产出不同题材破框种子组合');
  const plotInitOut = renderEjs(baseInitStat, { source: plotTpl, qaDeterministicGen: false });
  assert.match(plotInitOut, /当前环境: 雾晶港/);
  assert.doesNotMatch(plotInitOut, /本轮本地主线推荐：|题材破框:|风物取材:/);
  const townGenOut = renderEjs(baseInitStat, { source: updTpl });
  assert.match(townGenOut, /风物取材: 涉及采集、狩猎、驯养、制作原料或奖励素材时，如果上下文已有当地动植物、矿物、材料或生态拓展设定，在契合等级与情境的前提下优先取材；不强行纳入，也不违背原有的时令地貌、稀缺度与未披露限制/);

  // 2) 分桶旧板避重：旧未接任务进入本轮避重（不与已忽略重复，已接取保留项不进避重）
  const rescanBucketStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    任务列表: { 港口护航: { 状态: '进行中', 进度: '刚接单' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-24日',
        忽略: ['已忽略旧案'],
        待重扫: { 消息数: '2', 进度: '2', 花费FP: 100 },
        列表: [
          { id: 'q_keep', 类别: '本地主线', 等级: 'B', 标题: '港口护航', 方式: '委托', 真相: '【护送突围】[控制损失]常规护航', 预期收益: ['金币 ×100'] },
          { id: 'q_drop1', 类别: '本地主线', 等级: 'C', 标题: '旧案重提', 方式: '调查', 真相: '【旧案重查】[核实真伪]旧案真相', 预期收益: ['金币 ×80'] },
          { id: 'q_drop2', 类别: '支线任务', 等级: 'D', 标题: '已忽略旧案', 方式: '委托', 预期收益: ['金币 ×20'] },
          { id: 'q_drop3', 类别: '支线任务', 等级: 'D', 标题: '失窃货箱', 方式: '委托', 预期收益: ['金币 ×30'] },
        ],
      },
    },
  };
  const rescanChat = [{ is_user: true, mes: 'a' }, { is_user: false, mes: 'b' }, { is_user: true, mes: 'c' }];
  const rescanBucketOut = renderEjs(rescanBucketStat, { source: updTpl, chat: rescanChat, lastUserMessageId: 2 });
  assert.match(rescanBucketOut, /本轮避重（刚替换的旧任务，不换名重出同类题材）: 旧案重提、失窃货箱/);
  assert.doesNotMatch(rescanBucketOut, /本轮避重[^\n]*已忽略旧案/, '本轮避重不得与已忽略重复');
  assert.doesNotMatch(rescanBucketOut, /本轮避重[^\n]*港口护航/, '已接取保留项不得混入本轮避重');
  assert.match(rescanBucketOut, /\[q_keep｜本地主线｜B级[^\n]*港口护航/, '已接取保留项须原样保留在板上任务中');
  const plotRescanSafe = renderEjs(rescanBucketStat, { source: plotTpl, chat: rescanChat, lastUserMessageId: 2, qaDeterministicGen: false });
  assert.match(plotRescanSafe, /已启动地区情报重扫/);

  // 3) 去标立场感知种子池：常规/守序、地下反派、野外轻模式、关注方向让权与极端 3-off 绝不复活 off 大类
  const orderOnlyTexts = ['让当地束手无策的荒诞魔物滋扰', '跨越数十年的旧物寻回委托', '惹出麻烦的陌生过客私下出资善后', '异族访客私下托办的传统仪式事务'];
  const underOnlyTexts = ['城外两方地下势力争抢的走私货物'];
  for (let d = 1; d <= 16; d += 1) {
    const dayStr = `复兴纪元488年-6月-${d}日-12:00`;
    const orderOut = renderEjs({
      世界: { 地点: `守序城${d}`, 时间: dayStr },
      事件: { 任务情报板: { 行动立场: 'order' } },
    }, { source: updTpl });
    const orderSpark = (orderOut.match(/题材破框:[^\n]+/) || [''])[0];
    assert.match(orderSpark, /公开告示向「[^」]+」、非公开传闻或私托向「[^」]+」/);
    for (const u of underOnlyTexts) assert.ok(!orderSpark.includes(u), `order 档不得抽出 underworld 种子：${orderSpark}`);

    const underOut = renderEjs({
      世界: { 地点: `黑市城${d}`, 时间: dayStr },
      事件: { 任务情报板: { 行动立场: 'underworld' } },
    }, { source: updTpl });
    const underSpark = (underOut.match(/题材破框:[^\n]+/) || [''])[0];
    assert.match(underSpark, /非公开或主动机会向「[^」]+」、「[^」]+」/);
    for (const o of orderOnlyTexts) assert.ok(!underSpark.includes(o), `underworld 档不得抽出 order 种子：${underSpark}`);
  }
  const wildSparkOut = renderEjs({
    世界: { 地点: '无尽树海', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        待重扫: { 消息数: '2', 进度: '2', 野外免费探索: true },
        列表: [{ id: 'q_town_old', 类别: '支线任务', 等级: 'D', 标题: '雾晶港旧货单', 方式: '委托' }],
      },
    },
  }, { source: updTpl, chat: rescanChat, lastUserMessageId: 2 });
  assert.match(wildSparkOut, /题材破框: 新建机遇中至少 2 条脱离当前推进中的剧情[\s\S]*（本轮参考切面：「[^」]+」、「[^」]+」；可分配给任意主线或支线，不必强行搭配骨架）/);
  assert.match(wildSparkOut, /风物取材: 涉及采集、狩猎、驯养、制作原料或奖励素材时/);
  assert.match(wildSparkOut, /本批新建机遇至多 1 条结合当前野外现有词条按立场双向衍生/, '野外首次免费探索应走本批新建机遇而非本轮重扫不再围绕');
  assert.doesNotMatch(wildSparkOut, /本轮避重[^\n]*雾晶港旧货单/, '跨区进入野外首探不得将旧城未接任务塞入本轮避重');
  assert.doesNotMatch(wildSparkOut, /不生成守城维稳类委托/, '野外轻模式绝不得出现守城维稳类委托');

  // 同野外区二次重扫应走「本轮重扫不再围绕」且正常避重本区旧野外任务
  const wildSecondRescanOut = renderEjs({
    世界: { 地点: '无尽树海', 时间: '复兴纪元488年-6月-25日-12:00' },
    事件: {
      任务情报板: {
        区域键: '无尽树海',
        区域: '无尽树海',
        更新日: '复兴纪元488年-6月-24日',
        待重扫: { 消息数: '2', 进度: '2', 花费FP: 100 },
        列表: [{ id: 'q_wild_old', 类别: '支线任务', 等级: 'C', 标题: '古树残巢', 方式: '探索' }],
      },
    },
  }, { source: updTpl, chat: rescanChat, lastUserMessageId: 2 });
  assert.match(wildSecondRescanOut, /本轮重扫不再围绕当前野外现有词条重复衍生/);
  assert.match(wildSecondRescanOut, /本轮避重（刚替换的旧任务，不换名重出同类题材）: 古树残巢/);

  const focusSparkOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: { 任务情报板: { 关注方向: { 文本: '寻找古龙遗迹', 模式: 'always' } } },
  }, { source: updTpl });
  assert.doesNotMatch(focusSparkOut, /题材破框:/, '填写关注方向时题材破框应自动让权');
  assert.match(focusSparkOut, /风物取材:/, '填写关注方向时风物取材软引导仍应保留');

  const extreme3OffOut = renderEjs({
    世界: { 地点: '黑市城', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {
      任务情报板: {
        行动立场: 'underworld',
        生成偏好: { 版本: 2, 大类: { combat: 'off', explore: 'off', mystery: 'off', craft: 'normal' } },
      },
    },
  }, { source: updTpl });
  const extremeSpark = (extreme3OffOut.match(/题材破框:[^\n]+/) || [''])[0];
  assert.match(extremeSpark, /不收金币只以物易物的过境行商/);
  assert.match(extremeSpark, /性情孤僻的城郊非人邻居/);

  // 大类保持 normal 但经禁用骨架禁光 combat/explore/mystery 全部骨架时，30 条种子池同样绝不复活全禁组
  const banned3GroupSkTags = SKELETON_CATALOG
    .filter((sk) => sk.group === 'combat' || sk.group === 'explore' || sk.group === 'mystery')
    .map((sk) => sk.tag);
  const bannedBySkOut = renderEjs({
    世界: { 地点: '黑市城', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {
      任务情报板: {
        行动立场: 'underworld',
        生成偏好: {
          版本: 2,
          大类: { combat: 'normal', explore: 'normal', mystery: 'normal', craft: 'normal' },
          禁用骨架: banned3GroupSkTags,
        },
      },
    },
  }, { source: updTpl });
  const bannedBySkSpark = (bannedBySkOut.match(/题材破框:[^\n]+/) || [''])[0];
  assert.match(bannedBySkSpark, /不收金币只以物易物的过境行商/);
  assert.match(bannedBySkSpark, /性情孤僻的城郊非人邻居/);

  // 4) 无骨架老档主线中性推进（不输出戏剧骨架），显式悬疑骨架对照仍正常注入戏剧骨架与必碰阻力
  const freeMainPlotOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    任务列表: { 失控灯塔: { 状态: '进行中', 进展: '已登塔检查' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-24日',
        列表: [
          { id: 'q_free', 类别: '本地主线', 等级: 'B', 标题: '失控灯塔', 方式: '调查', 真相: '旧水晶核心积垢导致信号错乱，清理更换即可平息', 预期收益: ['稀有晶核 ×1', '魔药 ×2', '金币 ×150'] },
          { id: 'q_s1', 类别: '支线任务', 等级: 'C', 标题: '码头发货', 方式: '委托', 预期收益: ['金币 ×40'] },
          { id: 'q_s2', 类别: '支线任务', 等级: 'C', 标题: '修补渔网', 方式: '委托', 预期收益: ['金币 ×35'] },
          { id: 'q_s3', 类别: '支线任务', 等级: 'C', 标题: '驱赶海鸥', 方式: '委托', 预期收益: ['金币 ×30'] },
        ],
      },
    },
  }, { source: plotTpl });
  assert.match(freeMainPlotOut, /自由生长:/);
  assert.match(freeMainPlotOut, /演化与完结:/);
  assert.doesNotMatch(freeMainPlotOut, /戏剧骨架:|必碰阻力/);

  const explicitMysteryPlotOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    任务列表: { 假账风波: { 状态: '进行中', 进展: '已查访商会' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-24日',
        列表: [
          { id: 'q_mys', 类别: '本地主线', 等级: 'B', 标题: '假账风波', 方式: '调查', 真相: '【旧案重查】[核实真伪]当年账册被人为调包', 预期收益: ['稀有凭证 ×1', '魔药 ×2', '金币 ×150'] },
          { id: 'q_s1', 类别: '支线任务', 等级: 'C', 标题: '码头发货', 方式: '委托', 预期收益: ['金币 ×40'] },
          { id: 'q_s2', 类别: '支线任务', 等级: 'C', 标题: '修补渔网', 方式: '委托', 预期收益: ['金币 ×35'] },
          { id: 'q_s3', 类别: '支线任务', 等级: 'C', 标题: '驱赶海鸥', 方式: '委托', 预期收益: ['金币 ×30'] },
        ],
      },
    },
  }, { source: plotTpl });
  assert.match(explicitMysteryPlotOut, /戏剧骨架: 【旧案重查】/);
  assert.match(explicitMysteryPlotOut, /必碰阻力（强推留瑕疵并划除第 1 栏）：\[核实真伪\]/);

  // 5) 低级惯性三处精准收口：高阶反 few-shot 与低牌分流 + 第 4 层跳过低阶支线 + 第 3 层支线 C~B 锚点 + 野外空板不注低价句
  const emptyRescanHighOut = renderEjs({
    主角: { 生命层级: '第四层级', 等级: 15 },
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {
      冒险者扩展: { 冒险者等级: 'D', 团队系统: { 模式: '个人' } },
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-24日',
        待重扫: { 消息数: '2', 进度: '2', 花费FP: 100 },
        列表: [],
      },
    },
  }, { source: updTpl, chat: rescanChat, lastUserMessageId: 2 });
  assert.match(emptyRescanHighOut, /新任务等级与报酬按上述规则独立选档，不受板上保留项或近期接取过的低级、低价旧任务影响/);
  assert.match(emptyRescanHighOut, /这类低阶公开委托至多保留 1 条，其余本地主线与高阶任务通过势力直接委托、私下托付、异象或主动探索按 <user> 真实实力与当地上限独立定档；不修改该档案变量/);
  assert.doesNotMatch(emptyRescanHighOut, /支线任务（2~3 条/, '第 4 层级主角应跳过低阶支线配额');
  assert.match(emptyRescanHighOut, /本地主线（2~3 条，D~S 级，起始本区）:[\s\S]*优先非公开渠道，多条时留 1 条在公会板公开展示/);

  const emptyRescanTier3Out = renderEjs({
    主角: { 生命层级: '第三层级', 等级: 10 },
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-24日',
        待重扫: { 消息数: '2', 进度: '2', 花费FP: 100 },
        列表: [],
      },
    },
  }, { source: updTpl, chat: rescanChat, lastUserMessageId: 2 });
  assert.match(emptyRescanTier3Out, /支线任务（2~3 条，D~B 级，限本区｜默认不设时限）: 在当地上限内优先 C~B 级，避免连续生成 D 级低价委托，最高 3 层级精英水准/);
  const relocateEmptyKeepOut = renderEjs({
    主角: { 生命层级: '第四层级', 等级: 15 },
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-23日',
        列表: [{ id: 'q_old_d', 类别: '支线任务', 等级: 'D', 标题: '风车镇送麦', 方式: '委托' }],
      },
    },
  }, { source: updTpl });
  assert.match(relocateEmptyKeepOut, /已跨区域迁入「雾晶港」/);
  assert.match(relocateEmptyKeepOut, /新任务等级与报酬按上述规则独立选档，不受板上保留项或近期接取过的低级、低价旧任务影响/);
  assert.doesNotMatch(wildSparkOut, /不受板上保留项或近期接取过的低级、低价旧任务影响/, '野外空板首探不得追加低价旧任务句');
  assert.doesNotMatch(
    `${emptyRescanHighOut}\n${wildSparkOut}\n${freeMainPlotOut}`,
    /大区声望|当地声望人情|须[留封择交写给]|虽可|平事|硬打|硬扛|硬撑|打完即走|全拿|踩罚则|罚则则|降冷(?![却])|B\+|禁成品|禁技能书|禁声望|均禁止|主患|另法|活棋|打卡|按头|暗坑|明说|摊明|摆到台面|堵死|亮明|利落|照面|活口|扣栏/,
    '新增输出必须通过无古风/无口语红线正则回归',
  );
});

test('refill 礼让门控、终局日记附注格式与日式西幻白话标题口径回归', () => {
  const updTpl = ejsSource
    .replace("const _wbRole = 'all';", "const _wbRole = 'update';")
    .replace('// @role all', '// @role update');
  const baseFewBoard = {
    世界: { 地点: '晨曦城', 时间: '复兴纪元488年-4月-12日-10:30' },
    主角: { 生命层级: '第三层级', 等级: 12 },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '晨曦城',
        区域: '晨曦城',
        更新日: '复兴纪元488年-4月-12日',
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'C', 标题: '城郊草药采集', 方式: '委托', 预期收益: ['40银币', '普通草药'] }],
      },
    },
    关系列表: {},
  };

  // 1) 无礼让态：列表 < 3 正常触发 refill
  const normalRefill = renderEjs(baseFewBoard, { source: updTpl });
  assert.match(normalRefill, /生成规格/, '常规态未接取 < 3 应照常触发 refill');

  // 2) 主线事件 / yieldMainBoard 活跃：暂缓自动 refill（含正向常规停留断言防空输出假阳性）
  const yieldRefill = renderEjs(baseFewBoard, {
    source: updTpl,
    eventHooks: { main_siege: { active: true, title: '赤潮围城', yieldMainBoard: true } },
  });
  assert.match(yieldRefill, /同区域常规停留/, '主线事件礼让暂缓 refill 时应落入同区域常规停留');
  assert.doesNotMatch(yieldRefill, /生成规格/, '外部事件链 yieldMainBoard 活跃时应暂缓自动 refill');

  // 3) 羁绊进行中与待开启：暂缓自动 refill；过期或已被外部 bond 接管的待开启不误锁
  const bondActiveStat = JSON.parse(JSON.stringify(baseFewBoard));
  bondActiveStat.事件.任务情报板.羁绊 = { 进行中: { 角色: '芙蕾雅', 档位: 50, 类型: '破冰', 标题: '旧剑穗', 阶段: '收束' } };
  const bondActiveOut = renderEjs(bondActiveStat, { source: updTpl });
  assert.match(bondActiveOut, /同区域常规停留/);
  assert.doesNotMatch(bondActiveOut, /生成规格/, '羁绊进行中应暂缓自动 refill');

  const bondPendStat = JSON.parse(JSON.stringify(baseFewBoard));
  bondPendStat.事件.任务情报板.羁绊 = { 待开启: { 角色: '芙蕾雅', 档位: 50, 类型: '破冰', 消息数: 2 } };
  const bondPendChat = [{ is_user: true, mes: 'a' }, { is_user: false, mes: 'b' }, { is_user: true, mes: 'c' }];
  const bondPendOut = renderEjs(bondPendStat, { source: updTpl, chat: bondPendChat });
  assert.match(bondPendOut, /同区域常规停留/);
  assert.doesNotMatch(bondPendOut, /生成规格/, '羁绊待开启有效窗口当轮应暂缓自动 refill');
  // 过期待开启节点不永久锁死 refill
  const expiredChat = Array.from({ length: 8 }, (_, i) => ({ is_user: i % 2 === 0, mes: `m${i}` }));
  assert.match(renderEjs(bondPendStat, { source: updTpl, chat: expiredChat }), /生成规格/, '过期羁绊待开启节点不得永久阻塞自动 refill');
  // 已被外部 qa_event_hooks.bond 接管（未设 yieldMainBoard）时不误锁 refill
  const takenBondPendOut = renderEjs(bondPendStat, {
    source: updTpl,
    chat: bondPendChat,
    eventHooks: { ext_bond: { active: true, title: '外部羁绊线', bond: { character: '芙蕾雅', tier: 50 } } },
  });
  assert.match(takenBondPendOut, /生成规格/, '已被外部 bond 接管的待开启节点不得误暂缓 refill');

  // 4) 剧情终局高潮：暂缓自动 refill，且终局日记附注不带外层中文括号占位与内层反引号
  const climaxStat = JSON.parse(JSON.stringify(baseFewBoard));
  climaxStat.事件.任务情报板.剧情 = {
    进行中: {
      id: 'arc_1',
      标题: '雾港的引路罗盘',
      等级: 'B',
      阶段: '终局',
      地点: '晨曦城',
      更新日: '复兴纪元488年-4月-12日',
      主角: { 姓名: '罗兰', 来源: '原创', 身份: '落魄骑士' },
      现状: '终局决断。',
    },
  };
  const climaxOut = renderEjs(climaxStat, { source: updTpl });
  assert.match(climaxOut, /同区域常规停留/);
  assert.doesNotMatch(climaxOut, /生成规格/, '剧情篇章终局高潮应暂缓自动 refill');
  assert.match(climaxOut, /"附注": "<20~45字，主角本人口吻的告别或独白，指代 <user> 用平时称呼、不保留 <user> 字面量>"/);
  assert.doesNotMatch(climaxOut, /"附注": "（/);

  // 5) 手动 rescan 穿透礼让与羁绊（用户显式操作不被误杀）
  const rescanInBond = JSON.parse(JSON.stringify(bondActiveStat));
  rescanInBond.事件.任务情报板.待重扫 = { 日期: '复兴纪元488年-4月-12日', 消息数: 1 };
  const rescanChat = [{ is_user: true, mes: 'a' }, { is_user: true, mes: 'b' }];
  const rescanOut = renderEjs(rescanInBond, { source: updTpl, chat: rescanChat, lastUserMessageId: 1 });
  assert.match(rescanOut, /生成规格/, '手动重扫 rescan 应穿透 refill 暂缓门控');
  assert.match(rescanOut, /5~10 字日式西幻白话短语/);
});

test('新得物品默认入包与防代穿约束：双条目分责、单条目去重、建板轮补盲、剧情篇章与空闲/豁免零冗余', () => {
  const wb = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = wb.entries['0'].content;
  const updTpl = wb.entries['1'].content;
  const plotRule = '新得物品默认收入背包，<user> 未明示时不代写穿戴或佩戴';
  const updRule = '<user> 新得物品默认写入 `/主角/背包`，未明示穿戴或替换时不写入 `/主角/装备`';
  const allRule = '<user> 新得物品默认收入 `/主角/背包`，未明示穿戴或替换时不代写穿戴，也不写入 `/主角/装备`';
  const countSub = (text, sub) => (text ? text.split(sub).length - 1 : 0);

  // 1) 常规任务活跃（本地主线 & 仅支线，覆盖 standard 与 generous）
  const makeQuestStat = ({ category = '本地主线', title = '灯塔检修', scale = '' } = {}) => ({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    任务列表: { [title]: { 状态: '进行中', 目标: '查明异常' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        ...(scale ? { 奖励尺度: scale } : {}),
        列表: [
          { id: 'q_act', 类别: category, 等级: 'C', 标题: title, 方式: '委托', 摘要: '查明风车镇旧灯塔异常。', 预期收益: ['180Z 帝冕币', '实用工具 ×1'] },
          { id: 'q_pad1', 类别: '本地主线', 等级: 'C', 标题: '旧桥查账', 方式: '调查', 预期收益: ['150Z 帝冕币', '通行函 ×1', '干粮 ×2'] },
          { id: 'q_pad2', 类别: '支线任务', 等级: 'D', 标题: '磨坊清灰', 方式: '委托', 预期收益: ['60Z 帝冕币', '干粮 ×2'] },
          { id: 'q_pad3', 类别: '支线任务', 等级: 'D', 标题: '巡查旧篱', 方式: '委托', 预期收益: ['60Z 帝冕币', '火把 ×2'] },
        ],
      },
    },
  });

  for (const cfg of [
    { category: '本地主线', title: '灯塔检修', scale: '' },
    { category: '本地主线', title: '灯塔检修', scale: 'generous' },
    { category: '支线任务', title: '麦田除虫', scale: '' },
    { category: '支线任务', title: '麦田除虫', scale: 'generous' },
  ]) {
    const stat = makeQuestStat(cfg);
    const outPlot = renderEjs(stat, { source: plotTpl });
    const outUpd = renderEjs(stat, { source: updTpl });
    const outAll = renderEjs(stat, { source: ejsSource });
    assert.equal(countSub(outPlot, plotRule), 1, `${cfg.category}/${cfg.scale || 'std'} plot 应恰好注入 1 次入包防代穿规则`);
    assert.doesNotMatch(outPlot, /\/主角\/装备/, `${cfg.category}/${cfg.scale || 'std'} plot 不应泄露变量路径 /主角/装备`);
    assert.equal(countSub(outUpd, updRule), 1, `${cfg.category}/${cfg.scale || 'std'} update 应恰好注入 1 次变量路径约束（不得与兑现规则重复）`);
    assert.equal(countSub(outAll, allRule), 1, `${cfg.category}/${cfg.scale || 'std'} all 应恰好注入 1 次合并约束`);
    assert.equal(countSub(outAll, plotRule), 0, `${cfg.category}/${cfg.scale || 'std'} all 不得重复输出 plotRule`);
    assert.doesNotMatch(outPlot, /；；/);
    assert.doesNotMatch(outUpd, /；；/);
    assert.doesNotMatch(outAll, /；；/);
  }

  // 2) 建板轮条件门控：纯 init / 空闲 refill 零注入；伴随活跃任务 relocate/refill 须补盲且恰好 1 次
  const pureInitStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    任务列表: {},
    事件: {},
  };
  for (const [lbl, src] of [['init-plot', plotTpl], ['init-upd', updTpl], ['init-all', ejsSource]]) {
    const out = renderEjs(pureInitStat, { source: src });
    assert.doesNotMatch(out, /新得物品默认|\/主角\/装备/, `${lbl}: 纯 init 零活跃不得注入入包约束`);
  }

  const idleRefillStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '采集药草', 方式: '委托', 预期收益: ['50Z'] }],
      },
    },
  };
  for (const [lbl, src] of [['idle-refill-plot', plotTpl], ['idle-refill-upd', updTpl], ['idle-refill-all', ejsSource]]) {
    const out = renderEjs(idleRefillStat, { source: src });
    assert.doesNotMatch(out, /新得物品默认|\/主角\/装备/, `${lbl}: 空闲 refill 不得注入入包约束`);
  }

  const activeRelocStat = {
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-4月-14日-12:00' },
    任务列表: { 灯塔检修: { 状态: '进行中', 目标: '交付结果' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q_act', 类别: '本地主线', 等级: 'C', 标题: '灯塔检修', 方式: '委托', 预期收益: ['180Z 帝冕币', '实用工具 ×1'] },
        ],
      },
    },
  };
  const relocUpd = renderEjs(activeRelocStat, { source: updTpl });
  const relocAll = renderEjs(activeRelocStat, { source: ejsSource });
  assert.equal(countSub(relocUpd, updRule), 1, '带活跃任务换区建板轮 update 须在 _genRewardSpecLine 尾句恰好补盲 1 次');
  assert.equal(countSub(relocAll, allRule), 1, '带活跃任务换区建板轮 all 须恰好补盲 1 次');
  assert.doesNotMatch(relocUpd, /；；/);
  assert.doesNotMatch(relocAll, /；；/);

  // 3) 空闲轮、纯事件链活跃、纯外部任务活跃：零冗余注入
  const idleMaintainStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '旧桥查账', 方式: '调查', 预期收益: ['150Z'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '粮仓盘点', 方式: '委托', 预期收益: ['150Z'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '磨坊清灰', 方式: '委托', 预期收益: ['50Z'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '巡查旧篱', 方式: '委托', 预期收益: ['50Z'] },
        ],
      },
    },
  };
  const pureChainStat = JSON.parse(JSON.stringify(idleMaintainStat));
  pureChainStat.任务列表 = { 古钟回响: { 状态: '进行中', 目标: '追查异响' } };
  pureChainStat.事件.任务情报板.列表.push({ id: 'ec_1', 类别: '剧情任务', 等级: 'B', 标题: '【事件链】古钟回响', 方式: '调查', 预期收益: ['200Z'] });

  const pureFormalStat = JSON.parse(JSON.stringify(idleMaintainStat));
  pureFormalStat.任务列表 = { 原版外部委托: { 状态: '进行中', 目标: '送达信件' } };

  for (const [name, stat] of [['idle', idleMaintainStat], ['pure-chain', pureChainStat], ['pure-formal', pureFormalStat]]) {
    for (const [role, src] of [['plot', plotTpl], ['upd', updTpl], ['all', ejsSource]]) {
      const out = renderEjs(stat, { source: src });
      assert.doesNotMatch(out, /新得物品默认|\/主角\/装备/, `${name}/${role} 不得误注入入包防代穿约束`);
    }
  }

  // 4) 剧情篇章（进行中 + 刚擦肩过客）双条目分责、all 去重，待立项/普通前兆零冗余
  const arcActiveStat = JSON.parse(JSON.stringify(idleMaintainStat));
  arcActiveStat.事件.任务情报板.剧情 = {
    进行中: {
      id: 'arc_bag_1',
      标题: '雾港的旧罗盘',
      等级: 'B',
      阶段: '变局',
      地点: '风车镇',
      更新日: '复兴纪元488年-4月-12日',
      主角: { 姓名: '罗兰', 来源: '原创', 身份: '见习航海士', 执念: '寻回船日志', 印象: '沉稳可靠' },
      现状: '线索受阻，正筹备突围。',
    },
  };
  const arcPlot = renderEjs(arcActiveStat, { source: plotTpl });
  const arcUpd = renderEjs(arcActiveStat, { source: updTpl });
  const arcAll = renderEjs(arcActiveStat, { source: ejsSource });
  assert.equal(countSub(arcPlot, plotRule), 1, '剧情篇章进行中 plot 应注入 1 次入包防代穿规则');
  assert.doesNotMatch(arcPlot, /\/主角\/装备/);
  assert.equal(countSub(arcUpd, updRule), 1, '剧情篇章进行中 update 应注入 1 次变量路径约束');
  assert.equal(countSub(arcAll, allRule), 1, '剧情篇章进行中 all 应合并为 1 次约束');
  assert.equal(countSub(arcAll, plotRule), 0, '剧情篇章进行中 all 不得与 L45 重复出现 plotRule');
  assert.doesNotMatch(arcAll, /；；/);

  const justMetStat = JSON.parse(JSON.stringify(idleMaintainStat));
  justMetStat.事件.任务情报板.剧情 = {
    前兆: {
      id: 'arc_met_1',
      标题: '集市的断弦琴师',
      等级: 'C',
      来源: '原创',
      形态: '擦肩',
      主角名: '伊恩',
      称呼: '背琴旅人',
      地点: '风车镇',
      引子: '在集市口短暂交谈。',
      消息数: 2,
      锁定: false,
    },
  };
  const justMetChat = [{ is_user: true, mes: 'a' }, { is_user: false, mes: 'b' }, { is_user: true, mes: '看看他怎么说' }];
  const jmPlot = renderEjs(justMetStat, { source: plotTpl, chat: justMetChat, lastUserMessageId: 2 });
  const jmUpd = renderEjs(justMetStat, { source: updTpl, chat: justMetChat, lastUserMessageId: 2 });
  const jmAll = renderEjs(justMetStat, { source: ejsSource, chat: justMetChat, lastUserMessageId: 2 });
  assert.equal(countSub(jmPlot, plotRule), 1, '刚擦肩过客 plot 应注入 1 次入包防代穿规则');
  assert.equal(countSub(jmUpd, updRule), 1, '刚擦肩过客 update 应注入 1 次变量路径约束');
  assert.equal(countSub(jmAll, allRule), 1, '刚擦肩过客 all 应合并为 1 次约束');
  assert.equal(countSub(jmAll, plotRule), 0, '刚擦肩过客 all 不得重复出现 plotRule');

  const normalOmenStat = JSON.parse(JSON.stringify(idleMaintainStat));
  normalOmenStat.事件.任务情报板.剧情 = {
    前兆: {
      id: 'arc_om_1',
      标题: '北岸的失踪灯塔守',
      等级: 'B',
      来源: '原创',
      主角名: '汉斯',
      地点: '风车镇',
      引子: '传闻北岸旧灯塔夜里仍有灯影。',
      锁定: false,
    },
  };
  assert.doesNotMatch(renderEjs(normalOmenStat, { source: updTpl }), /新得物品默认|\/主角\/装备/, '普通剧情前兆 update 不得误注入入包约束');
  assert.doesNotMatch(renderEjs(normalOmenStat, { source: ejsSource }), /新得物品默认|\/主角\/装备/, '普通剧情前兆 all 不得误注入入包约束');
});

test('行动立场第 4 档「机遇探索」与野外合流无固定报酬、硬池过滤、完整推进节奏及 UI 渲染全链路回归', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;

  // 1) SSoT 立场归一化与前端状态写入
  assert.equal(normalizeQuestStance('opportunity'), 'opportunity');
  assert.equal(normalizeQuestStance('机遇探索'), 'opportunity');
  assert.equal(normalizeQuestStance('机遇任务'), 'opportunity');
  assert.equal(normalizeQuestStance('机遇'), 'opportunity');
  const setOppRes = setQuestStance({ 事件: { 任务情报板: { 列表: [] } } }, '机遇探索');
  assert.equal(setOppRes.stat.事件.任务情报板.行动立场, 'opportunity');
  assert.match(setOppRes.done, /机遇探索/);

  // 2) 城镇「机遇探索」init/rescan：省略预期收益、1~2 主线 + 2 支线、跳过公会公开建板、硬池永不复活禁骨架/禁微词条
  const oppInitBase = {
    主角: { 等级: 10 },
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-5月-1日-10:00' },
    事件: {
      冒险者扩展: { 冒险者等级: 'B级', 团队系统: { 模式: '个人' } },
      任务情报板: {
        行动立场: 'opportunity',
        列表: [],
      },
    },
  };
  const oppInitPlot = renderEjs(oppInitBase, { source: plotTpl });
  const oppInitUpd = renderEjs(oppInitBase, { source: updTpl });
  assert.doesNotMatch(oppInitPlot, /undefined|NaN|<%|%>/, 'opp-init-plot 不得出现未定义或 EJS 残留');
  assertCleanOutput(oppInitUpd, 'opp-init-upd');
  assert.match(oppInitPlot, /机遇探索立场/);
  assert.match(oppInitUpd, /立场视角（机遇探索）:/);
  assert.match(oppInitUpd, /本批新建本地主线与支线一律省略 `预期收益` 字段/);
  assert.match(oppInitUpd, /本地主线（2 条，D~S 级，全部非公开、无固定报酬）:/);
  assert.match(oppInitUpd, /支线任务（1~2 条，D~B 级，限本区｜默认不设时限｜无固定报酬）:/);
  assert.doesNotMatch(oppInitUpd, /稀缺伏笔槽/, '假象余震下线后城镇机遇建板不再输出稀缺伏笔槽');
  assert.match(oppInitUpd, /单处地点全程只结算 1 批核心收获/);
  assert.match(oppInitUpd, /单条本地主线成品装备至多 1 件，支线禁用武器、防具与饰品/);
  assert.match(oppInitUpd, /反复搜查未预设的暗格或密室时不凭空追加高价值物品/);
  assert.doesNotMatch(oppInitUpd, /隐秘暗格|额外大货|加刷/, '机遇探索提示词不得残留诱发刷物或口语网游腔字样');
  assert.match(oppInitUpd, /无固定报酬机遇写「现场探索自得」/);
  assert.doesNotMatch(oppInitUpd, /冒险者公会档案参考/, '机遇探索立场不得注入公会公开委托档案参考');
  assert.doesNotMatch(oppInitUpd, /收益 3 栏|收益 2 栏|第 1 栏核心奖励/, '机遇探索建板不得出现常规分栏约束');
  assert.doesNotMatch(oppInitUpd, /若推荐骨架|异变秘境|高宝藏概率|白板战斗|旧战场遗冢/, '机遇探索新增提示词与种子不得出现半文言、修仙词或游戏黑话');

  // 高阶主角 + 丰厚越级尺度下城镇机遇建板：不吐雇主渠道句、跳过低阶支线、保留低阶装备与技能书禁令
  const highTierOppUpd = renderEjs({
    主角: { 生命层级: '第六层级/神话', 等级: 22 },
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-5月-2日-10:00' },
    事件: {
      任务情报板: {
        行动立场: 'opportunity',
        奖励尺度: 'generous',
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [],
      },
    },
  }, { source: updTpl });
  assert.doesNotMatch(highTierOppUpd, /势力直接委托、私下托付|低价旧任务/, '高阶城镇机遇探索建板不得吐出雇主渠道句或低价措辞');
  assert.match(highTierOppUpd, /D 级禁用武器、防具、饰品与图纸，C 级禁用武器与防具，D~B 级禁用技能书；单条本地主线成品装备至多 1 件/, '丰厚越级尺度下高阶自由探索须保留低阶装备与技能书禁令');
  assert.doesNotMatch(highTierOppUpd, /支线任务（1~2 条/, '第 6 层级主角城镇机遇建板应跳过低阶支线配额');

  // 验证 20 组不同日期采样下：城镇秘藏种子池生效、无旧骨架轮盘；同时验证 OPPORTUNITY_MICRO_BAN 硬池过滤在原地立项阻力池中严格生效
  const oppAllowedMcSet = new Set(MICRO_CATALOG.map((m) => m.tag).filter((t) => !OPPORTUNITY_MICRO_BAN.includes(t)));
  const oppSeedTexts = new Set(QUEST_TOWN_OPP_SEEDS.map((s) => s.text));
  let hitTownOppSeed = false;
  for (let d = 1; d <= 20; d += 1) {
    const statD = JSON.parse(JSON.stringify(oppInitBase));
    statD.世界.时间 = `复兴纪元488年-5月-${d}日-10:00`;
    const outD = renderEjs(statD, { source: updTpl });
    assert.doesNotMatch(outD, /骨架与词条:|稀缺伏笔槽/);
    const sparkLine = (outD.match(/^\s*题材破框:[^\n]+/m) || [''])[0];
    assert.ok(sparkLine, `第 ${d} 轮城镇机遇建板必须输出题材破框切面`);
    if ([...oppSeedTexts].some((txt) => sparkLine.includes(txt))) {
      hitTownOppSeed = true;
    }
  }
  assert.ok(hitTownOppSeed, '城镇机遇探索应在题材破框行命中城镇秘藏种子池 QUEST_TOWN_OPP_SEEDS');

  const oppDynPendingUpd = renderEjs({
    主角: { 等级: 10 },
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-5月-3日-10:00' },
    任务列表: { 失落古窖的淡蓝微光: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        行动立场: 'opportunity',
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-5月-3日',
        列表: [
          { id: 'opp1', 类别: '本地主线', 等级: 'B', 标题: '失落古窖的淡蓝微光', 方式: '探索', 摘要: '枯井底传来微弱共鸣。' },
          { id: 'opp2', 类别: '支线任务', 等级: 'C', 标题: '石砌暗格', 方式: '探索', 摘要: '墙缝暗格。' },
          { id: 'opp3', 类别: '支线任务', 等级: 'C', 标题: '残破祭坛', 方式: '异象', 摘要: '苔藓祭坛。' },
          { id: 'opp4', 类别: '支线任务', 等级: 'C', 标题: '沉没石碑', 方式: '探索', 摘要: '溪底石碑。' },
        ],
      },
    },
  }, { source: updTpl });
  const oppObstacleMatch = oppDynPendingUpd.match(/`阻力`="<原样取自 ([^ ]+) 任一词条名/);
  assert.ok(oppObstacleMatch, '城镇机遇动态本地主线待立项应输出过程阻力候选池');
  const oppObstacleTags = oppObstacleMatch[1].split('/').filter(Boolean);
  assert.ok(oppObstacleTags.length >= 10, '城镇机遇过程阻力池不应为空');
  for (const tag of oppObstacleTags) {
    assert.ok(oppAllowedMcSet.has(tag), `机遇探索过程阻力池中的 [${tag}] 必须在 16 项白名单内`);
  }
  for (const banMc of OPPORTUNITY_MICRO_BAN) {
    assert.ok(!oppObstacleTags.includes(banMc), `机遇探索过程阻力池不得包含被剔除雇主向词条 [${banMc}]`);
  }

  // 3) 运行期自由探索（空 预期收益）：保留完整推进节奏，微词条不提划除第 1 栏，跳过兑现/失效Patch
  const freeActiveStat = {
    主角: { 等级: 12 },
    世界: { 地点: '风车镇-旧城区', 时间: '复兴纪元488年-5月-6日-14:00' },
    任务列表: {
      '封印密室的异响': { 状态: '进行中', 进展: '[复兴纪元488年-5月-5日] 已找到旧城地窖暗门。' },
    },
    事件: {
      任务情报板: {
        行动立场: 'opportunity',
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-5月-5日',
        列表: [
          {
            id: 'q1',
            类别: '本地主线',
            等级: 'B',
            标题: '封印密室的异响',
            方式: '异象',
            摘要: '旧城地下封印密室夜间传出规律共鸣，疑似封存古物。',
            真相: '【异常处置】[遵守禁忌] 地窖古阵因潮湿松动，触碰火源会引爆残余魔导炉并损毁深层古物。',
            更新日: '复兴纪元488年-5月-5日',
          },
          {
            id: 'q2',
            类别: '支线任务',
            等级: 'C',
            标题: '钟楼顶层的机械暗格',
            方式: '探索',
            引导: '钟楼守夜人闲谈中提到停摆齿轮后藏着旧铜匣',
            摘要: '停摆古钟楼顶层传来异响，疑似留有无主旧物。',
          },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '废弃炼金塔的地炉', 方式: '异象', 引导: '旧塔烟囱深夜冒出淡蓝火星', 摘要: '废弃炼金塔地下仍有残余反应。' },
          { id: 'q4', 类别: '本地主线', 等级: 'B', 标题: '城郊古墓的渗寒石门', 方式: '探索', 引导: '牧羊人在北坡枯林发现了塌陷石阶', 摘要: '枯林深处露出半埋古墓入口。' },
        ],
      },
    },
  };
  const freeActivePlot = renderEjs(freeActiveStat, { source: plotTpl });
  const freeActiveUpd = renderEjs(freeActiveStat, { source: updTpl });
  assert.doesNotMatch(freeActivePlot, /undefined|NaN|<%|%>/, 'free-active-plot 不得出现未定义或 EJS 残留');
  assertCleanOutput(freeActiveUpd, 'free-active-upd');
  assert.match(freeActivePlot, /防早泄与步幅:/, '自由探索本地主线必须保留完整防早泄与步幅铁律');
  assert.match(freeActivePlot, /有感阻力不卡关:/, '自由探索本地主线必须保留有感阻力铁律');
  assert.match(freeActivePlot, /自由生长:/, '自由探索本地主线必须保留自由生长铁律');
  assert.match(freeActivePlot, /必碰阻力（强推留瑕疵，不给圆满额外收获）：\[遵守禁忌\]/, '自由探索微词条不得提划除第 1 栏');
  assert.match(freeActivePlot, /自由机遇不预设固定栏位账单，结案自然结算：/);
  assert.match(freeActivePlot, /单条本地主线成品装备至多 1 件，支线禁用武器、防具与饰品/);
  assert.match(freeActivePlot, /取得后写明已搜空并推动结案/);
  assert.doesNotMatch(freeActivePlot, /隐秘暗格|额外大货|敲墙/, '自由探索进行中剧情条不得残留诱饵或口语字样');
  assert.match(freeActivePlot, /<user> 休整或无意深入时不主动招揽/, '常规停留表头应含常驻防强推护栏');
  assert.doesNotMatch(freeActivePlot, /按普通完成划除第 1 栏|委托权责:/, '纯自由探索进行中不得输出雇主向委托权责或第 1 栏划除');
  assert.doesNotMatch(freeActiveUpd, /\[q1｜[^\n]*(?:兑现Patch|失效Patch)[：:]|折损与失效:|实际发放某栏收益时/, '纯自由探索进行中不输出兑现/失效 Patch 与折损栏位规则');
  assert.match(freeActiveUpd, /阻力核对（触发时不给圆满额外收获）：\[遵守禁忌\]/);
  assert.match(freeActiveUpd, /未设 `预期收益` 的本地主线或自由探索项失败、折损或放弃时先在 `\/任务列表` 标明/);
  assert.match(freeActiveUpd, /剧情追加:[\s\S]*省略 `真相` 与 `预期收益`/, '非生成轮机遇探索剧情追加须省略真相与预期收益');

  // 携带已接取自由探索任务跨城迁入常规秩序城镇（relocate）：建板轮同样执行自然结算封顶与单批收获红线
  const carryFreeRelocateStat = {
    主角: { 等级: 12 },
    世界: { 地点: '雾晶港-北码头', 时间: '复兴纪元488年-5月-8日-10:00' },
    任务列表: {
      '封印密室的异响': { 状态: '进行中', 进展: '[复兴纪元488年-5月-5日] 已找到旧城地窖暗门。' },
    },
    事件: {
      任务情报板: {
        行动立场: 'order',
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-5月-5日',
        列表: [freeActiveStat.事件.任务情报板.列表[0]],
      },
    },
  };
  const carryRelocUpd = renderEjs(carryFreeRelocateStat, { source: updTpl });
  assert.match(carryRelocUpd, /本批新建本地主线与支线一律省略 `预期收益` 字段.*单条本地主线成品装备至多 1 件，支线禁用武器、防具与饰品.*单处地点全程只结算 1 批核心收获，反复搜查未预设的暗格或密室时不凭空追加高价值物品/, '携带自由探索任务跨城迁入常规城镇时须保留自然结算成品红线与反刷约束');

  // 4) 空预期收益「多方竞速」纯剧情态演进（城镇过时限失败 + 隔绝不改写进展 + 竞速窗口三态分流）
  const freeRaceStat = {
    主角: { 等级: 12 },
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-5月-10日-12:00' },
    任务列表: {
      '退潮显露的沉没水渠': { 状态: '进行中', 进展: '[复兴纪元488年-5月-5日] 得知另一支探险队也在打听入口。' },
    },
    事件: {
      任务情报板: {
        行动立场: 'opportunity',
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-5月-5日',
        列表: [
          {
            id: 'q_race_free',
            类别: '本地主线',
            等级: 'B',
            标题: '退潮显露的沉没水渠',
            方式: '探索',
            时限: '复兴纪元488年-5月-8日',
            摘要: '仅在低潮显露的古水渠已被他队盯上。',
            真相: '【多方竞速】[速战速决] 外来盗宝团已雇船准备在退潮当夜抢先搬空暗室。',
            更新日: '复兴纪元488年-5月-5日',
          },
        ],
      },
    },
  };
  const freeRaceUpd = renderEjs(freeRaceStat, { source: updTpl });
  assertCleanOutput(freeRaceUpd, 'free-race-upd');
  assert.match(freeRaceUpd, /本步竞速演进（无固定栏位）：对手已捷足先登清空秘藏；城镇环境按彻底失败结案/);
  assert.match(freeRaceUpd, /隔绝环境暂不公开也不改写进展，仅按隔绝暂存Patch记录/);
  assert.match(freeRaceUpd, /"待失效":\[\]/, '空栏位竞速隔绝暂存的待失效数组应为空');

  // 竞速窗口三态（纯自由探索 vs 纯旧有栏位 vs 混合态）
  const freeRaceTrackPlot = renderEjs({
    ...freeRaceStat,
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-5月-5日-14:00' },
  }, { source: plotTpl });
  assert.match(freeRaceTrackPlot, /被对手抢先夺走深层秘藏甚至扑空作废/);
  assert.doesNotMatch(freeRaceTrackPlot, /委托人转述或告示内容/);
  const oldOnlyRaceTrackPlot = renderEjs({
    主角: { 等级: 12 },
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-5月-5日-14:00' },
    任务列表: { '矿道抢修竞标': { 状态: '进行中', 进展: '[复兴纪元488年-5月-5日] 刚接下任务。' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-5月-5日',
        列表: [{
          id: 'q_race_old',
          类别: '本地主线',
          等级: 'C',
          标题: '矿道抢修竞标',
          方式: '委托',
          摘要: '矿主悬赏抢修矿道。',
          真相: '【多方竞速】另一支工程队正赶来竞标。',
          预期收益: ['优良矿灯×1', '寒铁锭×2', '银币×300'],
          更新日: '复兴纪元488年-5月-5日',
        }],
      },
    },
  }, { source: plotTpl });
  assert.match(oldOnlyRaceTrackPlot, /折损报酬，甚至作废/);
  assert.doesNotMatch(oldOnlyRaceTrackPlot, /深层秘藏/, '纯旧有栏位竞速不得混入深层秘藏文案');

  // 5) 新旧混排兼容：旧带预期收益任务 + 新无预期收益自由探索任务共存互不干扰
  const mixedStat = JSON.parse(JSON.stringify(freeActiveStat));
  mixedStat.任务列表['旧城运货护卫'] = { 状态: '进行中', 进展: '[复兴纪元488年-5月-5日] 已出发。' };
  mixedStat.事件.任务情报板.列表.push({
    id: 'q_old',
    类别: '本地主线',
    等级: 'C',
    标题: '旧城运货护卫',
    方式: '委托',
    摘要: '商行护送药材。',
    真相: '【护送突围】[控制损失] 山道伏击。',
    预期收益: ['优良草药箱 ×1', '魔晶 ×2', '银币 ×180'],
    更新日: '复兴纪元488年-5月-5日',
  });
  const mixedPlot = renderEjs(mixedStat, { source: plotTpl });
  const mixedUpd = renderEjs(mixedStat, { source: updTpl });
  assert.match(mixedPlot, /未设 `预期收益` 的本地任务与自由机遇不走栏位兑现或划除/);
  assert.match(mixedUpd, /\[q_old｜[^\n]*兑现Patch[：:]/, '旧任务照常输出兑现Patch');
  assert.doesNotMatch(mixedUpd, /\[q1｜[^\n]*兑现Patch[：:]/, '新自由探索任务不输出兑现Patch');

  // 6) 前端 UI 渲染：4 档立场切换条 + 空收益机遇柔和提示条 + 回执自由探索结案提示
  const prevDoc = globalThis.document;
  const makeMockNode = (tag) => {
    const clsSet = new Set();
    const attrs = new Map();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      textContent: '',
      classList: {
        add: (...cs) => cs.forEach((c) => clsSet.add(c)),
        remove: (...cs) => cs.forEach((c) => clsSet.delete(c)),
        contains: (c) => clsSet.has(c),
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k),
      addEventListener: () => {},
      appendChild: (c) => {
        if (c == null || c === false) return c;
        if (typeof c === 'string' || typeof c === 'number') node.children.push({ textContent: String(c), children: [] });
        else node.children.push(c);
        return c;
      },
      append: (...items) => {
        for (const it of items) node.appendChild(it);
      },
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
    });
    return node;
  };
  const collectText = (n) => (!n ? '' : `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`);
  const findNodes = (root, pred, out = []) => {
    if (!root || typeof root !== 'object') return out;
    if (pred(root)) out.push(root);
    for (const c of root.children || []) findNodes(c, pred, out);
    return out;
  };
  globalThis.document = {
    createElement: makeMockNode,
    createElementNS: (_ns, tag) => makeMockNode(tag),
    createTextNode: (t) => ({ textContent: String(t), children: [] }),
  };
  try {
    const custDom = renderQuestCustomizeView({
      stance: 'opportunity',
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: defaultQuestGenPrefs(),
    });
    const custText = collectText(custDom);
    assert.match(custText, /随人设自动/);
    assert.match(custText, /常规秩序/);
    assert.match(custText, /机遇探索/);
    assert.match(custText, /地下与反派/);
    const oppBtn = findNodes(custDom, (n) => n.classList?.contains('qh-stance-btn') && n.classList?.contains('is-opportunity'))[0];
    assert.ok(oppBtn, '定制页应渲染带 is-opportunity 类名的机遇探索立场按钮');
    assert.equal(oppBtn.classList.contains('is-active'), true, '机遇探索立场按钮应处于激活态');

    const freeBox = renderQuestRewardsBox(
      {
        id: 'q1',
        category: '本地主线',
        rank: 'B',
        accepted: true,
        isEventChain: false,
        fromFormalOnly: false,
        isFreeExplore: true,
        rewards: [],
        rewardItems: [],
        expectedSlots: 3,
      },
      { questEditRewards: true },
    );
    const freeBoxText = collectText(freeBox);
    assert.match(freeBoxText, /机遇探索 · 自由收获/);
    assert.match(freeBoxText, /无固定报酬，收获随现场探索深度与抉择自行取得/);
    assert.doesNotMatch(freeBoxText, /待情报核实|修改模式/);
    assert.equal(findNodes(freeBox, (n) => n.classList?.contains('qh-quest-reward-empty') && n.classList?.contains('is-opportunity')).length, 1, '空收益机遇任务应带 is-opportunity 样式类');

    const naturalBox = renderQuestRewardsBox(
      {
        id: 'q_nat',
        category: '本地主线',
        rank: 'C',
        accepted: true,
        isEventChain: false,
        fromFormalOnly: false,
        rewards: [],
        rewardItems: [],
        expectedSlots: 3,
      },
      { questEditRewards: true },
    );
    const naturalBoxText = collectText(naturalBox);
    assert.match(naturalBoxText, /报酬与收获 · 随事态结算/);
    assert.match(naturalBoxText, /明面报酬见摘要，其余随事态推进与表现自然结算/);
    assert.equal(naturalBox.classList.contains('is-compact-note'), true, '常规薄引子无固定栏位应渲染紧凑自然结算提示条');

    const freeReceipts = renderReceiptsStrip([
      { id: 'r1', title: '封印密室的异响', category: '本地主线', rank: 'B', outcome: 'done', rewards: [] },
      { id: 'r2', title: '退潮显露的沉没水渠', category: '本地主线', rank: 'B', outcome: 'failed', rewards: [] },
      { id: 'r3', title: '【事件链】圣印残响', category: '剧情任务', rank: 'B', outcome: 'done', rewards: [], isEventChainReceipt: true },
      { id: 'formal:原版委托', title: '原版委托', category: '本地主线', rank: '原版', outcome: 'done', rewards: [], isFormalId: true },
    ]);
    const receiptsText = collectText(freeReceipts);
    assert.match(receiptsText, /自由探索结案 · 实际收获已随剧情入包/);
    assert.match(receiptsText, /自由探索结案 · 未取得核心收获/);
    assert.equal(
      findNodes(freeReceipts, (n) => n.classList?.contains('qh-receipt-rw-summary') && n.classList?.contains('is-opportunity')).length,
      2,
      '仅非事件链非原版的 2 条空收益回执应渲染自由探索补条，事件链与原版任务反例不得误标',
    );

    const css = readPanelCss();
    assert.match(css, /\.qh-stance-btn\.is-opportunity\.is-active/);
    assert.match(css, /\.qh\[data-theme="dark"\]\s*\.qh-stance-btn\.is-opportunity\.is-active/);
    assert.match(css, /\.qh-quest-reward-empty\.is-opportunity/);
    assert.match(css, /@media\s*\(max-width:\s*520px\)[\s\S]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);

    // 7) 端到端 sweepClosedQuests：空预期收益自由探索任务正常完成与显式失败结案 -> 生成回执 -> 渲染补条
    const e2eClosedStat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-5月-9日-12:00' },
      任务列表: {
        '封印密室的异响': { 状态: '已完成', 进展: '[复兴纪元488年-5月-9日] 破开暗格取走古物。' },
        '退潮显露的沉没水渠': { 状态: '已失败', 进展: '[复兴纪元488年-5月-9日] 对手已先一步清空秘藏。' },
      },
      事件: {
        任务情报板: {
          行动立场: 'opportunity',
          区域键: '风车镇',
          区域: '风车镇',
          列表: [
            { id: 'q_e2e_done', 类别: '本地主线', 等级: 'B', 标题: '封印密室的异响', 方式: '异象', 摘要: '旧城封印密室。' },
            { id: 'q_e2e_fail', 类别: '本地主线', 等级: 'B', 标题: '退潮显露的沉没水渠', 方式: '探索', 摘要: '退潮古水渠。' },
          ],
        },
      },
    };
    const swept = sweepClosedQuests(e2eClosedStat);
    assert.ok(swept && swept.stat && !swept.skip, 'sweepClosedQuests 应命中并清理已结案自由探索任务');
    assert.equal((swept.stat.事件.任务情报板.列表 || []).length, 0, 'sweepClosedQuests 应移除全部 2 条已结案自由探索任务');
    const sweptState = readState(swept.stat);
    assert.equal(sweptState.questBoard.receipts.length, 2);
    const e2eReceiptsText = collectText(renderReceiptsStrip(sweptState.questBoard.receipts));
    assert.match(e2eReceiptsText, /自由探索结案 · 实际收获已随剧情入包/);
    assert.match(e2eReceiptsText, /自由探索结案 · 未取得核心收获/);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('薄引子原地生长（未立项→起势→变局→终局）、高阶收尾引子与老档｜后段：平铺兼容全链路回归', () => {
  const worldbookJson = buildWorldbookJson(ejsSource);
  const plotTpl = worldbookJson.entries['0'].content;
  const updTpl = worldbookJson.entries['1'].content;

  const padOpenItems = [
    { id: 'O1', 类别: '支线任务', 等级: 'D', 标题: '南门运盐', 方式: '委托', 摘要: '送盐到南门粮店。', 预期收益: ['60Z'] },
    { id: 'O2', 类别: '支线任务', 等级: 'D', 标题: '修补路灯', 方式: '委托', 摘要: '修好广场油灯。', 预期收益: ['50Z'] },
    { id: 'O3', 类别: '支线任务', 等级: 'D', 标题: '寻回药篓', 方式: '委托', 摘要: '找回丢失药篓。', 预期收益: ['40Z'] },
  ];

  // 1) 新版薄引子本地主线全生命周期：待立项 → 起势 → 变局 → 终局（含高阶主角低危收尾顺带线索）
  const dynPendingStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-10日-10:00' },
    任务列表: { 河岸旧仓的夜灯: { 状态: '进行中', 进展: '[6月-10日] 刚接下仓务管事的委托' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-10日',
        列表: [
          {
            id: 'D1',
            类别: '本地主线',
            等级: 'C',
            标题: '河岸旧仓的夜灯',
            方式: '调查',
            摘要: '废弃谷仓深夜屡现提灯人影，仓务管事出资 400Z 请人查明。',
            更新日: '复兴纪元488年-6月-10日',
          },
          ...padOpenItems,
        ],
      },
    },
  };
  const dynPendingPlot = renderEjs(dynPendingStat, { source: plotTpl });
  const dynPendingUpd = renderEjs(dynPendingStat, { source: updTpl });
  assert.match(dynPendingPlot, /防早泄与步幅: 单轮至多推进 1 个场面节点/);
  assert.match(dynPendingPlot, /自由生长: 任务是旅途的一部分/);
  assert.match(dynPendingPlot, /演进引导: 本条尚未进入起势阶段，顺着当前场所自然展开接洽、打听或出发准备/);
  assert.match(dynPendingUpd, /原地立项（首次实质介入时在 `\/事件\/任务情报板\/列表\/0` 下逐键 insert 子路径如 `\.\.\.\/阶段`/);
  assert.match(dynPendingUpd, /`阶段`="起势"、`定调`="<12~25字后台基调>"、`阻力`="<原样取自 [^ ]+ 任一词条名/);
  assert.match(dynPendingUpd, /不照搬 `摘要`，任务外纯日常回合没有新见闻时不写笔记/, '笔记规则必须禁止纯日常回合照搬后台摘要新建笔记');
  assert.match(dynPendingUpd, /仅本轮涉及该任务时，可结合上轮接取经过与本轮正文/, '空笔记首建引导必须锚定仅本轮涉及该任务时生效');
  assert.match(dynPendingUpd, /先执行子字段更新，最后按索引从大到小倒序 `remove`/, '101500 必须写明先子字段更新后倒序 remove 的防错位顺序');

  const dynStartStat = {
    ...dynPendingStat,
    事件: {
      任务情报板: {
        ...dynPendingStat.事件.任务情报板,
        列表: [
          {
            ...dynPendingStat.事件.任务情报板.列表[0],
            阶段: '起势',
            定调: '谷仓旧账牵出私运线索',
            阻力: '核实真伪：需交叉核对仓单与夜巡交班表',
            人物: '仓务管事老巴顿｜夜巡学徒米尔',
            现状: '已与老巴顿核对钥匙去向，准备夜间蹲守旧仓北窗。',
            纪要: [],
          },
          ...padOpenItems,
        ],
      },
    },
  };
  const dynStartPlot = renderEjs(dynStartStat, { source: plotTpl });
  const dynStartUpd = renderEjs(dynStartStat, { source: updTpl });
  assert.match(dynStartPlot, /出场人物: 仓务管事老巴顿｜夜巡学徒米尔/);
  assert.match(dynStartPlot, /当前现状: 已与老巴顿核对钥匙去向，准备夜间蹲守旧仓北窗。/);
  assert.match(dynStartPlot, /后台定调: 谷仓旧账牵出私运线索/);
  assert.match(dynStartPlot, /本拍步幅: 聚焦接洽、启程与第一层阻碍；遇到第一处阻滞、痕迹或第三方就停下，单纯抵达不算`变局`/);
  assert.match(dynStartPlot, /必碰阻力（强推留瑕疵，不给圆满额外收获）：\[核实真伪\]/);
  assert.match(dynStartUpd, /原地演进（当前`起势`；常规推进用 `replace \/事件\/任务情报板\/列表\/0\/现状`[\s\S]*跨入`变局`时 `replace \/事件\/任务情报板\/列表\/0\/阶段`/);
  assert.match(dynStartUpd, /完结移出：\{ "op": "remove", "path": "\/事件\/任务情报板\/列表\/0" \}/);

  const dynTurnStat = {
    ...dynStartStat,
    事件: {
      任务情报板: {
        ...dynStartStat.事件.任务情报板,
        列表: [
          {
            ...dynStartStat.事件.任务情报板.列表[0],
            阶段: '变局',
            纪要: ['夜守撞见河道商队密卸无标铁箱。'],
          },
          ...padOpenItems,
        ],
      },
    },
  };
  const dynTurnPlot = renderEjs(dynTurnStat, { source: plotTpl });
  const dynTurnUpd = renderEjs(dynTurnStat, { source: updTpl });
  assert.match(dynTurnPlot, /前情纪要: 夜守撞见河道商队密卸无标铁箱。/);
  assert.match(dynTurnPlot, /本拍步幅: 原定做法受外力干扰、异变或诉求冲突牵制，需要临场变通或取舍，不同轮轻易化解/);
  assert.match(dynTurnUpd, /原地演进（当前`变局`[\s\S]*跨入`终局`时 `replace \/事件\/任务情报板\/列表\/0\/阶段`/);

  const dynEndHighTierStat = {
    主角: { 生命层级: '第五层级', 等级: 18 },
    ...dynTurnStat,
    事件: {
      任务情报板: {
        ...dynTurnStat.事件.任务情报板,
        列表: [
          {
            ...dynTurnStat.事件.任务情报板.列表[0],
            阶段: '终局',
          },
          ...padOpenItems,
        ],
      },
    },
  };
  const dynEndPlot = renderEjs(dynEndHighTierStat, { source: plotTpl });
  assert.match(dynEndPlot, /本拍步幅: 核心冲突摊开并进入最终处置与善后，处理妥当后顺势收束结案；契合现场时，收尾可以顺带透出一条指向邻近高危区或大城的高阶异常线索，留给 <user> 决定是否追查；不契合就直接收尾，不硬塞幕后阴谋/);

  // 2) 老档带 ｜后段： 与 ｜余震引信： 的条目平滑兼容：plot 侧清洗分隔标签并剥离引信，update 侧正常走老档兑现且不再输出展开后段或留种
  const legacySplitStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-10日-10:00' },
    任务列表: { 旧矿道的失踪测量队: { 状态: '进行中', 进展: '[6月-10日] 刚抵达矿口' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-10日',
        列表: [
          {
            id: 'L1',
            类别: '本地主线',
            等级: 'B',
            标题: '旧矿道的失踪测量队',
            方式: '调查',
            摘要: '矿口测量队失联三日，矿场管事悬赏寻人。',
            真相: '【假象余震】【骗局反制】[核实真伪] 矿口账簿与下井名册日期对不上，监工敷衍推脱｜后段：矿主暗中偷采违禁晶矿并扣押测量队长，救出人证或拿到井下样本后矿主派打手封口｜余震引信：井壁留有异界熔蚀切口',
            预期收益: ['稀有矿灯 ×1', '矿区凭证 ×1', '1200Z 帝冕币'],
          },
          ...padOpenItems,
        ],
      },
    },
  };
  const legacyPlot = renderEjs(legacySplitStat, { source: plotTpl });
  const legacyUpd = renderEjs(legacySplitStat, { source: updTpl });
  assert.match(legacyPlot, /矿口账簿与下井名册日期对不上，监工敷衍推脱；矿主暗中偷采违禁晶矿并扣押测量队长/);
  assert.match(legacyPlot, /戏剧骨架: 【骗局反制】/);
  assert.match(legacyPlot, /必碰阻力（强推留瑕疵并划除第 1 栏）：\[核实真伪\]/);
  assert.doesNotMatch(legacyPlot, /｜后段：|假象余震|余震引信|熔蚀切口/, '老档清洗后 plot 侧不得残留 ｜后段：、假象余震或余震引信');
  assert.match(legacyUpd, /兑现Patch：/);
  assert.match(legacyUpd, /任务日记:/);
  assert.doesNotMatch(legacyUpd, /展开后段（|本轮结案留种：/, 'v3.20.0 下线物理黑盒与假象余震后不再输出展开后段或留种 Patch');

  // 3) relocate 换区保留态：同时完整保留新版动态字段（保留动态）与老档完整原始真相
  const relocatePreserveStat = {
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-6月-12日-10:00' },
    任务列表: { 河岸旧仓的夜灯: { 状态: '进行中' }, 旧矿道的失踪测量队: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-10日',
        列表: [
          dynTurnStat.事件.任务情报板.列表[0],
          legacySplitStat.事件.任务情报板.列表[0],
        ],
      },
    },
  };
  const relocateUpd = renderEjs(relocatePreserveStat, { source: updTpl });
  assert.match(relocateUpd, /保留动态：阶段:变局 \/ 定调:谷仓旧账牵出私运线索 \/ 阻力:核实真伪：需交叉核对仓单与夜巡交班表 \/ 人物:仓务管事老巴顿｜夜巡学徒米尔 \/ 现状:已与老巴顿核对钥匙去向，准备夜间蹲守旧仓北窗。 \/ 纪要:夜守撞见河道商队密卸无标铁箱。/);
  assert.match(relocateUpd, /【假象余震】【骗局反制】\[核实真伪\][\s\S]*｜后段：矿主暗中偷采违禁晶矿[\s\S]*｜余震引信：井壁留有异界熔蚀切口/, 'relocate _preserveFull 必须保留老档完整原始真相');

  // 4) 空闲红线与 Token 体积验证
  const idleAll = renderEjs({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-10日-10:00' },
    任务列表: {},
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 更新日: '复兴纪元488年-6月-10日', 列表: [
      { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '送货', 方式: '委托', 摘要: '送一箱货。', 预期收益: ['60Z'] },
      { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '送信', 方式: '委托', 摘要: '送一封信。', 预期收益: ['50Z'] },
      { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '寻猫', 方式: '委托', 摘要: '找回橘猫。', 预期收益: ['40Z'] },
    ] } },
  });
  assert.ok(idleAll.length < 2400, `薄引子架构空闲 all 长度 ${idleAll.length} 必须保持 < 2400`);
  assert.doesNotMatch(idleAll, /防早泄与步幅:|原地立项|原地演进/);
});

test('生态协同边界收口：刷板全模式同区局部避重、单开零开销零点名与词条/见闻微观边界', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;

  const sampleEaActive = {
    e1: { 地标: '风车镇', 主题: '南门酒馆\n酒桶\t夜间漏酸', 状态: '萌芽' },
    e2: { 地标: '奥古斯都行省-风车镇', 主题: '铁匠铺炭炉异响与火星外溢', 状态: '发展' },
    e3: { 地标: '风车镇', 主题: '南门酒馆 酒桶 夜间漏酸', 状态: '发展' }, // 压缩空白后与 e1 重复应去重
    e4: { 地标: '雾晶港', 主题: '雾晶港外海灯塔熄灭', 状态: '发展' }, // 跨区不得混入
    e5: { 地标: '', 主题: '缺失地标的脏数据不得误匹配' }, // 空地标不得触发 sameRegion 空串放行
    e6: { 地标: '风车镇', 主题: '' }, // 缺主题跳过
    e7: 'not-an-object',
    e8: ['array-dirty'],
    constructor: { 地标: '风车镇', 主题: '原型危险键不得混入' },
    e9: { 地标: '风车镇', 主题: '旧磨坊水闸齿轮卡死' },
    e10: { 地标: '风车镇', 主题: '东街面包房面粉潮解并出现奇怪荧光斑点需要裁剪超过二十八字上限测试' },
    e11: { 地标: '风车镇', 主题: '第五条超出上限不得出现' },
  };
  const expectedAvoidRe = /同区局部避重（以下地标动态已独立追踪，仅作避重参考，不提前泄露未显现内容；本轮刷板与剧情追加不改写为板上任务，也不重复立项）: 南门酒馆 酒桶 夜间漏酸、铁匠铺炭炉异响与火星外溢、旧磨坊水闸齿轮卡死、东街面包房面粉潮解并出现奇怪荧光斑点需要裁剪超过二十八字/;

  // 1) init / relocate / refill / rescan 四种 _qbNeedGen 模式均进入对应模式并输出独立避重行，且去重、空白压缩、裁剪、截断至 4 条、剔除跨区/原型键/脏数据
  const modeCases = [
    [
      'init',
      /首次初始化任务情报板/,
      {
        世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
        事件: { 事件助手: { 活跃: sampleEaActive } },
      },
    ],
    [
      'relocate',
      /已跨区域迁入「风车镇」/,
      {
        世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
        事件: {
          事件助手: { 活跃: sampleEaActive },
          任务情报板: {
            区域键: '雾晶港',
            区域: '雾晶港',
            更新日: '复兴纪元488年-7月-08日',
            列表: [
              { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '旧城送信', 方式: '委托', 摘要: '送信。' },
              { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '码头搬货', 方式: '委托', 摘要: '搬货。' },
              { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '寻回猫狗', 方式: '委托', 摘要: '寻猫。' },
            ],
          },
        },
      },
    ],
    [
      'refill',
      /补足空缺/,
      {
        世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
        事件: {
          事件助手: { 活跃: sampleEaActive },
          任务情报板: {
            区域键: '风车镇',
            区域: '风车镇',
            更新日: '复兴纪元488年-7月-09日',
            列表: [
              { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '修补围栏', 方式: '委托', 摘要: '修围栏。' },
            ],
          },
        },
      },
    ],
    [
      'rescan',
      /启动地区情报重扫/,
      {
        世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
        事件: {
          事件助手: { 活跃: sampleEaActive },
          任务情报板: {
            区域键: '风车镇',
            区域: '风车镇',
            更新日: '复兴纪元488年-7月-09日',
            待重扫: { 日期: '复兴纪元488年-7月-10日', 进度: 1 },
            列表: [
              { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '清理水沟', 方式: '委托', 摘要: '清沟。' },
              { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '运送麦袋', 方式: '委托', 摘要: '运麦。' },
              { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修理路标', 方式: '委托', 摘要: '修标。' },
            ],
          },
        },
      },
    ],
  ];

  for (const [modeName, modeRe, st] of modeCases) {
    const updOut = renderEjs(st, { source: updTpl });
    const plotOut = renderEjs(st, { source: plotTpl });
    assert.match(updOut, modeRe, `${modeName} 模式测试样本必须真正命中对应模式指令`);
    assert.match(updOut, expectedAvoidRe, `${modeName} 模式同区局部动态非空时必须输出独立避重行`);
    assert.doesNotMatch(updOut, /雾晶港外海灯塔熄灭|缺失地标的脏数据|原型危险键|第五条超出上限|上限测试/, `${modeName} 模式须过滤跨区、空地标、原型危险键与超限裁剪尾部`);
    assert.doesNotMatch(updOut, /事件助手/, `${modeName} 模式不得点名事件助手`);
    assert.doesNotMatch(plotOut, /同区局部避重|事件助手/, `${modeName} 模式剧情引导条不得输出避重行或点名事件助手`);
  }

  // 1b) all 单条目合并模式输出一致，且异常 getter 经 try/catch 静默降级不破坏主流程
  const allModeOut = renderEjs(modeCases[0][2], { source: ejsSource });
  assert.match(allModeOut, expectedAvoidRe, 'all 单条目模式刷板也须正确输出避重行');
  assert.doesNotMatch(allModeOut, /事件助手/);
  const throwingEaActive = {};
  Object.defineProperty(throwingEaActive, 'boom', {
    enumerable: true,
    get() {
      throw new Error('simulated broken getter');
    },
  });
  const degradedOut = renderEjs({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
    事件: { 事件助手: { 活跃: throwingEaActive } },
  }, { source: updTpl });
  assert.match(degradedOut, /首次初始化任务情报板/, '跨插件只读抛错时必须经 try/catch 静默降级、不中断主流程');
  assert.doesNotMatch(degradedOut, /同区局部避重|事件助手/);

  // 2) 跨区、空池、无节点、脏容器及常规 maintain 停留轮：严格零输出且与单开基线逐字节一致（+0 Token）
  const baseInitStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
    事件: {},
  };
  const baseInitUpd = renderEjs(baseInitStat, { source: updTpl });
  assert.doesNotMatch(baseInitUpd, /同区局部避重|事件助手/);

  const zeroOutputVariants = [
    ['跨区条目', { 事件助手: { 活跃: { e1: { 地标: '雾晶港', 主题: '雾晶港码头起雾' } } } }],
    ['空池对象', { 事件助手: { 活跃: {} } }],
    ['脏数组活跃池', { 事件助手: { 活跃: [{ 地标: '风车镇', 主题: '非法数组格式' }] } }],
    ['脏字符串根节点', { 事件助手: 'broken' }],
    ['空地标脏条目', { 事件助手: { 活跃: { e1: { 地标: '  ', 主题: '空地标不命中' } } } }],
  ];
  for (const [label, evExtra] of zeroOutputVariants) {
    const out = renderEjs({ ...baseInitStat, 事件: evExtra }, { source: updTpl });
    assert.equal(out, baseInitUpd, `${label} 必须严格 +0 Token、与未装事件助手输出逐字节一致`);
  }

  const maintainWithEaStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
    事件: {
      事件助手: { 活跃: sampleEaActive },
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-7月-09日',
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '送货', 方式: '委托', 摘要: '送货。' },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '送信', 方式: '委托', 摘要: '送信。' },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '寻猫', 方式: '委托', 摘要: '寻猫。' },
        ],
      },
    },
  };
  const maintainUpd = renderEjs(maintainWithEaStat, { source: updTpl });
  assert.doesNotMatch(maintainUpd, /同区局部避重|事件助手/, '常规 maintain 停留轮不得注入刷板避重行');

  // 3) 单开玩家边界文案校验：完整词条、14 天重返、精简词条与旅途见闻均正确渲染且零点名事件助手
  assert.match(baseInitUpd, /单处街巷、铺面或地标的短期局部异动，未波及区域秩序、物价或常态时不写入区域词条/);

  const revisitStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-25日-09:00' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-7月-20日',
        区域访问日: { 风车镇: '复兴纪元488年-7月-01日', 雾晶港: '复兴纪元488年-7月-20日' },
        余波: { 风车镇: ['[绿]【麦坊兴旺】风车镇粮商云集，磨坊运转不息。'] },
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '旧城送信', 方式: '委托', 摘要: '送信。' },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '码头搬货', 方式: '委托', 摘要: '搬货。' },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '寻回猫狗', 方式: '委托', 摘要: '寻猫。' },
        ],
      },
    },
  };
  const revisitUpd = renderEjs(revisitStat, { source: updTpl });
  assert.match(revisitUpd, /离开满 14 天时，可根据期间剧情与局势演进或改写 1 条词条，仅反映区域级常态变化（没有明显变化时保持不变）/);
  assert.doesNotMatch(revisitUpd, /事件助手/);

  const loreMaintainStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-7月-10日-09:00' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-7月-09日',
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '送货', 方式: '委托', 摘要: '送货。' },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '送信', 方式: '委托', 摘要: '送信。' },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '寻猫', 方式: '委托', 摘要: '寻猫。' },
        ],
      },
    },
  };
  const loreMaintainUpd = renderEjs(loreMaintainStat, { source: updTpl });
  assert.match(loreMaintainUpd, /支线任务、日常琐事与局部单点的短期异动不改写词条/);
  assert.match(loreMaintainUpd, /不复述任务或词条，也不把进行中的局部突发异常写成静态见闻/);
  assert.doesNotMatch(loreMaintainUpd, /事件助手/);

  // 4) 带真实 geoData 地理树：同省不同镇严格隔离、未显现条目正常避重、野外重扫不混入城镇动态
  const provinceGeo = {
    places: [
      { id: 'prov_aug', name: '奥古斯都行省', is_geographic: true, parent: '', keywords: ['奥古斯都行省'] },
      { id: 'town_wind', name: '风车镇', is_geographic: true, parent: 'prov_aug', keywords: ['风车镇'] },
      { id: 'town_mist', name: '雾晶港', is_geographic: true, parent: 'prov_aug', keywords: ['雾晶港'] },
      { id: 'wild_pine', name: '黑松林', is_geographic: true, parent: 'prov_aug', keywords: ['黑松林'] },
    ],
  };
  const provinceEaActive = {
    t1: { 地标: '奥古斯都行省-风车镇', 主题: '北巷谷仓夜半失火隐患', 状态: '发展', 已显现: false },
    t2: { 地标: '雾晶港', 主题: '同省邻镇雾晶港盐税风波', 状态: '发展', 已显现: true },
    t3: { 地标: '奥古斯都行省-黑松林', 主题: '黑松林枯树菌雾扩散', 状态: '萌芽', 已显现: false },
  };
  const townGeoUpd = renderEjs({
    世界: { 地点: '奥古斯都行省-风车镇-广场', 时间: '复兴纪元488年-7月-10日-09:00' },
    事件: { 事件助手: { 活跃: provinceEaActive } },
  }, { source: updTpl, geoData: provinceGeo });
  assert.match(townGeoUpd, /同区局部避重（[^）]+）: 北巷谷仓夜半失火隐患/);
  assert.doesNotMatch(townGeoUpd, /同省邻镇雾晶港盐税风波|黑松林枯树菌雾扩散/, '带 geoData 时同省邻镇与野外动态不得混入当前城镇避重');

  const wildGeoRescanUpd = renderEjs({
    世界: { 地点: '奥古斯都行省-黑松林', 时间: '复兴纪元488年-7月-10日-09:00' },
    事件: {
      事件助手: { 活跃: provinceEaActive },
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-7月-09日',
        待重扫: { 日期: '复兴纪元488年-7月-10日', 进度: 1, 野外免费探索: true },
        列表: [],
      },
    },
  }, { source: updTpl, geoData: provinceGeo });
  assert.match(wildGeoRescanUpd, /已启动当前野外区域机遇探索（免费）/);
  assert.match(wildGeoRescanUpd, /野外探索配额/);
  assert.match(wildGeoRescanUpd, /同区局部避重（[^）]+）: 黑松林枯树菌雾扩散/);
  assert.doesNotMatch(wildGeoRescanUpd, /北巷谷仓夜半失火隐患|同省邻镇雾晶港盐税风波/, '野外重扫避重不得混入同省城镇动态');
});
