import {
  test,
  assert,
  fs,
  path,
  __dirname,
  readPanelCss,
  readPanelSources,
  ejsSource,
  renderEjs,
  assertCleanOutput,
  WORLDBOOK_VERSION,
  questBoardState,
  readState,
  parseAftermathEntry,
  isAftermathEntryExpired,
  parseEraYmd,
  classifyLoreNote,
  NOTE_STATUS_LIST,
  normalizeNoteStatus,
  stableQuestNoteId,
  parseTaskNotesBucket,
  ignoreQuest,
  deleteAftermathEntry,
  hasLoreMaintenance,
  maintainLoreNotes,
  deleteLoreNote,
  hasNotesMaintenance,
  normalizeNotesContainer,
  deleteQuestNote,
  hasExpiredAftermath,
  sweepExpiredAftermath,
  hasExpiredDirectorLeads,
  hasClosedQuestLeftovers,
  sweepClosedQuests,
  hasPendingMaintenance,
  maintainQuestBoard,
  renderQuestNotesPane,
  renderNotesStickyBar,
  buildNoteActionText,
  defaultNoteActionKind,
  MAX_NOTE_SELECTION,
  appendInput,
  undoAppend,
  NOTES_SEEN_KEY,
  notesSeenStorageKey,
  noteFingerprint,
  readNotesSeen,
  isNoteUnread,
  countUnreadNotes,
  countAllUnreadNotes,
  markQuestNotesSeen,
  checkWorldbookCompatibility,
  buildWorldbookJson,
  buildRemoteLoaderCode,
  renderLoreView,
} from '../helpers/env.mjs';
import { toggleQuestIntent, abandonQuest, toggleExternalQuestNotes } from '../../src/actions.js';
import { parseQuestRewardField } from '../../src/state.js';
import { classifyRewardSlot } from '../../src/rewardDisplay.js';
import { renderQuestRewardsBox } from '../../src/ui/rewardsAndReceipts.js';
import { renderQuestDossier, canOpenNotesSubView } from '../../src/ui/boardDossier.js';
import { ui, ps } from '../../src/ui/panelStore.js';

test('区域与世界词条持久化：按当前区域精准注入、异区 0 注入、新区域默认词条提示与格式规则', () => {
  const baseBoard = {
    区域键: '铁炉堡',
    区域: '铁炉堡',
    更新日: '复兴纪元488年-3月-10日',
    列表: [
      { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '修补矿车', 方式: '委托', 预期收益: ['金币 ×50'] },
      { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '运送炭火', 方式: '委托', 预期收益: ['金币 ×60'] },
      { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '巡查矿道', 方式: '委托', 预期收益: ['金币 ×70'] },
      { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '清点铁锭', 方式: '委托', 预期收益: ['金币 ×80'] },
    ],
  };

  // 1) 无余波节点：0 注入 当前词条，0 任务闲聊轮切入轻守门档，仍守住格式/防战绩/防新闻传闻写世界与 insert 路径
  const noAftermathStat = {
    世界: { 地点: '铁炉堡-商业街', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: { 任务情报板: baseBoard },
  };
  const outNone = renderEjs(noAftermathStat);
  assertCleanOutput(outNone, 'aftermath-none');
  assert.doesNotMatch(outNone, /当前词条（持续生效的客观现状）/);
  assert.match(outNone, /区域与世界词条:/);
  assert.match(outNone, /\[绿\/黄\/红\]【2~6字短标签】30~50字客观现状/);
  assert.doesNotMatch(outNone, /默认写入 3 条常驻词条/, 'maintain 常规停留不应冗余注入初始 3 条词条规则');
  assert.doesNotMatch(outNone, /离开满 14 天/, 'maintain 常规停留不应冗余注入 14 天重返规则');
  assert.match(outNone, /禁止以 <user> 或冒险者为主语写战绩/);
  assert.match(outNone, /支线任务、日常琐事与局部单点的短期异动不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);
  assert.match(outNone, /本地主线或剧情任务结案且留下可见变化、或发生重大剧情与事件链变故时按规则更新区域或世界词条/);
  assert.match(outNone, /禁止整块覆写 `\/事件` 或 `\/事件\/任务情报板`/);
  assert.match(outNone, /"op": "insert", "path": "\/事件\/任务情报板\/余波"/);

  // 1b) 活跃本地主线轮：自动升级为完整档区域与世界词条规则
  const activeMainAftermathStat = {
    世界: { 地点: '铁炉堡-商业街', 时间: '复兴纪元488年-3月-11日-10:00' },
    任务列表: { 熔炉检修: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        ...baseBoard,
        列表: [
          { id: 'm1', 类别: '本地主线', 等级: 'C', 标题: '熔炉检修', 方式: '委托', 预期收益: ['1', '2', '3'] },
          ...baseBoard.列表,
        ],
      },
    },
  };
  const outActiveFullAftermath = renderEjs(activeMainAftermathStat);
  assertCleanOutput(outActiveFullAftermath, 'aftermath-active-full');
  assert.match(outActiveFullAftermath, /禁止以 <user> 或冒险者为主语写战绩记录/);
  assert.match(outActiveFullAftermath, /支线任务与日常琐事不改写词条/);
  assert.match(outActiveFullAftermath, /非任务的重大剧情与事件链变故（如敌对势力袭击城镇/);
  assert.match(outActiveFullAftermath, /并随实际客观后果双向升降色阶（仅当公开秩序与民生实质恢复时才由红转黄或转绿/);
  assert.match(outActiveFullAftermath, /`世界` 词条保存在 `余波` 下的 `世界` 键（用 `\[绿\/黄\/红\]` 色阶），记录已改写多地常态的持续世界格局，不是新闻快讯或传闻播报，默认不写；只在剧情任务、重大剧情或外部事件落地为既成事实，并实质改变多个大区或全大陆客观常态时写入或改写/);
  assert.match(outActiveFullAftermath, /传闻、前兆、倒计时预告、征召令、单城\/单省封锁、局部物价波动由原版新闻、原世界书与正文闲谈承载，不写入 `世界` 或无关区域词条/);

  // 1.5) init 与 relocate 且当前区域无词条时，注入初始 3 条差异化色阶与叠加限时规则，并提示记录区域访问日
  const outInit = renderEjs({
    世界: { 地点: '霜语城-港口', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: {},
  });
  assertCleanOutput(outInit, 'aftermath-init-hint');
  assert.match(outInit, /默认写入 3 条常驻词条/);
  assert.match(outInit, /分属不同维度.*彼此逻辑自洽，不重复、不自相矛盾/);
  assert.match(outInit, /禁止 3 绿、3 黄、3 红/);
  assert.match(outInit, /不得每区机械套用 1 绿 1 黄 1 红/);
  assert.match(outInit, /当地正有短期活动时应先写满 3 条常驻词条，再额外追加 1~2 条限时词条/);
  assert.match(outInit, /为当前区域写入 3 条差异化色阶的初始常驻词条（禁止纯色；当地正有短期活动时额外叠加 1~2 条限时词条），并记录区域访问日/);
  assert.match(outInit, /"区域访问日": \{ "港口": "复兴纪元488年-3月-11日" \}/);

  // 1.6) relocate 返回旧区域时，保留字段清单与 14 天重返规则均应注入
  const outRelocBack = renderEjs({
    世界: { 地点: '雾晶港-码头', 时间: '复兴纪元488年-3月-28日-10:00' },
    事件: {
      任务情报板: {
        ...baseBoard,
        余波: { 雾晶港: ['[绿]【港口畅通】商船往来频繁。'] },
        区域访问日: { 雾晶港: '复兴纪元488年-3月-10日' },
      },
    },
  });
  assertCleanOutput(outRelocBack, 'aftermath-reloc-back');
  assert.match(outRelocBack, /离开满 14 天/);
  assert.match(outRelocBack, /明确剧情变故、已到期的预告事件/);
  assert.match(outRelocBack, /已有控制键「余波」「区域访问日」未涉及本轮定向更新时保持原样（禁止覆写或误删），其余未触发控制键不预先创建空字段/);
  assert.doesNotMatch(outRelocBack, /已有控制键[^；]*「上次重扫日」/);

  const outRelocateNoTrait = renderEjs({
    世界: { 地点: '瓦伦蒂亚-城门广场', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: { 任务情报板: baseBoard },
  });
  assertCleanOutput(outRelocateNoTrait, 'aftermath-relocate-hint');
  assert.match(outRelocateNoTrait, /为当前区域写入 3 条差异化色阶的初始常驻词条（禁止纯色；当地正有短期活动时额外叠加 1~2 条限时词条），并记录区域访问日/);
  assert.match(outRelocateNoTrait, /"op": "insert", "path": "\/事件\/任务情报板\/区域访问日"/);

  const outRelocateHasTrait = renderEjs({
    世界: { 地点: '瓦伦蒂亚-城门广场', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: {
      任务情报板: {
        ...baseBoard,
        余波: {
          瓦伦蒂亚: ['[黄]【商税上调】城邦议会提高外港关税，城内香料与布匹零售价普涨两成。'],
        },
      },
    },
  });
  assertCleanOutput(outRelocateHasTrait, 'aftermath-relocate-has-trait');
  assert.doesNotMatch(outRelocateHasTrait, /为当前区域写入 3 条差异化色阶的初始常驻词条/);
  assert.match(outRelocateHasTrait, /返回旧区域（首次记录访问日）：没有明确剧情变故或到期预告事件时保持原词条不变，并记录区域访问日/);

  // 2) 有地区词条但处于异区且无世界词条：异区 0 token 注入
  const otherRegionStat = {
    世界: { 地点: '瓦伦蒂亚-城门广场', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: {
      任务情报板: {
        ...baseBoard,
        区域键: '瓦伦蒂亚',
        区域: '瓦伦蒂亚',
        余波: {
          铁炉堡: ['【矿区封禁】旧铸造区坍塌封禁，城内精铁与武器收购价上涨三成，卫兵在南门设卡盘查外乡人。'],
        },
      },
    },
  };
  const outOther = renderEjs(otherRegionStat);
  assertCleanOutput(outOther, 'aftermath-other-region');
  assert.doesNotMatch(outOther, /当前词条（持续生效的客观现状）/);
  assert.doesNotMatch(outOther, /旧铸造区坍塌封禁/);
  assert.match(outOther, /对已有区域键用 `replace`、新区域键用 `insert` 更新 `\/事件\/任务情报板\/余波\/<区域名或世界>`/);
  const stOther = questBoardState(otherRegionStat);
  assert.deepEqual(stOther.aftermath, { local: [], world: [], localEntries: [], worldEntries: [] });

  // 3) 处于本区且含世界词条：精准注入本区 + 世界，且不混入其他城市，单类最多 3 条
  const localAndWorldStat = {
    世界: { 地点: '铁炉堡-铁砧酒馆', 时间: '复兴纪元488年-3月-11日-10:00' },
    事件: {
      任务情报板: {
        ...baseBoard,
        余波: {
          铁炉堡: [
            '旧条1',
            '【税卡增设】旧条2',
            '旧条3',
            '【高炉重启】南门高炉重启后黑烟终日不散，城防军接管矿业税局，铁锭价格回落但走私案激增。',
          ],
          雾晶港: ['【灯塔损毁】雾晶港灯塔损毁，夜航商船被迫改道北湾。'],
          世界: ['【霜潮封路】北境商路因霜潮封冻中断，各大主城魔导燃料配给收紧，边境流民向南涌入。'],
        },
      },
    },
  };
  const outLocal = renderEjs(localAndWorldStat);
  assertCleanOutput(outLocal, 'aftermath-local-world');
  assert.match(outLocal, /当前词条（持续生效的客观现状）:/);
  assert.match(outLocal, /本区词条（键: `铁炉堡`，已存在）:/);
  assert.match(outLocal, /世界词条:/);
  assert.match(outLocal, /南门高炉重启后黑烟终日不散/);
  assert.match(outLocal, /北境商路因霜潮封冻中断/);
  assert.doesNotMatch(outLocal, /旧条1/);
  assert.doesNotMatch(outLocal, /雾晶港灯塔损毁/);

  const stLocal = questBoardState(localAndWorldStat);
  assert.equal(stLocal.aftermath.local.length, 3);
  assert.deepEqual(stLocal.aftermath.local, [
    '【税卡增设】旧条2',
    '旧条3',
    '【高炉重启】南门高炉重启后黑烟终日不散，城防军接管矿业税局，铁锭价格回落但走私案激增。',
  ]);
  assert.deepEqual(stLocal.aftermath.world, [
    '【霜潮封路】北境商路因霜潮封冻中断，各大主城魔导燃料配给收紧，边境流民向南涌入。',
  ]);
  assert.deepEqual(stLocal.aftermath.localEntries, [
    {
      key: '铁炉堡',
      index: 1,
      text: '【税卡增设】旧条2',
      tone: '',
      tag: '税卡增设',
      body: '旧条2',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
    {
      key: '铁炉堡',
      index: 2,
      text: '旧条3',
      tone: '',
      tag: '',
      body: '旧条3',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
    {
      key: '铁炉堡',
      index: 3,
      text: '【高炉重启】南门高炉重启后黑烟终日不散，城防军接管矿业税局，铁锭价格回落但走私案激增。',
      tone: '',
      tag: '高炉重启',
      body: '南门高炉重启后黑烟终日不散，城防军接管矿业税局，铁锭价格回落但走私案激增。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  ]);
  assert.deepEqual(stLocal.aftermath.worldEntries, [
    {
      key: '世界',
      index: 0,
      text: '【霜潮封路】北境商路因霜潮封冻中断，各大主城魔导燃料配给收紧，边境流民向南涌入。',
      tone: '',
      tag: '霜潮封路',
      body: '北境商路因霜潮封冻中断，各大主城魔导燃料配给收紧，边境流民向南涌入。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  ]);
});

test('返回旧区域 14 天演变防抖：离开 < 14 天保持稳定（保留剧情变故例外），>= 14 天触发演进，且同步更新旧区离开日', () => {
  const baseBoard = {
    区域键: '铁炉堡',
    区域: '铁炉堡',
    更新日: '复兴纪元488年-3月-12日',
    区域访问日: {
      铁炉堡: '复兴纪元488年-3月-12日',
      瓦伦蒂亚: '复兴纪元488年-3月-10日',
    },
    余波: {
      瓦伦蒂亚: [
        '[绿]【海贸兴旺】外港商船泊位满载，香料与织物交易量持续走高。',
        '[黄]【税卡增设】城邦议会在南门增设稽查税卡，入城商队排队耗时拉长。',
      ],
    },
    列表: [
      { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '修补矿车', 方式: '委托', 预期收益: ['金币 ×50'] },
    ],
  };

  // 1) 离开 3 天（< 14 天）：保持原词条不变，保留明确剧情变故例外，且同时 replace 更新旧区与新区区域访问日
  const outShort = renderEjs({
    世界: { 地点: '瓦伦蒂亚-城门广场', 时间: '复兴纪元488年-3月-13日-10:00' },
    事件: { 任务情报板: baseBoard },
  });
  assertCleanOutput(outShort, 'revisit-short');
  assert.match(outShort, /返回旧区域（离开不足 14 天）：没有明确剧情变故或到期预告事件时保持原词条不变，并更新区域访问日/);
  assert.match(outShort, /"op": "replace", "path": "\/事件\/任务情报板\/区域访问日\/铁炉堡", "value": "复兴纪元488年-3月-13日"/);
  assert.match(outShort, /"op": "replace", "path": "\/事件\/任务情报板\/区域访问日\/瓦伦蒂亚", "value": "复兴纪元488年-3月-13日"/);

  // 2) 离开 16 天（>= 14 天）：触发演进提示，且同时更新旧区与新区区域访问日
  const outLong = renderEjs({
    世界: { 地点: '瓦伦蒂亚-城门广场', 时间: '复兴纪元488年-3月-26日-10:00' },
    事件: { 任务情报板: baseBoard },
  });
  assertCleanOutput(outLong, 'revisit-long');
  assert.match(outLong, /返回旧区域（已离开 16 天）：按上方词条规则演进或改写本区最多 1 条词条（没有明显变化时保持不变），并更新区域访问日/);
  assert.match(outLong, /"op": "replace", "path": "\/事件\/任务情报板\/区域访问日\/铁炉堡", "value": "复兴纪元488年-3月-26日"/);
  assert.match(outLong, /"op": "replace", "path": "\/事件\/任务情报板\/区域访问日\/瓦伦蒂亚", "value": "复兴纪元488年-3月-26日"/);

  // 3) 已有区域访问日对象但迁入从未访问过的新城：旧区 replace、新区 insert
  const outNewCity = renderEjs({
    世界: { 地点: '雾晶港-北码头', 时间: '复兴纪元488年-3月-26日-10:00' },
    事件: { 任务情报板: baseBoard },
  });
  assertCleanOutput(outNewCity, 'revisit-new-city');
  assert.match(outNewCity, /为当前区域写入 3 条差异化色阶的初始常驻词条（禁止纯色；当地正有短期活动时额外叠加 1~2 条限时词条），并记录区域访问日/);
  assert.match(outNewCity, /"op": "replace", "path": "\/事件\/任务情报板\/区域访问日\/铁炉堡", "value": "复兴纪元488年-3月-26日"/);
  assert.match(outNewCity, /"op": "insert", "path": "\/事件\/任务情报板\/区域访问日\/雾晶港", "value": "复兴纪元488年-3月-26日"/);

  // 4) 无区域访问日对象时换区：合并写入旧区与新区到同一个 insert 对象
  const noVisitBoard = { ...baseBoard };
  delete noVisitBoard['区域访问日'];
  const outNoVisitRelocate = renderEjs({
    世界: { 地点: '瓦伦蒂亚-城门广场', 时间: '复兴纪元488年-3月-20日-10:00' },
    事件: { 任务情报板: noVisitBoard },
  });
  assertCleanOutput(outNoVisitRelocate, 'revisit-no-visit-map');
  assert.match(outNoVisitRelocate, /返回旧区域（首次记录访问日）：没有明确剧情变故或到期预告事件时保持原词条不变，并记录区域访问日/);
  assert.match(
    outNoVisitRelocate,
    /"op": "insert", "path": "\/事件\/任务情报板\/区域访问日", "value": \{ "铁炉堡": "复兴纪元488年-3月-20日", "瓦伦蒂亚": "复兴纪元488年-3月-20日" \}/,
  );
});

test('精确历法 31 日跨月差值、首次建板空日期与空壳板 rescan 补写区域访问日', () => {
  // 1) 3 月有 31 天：3月18日 -> 4月1日 真实间隔 14 天（刚好触发 >= 14 天演进）
  const board31 = {
    区域键: '铁炉堡',
    区域: '铁炉堡',
    更新日: '复兴纪元488年-3月-31日',
    区域访问日: {
      铁炉堡: '复兴纪元488年-3月-31日',
      瓦伦蒂亚: '复兴纪元488年-3月-18日',
    },
    余波: {
      瓦伦蒂亚: ['[黄]【商税上调】城邦议会提高外港关税，布匹零售价普涨两成。'],
    },
    列表: [
      { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '修补矿车', 方式: '委托', 预期收益: ['金币 ×50'] },
    ],
  };
  const out14 = renderEjs({
    世界: { 地点: '瓦伦蒂亚-广场', 时间: '复兴纪元488年-4月-1日-09:00' },
    事件: { 任务情报板: board31 },
  });
  assertCleanOutput(out14, 'calendar-31-exact-14');
  assert.match(out14, /返回旧区域（已离开 14 天）/);

  // 3月31日 -> 4月1日 仅隔 1 天（旧 30 天近似会算成 0 或 2 天，现应准确为不足 14 天）
  const board1 = {
    ...board31,
    区域访问日: { 铁炉堡: '复兴纪元488年-3月-31日', 瓦伦蒂亚: '复兴纪元488年-3月-31日' },
  };
  const out1 = renderEjs({
    世界: { 地点: '瓦伦蒂亚-广场', 时间: '复兴纪元488年-4月-1日-09:00' },
    事件: { 任务情报板: board1 },
  });
  assertCleanOutput(out1, 'calendar-31-exact-1');
  assert.match(out1, /返回旧区域（离开不足 14 天）/);

  // 2) 首次建板时若世界时间为空，省略 "区域访问日" 字段且 JSON 合法转义
  const outEmptyDay = renderEjs({
    世界: { 地点: '带"引号"之城', 时间: '' },
    事件: {},
  });
  assertCleanOutput(outEmptyDay, 'init-empty-day-escape');
  assert.doesNotMatch(outEmptyDay, /"区域访问日":/);
  assert.match(outEmptyDay, /"区域": "带\\"引号\\"之城"/);

  // 3) 空壳板 rescan 补齐基础键时同样输出区域访问日 Patch，且 update 正确显示未建立并使用 insert
  const shellRescanStat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-4月-2日-10:00' },
    事件: { 任务情报板: { 待重扫: { 消息数: '5' } } },
  };
  const outShellRescan = renderEjs(
    shellRescanStat,
    { chat: Array.from({ length: 5 }, () => ({ mes: '' })) },
  );
  assertCleanOutput(outShellRescan, 'shell-rescan-visit-day');
  assert.match(outShellRescan, /"op": "insert", "path": "\/事件\/任务情报板\/区域访问日", "value": \{ "白石镇": "复兴纪元488年-4月-2日" \}/);
  assert.match(outShellRescan, /整个列表用 `insert` 写入 `列表`/);
  const shellUpdateOut = renderEjs(shellRescanStat, {
    chat: Array.from({ length: 5 }, () => ({ mes: '' })),
    source: ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update'),
  });
  assert.match(shellUpdateOut, /列表形态：未建立/);
  assert.match(shellUpdateOut, /整个列表用 `insert` 写入 `列表`/);
});

test('parseAftermathEntry 与 deleteAftermathEntry：三色前缀与短标签兼容解析、精准删除与空节点清理', () => {
  assert.deepEqual(
    parseAftermathEntry('[绿]【商队云集】东门集市日夜不息，药材与魔导晶供应充裕。'),
    {
      text: '[绿]【商队云集】东门集市日夜不息，药材与魔导晶供应充裕。',
      tone: 'green',
      tag: '商队云集',
      body: '东门集市日夜不息，药材与魔导晶供应充裕。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );
  assert.deepEqual(
    parseAftermathEntry('[黄]【商税上调】城邦议会提高外港关税，布匹零售价普涨两成。'),
    {
      text: '[黄]【商税上调】城邦议会提高外港关税，布匹零售价普涨两成。',
      tone: 'yellow',
      tag: '商税上调',
      body: '城邦议会提高外港关税，布匹零售价普涨两成。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );
  assert.deepEqual(
    parseAftermathEntry('[红]【城门戒严】北境魔潮逼近，入城须逐车盘查并实行宵禁。'),
    {
      text: '[红]【城门戒严】北境魔潮逼近，入城须逐车盘查并实行宵禁。',
      tone: 'red',
      tag: '城门戒严',
      body: '北境魔潮逼近，入城须逐车盘查并实行宵禁。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );
  assert.deepEqual(
    parseAftermathEntry('【红】 城外突发异变，南门暂时关闭。'),
    {
      text: '【红】 城外突发异变，南门暂时关闭。',
      tone: 'red',
      tag: '',
      body: '城外突发异变，南门暂时关闭。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );
  assert.deepEqual(
    parseAftermathEntry('【港口戒严】 夜间禁止商船靠岸，入城货物须经海军检查。'),
    {
      text: '【港口戒严】 夜间禁止商船靠岸，入城货物须经海军检查。',
      tone: '',
      tag: '港口戒严',
      body: '夜间禁止商船靠岸，入城货物须经海军检查。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );
  assert.deepEqual(
    parseAftermathEntry('旧版纯文本余波词条无短标签。'),
    {
      text: '旧版纯文本余波词条无短标签。',
      tone: '',
      tag: '',
      body: '旧版纯文本余波词条无短标签。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );

  const stat = {
    世界: { 地点: '铁炉堡-商业街' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        余波: {
          铁炉堡: ['【高炉重启】黑烟不散。', '【矿区封禁】精铁涨价三成。'],
          世界: ['【霜潮封路】北境商路中断。'],
        },
      },
    },
  };

  // 1) 精准删除数组第 0 项
  const r1 = deleteAftermathEntry(stat, '铁炉堡', 0, '【高炉重启】黑烟不散。');
  assert.equal(r1.done, '已删除词条');
  assert.deepEqual(r1.stat.事件.任务情报板.余波.铁炉堡, ['【矿区封禁】精铁涨价三成。']);
  assert.deepEqual(r1.stat.事件.任务情报板.余波.世界, ['【霜潮封路】北境商路中断。']);

  // 2) 下标偏移时按 expectedText 兜底查找删除，数组删空时移除空键
  const r2 = deleteAftermathEntry(r1.stat, '铁炉堡', 99, '【矿区封禁】精铁涨价三成。');
  assert.equal(r2.done, '已删除词条');
  assert.equal(Object.prototype.hasOwnProperty.call(r2.stat.事件.任务情报板.余波, '铁炉堡'), false);
  assert.deepEqual(r2.stat.事件.任务情报板.余波.世界, ['【霜潮封路】北境商路中断。']);

  // 3) 余波对象删空时移除整个 余波 字段
  const r3 = deleteAftermathEntry(r2.stat, '世界', 0, '【霜潮封路】北境商路中断。');
  assert.equal(r3.done, '已删除词条');
  assert.equal(Object.prototype.hasOwnProperty.call(r3.stat.事件.任务情报板, '余波'), false);

  // 4) 目标不存在返回错误
  const r4 = deleteAftermathEntry(r3.stat, '世界', 0, '【霜潮封路】北境商路中断。');
  assert.equal(r4.error, '未找到要删除的词条');
  const r5 = deleteAftermathEntry(stat, '铁炉堡', 5, '不存在的词条');
  assert.equal(r5.error, '未找到要删除的词条');

  // 5) 多行正文与空正文不丢标签
  assert.deepEqual(
    parseAftermathEntry('[黄]【商路受阻】第一行现状。\n第二行补充说明。'),
    {
      text: '[黄]【商路受阻】第一行现状。\n第二行补充说明。',
      tone: 'yellow',
      tag: '商路受阻',
      body: '第一行现状。\n第二行补充说明。',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );
  assert.deepEqual(
    parseAftermathEntry('[红]【全城戒严】'),
    {
      text: '[红]【全城戒严】',
      tone: 'red',
      tag: '全城戒严',
      body: '',
      until: '',
      isTemp: false,
      daysLeft: null,
      expired: false,
    },
  );

  // 6) 带前后空白的异常区域键：questBoardState 保留原始 key，deleteAftermathEntry 精确匹配与 trim 回退均可删除
  const paddedKeyStat = {
    世界: { 地点: '铁炉堡-商业街' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        余波: {
          ' 铁炉堡 ': ['[绿]【矿脉丰收】新矿道产出稳定。'],
        },
      },
    },
  };
  const qbPadded = questBoardState(paddedKeyStat);
  assert.equal(qbPadded.aftermath.localEntries.length, 1);
  assert.equal(qbPadded.aftermath.localEntries[0].key, ' 铁炉堡 ');
  const delRaw = deleteAftermathEntry(paddedKeyStat, ' 铁炉堡 ', 0, '[绿]【矿脉丰收】新矿道产出稳定。');
  assert.equal(delRaw.done, '已删除词条');
  assert.equal(Object.prototype.hasOwnProperty.call(delRaw.stat.事件.任务情报板, '余波'), false);
  const delTrimFallback = deleteAftermathEntry(paddedKeyStat, '铁炉堡', 0, '[绿]【矿脉丰收】新矿道产出稳定。');
  assert.equal(delTrimFallback.done, '已删除词条');
  assert.equal(Object.prototype.hasOwnProperty.call(delTrimFallback.stat.事件.任务情报板, '余波'), false);
});

test('限时 Buff 词条：解析、常驻3+限时2共存、过期隐藏/0注入与跨区域全地图自动清理', () => {
  // 1) 标准顺序与互换顺序、无年份跨年、当天有效与次日过期
  const parsedStd = parseAftermathEntry(
    '[绿][至488年-7月-15日]【踏星盛会】全港挂起星灯，观礼商船云集码头。',
    '复兴纪元488年-6月-24日',
  );
  assert.deepEqual(parsedStd, {
    text: '[绿][至488年-7月-15日]【踏星盛会】全港挂起星灯，观礼商船云集码头。',
    tone: 'green',
    tag: '踏星盛会',
    body: '全港挂起星灯，观礼商船云集码头。',
    until: '488年-7月-15日',
    isTemp: true,
    daysLeft: 21,
    expired: false,
  });

  const parsedSwapped = parseAftermathEntry(
    '[至488-07-15][黄]【临时戒严】外城关卡加派巡逻，夜间盘查趋严。',
    '复兴纪元488年-7月-15日',
  );
  assert.equal(parsedSwapped.tone, 'yellow');
  assert.equal(parsedSwapped.tag, '临时戒严');
  assert.equal(parsedSwapped.until, '488-07-15');
  assert.equal(parsedSwapped.isTemp, true);
  assert.equal(parsedSwapped.daysLeft, 0);
  assert.equal(parsedSwapped.expired, false);
  assert.equal(
    isAftermathEntryExpired('[至488-07-15][黄]【临时戒严】外城关卡加派巡逻。', '复兴纪元488年-7月-15日'),
    false,
  );
  assert.equal(
    isAftermathEntryExpired('[至488-07-15][黄]【临时戒严】外城关卡加派巡逻。', '复兴纪元488年-7月-16日'),
    true,
  );

  // 无年份年末跨年初到期日（12月25日 -> 至1月10日 = 剩 16 天）
  const parsedCrossYear = parseAftermathEntry(
    '【红】【至1月10日】【寒潮封港】港湾浮冰未消，大型商船暂缓出航。',
    '复兴纪元488年-12月-25日',
  );
  assert.equal(parsedCrossYear.tone, 'red');
  assert.equal(parsedCrossYear.isTemp, true);
  assert.equal(parsedCrossYear.daysLeft, 16);
  assert.equal(parsedCrossYear.expired, false);

  // 2) 3 条常驻 + 2 条限时同时存在，且夹杂 1 条已过期限时词条：前端与 EJS 均保留 5 条，过期词条隐藏/0 注入
  const coexistStat = {
    世界: { 地点: '雾晶港-主港区', 时间: '复兴纪元488年-7月-10日-12:00' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-7月-10日',
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '核对仓单', 方式: '委托', 预期收益: ['金币 ×50'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 方式: '委托', 预期收益: ['金币 ×60'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '护送货箱', 方式: '委托', 预期收益: ['金币 ×70'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '巡查灯塔', 方式: '委托', 预期收益: ['金币 ×80'] },
        ],
        余波: {
          雾晶港: [
            '[绿]【商路畅通】南北航线稳定通航，香料与药材供应充裕。',
            '[黄]【关税波动】港务司调整外商卸货费，部分货栈观望。',
            '[红]【暗礁频现】外海浓雾增多，夜航船只多次触礁。',
            '[绿][至488年-7月-15日]【踏星盛会】全港挂起星灯，各国旅人与商船云集。',
            '[黄][至488年-7月-10日]【学院招生】星海学院在港口广场设点考核新学员。',
            '[红][至488年-7月-05日]【旧日封港】前期风暴封锁已成过去，不应再展示。',
          ],
          世界: [
            '[绿]【大陆通商】各大城邦签署临时护航协定，陆海商路回暖。',
            '[黄][至488年-7月-20日]【星象大潮】各地魔力潮汐活跃，炼金工坊加紧采晶。',
            '[红][至488年-7月-01日]【过期灾厄】早已消退的旧灾厄，不应再注入。',
          ],
        },
      },
    },
  };

  const qbCoexist = questBoardState(coexistStat);
  assert.equal(qbCoexist.aftermath.localEntries.length, 5);
  assert.deepEqual(
    qbCoexist.aftermath.localEntries.map((e) => e.tag),
    ['商路畅通', '关税波动', '暗礁频现', '踏星盛会', '学院招生'],
  );
  assert.equal(qbCoexist.aftermath.localEntries[3].daysLeft, 5);
  assert.equal(qbCoexist.aftermath.localEntries[4].daysLeft, 0);
  assert.equal(qbCoexist.aftermath.worldEntries.length, 2);
  assert.deepEqual(
    qbCoexist.aftermath.worldEntries.map((e) => e.tag),
    ['大陆通商', '星象大潮'],
  );

  const outCoexist = renderEjs(coexistStat);
  assertCleanOutput(outCoexist, 'temp-aftermath-coexist');
  assert.match(outCoexist, /限时在色阶后附 `\[至YYYY年-M月-D日\]`/);
  assert.match(outCoexist, /限时最多叠加 2 条/);
  assert.match(outCoexist, /【商路畅通】/);
  assert.match(outCoexist, /【关税波动】/);
  assert.match(outCoexist, /【暗礁频现】/);
  assert.match(outCoexist, /【踏星盛会】/);
  assert.match(outCoexist, /【学院招生】/);
  assert.doesNotMatch(outCoexist, /【旧日封港】/);
  assert.match(outCoexist, /【大陆通商】/);
  assert.match(outCoexist, /【星象大潮】/);
  assert.doesNotMatch(outCoexist, /【过期灾厄】/);
  // 活跃本地主线态下输出完整限时词条细则
  const coexistActive = JSON.parse(JSON.stringify(coexistStat));
  coexistActive.任务列表 = { 护港巡查: { 状态: '进行中' } };
  coexistActive.事件.任务情报板.列表.unshift({ id: 'm1', 类别: '本地主线', 等级: 'C', 标题: '护港巡查', 方式: '委托', 预期收益: ['1', '2', '3'] });
  const outCoexistActive = renderEjs(coexistActive);
  assert.match(outCoexistActive, /限时词条/);
  assert.match(outCoexistActive, /最多额外叠加 2 条/);
  assert.match(outCoexistActive, /\[绿\/黄\/红\]\[至YYYY年-M月-D日\]【2~6字短标签】30~50字客观现状/);

  // 3) 跨区域全地图自动清理：主角在铁炉堡，雾晶港的过期「踏星盛会」与白石镇全过期区域均被自动清除
  const crossRegionStat = {
    世界: { 地点: '铁炉堡-商业街', 时间: '复兴纪元488年-7月-20日-09:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-7月-20日',
        列表: [],
        余波: {
          铁炉堡: [
            '[绿]【高炉满产】主熔炉群日夜运转，精铁产量稳步上升。',
            '[黄][至488年-7月-25日]【锻造大比】铁匠行会举办公开锻造赛，城内旅店爆满。',
          ],
          雾晶港: [
            '[绿]【商路畅通】南北航线稳定通航，香料与药材供应充裕。',
            '[绿][至488年-7月-15日]【踏星盛会】全港挂起星灯，观礼商船云集码头。',
          ],
          白石镇: [
            '[红][至488年-7月-10日]【临时宵禁】镇门夜间封闭，行旅受限。',
          ],
          世界: [
            '[黄][至488年-7月-18日]【过期天象】旧星象已退散。',
            '[绿][至488年-7月-20日]【今日盛典】今日恰为最后一天，仍应保留。',
          ],
        },
      },
    },
  };

  assert.equal(hasExpiredAftermath(crossRegionStat), true);
  const maintained = maintainQuestBoard(crossRegionStat, {});
  assert.equal(maintained.skip, undefined);
  assert.equal(hasExpiredAftermath(maintained.stat), false);
  // 铁炉堡常驻与未过期限时均完好保留
  assert.equal(maintained.stat.事件.任务情报板.余波.铁炉堡.length, 2);
  // 雾晶港仅移除过期的踏星盛会，常驻词条完好保留
  assert.deepEqual(maintained.stat.事件.任务情报板.余波.雾晶港, [
    '[绿]【商路畅通】南北航线稳定通航，香料与药材供应充裕。',
  ]);
  // 白石镇全部过期后，空区域键被自动删除
  assert.equal(Object.prototype.hasOwnProperty.call(maintained.stat.事件.任务情报板.余波, '白石镇'), false);
  // 世界移除过期项，保留当日到期的有效项
  assert.deepEqual(maintained.stat.事件.任务情报板.余波.世界, [
    '[绿][至488年-7月-20日]【今日盛典】今日恰为最后一天，仍应保留。',
  ]);
  // 再次维护应返回 skip: true
  assert.deepEqual(maintainQuestBoard(maintained.stat, {}), { skip: true });

  // 全部词条都过期时，sweepExpiredAftermath 清空整个 余波 字段
  const allExpiredStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-8月-01日' },
    事件: {
      任务情报板: {
        余波: {
          雾晶港: '[绿][至488年-7月-15日]【踏星盛会】已结束。',
        },
      },
    },
  };
  const sweptAll = sweepExpiredAftermath(allExpiredStat);
  assert.equal(Object.prototype.hasOwnProperty.call(sweptAll.stat.事件.任务情报板, '余波'), false);
});

test('旅途见闻 classifyLoreNote 双向跨时代真值表与前端自愈维护（数组化/日记优先指纹去重/12条裁剪豁免末2条）', () => {
  const cur = '复兴纪元488年-6月-12日';

  // 1) classifyLoreNote 全分支真值表
  const sameDay = classifyLoreNote({ 日期: '复兴纪元488年-6月-12日' }, cur);
  assert.equal(sameDay.layer, 'contemporary');
  assert.equal(sameDay.isSameDay, true);
  assert.equal(sameDay.shortFuture, false);

  // 同纪元省略纪元前缀兼容
  const omitEra = classifyLoreNote({ 日期: '488年-6月-10日' }, cur);
  assert.equal(omitEra.layer, 'contemporary');
  assert.equal(omitEra.deltaDays, 2);
  assert.equal(omitEra.isSameDay, false);

  // 短期负值（swipe 回退 -3 天）：仍归当代，标记 shortFuture=true
  const shortNeg = classifyLoreNote({ 日期: '复兴纪元488年-6月-15日' }, cur);
  assert.equal(shortNeg.layer, 'contemporary');
  assert.equal(shortNeg.shortFuture, true);
  assert.equal(shortNeg.deltaDays, -3);

  // 恰好 +15 年整边界 -> 尘封旧志（不占当代位）
  const past15 = classifyLoreNote({ 日期: '复兴纪元473年-6月-12日' }, cur);
  assert.equal(past15.layer, 'past');
  assert.equal(past15.yearsAbs, 15);
  assert.equal(past15.crossEra, false);

  // 恰好 -15 年整边界 -> 异时余响（未来记忆，不占当代位）
  const future15 = classifyLoreNote({ 日期: '复兴纪元503年-6月-12日' }, cur);
  assert.equal(future15.layer, 'future');
  assert.equal(future15.yearsAbs, 15);

  // 跨纪元改元 -> 归 past (crossEra=true)，绝不占新纪元当代 4 位
  const crossEra = classifyLoreNote({ 日期: '旧王历488年-6月-11日' }, cur);
  assert.equal(crossEra.layer, 'past');
  assert.equal(crossEra.crossEra, true);
  assert.equal(crossEra.isSameDay, false);

  // 缺年份 / 负数年份 / 版本号 / 损坏日期 -> 无期层 undated，绝不占当代位
  assert.equal(classifyLoreNote({ 日期: '6月-12日' }, cur).layer, 'undated');
  assert.equal(classifyLoreNote({ 日期: '-50年-6月-12日' }, cur).layer, 'undated');
  assert.equal(classifyLoreNote({ 日期: 'v2.5.0' }, cur).layer, 'undated');
  assert.equal(classifyLoreNote({ 日期: '' }, cur).layer, 'undated');
  assert.equal(parseEraYmd('复兴纪元488年-13月-1日'), null);

  // 2) 容器异常形态数组化自愈（{ "-": {...} } / 单条对象）
  const malformedStat = {
    世界: { 地点: '海风堡', 时间: cur },
    事件: {
      任务情报板: {
        区域键: '海风堡',
        区域: '海风堡',
        列表: [],
        见闻: {
          海风堡: { '-': { 日期: cur, 分类: '风貌', 标题: '低梁酒馆', 正文: '海风咸涩。' } },
          风车镇: { 日期: '复兴纪元488年-6月-1日', 分类: '食宿', 标题: '风车面包', 正文: '刚烤好的黑麦面包很香。' },
        },
      },
    },
  };
  assert.equal(hasLoreMaintenance(malformedStat), true);
  const fixedMal = maintainQuestBoard(malformedStat).stat;
  assert.equal(Array.isArray(fixedMal.事件.任务情报板.见闻.海风堡), true);
  assert.equal(Array.isArray(fixedMal.事件.任务情报板.见闻.风车镇), true);
  assert.equal(fixedMal.事件.任务情报板.见闻.海风堡[0].标题, '低梁酒馆');

  // 3) 同轮日记优先指纹去重：仅当 prevStat 确认本轮同时新增日记与同日见闻时剔除，不误删旧见闻
  const prevTurnStat = {
    世界: { 地点: '海风堡', 时间: cur },
    事件: {
      任务情报板: {
        区域键: '海风堡',
        列表: [],
        任务日记: [{ id: 'd1', 标题: '旧案', 日期: '复兴纪元488年-6月-10日', 正文: '旧日记' }],
        见闻: {
          海风堡: [{ 日期: '复兴纪元488年-6月-10日', 分类: '风貌', 标题: '旧见闻', 正文: '不能误删。' }],
        },
      },
    },
  };
  const bothAddedStat = JSON.parse(JSON.stringify(prevTurnStat));
  bothAddedStat.事件.任务情报板.任务日记.push({ id: 'd2', 标题: '今日新案', 日期: cur, 正文: '刚结案。' });
  bothAddedStat.事件.任务情报板.见闻.海风堡.push({ 日期: cur, 分类: '人情', 标题: '同轮抢戏见闻', 正文: '应被自愈剔除。' });
  assert.equal(hasLoreMaintenance(bothAddedStat, { prevStat: prevTurnStat }), true);
  const deduped = maintainLoreNotes(bothAddedStat, { prevStat: prevTurnStat }).stat;
  assert.equal(deduped.事件.任务情报板.见闻.海风堡.length, 1);
  assert.equal(deduped.事件.任务情报板.见闻.海风堡[0].标题, '旧见闻');

  // 无 prevStat 时宁留不误删
  assert.equal(hasLoreMaintenance(bothAddedStat), false);

  // 4) 单城 12 条硬顶裁剪：488 -> 568 -> 488 -> 400 往返，先删无期再删最早非当代，强制豁免数组末 2 条
  const loopNotes = [
    { 日期: '复兴纪元488年-1月-1日', 分类: '风貌', 标题: '最早488旧条', 正文: '第0条' },
    { 日期: '缺年份乱码', 分类: '奇闻', 标题: '无期损坏条', 正文: '第1条，应最先被淘汰' },
    ...Array.from({ length: 10 }, (_, idx) => ({
      日期: `复兴纪元568年-2月-${idx + 1}日`,
      分类: '民风',
      标题: `未来568记忆${idx + 1}`,
      正文: `未来条${idx + 1}`,
    })),
    { 日期: '复兴纪元400年-3月-1日', 分类: '食宿', 标题: '刚穿回400年新写1', 正文: '倒数第2条，当代且在末2条豁免区' },
    { 日期: '复兴纪元568年-9月-9日', 分类: '人情', 标题: '末条未来记忆', 正文: '最后1条，即使非当代也在末2条豁免区' },
  ];
  const capStat = {
    世界: { 地点: '海风堡', 时间: '复兴纪元400年-3月-2日' },
    事件: { 任务情报板: { 区域键: '海风堡', 列表: [], 见闻: { 海风堡: loopNotes } } },
  };
  assert.equal(loopNotes.length, 14);
  const capped = maintainLoreNotes(capStat).stat;
  const keptTitles = capped.事件.任务情报板.见闻.海风堡.map((x) => x.标题);
  assert.equal(keptTitles.length, 12);
  assert.equal(keptTitles.includes('无期损坏条'), false, '无期损坏项应最先被淘汰');
  assert.equal(keptTitles.includes('最早488旧条'), false, '次优先淘汰下标最早的非当代项');
  assert.equal(keptTitles.includes('刚穿回400年新写1'), true, '穿回400年刚写的条目绝不能因日期小被误删');
  assert.equal(keptTitles.includes('末条未来记忆'), true, '数组末 2 条应受强制豁免');

  // 5) deleteLoreNote 精准删除与空节点清理 + readState.questBoard.lore 派生
  const delOne = deleteLoreNote(fixedMal, '风车镇', 0).stat;
  assert.equal(delOne.事件.任务情报板.见闻.风车镇, undefined);
  assert.equal(delOne.事件.任务情报板.见闻.海风堡.length, 1);
  const delAll = deleteLoreNote(delOne, '海风堡', 0).stat;
  assert.equal(delAll.事件.任务情报板.见闻, undefined);

  const stView = readState(capped);
  assert.equal(stView.questBoard.lore.current.regionName, '海风堡');
  assert.equal(stView.questBoard.lore.current.contemporary.length, 1);
  assert.equal(stView.questBoard.lore.current.archived.length, 11);
});

test('EJS 旅途见闻 4 条件硬静音、防重目录、跨城/同城跨时代双向闪现与多方博弈 NPC 首轮守口', () => {
  const plotSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'plot';").replace('// @role all', '// @role plot');
  const updateSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');
  const baseList = [
    { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '潮汐旧案', 方式: '调查', 预期收益: ['1', '2', '3', '4', '5', '6'] },
    { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '码头税约', 方式: '委托', 预期收益: ['1', '2', '3'] },
    { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '送盐', 方式: '委托', 预期收益: ['1', '2'] },
    { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '修灯', 方式: '委托', 预期收益: ['1', '2'] },
  ];
  const makeStat = (overrides = {}) => ({
    世界: { 地点: '海风堡-低梁酒馆', 时间: '复兴纪元488年-6月-12日-18:00', ...(overrides.世界 || {}) },
    任务列表: overrides.任务列表 || {},
    事件: {
      任务情报板: {
        区域键: '海风堡',
        区域: '海风堡',
        更新日: '复兴纪元488年-6月-12日',
        列表: baseList,
        ...(overrides.board || {}),
      },
    },
  });

  // 1) 正常停留轮开放写入：含精确 Patch、标准日期与 5 分类
  const openUpd = renderEjs(makeStat(), { source: updateSrc });
  assert.match(openUpd, /旅途见闻:/);
  assert.match(openUpd, /insert \/事件\/任务情报板\/见闻/);
  assert.match(openUpd, /复兴纪元488年-6月-12日/);
  assert.match(openUpd, /风貌`\/`食宿`\/`民风`\/`奇闻`\/`人情/);

  // 已有 2 条当代见闻 -> 切到追加 Patch 且带单行防重标题，绝不泄露正文
  const withTwo = makeStat({
    board: {
      见闻: {
        海风堡: [
          { 日期: '复兴纪元488年-6月-5日', 分类: '风貌', 标题: '带盐味的低梁酒馆', 正文: '私密旧正文XYZ111绝不回喂。' },
          { 日期: '复兴纪元488年-6月-8日', 分类: '食宿', 标题: '铁板烤青鳞鱼', 正文: '私密旧正文XYZ222绝不回喂。' },
        ],
      },
    },
  });
  const twoUpd = renderEjs(withTwo, { source: updateSrc });
  assert.match(twoUpd, /insert \/事件\/任务情报板\/见闻\/海风堡\/-/);
  assert.match(twoUpd, /已记录，不重复写：带盐味的低梁酒馆、铁板烤青鳞鱼/);
  assert.doesNotMatch(twoUpd, /XYZ111|XYZ222/);
  // 同区域常规停留时 plot 侧不触发重返闪现
  const twoPlotStay = renderEjs(withTwo, { source: plotSrc });
  assert.doesNotMatch(twoPlotStay, /本地见闻（仅本轮参考）/);

  // 2) 4 条件硬静音门控：建板轮(relocate/init)、隔绝区、当代满 4 条、当日已写、当前日期无法解析 -> 全部 +0 字符静音
  const relocUpd = renderEjs(makeStat({
    世界: { 地点: '风车镇' },
    board: {
      任务日记: [{ 任务id: 'd1', 标题: '旧事', 类别: '本地主线', 区域: '海风堡', 日期: '复兴纪元488年-6月-1日', 结局: '完成', 心情: '平静', 正文: '一段旧事。' }],
      见闻: { 海风堡: [{ 日期: '复兴纪元488年-6月-2日', 分类: '风貌', 标题: '石堤', 正文: '石堤潮湿。' }] },
    },
  }), { source: updateSrc });
  assert.doesNotMatch(relocUpd, /旅途见闻:/, '建板轮 relocate 必须错峰静音');
  assert.match(relocUpd, /已有控制键「任务日记」「见闻」未涉及本轮定向更新时保持原样（禁止覆写或误删）/, '换区存在日记与见闻时保留清单必须动态列出');

  const isoUpd = renderEjs(makeStat({ 世界: { 地点: '海风堡-地下暗牢' } }), { source: updateSrc });
  assert.doesNotMatch(isoUpd, /旅途见闻:/, '隔绝非聚落环境必须静音');

  const badDayUpd = renderEjs(makeStat({ 世界: { 时间: '未知时辰' } }), { source: updateSrc });
  assert.doesNotMatch(badDayUpd, /旅途见闻:/, '当前日期无法解析出完整年月日时必须静音');

  const sameDayUpd = renderEjs(makeStat({
    board: { 见闻: { 海风堡: [{ 日期: '复兴纪元488年-6月-12日', 分类: '风貌', 标题: '今日已记', 正文: '今天记过了。' }] } },
  }), { source: updateSrc });
  assert.doesNotMatch(sameDayUpd, /旅途见闻:/, '同日已写 1 条必须静音');

  const full4Upd = renderEjs(makeStat({
    board: {
      见闻: {
        海风堡: [
          { 日期: '复兴纪元488年-6月-1日', 分类: '风貌', 标题: '条1', 正文: '一。' },
          { 日期: '复兴纪元488年-6月-2日', 分类: '食宿', 标题: '条2', 正文: '二。' },
          { 日期: '复兴纪元488年-6月-3日', 分类: '民风', 标题: '条3', 正文: '三。' },
          { 日期: '复兴纪元488年-6月-4日', 分类: '奇闻', 标题: '条4', 正文: '四。' },
        ],
      },
    },
  }), { source: updateSrc });
  assert.doesNotMatch(full4Upd, /旅途见闻:/, '当代见闻满 4 条必须静音');

  // 时光倒流回 100 年前（488 -> 388）：4 条 488 见闻自动退位为异时记忆，388 年当代重新开放写入！
  const timeTravelBackUpd = renderEjs(makeStat({
    世界: { 地点: '海风堡-低梁酒馆', 时间: '复兴纪元388年-6月-12日-10:00' },
    board: {
      更新日: '复兴纪元388年-6月-11日',
      见闻: {
        海风堡: [
          { 日期: '复兴纪元488年-6月-1日', 分类: '风貌', 标题: '条1', 正文: '一。' },
          { 日期: '复兴纪元488年-6月-2日', 分类: '食宿', 标题: '条2', 正文: '二。' },
          { 日期: '复兴纪元488年-6月-3日', 分类: '民风', 标题: '条3', 正文: '三。' },
          { 日期: '复兴纪元488年-6月-4日', 分类: '奇闻', 标题: '条4', 正文: '四。' },
        ],
      },
    },
  }), { source: updateSrc });
  assert.match(timeTravelBackUpd, /旅途见闻:/, '穿越回百年前后，未来见闻不占当代 4 位，应允许写入新见闻');

  // 3) 跨城非同日重返闪现：当代旧日 / 短期负值近期 / 百年尘封旧志 / 百年未来异时记忆 + 首句截断
  const revisitPastPlot = renderEjs(makeStat({
    世界: { 地点: '海风堡-码头', 时间: '复兴纪元568年-6月-12日-10:00' },
    board: {
      区域键: '风车镇',
      区域: '风车镇',
      更新日: '复兴纪元568年-6月-10日',
      区域访问日: { 海风堡: '复兴纪元488年-6月-10日' },
      见闻: {
        海风堡: [
          { 日期: '复兴纪元488年-6月-5日', 分类: '食宿', 标题: '铁板烤青鳞鱼', 正文: '掌柜推荐的铁板烤青鳞鱼端上来还在滋滋冒油。第二句长正文绝不能出现在闪现里ABC999。' },
        ],
      },
    },
  }), { source: plotSrc });
  assert.match(revisitPastPlot, /本地见闻（仅本轮参考）:/);
  assert.match(revisitPastPlot, /历史见闻（距今已过80年.*禁止当作现在依然存在/);
  assert.match(revisitPastPlot, /《铁板烤青鳞鱼》：掌柜推荐的铁板烤青鳞鱼端上来还在滋滋冒油。/);
  assert.doesNotMatch(revisitPastPlot, /ABC999/);

  // 跨城同日折返不闪现
  const revisitSameDayPlot = renderEjs(makeStat({
    世界: { 地点: '海风堡-码头', 时间: '复兴纪元488年-6月-12日-20:00' },
    board: {
      区域键: '风车镇',
      区域: '风车镇',
      更新日: '复兴纪元488年-6月-12日',
      区域访问日: { 海风堡: '复兴纪元488年-6月-12日' },
      见闻: { 海风堡: [{ 日期: '复兴纪元488年-6月-5日', 分类: '食宿', 标题: '铁板烤青鳞鱼', 正文: '滋滋冒油。' }] },
    },
  }), { source: plotSrc });
  assert.doesNotMatch(revisitSameDayPlot, /本地见闻（仅本轮参考）/, '跨城同日折返不重复闪现');

  // 同城原地时光倒流 100 年（区域键没变，但更新日 488 -> 当前 388）：必须触发同城跨时代闪现 + 未来见闻标签
  const sameCityBackPlot = renderEjs(makeStat({
    世界: { 地点: '海风堡-老街', 时间: '复兴纪元388年-6月-12日-09:00' },
    board: {
      区域键: '海风堡',
      区域: '海风堡',
      更新日: '复兴纪元488年-6月-10日',
      见闻: {
        海风堡: [
          { 日期: '复兴纪元488年-6月-5日', 分类: '食宿', 标题: '百年老店烤鱼', 正文: '这是一段完全没有句末标点且刻意超过二十二个字的测试文本用来检验码点安全截断' },
        ],
      },
    },
  }), { source: plotSrc });
  assert.match(sameCityBackPlot, /未来见闻（来自当前时间100年之后.*禁止当作当地人已知往事/);
  assert.match(sameCityBackPlot, /《百年老店烤鱼》：这是一段完全没有句末标点且刻意超过二十二个字…/);

  // 短期负值（swipe -3 天）跨城重返：使用中性「近期见闻」，绝不标「尚未发生」
  const shortNegPlot = renderEjs(makeStat({
    世界: { 地点: '海风堡-码头', 时间: '复兴纪元488年-6月-12日-10:00' },
    board: {
      区域键: '风车镇',
      区域: '风车镇',
      区域访问日: { 海风堡: '复兴纪元488年-6月-10日' },
      见闻: { 海风堡: [{ 日期: '复兴纪元488年-6月-15日', 分类: '风貌', 标题: '码头钟声', 正文: '钟声低沉。' }] },
    },
  }), { source: plotSrc });
  assert.match(shortNegPlot, /近期见闻（日期晚于当前约3天，仅作参考）/);
  assert.doesNotMatch(shortNegPlot, /尚未发生/);

  // 4) M5 多方博弈 NPC 首轮守口规则在活跃剧情/主线时生效 + 本轮新增文案去古风反回潮检查
  const activeStoryPlot = renderEjs(makeStat({
    任务列表: { 潮汐旧案: { 状态: '进行中', 进展: '[6月-10日] 刚介入。' } },
    board: {
      列表: [
        { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '潮汐旧案', 方式: '调查', 真相: '【阵营调停】[派系制衡] 两家商会暗争港口税权。', 预期收益: ['1', '2', '3', '4', '5', '6'] },
      ],
    },
  }), { source: plotSrc });
  assert.match(activeStoryPlot, /各角色仅按知情范围与公开局势反应，未查实前不借 NPC 自曝、旁白或行动选项点破后台设定/);
  const antiArchaicRe = /旧游|尘封旧志|店肆|勿重|新名假史|现景|全盘托出|无体验不写/;
  assert.doesNotMatch(openUpd, antiArchaicRe);
  assert.doesNotMatch(twoUpd, antiArchaicRe);
  assert.doesNotMatch(revisitPastPlot, antiArchaicRe);
  assert.doesNotMatch(sameCityBackPlot, antiArchaicRe);
  assert.doesNotMatch(shortNegPlot, antiArchaicRe);
  assert.doesNotMatch(activeStoryPlot, antiArchaicRe);
});

test('风物志双页 UI 真实 DOM 交互：词条置顶于见闻上方、已彻底移除图包、折叠旧卷与足迹切城', () => {
  const prevDoc = globalThis.document;
  // 极简 DOM 桩（复刻 createElement / classList / append / remove / click）
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const cls = new Set();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      value: '',
      hidden: false,
      dataset: {},
      classList: {
        add: (...xs) => xs.forEach((x) => cls.add(x)),
        remove: (...xs) => xs.forEach((x) => cls.delete(x)),
        contains: (x) => cls.has(x),
        toggle: (x, f) => (f === undefined ? (cls.has(x) ? cls.delete(x) : cls.add(x)) : (f ? cls.add(x) : cls.delete(x))),
      },
      get className() { return Array.from(cls).join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          node.dataset[camel] = String(v);
        }
      },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev, payload = {}) {
        for (const fn of listeners.get(ev) || []) fn({ currentTarget: node, target: node, stopPropagation() {}, ...payload });
      },
      appendChild(it) {
        node.append(it);
        return it;
      },
      append(...items) {
        for (const it of items) {
          if (it === null || it === undefined || it === false) continue;
          if (typeof it === 'string' || typeof it === 'number') {
            node.textContent += String(it);
          } else {
            it.parentNode = node;
            node.children.push(it);
          }
        }
      },
      remove() {
        if (!node.parentNode) return;
        const idx = node.parentNode.children.indexOf(node);
        if (idx >= 0) node.parentNode.children.splice(idx, 1);
        node.parentNode = null;
      },
    };
    return node;
  };
  const walk = (rootNode, pred, out = []) => {
    if (!rootNode || typeof rootNode !== 'object') return out;
    if (pred(rootNode)) out.push(rootNode);
    for (const c of rootNode.children || []) walk(c, pred, out);
    return out;
  };
  globalThis.document = {
    createElement: (t) => makeNode(t),
    createTextNode: (s) => ({ tagName: '#TEXT', textContent: String(s), children: [], dataset: {}, classList: { contains: () => false } }),
  };

  try {
    const stat = {
      世界: { 地点: '海风堡-码头', 时间: '复兴纪元488年-6月-12日' },
      事件: {
        任务情报板: {
          区域键: '海风堡',
          区域: '海风堡',
          区域访问日: { 海风堡: '复兴纪元488年-6月-12日', 风车镇: '复兴纪元488年-6月-1日' },
          余波: { 海风堡: ['[绿]【港口畅通】商船络绎不绝。'], 风车镇: ['[黄]【风轮检修】磨坊暂歇一日。'] },
          见闻: {
            海风堡: [
              { 日期: '复兴纪元488年-6月-10日', 分类: '食宿', 标题: '铁板烤青鳞鱼', 正文: '滋滋冒油。' },
              { 日期: '复兴纪元408年-5月-1日', 分类: '风貌', 标题: '旧港石堤', 正文: '八十年前的石堤。' },
              { 日期: '复兴纪元588年-7月-1日', 分类: '奇闻', 标题: '未来浮灯', 正文: '百年后的浮灯。' },
            ],
            风车镇: [
              { 日期: '复兴纪元488年-6月-1日', 分类: '民风', 标题: '麦穗花环', 正文: '门楣挂着金黄麦穗。' },
            ],
          },
        },
      },
    };
    const qb = readState(stat).questBoard;

    // 1) 词条胶囊墙置顶于旅途见闻上方，零 <img>，且折叠旧卷默认不展开
    const loreTree = renderLoreView(qb, { regionDisplay: '海风堡' });
    assert.equal(walk(loreTree, (n) => n.tagName === 'IMG').length, 0, '风物志不应渲染任何图片节点');
    assert.equal(walk(loreTree, (n) => n.classList.contains('qh-travel-card')).length, 1, '折叠态仅渲染当代 1 条，不提前渲染旧卷卡片');
    assert.equal(walk(loreTree, (n) => n.classList.contains('qh-footprint-station')).length, 2, '足迹时间轴应包含海风堡与风车镇 2 站');
    const localSection = walk(loreTree, (n) => n.classList.contains('qh-lore-section'))[0];
    const traitWallIdx = localSection.children.findIndex((n) => n.classList?.contains('qh-trait-chip-wall'));
    const travelListIdx = localSection.children.findIndex((n) => n.classList?.contains('qh-travel-list'));
    assert.ok(traitWallIdx >= 0 && travelListIdx > traitWallIdx, '地区现状与异动胶囊墙应排在旅途见闻上方');

    // 点击旧卷展开按钮 & 点击足迹站牌切城
    let archToggled = null;
    let selectedReg = null;
    const interactiveTree = renderLoreView(qb, {
      regionDisplay: '海风堡',
      onToggleArchive: (v) => { archToggled = v; },
      onSelectRegion: (r) => { selectedReg = r; },
    });
    const archBtn = walk(interactiveTree, (n) => n.classList.contains('qh-lore-archive-toggle'))[0];
    archBtn.dispatch('click');
    assert.equal(archToggled, true);
    const windStation = walk(interactiveTree, (n) => n.dataset.loreRegion === '风车镇')[0];
    windStation.dispatch('click');
    assert.equal(selectedReg, '风车镇');

    // 2) 展开旧卷：验证当代 1 条 + 过去/未来旧卷 2 条与时代印戳
    const archiveTree = renderLoreView(qb, {
      regionDisplay: '海风堡',
      archiveOpen: true,
    });
    assert.equal(walk(archiveTree, (n) => n.classList.contains('qh-travel-card')).length, 3, '展开旧卷后应显示当代 1 条 + 旧卷 2 条');
    assert.equal(walk(archiveTree, (n) => n.classList.contains('qh-era-stamp')).length, 2, '过去与未来旧卷均应带时代印戳');

    // 3) 切到旧城「风车镇」显示回看提示与返回当前按钮
    const oldCityTree = renderLoreView(qb, {
      regionDisplay: '海风堡',
      selectedRegionKey: '风车镇',
      onSelectRegion: (r) => { selectedReg = r; },
    });
    const backBtn = walk(oldCityTree, (n) => n.classList.contains('qh-lore-back-btn'))[0];
    assert.ok(backBtn, '回看旧城时应显示返回当前所在城按钮');
    backBtn.dispatch('click');
    assert.equal(selectedReg, '');
  } finally {
    globalThis.document = prevDoc;
  }

  // 源码级防回归：无未定义 --qh-paper-bright，且已彻底移除图包模块与相关入口
  const panelCssSrc = readPanelCss();
  const panelJsSrc = readPanelSources();
  assert.doesNotMatch(panelCssSrc, /--qh-paper-bright/, '不得引用未定义 CSS 变量 --qh-paper-bright');
  assert.equal(fs.existsSync(path.join(__dirname, 'src/loreImages.js')), false, 'src/loreImages.js 应已移除');
  assert.doesNotMatch(panelJsSrc, /城邦风物图包|loreImages|qh-lightbox/, '前端不应残留风物图包与灯箱代码');

  // 4) dev 分支非语义化 Ref 兼容性校验 + 远程加载器临时超时不清空用户版本设置
  const devCompat = checkWorldbookCompatibility(
    { supported: true, found: true, enabled: true, version: 'v2.6.0-dev', title: '[mvu_plot]任务助手-剧情引导v2.6.0-dev' },
    { loadedRef: 'dev', scriptVersion: 'v2.6.0-dev', worldbookVersion: 'v2.6.0-dev' },
  );
  assert.equal(devCompat.status, 'matched');
  assert.equal(devCompat.mismatch, false);
  const remoteSrc = buildRemoteLoaderCode('main');
  assert.equal(remoteSrc.includes('HTTP\\s*404|不是有效'), true, '远程加载器应仅在 404/内容无效时清空自定义版本，超时保留用户配置');
});

test('旅途见闻同区同代不重复分类、事件链防照抄剧透与 qa_event_hooks 模块化按需接入', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updateSrc = dual.entries['1'].content;

  // 1) 旅途见闻同区同代不重复分类：写过食宿+风貌后仅开放剩余 3 类；穿越回百年前重新开放全 5 类
  const loreCatStat = {
    主角: { 等级: 4 },
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-20日',
        区域访问日: { 风车镇: '复兴纪元488年-6月-20日' },
        列表: [
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '送盐', 方式: '委托', 摘要: '送盐。', 预期收益: ['1', '2'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '修灯', 方式: '委托', 摘要: '修灯。', 预期收益: ['1', '2'] },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '巡夜', 方式: '委托', 摘要: '巡夜。', 预期收益: ['1', '2'] },
          { id: 's4', 类别: '支线任务', 等级: 'D', 标题: '送信', 方式: '委托', 摘要: '送信。', 预期收益: ['1', '2'] },
        ],
        见闻: {
          风车镇: [
            { 日期: '复兴纪元488年-6月-10日', 分类: '食宿', 标题: '橡木桶麦酒', 正文: '炭火炉边的焦麦香气。' },
            { 日期: '复兴纪元488年-6月-12日', 分类: '风貌', 标题: '北坡风车阵', 正文: '十二座木风车齐转。' },
          ],
        },
      },
    },
  };
  const updSameEra = renderEjs(loreCatStat, { source: updateSrc });
  assert.match(updSameEra, /`分类`: `民风`\/`奇闻`\/`人情`（同区不重复分类）/);
  assert.doesNotMatch(updSameEra, /`分类`: [^`]*食宿|风貌/);

  const timeTravelStat = JSON.parse(JSON.stringify(loreCatStat));
  timeTravelStat.世界.时间 = '复兴纪元388年-6月-20日';
  const updPastEra = renderEjs(timeTravelStat, { source: updateSrc });
  assert.match(updPastEra, /`分类`: `风貌`\/`食宿`\/`民风`\/`奇闻`\/`人情`/, '跨时代回到百年前应重新开放食宿等分类');

  // 2) 外部事件零干涉隔离、本地起步地理锚点与关注方向优先级防误吞回归
  const initFocusStat = {
    主角: { 等级: 5 },
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    事件: { 任务情报板: { 关注方向: { 文本: '商队护卫', 模式: 'long' } } },
  };
  const initOut = renderEjs(initFocusStat, { source: updateSrc });
  assert.match(initOut, /外部事件隔离: 上下文中通过 `<event>` 或其他世界书事件条目注入/);
  assert.match(initOut, /禁止改写、换名或包装为板上任务（包括剧情任务、本地主线或远程任务）/);
  assert.match(initOut, /未达上方 `世界` 词条门槛的远方事件、传闻、前兆或局部战事，由原版新闻、原世界书与正文闲谈承载，不写入 `世界` 或当前驻地区域词条，也不得转为板上任务；即使达标写入 `世界` 词条，也不从 `世界` 词条或远方事件衍生远程任务/);
  assert.match(initOut, /关注方向（商队护卫）: 作为本轮整板的主导题材与立场视角，优先于常规原创，并优先按该方向切入解读本区现有词条/);
  assert.doesNotMatch(initOut, /已激活事件链 >|至多承接 1 条/);
  const initPlotOut = renderEjs(initFocusStat, { source: plotSrc });
  assert.doesNotMatch(initPlotOut, /外部事件隔离:|关注方向（/, 'plot 剧情引导条不应泄漏变量更新侧的生成隔离细则');

  // 3) qa_event_hooks 未激活、为空或仅面板展示型 Hook（模板 1）时严格 +0 字节（无空标题泄漏）
  const basePlotIdle = renderEjs(loreCatStat, { source: plotSrc });
  const baseUpdIdle = renderEjs(loreCatStat, { source: updateSrc });
  const emptyHookPlot = renderEjs(loreCatStat, { source: plotSrc, eventHooks: { dead: { active: false, title: '旧线', skeleton: '悬疑反转' } } });
  assert.equal(emptyHookPlot, basePlotIdle, '无 active Hook 时不得注入额外内容');
  const displayOnlyHooks = {
    sphinx: { active: true, title: '斯芬克斯的谜题', stage: '第二问', summary: '石碑上的守望者抛出谜题。' },
  };
  assert.equal(renderEjs(loreCatStat, { source: plotSrc, eventHooks: displayOnlyHooks }), basePlotIdle, '仅面板展示型 Hook 不得向 plot 泄露空标题');
  assert.equal(renderEjs(loreCatStat, { source: updateSrc, eventHooks: displayOnlyHooks }), baseUpdIdle, '仅面板展示型 Hook 不得向 update 泄露空标题');

  // 4) qa_event_hooks 按需模块化 + 原型链注入免疫 + boolean days 过滤 + all 模式完整渲染 + 强制日记时自动静音旅途见闻
  const hooks = {
    arc_a: {
      active: true,
      title: '暗账迷局',
      stage: '货栈核查',
      skeleton: '骗局反制',
      micros: ['真伪查证', '规则禁忌', 'valueOf'], // 规则禁忌互斥、valueOf 为原型属性，均应安全忽略
    },
    arc_b: {
      active: true,
      title: '锈钟回响',
      stage: '异响蔓延',
      deadline: {
        enabled: true,
        days: [27, true, 1, 8, -3, 8, 999999], // 乱序、布尔、重复、负数、超上限均应清洗为 [1, 8, 27]
        startDay: '复兴纪元488年-6月-11日', // 当前 6月-20日 -> 已过 9 天 -> 第 2 节点 (8天)
        allowFail: false,
        stageNotes: ['第1步低温', '第2步广场封锁', '第3步封印裂隙'],
      },
      diary: 'force',
      aftermath: 'world',
      yieldMainBoard: true,
    },
    proto_probe: {
      active: true,
      title: '原型测试\n防注入',
      skeleton: 'toString',
      micros: ['constructor'],
    },
    __proto__: { active: true, title: '原型污染攻击' },
  };
  const plotWithHooks = renderEjs(loreCatStat, { source: plotSrc, eventHooks: hooks });
  const updWithHooks = renderEjs(loreCatStat, { source: updateSrc, eventHooks: hooks });
  const allWithHooks = renderEjs(loreCatStat, { eventHooks: hooks });

  assert.match(plotWithHooks, /事件链定制接入:/);
  assert.match(plotWithHooks, /门槛前置告知:/, 'Hook 启用微词条时应注入门槛前置告知');
  assert.match(plotWithHooks, /「暗账迷局」（货栈核查）：节奏骨架：【骗局反制】/);
  assert.match(plotWithHooks, /\[核实真伪\]/);
  assert.doesNotMatch(plotWithHooks, /\[遵守禁忌\]/, '与骨架互斥的微词条应自动过滤');
  assert.match(plotWithHooks, /「锈钟回响」（异响蔓延）：时限演进（已过 9 天，到第 2\/3 节点·8 天）：按当前节点推进局势变化、不判失败（第2步广场封锁）/);
  assert.doesNotMatch(plotWithHooks, /原型污染攻击/);
  assert.doesNotMatch(plotWithHooks, /\*\*[^*]+\*\*/, '带事件链 Hook 时 plot 仍须保持 0 加粗');

  assert.match(updWithHooks, /事件链定制接入:/);
  assert.match(updWithHooks, /事件链「锈钟回响」本阶段指定写入 1 篇任务日记/);
  assert.doesNotMatch(updWithHooks, /旅途见闻:/, 'Hook 强制写日记轮应自动静音旅途见闻防冲突');
  assert.match(updWithHooks, /本轮按已发生现象更新世界词条/);
  assert.match(updWithHooks, /时限已到第 2\/3 节点（8 天）：记录当前阶段局势变化、不判失败/);

  // all 单条目模式同样完整输出骨架 beatDesc、微词条 plotDesc、stageNotes 与 yieldMainBoard
  assert.match(allWithHooks, /节奏骨架：【骗局反制】/);
  assert.match(allWithHooks, /第2步广场封锁/);
  assert.match(allWithHooks, /本阶段暂缓常规板上任务搁置演进与因果引爆/);

  // 5) 随机骨架与随机微词条确定性（同 ID + 同阶段重生成不漂移）
  const randHooks = { r1: { active: true, title: '随机试炼', stage: '初段', skeleton: 'random', micros: 'random:2' } };
  const randOut1 = renderEjs(loreCatStat, { source: plotSrc, eventHooks: randHooks });
  const randOut2 = renderEjs(loreCatStat, { source: plotSrc, eventHooks: randHooks });
  assert.equal(randOut1, randOut2, '同阶段 random 骨架与微词条应确定性稳定');
  assert.match(randOut1, /节奏骨架：【[^】]+】/);
  assert.match(randOut1, /微词条：\[[^\]]+\][^；]+；\[[^\]]+\]/);

  // 6) 前端 readState 聚合 qa_event_hooks 信号事件为亮紫只读事件链卡，且无 eventHooks 时零崩溃 + 主线期暂缓销毁导演引信
  const stNoHooks = readState(loreCatStat);
  assert.equal(stNoHooks.questBoard.items.length, 4, '未传 eventHooks 时 readState 必须正常工作');
  const stWithHooks = readState(loreCatStat, { eventHooks: hooks });
  const clockCard = stWithHooks.questBoard.items.find((x) => x.title === '锈钟回响');
  assert.ok(clockCard, '信号事件通过 qa_event_hooks 应能渲染出事件链卡');
  assert.equal(clockCard.isEventChain, true);
  assert.equal(clockCard.fromFormalOnly, true);
  assert.equal(clockCard.deadline, '节点 1/8/27 天');
  assert.equal(clockCard.expectedSlots, 0);
  assert.equal(stWithHooks.questBoard.items.some((x) => x.title === '原型污染攻击'), false);

  // 主线事件进行期间，hasExpiredDirectorLeads 应暂缓判定过期以免长主线销毁原有引信
  const mainEvDirectorStat = {
    事件: {
      开启: true,
      结束: false,
      标题: '血姬主线',
      任务情报板: {
        导演状态: {
          待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '裂痕', 过期消息数: 5 }],
        },
      },
    },
  };
  assert.equal(hasExpiredDirectorLeads(mainEvDirectorStat, { chatCount: 30 }), false, '主线事件进行中应暂缓过期销毁导演引信');

  // 信号事件/世界事件通过 qa_event_hooks 启用 yieldMainBoard 时，即使原版 事件.开启 !== true 也须暂缓过期清理
  const hookYieldDirectorStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        导演状态: {
          待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '裂痕', 过期消息数: 5 }],
        },
      },
    },
  };
  const yieldHooks = { frost_arc: { active: true, title: '长垣终战', yieldMainBoard: true } };
  assert.equal(hasExpiredDirectorLeads(hookYieldDirectorStat, { chatCount: 30, eventHooks: yieldHooks }), false, 'Hook 开启 yieldMainBoard 时应暂缓销毁导演引信');
  assert.equal(hasPendingMaintenance(hookYieldDirectorStat, { chatCount: 30, eventHooks: yieldHooks }), false, 'hasPendingMaintenance 应透传 eventHooks 暂停导演引信过期维护');
  assert.equal(hasExpiredDirectorLeads(hookYieldDirectorStat, { chatCount: 30, eventHooks: {} }), true, 'Hook 撤下后应正常恢复过期判定');

  // 异地旧任务被 Hook/主线事件合并升格为活跃事件链时，应同步清除 staleRegion 与 intent
  const staleMergeStat = {
    世界: { 地点: '灰港', 时间: '复兴纪元488年-6月-20日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        已锁定: ['m1'],
        列表: [{ id: 'm1', 类别: '本地主线', 等级: 'C', 标题: '暗账迷局', 摘要: '旧城线索', 预期收益: ['600Z'] }],
      },
    },
  };
  const mergedStaleState = readState(staleMergeStat, { eventHooks: { fraud_arc: { active: true, title: '暗账迷局', stage: '第二章' } } });
  const mergedCard = mergedStaleState.questBoard.items.find((x) => x.title === '暗账迷局');
  assert.ok(mergedCard);
  assert.equal(mergedCard.isEventChain, true);
  assert.equal(mergedCard.staleRegion, false, '升格为活跃事件链后不应残留异地旧档标记');
  assert.equal(mergedCard.intent, false, '升格为活跃事件链后不应残留普通锁定标记');
});

test('行动笔记第 1 步：安全末尾追加 appendInput/undoAppend 与本地未读存储 notesSeen', async () => {
  // 1) appendInput：原生 setter + InputEvent，绝不 trim 原文、不自动发送、精确可逆 undoAppend
  const events = [];
  let setterCalled = 0;
  function FakeTextarea(initial = '') {
    this.tagName = 'TEXTAREA';
    this.disabled = false;
    this.readOnly = false;
    this._val = initial;
    this.dispatchEvent = (ev) => { events.push(ev); };
  }
  Object.defineProperty(FakeTextarea.prototype, 'value', {
    get() { return this._val; },
    set(v) { setterCalled += 1; this._val = String(v); },
    configurable: true,
  });
  const fakeWin = {
    HTMLTextAreaElement: FakeTextarea,
    InputEvent: class FakeInputEvent {
      constructor(type, init) { this.type = type; this.init = init; }
    },
  };

  const box = new FakeTextarea('  先保留前导和尾随空格  ');
  const res1 = await appendInput('我想核实「灯塔日志」这几条线索。', { box, win: fakeWin });
  assert.equal(res1.ok, true);
  assert.equal(res1.mode, 'appended');
  assert.equal(res1.insertedPiece, '\n我想核实「灯塔日志」这几条线索。');
  assert.equal(box.value, '  先保留前导和尾随空格  \n我想核实「灯塔日志」这几条线索。');
  assert.equal(setterCalled, 1, '应走 HTMLTextAreaElement.prototype 原生 value setter');
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'input');

  // 撤销上一次追加：未改动正文时无损还原（含前后空格）
  const undoOk = undoAppend(res1.insertedPiece, { box, win: fakeWin });
  assert.equal(undoOk.ok, true);
  assert.equal(undoOk.restored, true);
  assert.equal(box.value, '  先保留前导和尾随空格  ');

  // 已有尾随换行时不重复添加空行
  box._val = '第一段话\n';
  const res2 = await appendInput('我把「暗账」拿给对方看。', { box, win: fakeWin });
  assert.equal(res2.insertedPiece, '我把「暗账」拿给对方看。');
  assert.equal(box.value, '第一段话\n我把「暗账」拿给对方看。');

  // 用户手动修改正文后，undoAppend 绝不覆盖
  box._val += '顺便再问一句';
  const undoBlocked = undoAppend(res2.insertedPiece, { box, win: fakeWin });
  assert.equal(undoBlocked.ok, false);
  assert.equal(undoBlocked.mode, 'modified');
  assert.equal(undoBlocked.restored, false);
  assert.equal(box.value, '第一段话\n我把「暗账」拿给对方看。顺便再问一句');

  // 非 textarea 降级复制到剪贴板
  const copiedTexts = [];
  const divEl = { tagName: 'DIV', value: '' };
  const resDiv = await appendInput('「暗账」', {
    box: divEl,
    win: fakeWin,
    copyFn: async (s) => { copiedTexts.push(s); return true; },
  });
  assert.equal(resDiv.ok, true);
  assert.equal(resDiv.mode, 'clipboard');
  assert.equal(resDiv.reason, 'not_textarea');
  assert.deepEqual(copiedTexts, ['「暗账」']);

  // 写后回读校验失败（第三方插件拦截清空）降级复制到剪贴板
  const hijackedBox = {
    tagName: 'TEXTAREA',
    disabled: false,
    readOnly: false,
    get value() { return '被插件强行改写'; },
    set value(_) {},
    dispatchEvent() {},
  };
  const resHijack = await appendInput('我已经按「光源」做好准备，现在出发。', {
    box: hijackedBox,
    win: {},
    copyFn: async (s) => { copiedTexts.push(s); return true; },
  });
  assert.equal(resHijack.ok, true);
  assert.equal(resHijack.mode, 'clipboard');
  assert.equal(resHijack.reason, 'readback_mismatch');
  assert.equal(copiedTexts[1], '我已经按「光源」做好准备，现在出发。');

  // 2) notesSeen：指纹、按 chatId 隔离、当次保留显示/下次隐藏与状态变化复亮
  assert.equal(notesSeenStorageKey('chat_a'), `${NOTES_SEEN_KEY}:chat_a`);
  assert.equal(notesSeenStorageKey(''), NOTES_SEEN_KEY);
  const noteA = { key: 'c1', tag: '灯塔日志', status: '待核实', content: '守塔人说雾很浓' };
  const noteB = { key: 'c2', tag: '矿道照明', status: '待准备', content: '需要稳定光源' };
  assert.equal(noteFingerprint(noteA), '灯塔日志|待核实|7');

  const store = new Map();
  const readSt = (k) => store.get(k) || '';
  const writeSt = (k, v) => store.set(k, String(v));

  const sessionSnapshot = readNotesSeen(readSt, 'chat_a');
  assert.equal(isNoteUnread(sessionSnapshot, 'q_main1', noteA), true);
  assert.equal(countUnreadNotes(sessionSnapshot, 'q_main1', [noteA, noteB]), 2);
  assert.equal(countAllUnreadNotes(sessionSnapshot, [{ id: 'q_main1', notesKey: 'q_main1', notes: [noteA, noteB] }]), 2);

  // 切到行动笔记页签后记录已读到 localStorage，但当次 sessionSnapshot 保持未读（当次保留显示）
  const marked = markQuestNotesSeen(readSt, writeSt, 'chat_a', 'q_main1', [noteA, noteB]);
  assert.equal(marked.changed, true);
  assert.equal(isNoteUnread(sessionSnapshot, 'q_main1', noteA), true, '当次浏览快照应继续保留未读显示');

  // 下次打开面板重新读取 localStorage：两项已读隐藏；不同 chatId 仍隔离为未读
  const nextSnapshot = readNotesSeen(readSt, 'chat_a');
  assert.equal(countUnreadNotes(nextSnapshot, 'q_main1', [noteA, noteB]), 0, '下次打开面板应隐藏已读标记');
  assert.equal(countUnreadNotes(readNotesSeen(readSt, 'chat_b'), 'q_main1', [noteA, noteB]), 2, '不同对话必须独立隔离');

  // 条目状态改判为 已核实 后指纹变更，自动重新标未读
  const noteAVerified = { ...noteA, status: '已核实' };
  assert.equal(isNoteUnread(nextSnapshot, 'q_main1', noteAVerified), true, '状态变化后应重新亮起未读标记');

  // 原型污染防护
  writeSt(notesSeenStorageKey('chat_proto'), '{"__proto__":{"c1":"x"},"q_ok":{"c1":"标签|待核实|2"}}');
  const parsedProto = readNotesSeen(readSt, 'chat_proto');
  assert.equal(Object.prototype.hasOwnProperty.call(parsedProto, '__proto__'), false);
  assert.equal(parsedProto.q_ok.c1, '标签|待核实|2');
});

test('行动笔记第 2 步：状态解析、禁用位置号、三处清理防漏、容器自愈裁剪与精确删除', () => {
  assert.deepEqual(NOTE_STATUS_LIST, ['备忘', '已核实', '已准备', '已推翻']);
  assert.equal(normalizeNoteStatus('[待核实]'), '备忘', '老存档 [待核实] 应无痛归一为素纸备忘');
  assert.equal(normalizeNoteStatus('需准备'), '备忘', '老存档需准备应无痛归一为素纸备忘');
  assert.equal(normalizeNoteStatus('待确认'), '备忘', '待/未前缀不得误升格为已核实');
  assert.equal(normalizeNoteStatus('未证实'), '备忘', '未证实不得误升格为已核实');
  assert.equal(normalizeNoteStatus('尚未备齐'), '备忘', '尚未备齐不得误升格为已准备');
  assert.equal(normalizeNoteStatus('已证伪'), '已推翻');
  assert.equal(normalizeNoteStatus('已查实'), '已核实');
  assert.equal(normalizeNoteStatus('已备妥'), '已准备');

  // 1) 状态解析：按来源分组排序、已推翻原说法/推翻理由、无来源独立、禁用数组位置号
  const legacyHashId = stableQuestNoteId('', '矿道幽光');
  assert.match(legacyHashId, /^q_[a-z0-9]{6,8}$/);
  const parseStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: {
      '古井失踪案': { 状态: '进行中', 进展: '已询问镇长' },
      '矿道幽光': { 状态: '进行中', 进展: '刚到矿口' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { id: 'q_well', 类别: '剧情任务', 等级: 'B', 标题: '古井失踪案', 方式: '调查', 预期收益: ['600Z'] },
          { 类别: '本地主线', 等级: 'C', 标题: '矿道幽光', 方式: '探索', 预期收益: ['300Z'] },
        ],
        笔记: {
          q_well: {
            c1: { 来源: '镇长', 标签: '【夜间封井】', 状态: '已推翻', 原说法: '镇长称案发夜井口无人值守', 推翻理由: '巡夜簿登记当晚有两名家丁值班' },
            c2: { 来源: '守井人', 标签: '绳索断口', 状态: '已核实', 内容: '井绳是利刃齐根割断的，并非老化磨损' },
            c3: { 来源: '镇长', 标签: '仓库钥匙', 状态: '待核实', 内容: '镇长声称备用钥匙上月就丢了' },
            c4: { 来源: '', 标签: '现场脚印', 状态: '待核实', 内容: '井沿泥地留有带铁钉的靴印' },
            c5: { 来源: '矿工', 标签: '井下照明', 状态: '已准备', 内容: '已备好油灯', 用完: true },
            c6: { 来源: '矿工', 标签: '防毒面巾', 状态: '待准备', 内容: '井底有沼气需准备湿布或过滤道具' },
          },
          [legacyHashId]: {
            c1: { 来源: '老矿头', 标签: '塌方暗道', 状态: '待准备', 内容: '主巷东侧有旧通风井可绕行' },
          },
          q2: {
            c1: { 来源: '错误位置号', 标签: '不应绑定', 状态: '待核实', 内容: '数组位置号 q2 绝不能错绑到矿道幽光' },
          },
        },
      },
    },
  };
  const qb = questBoardState(parseStat);
  const well = qb.items.find((x) => x.id === 'q_well');
  const mine = qb.items.find((x) => x.title === '矿道幽光');
  assert.ok(well && mine);
  assert.equal(well.noteCount, 6);
  assert.equal(well.noteCounts.memo, 3);
  assert.equal(well.noteCounts.verified, 1);
  assert.equal(well.noteCounts.prepared, 1);
  assert.equal(well.noteCounts.refuted, 1);
  // 含待核实的组置顶，且镇长组内待核实(c3)排在已推翻(c1)前面
  const mayorGroup = well.noteGroups.find((g) => g.source === '镇长');
  assert.ok(mayorGroup);
  assert.deepEqual(mayorGroup.notes.map((n) => n.key), ['c3', 'c1']);
  assert.equal(mayorGroup.notes[1].tag, '夜间封井');
  assert.equal(mayorGroup.notes[1].oldClaim, '镇长称案发夜井口无人值守');
  assert.equal(mayorGroup.notes[1].refuteReason, '巡夜簿登记当晚有两名家丁值班');
  assert.equal(well.noteGroups.some((g) => g.ungrouped && g.notes[0].key === 'c4'), true, '无来源条目应独立成组');
  // 矿道幽光只绑定稳定哈希 legacyHashId，绝不绑定位置号 q2
  assert.equal(mine.noteCount, 1);
  assert.equal(mine.notesKey, legacyHashId);
  assert.equal(mine.notes[0].tag, '塌方暗道');
  // q2 是脱离显式键的数组位置号孤儿键，应被 hasClosedQuestLeftovers 检出
  assert.equal(hasClosedQuestLeftovers(parseStat), true, '位置号孤儿键 q2 应被检出');

  // 2) ignoreQuest 与 sweepClosedQuests 精确清理笔记（不误伤其余任务）
  const afterIgnore = ignoreQuest(parseStat, 'q_well', '古井失踪案').stat;
  assert.equal(afterIgnore['事件']['任务情报板']['笔记']['q_well'], undefined, '忽略任务必须同步清除其行动笔记');
  assert.ok(afterIgnore['事件']['任务情报板']['笔记'][legacyHashId], '其他任务的行动笔记不得被误删');
  assert.equal(afterIgnore['事件']['任务情报板']['笔记']['q2'], undefined, '孤儿位置号笔记应顺带清理');

  const closeStat = JSON.parse(JSON.stringify(parseStat));
  closeStat['任务列表']['古井失踪案']['状态'] = '已完成';
  const afterSweep = sweepClosedQuests(closeStat).stat;
  assert.equal(afterSweep['事件']['任务情报板']['笔记']['q_well'], undefined, '结案清扫必须清除该任务行动笔记');
  assert.ok(afterSweep['事件']['任务情报板']['笔记'][legacyHashId], '进行中任务的笔记应保留');

  // 活跃事件链开启 notes 时，其 hookId 下的笔记不得被误判为孤儿键
  const hookNoteStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        笔记: {
          clock_arc: { c1: { 来源: '钟表匠', 标签: '发条缺口', 状态: '待核实', 内容: '三号齿轮缺了一枚销钉' } },
        },
      },
    },
  };
  const activeNoteHooks = { clock_arc: { active: true, title: '锈钟回响', notes: { enabled: true } } };
  assert.equal(hasClosedQuestLeftovers(hookNoteStat, { eventHooks: activeNoteHooks }), false, '开启 notes 的活跃事件链笔记不应被判为孤儿键');
  assert.equal(hasClosedQuestLeftovers(hookNoteStat, { eventHooks: {} }), true, '事件链关闭后其残留笔记应被判为孤儿键并清理');

  // 3) normalizeNotesContainer：自愈 "-" 键、老存档补全稳定 id、超限安全裁剪（永不删已核实）
  const malformedStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '矿道幽光': { 状态: '进行中' }, '港口密账': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { 类别: '本地主线', 等级: 'C', 标题: '矿道幽光', 方式: '探索' },
          { id: 'q_port', 类别: '本地主线', 等级: 'C', 标题: '港口密账', 方式: '调查' },
        ],
        笔记: {
          '矿道幽光': {
            c2: { 来源: '矿工', 标签: '旧通风井', 状态: '已核实', 内容: '通风井可直达二层' },
            '-': { 来源: '矿工', 标签: '误用追加', 状态: '待核实', 内容: '模型误用 /- 写入的条目' },
          },
          q_port: {
            // 本地主线上限 10 条 / 5 组来源：构造 12 条测试安全淘汰顺序
            c1: { 来源: '甲', 标签: '核心物证1', 状态: '已核实', 内容: '绝不能被删的铁证一' },
            c2: { 来源: '乙', 标签: '核心物证2', 状态: '已核实', 内容: '绝不能被删的铁证二' },
            c3: { 来源: '丙', 标签: '已用完准备', 状态: '已准备', 内容: '借来的通行证已交回', 用完: true },
            c4: { 来源: '丙', 标签: '被推翻证词', 状态: '已推翻', 原说法: '船长说没靠岸', 推翻理由: '灯塔记录已靠岸' },
            c5: { 来源: '丁', 标签: '丁的待核实1', 状态: '待核实', 内容: '同来源多余的待核实条目' },
            c6: { 来源: '丁', 标签: '丁的待核实2', 状态: '待核实', 内容: '同来源第二条待核实' },
            c7: { 来源: '戊', 标签: '准备一', 状态: '待准备', 内容: '需要夜行斗篷' },
            c8: { 来源: '甲', 标签: '核心物证3', 状态: '已核实', 内容: '铁证三' },
            c9: { 来源: '乙', 标签: '核心物证4', 状态: '已核实', 内容: '铁证四' },
            c10: { 来源: '丙', 标签: '核心物证5', 状态: '已核实', 内容: '铁证五' },
            c11: { 来源: '丁', 标签: '核心物证6', 状态: '已核实', 内容: '铁证六' },
            c12: { 来源: '戊', 标签: '核心物证7', 状态: '已核实', 内容: '铁证七' },
          },
        },
      },
    },
  };
  assert.equal(hasNotesMaintenance(malformedStat), true);
  const normRes = normalizeNotesContainer(malformedStat);
  assert.ok(normRes.stat);
  const normBoard = normRes.stat['事件']['任务情报板'];
  // 老存档列表项已补全稳定 id，且笔记键迁移到稳定 id、"-" 自愈为 c3（保留 c2 不重排）
  assert.equal(normBoard['列表'][0]['id'], legacyHashId);
  assert.equal(normBoard['笔记']['矿道幽光'], undefined);
  assert.deepEqual(Object.keys(normBoard['笔记'][legacyHashId]).sort(), ['c2', 'c3']);
  assert.equal(normBoard['笔记'][legacyHashId].c3['标签'], '误用追加');
  // 本地主线 12 条裁剪至 10 条：优先删 c3（已用完准备）和 c4（已推翻），所有已核实物证全部保留
  const portNotes = normBoard['笔记']['q_port'];
  assert.equal(Object.keys(portNotes).length, 10);
  assert.equal(portNotes.c3, undefined, '应第 1 顺位淘汰已用完的 [已准备]');
  assert.equal(portNotes.c4, undefined, '应第 2 顺位淘汰 [已推翻]');
  for (const ck of ['c1', 'c2', 'c8', 'c9', 'c10', 'c11', 'c12']) {
    assert.ok(portNotes[ck], `核心 [已核实] 物证 ${ck} 绝不可被裁剪`);
  }
  assert.equal(hasNotesMaintenance(normRes.stat), false, '规范化后应保持幂等');

  // 4) deleteQuestNote：修改模式精确删除，空桶与空根自动清理
  const del1 = deleteQuestNote(normRes.stat, legacyHashId, 'c2');
  assert.ok(del1.stat);
  assert.equal(del1.stat['事件']['任务情报板']['笔记'][legacyHashId].c2, undefined);
  assert.ok(del1.stat['事件']['任务情报板']['笔记'][legacyHashId].c3);
  // 支持 questKey:noteKey 组合键，删空任务桶后自动删除任务键
  const del2 = deleteQuestNote(del1.stat, `${legacyHashId}:c3`);
  assert.equal(del2.stat['事件']['任务情报板']['笔记'][legacyHashId], undefined);
  // 精确匹配：传入不存在的键返回 error
  assert.ok(deleteQuestNote(del2.stat, 'q_nonexistent', 'c1').error);
});

test('行动笔记第 3 步：4 种固定句式、来源便签 DOM、已推翻删除线、粘底栏与窄屏 CSS 契约', () => {
  // 1) 4 种固定单主语句式 + 最多 5 条上限
  assert.equal(buildNoteActionText('verify', ['灯塔日志']), '我想核实「灯塔日志」这条线索。');
  assert.equal(buildNoteActionText('verify', ['灯塔日志', '仓库钥匙']), '我想核实「灯塔日志」「仓库钥匙」这几条线索。');
  assert.equal(buildNoteActionText('show', ['绳索断口', '巡夜簿']), '我把「绳索断口」「巡夜簿」拿给对方看。');
  assert.equal(buildNoteActionText('prep', ['洞窟照明', '防毒面巾']), '我已经按「洞窟照明」「防毒面巾」做好准备，现在出发。');
  assert.equal(buildNoteActionText('raw', ['一', '二', '三', '四', '五', '六']), '「一」「二」「三」「四」「五」');
  assert.equal(MAX_NOTE_SELECTION, 5);
  assert.equal(defaultNoteActionKind([{ status: '备忘' }]), 'raw', '点选素纸备忘默认只插入词条');
  assert.equal(defaultNoteActionKind([{ status: '已准备' }]), 'prep');
  assert.equal(defaultNoteActionKind([{ status: '已核实' }]), 'show');
  assert.equal(defaultNoteActionKind([{ status: '已推翻' }]), 'raw');

  // 2) 真实 DOM 桩验证来源便签渲染、已推翻仅旧说法删除线、PC/Mobile 摘要隔离、修改模式两步确认与粘底栏原地同步
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const cls = new Set();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => cls.add(x)),
        remove: (...xs) => xs.forEach((x) => cls.delete(x)),
        contains: (x) => cls.has(x),
        toggle: (x, f) => (f === undefined ? (cls.has(x) ? cls.delete(x) : cls.add(x)) : (f ? cls.add(x) : cls.delete(x))),
      },
      get className() { return Array.from(cls).join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev, payload = {}) {
        for (const fn of listeners.get(ev) || []) fn({ currentTarget: node, target: node, stopPropagation() {}, ...payload });
      },
      appendChild(it) { node.append(it); return it; },
      append(...items) {
        for (const it of items) {
          if (it === null || it === undefined || it === false) continue;
          if (typeof it === 'string' || typeof it === 'number') node.textContent += String(it);
          else { it.parentNode = node; node.children.push(it); }
        }
      },
    };
    return node;
  };
  const walk = (rootNode, fn) => {
    fn(rootNode);
    for (const c of rootNode.children || []) walk(c, fn);
  };
  const findAll = (rootNode, pred) => {
    const out = [];
    walk(rootNode, (n) => { if (pred(n)) out.push(n); });
    return out;
  };
  const textOf = (rootNode) => {
    let s = rootNode.textContent || '';
    for (const c of rootNode.children || []) s += textOf(c);
    return s;
  };

  globalThis.document = {
    createElement: (tag) => makeNode(tag),
    createTextNode: (t) => String(t),
  };
  try {
    const parsed = parseTaskNotesBucket({
      c1: { 来源: '镇长', 标签: '夜间封井', 状态: '已推翻', 原说法: '案发夜无人值守', 推翻理由: '巡夜簿记有两人值班' },
      c2: { 来源: '镇长', 标签: '仓库钥匙', 状态: '待核实', 内容: '备用钥匙上月丢失' },
      c3: { 来源: '矿工', 标签: '井下照明', 状态: '待准备', 内容: '井底无光需准备稳定光源' },
    }, 'q_well');
    const item = {
      id: 'q_well',
      notesKey: 'q_well',
      notes: parsed.notes,
      noteGroups: parsed.groups,
      noteCounts: parsed.counts,
      noteCount: parsed.counts.total,
    };

    // PC 端有迷你计数条，Mobile (compact:true) 不渲染多余 1 行摘要条
    const pcPane = renderQuestNotesPane(item, {
      compact: false,
      editMode: true,
      seenSnapshot: {},
      confirmDeleteNote: 'q_well:c2',
      isNoteUnreadFn: isNoteUnread,
    });
    assert.equal(findAll(pcPane, (n) => n.classList.contains('qh-notes-mini-counts')).length, 1);
    assert.equal(findAll(pcPane, (n) => n.classList.contains('qh-note-row') && n.classList.contains('is-memo')).length, 2, '旧待核实/待准备均渲染为素纸备忘卡');
    assert.equal(findAll(pcPane, (n) => n.classList.contains('qh-note-status')).length, 1, '仅落章成果卡显示右上角印章，素纸备忘不显示状态徽章');
    const delTags = findAll(pcPane, (n) => n.tagName === 'DEL' && n.classList.contains('qh-note-old-claim'));
    assert.equal(delTags.length, 1, '已推翻必须且仅给原说法加 <del> 删除线');
    assert.equal(textOf(delTags[0]), '案发夜无人值守');
    const reasonNodes = findAll(pcPane, (n) => n.classList.contains('qh-note-refute-reason'));
    assert.equal(reasonNodes.length, 1);
    assert.equal(textOf(reasonNodes[0]), '巡夜簿记有两人值班');
    assert.equal(findAll(pcPane, (n) => n.classList.contains('qh-note-unread-dot')).length, 3);
    assert.equal(findAll(pcPane, (n) => n.classList.contains('qh-trait-btn') && n.classList.contains('is-confirm')).length, 1);

    const mobilePane = renderQuestNotesPane(item, { compact: true, seenSnapshot: {}, isNoteUnreadFn: isNoteUnread });
    assert.equal(findAll(mobilePane, (n) => n.classList.contains('qh-notes-mini-counts')).length, 0, '手机端不得渲染迷你计数/多余摘要条');

    // 底部固定操作栏：原地 _sync 更新，Mobile 首按钮为「复制这句」
    let lastAction = '';
    const bar = renderNotesStickyBar({
      compact: true,
      visible: true,
      selectedNotes: [{ tag: '仓库钥匙', status: '待核实' }, { tag: '井下照明', status: '待准备' }],
      actionKind: 'verify',
      onSelectAction: (k) => { lastAction = k; },
    });
    assert.equal(bar.hidden, false);
    const preview = findAll(bar, (n) => n.classList.contains('qh-notes-preview'))[0];
    assert.equal(preview.textContent, '我想核实「仓库钥匙」「井下照明」这几条线索。');
    const actionBtnRow = findAll(bar, (n) => n.classList.contains('qh-notes-action-btns'))[0];
    assert.equal(actionBtnRow.children[0].classList.contains('qh-notes-copy-btn'), true, '移动端应将「复制这句」作为首要出口');
    // 切换为出示句式原地更新
    const showBtn = findAll(bar, (n) => n.getAttribute('data-note-action') === 'show')[0];
    showBtn.dispatch('click');
    assert.equal(lastAction, 'show');
    bar._sync([{ tag: '仓库钥匙', status: '待核实' }], 'show', true);
    assert.equal(preview.textContent, '我把「仓库钥匙」拿给对方看。');
  } finally {
    globalThis.document = prevDoc;
  }

  // 3) CSS 与 panel.js 布局防回归契约
  const panelCssSrc = readPanelCss();
  const panelJsSrc = readPanelSources();
  assert.match(panelCssSrc, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.qh-notes-mini-counts/, '768px 以下必须隐藏迷你计数行');
  assert.match(panelCssSrc, /@media\s*\(max-width:\s*300px\)/, '需适配最窄 200px iframe 宽度');
  assert.match(panelCssSrc, /\.qh-notes-sticky-bar[\s\S]*?position:\s*sticky/, '底部操作栏需使用 sticky 固定');
  assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s*\.qh-note-old-claim/, '暗色主题需完整覆盖行动笔记样式');
  assert.match(panelJsSrc, /qh-mobile-detail-page[\s\S]*?mobileStickyBar/, '移动端行动条必须直接置于独立二级详情页 .qh-mobile-detail-page 下固定在底端');
  assert.match(panelJsSrc, /qh-page-sheet qh-page-right[\s\S]*?rightPage\.append\(contentNode,\s*stickyBar\)/, 'PC 端粘底栏必须置于 .qh-page-right 直接子节点上');
  assert.match(panelJsSrc, /detailPane\.hidden\s*=\s*nextTab\s*!==\s*'detail'/, '双页签必须用 hidden 原地切换，不整页重绘');
});

test('行动笔记第 4 步：世界书 EJS 白名单、+0 Token 门控、两档回喂、MVU Patch 规则与 qa_event_hooks.notes 联动', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;

  // 1) 白名单红线：_preservedKeyList 含 '笔记'，_qbBaseKeys 不含 笔记
  const preservedMatch = ejsSource.match(/const\s+_preservedKeyList\s*=\s*\[([^\]]+)\]/);
  const baseKeysMatch = ejsSource.match(/const\s+_qbBaseKeys\s*=\s*\[([^\]]+)\]/);
  assert.ok(preservedMatch && preservedMatch[1].includes("'笔记'"), '_preservedKeyList 必须包含笔记');
  assert.ok(baseKeysMatch && !baseKeysMatch[1].includes('笔记'), '_qbBaseKeys 绝不能加入 笔记');

  // 2) +0 Token 门控：仅未接取任务 + 已接取普通支线时，plot/update/all 均不得出现任何行动笔记规则或清单
  const sideOnlyStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '采集药草': { 状态: '进行中', 进展: '已到山坡' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { id: 'q_s1', 类别: '支线任务', 等级: 'D', 标题: '采集药草', 方式: '委托', 预期收益: ['50Z', '药水 ×1'] },
          { id: 'q_m0', 类别: '本地主线', 等级: 'C', 标题: '古井失踪案', 方式: '调查', 预期收益: ['300Z'] },
          { id: 'q_o1', 类别: '支线任务', 等级: 'D', 标题: '巡逻东门', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o2', 类别: '支线任务', 等级: 'D', 标题: '修补栅栏', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o3', 类别: '支线任务', 等级: 'D', 标题: '送达包裹', 方式: '委托', 预期收益: ['40Z'] },
        ],
      },
    },
  };
  const plotZero = renderEjs(sideOnlyStat, { source: plotTpl });
  const updZero = renderEjs(sideOnlyStat, { source: updTpl });
  const allZero = renderEjs(sideOnlyStat, { source: ejsSource });
  assert.doesNotMatch(plotZero, /行动笔记|笔记键|待核实|待准备/, '无已接取主线/剧情时剧情引导条必须严格 +0 Token');
  assert.doesNotMatch(updZero, /行动笔记|笔记键|待核实|待准备/, '无已接取主线/剧情时变量更新条必须严格 +0 Token');
  assert.doesNotMatch(allZero, /行动笔记|笔记键|待核实|待准备/, '无已接取主线/剧情时单条目模式必须严格 +0 Token');

  // 3) 有已接取主线但 0 条笔记：plot 严格 +0 Token，update 输出合并建表规则与 c1 且老存档无 id 使用确定性 q_<hash>
  const zeroNotesMainStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '矿道幽光': { 状态: '进行中', 进展: '刚抵矿口' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { 类别: '本地主线', 等级: 'C', 标题: '矿道幽光', 方式: '探索', 预期收益: ['300Z', '矿灯 ×1', '矿石 ×2'] },
          { id: 'q_o1', 类别: '支线任务', 等级: 'D', 标题: '巡逻东门', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o2', 类别: '支线任务', 等级: 'D', 标题: '修补栅栏', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o3', 类别: '支线任务', 等级: 'D', 标题: '送达包裹', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o4', 类别: '支线任务', 等级: 'D', 标题: '清点货箱', 方式: '委托', 预期收益: ['40Z'] },
        ],
      },
    },
  };
  const expectedHashId = stableQuestNoteId('', '矿道幽光');
  const plotEmptyNotes = renderEjs(zeroNotesMainStat, { source: plotTpl });
  const updEmptyNotes = renderEjs(zeroNotesMainStat, { source: updTpl });
  assert.doesNotMatch(plotEmptyNotes, /行动笔记/, '已接取主线但 0 条笔记时剧情引导条必须保持 +0 Token');
  assert.match(updEmptyNotes, /合并为一条 `\{ "op": "insert", "path": "\/事件\/任务情报板\/笔记"/, '首次未建笔记节点时必须提示合并单条 insert');
  assert.match(updEmptyNotes, new RegExp(`笔记键:\`${expectedHashId}\`（待新建，首条用c1）`), '老存档无显式 id 应使用确定性 q_<hash>，禁止位置号 q1');
  assert.doesNotMatch(updEmptyNotes, /原文见上文剧情引导/, '0 条笔记时变量更新条不得误现「原文见上文剧情引导」');

  // 4) 活跃轮两档回喂 + 叶子级 cN 更新 + 完结移出附带笔记 remove + 自由度红线 + 反回潮
  const activeNotesStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '古井失踪案': { 状态: '进行中', 进展: '已核对巡夜簿' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { id: 'q_well', 类别: '剧情任务', 等级: 'B', 标题: '古井失踪案', 方式: '调查', 预期收益: ['600Z', '线索包 ×1', '徽章 ×1', '路费 ×1', '干粮 ×2', '人情 ×1'] },
          { id: 'q_o1', 类别: '支线任务', 等级: 'D', 标题: '巡逻东门', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o2', 类别: '支线任务', 等级: 'D', 标题: '修补栅栏', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o3', 类别: '支线任务', 等级: 'D', 标题: '送达包裹', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o4', 类别: '支线任务', 等级: 'D', 标题: '清点货箱', 方式: '委托', 预期收益: ['40Z'] },
        ],
        笔记: {
          q_well: {
            c1: { 来源: '镇长', 标签: '夜间封井', 状态: '已推翻', 原说法: '镇长说当晚井口无人值守', 推翻理由: '巡夜簿登记有两名家丁值班' },
            c3: { 来源: '守井人', 标签: '绳索断口', 状态: '已核实', 内容: '井绳被利刃齐根割断' },
            c4: { 来源: '矿工', 标签: '井下照明', 状态: '已准备', 内容: '备好油灯与火折', 用完: true },
          },
        },
      },
    },
  };
  const plotActive = renderEjs(activeNotesStat, { source: plotTpl });
  const updActive = renderEjs(activeNotesStat, { source: updTpl });
  assert.match(plotActive, /未核实的备忘不阻止推进/, '剧情引导条必须包含自由度红线');
  assert.match(plotActive, /未准备不设死板道具门槛，但硬推跳过已显现阻力时仍要体现具体瑕疵与圆满折损/, '剧情引导条必须包含未准备不设死板道具门槛与强推折损红线');
  assert.match(plotActive, /c3｜守井人｜已核实｜【绳索断口】井绳被利刃齐根割断/, '活跃条目应输出完整一档回喂');
  assert.match(plotActive, /c4｜已准备\(已用\)｜【井下照明】/, '已用完的已准备条目应折叠为短键｜状态｜【短标签】');
  assert.doesNotMatch(plotActive, /备好油灯与火折/, '已用完的已准备条目不应回喂冗长正文浪费 Token');
  assert.match(plotActive, /c1｜已推翻｜【夜间封井】/, '已推翻条目只回喂短键｜状态｜【短标签】');
  assert.doesNotMatch(plotActive, /巡夜簿登记有两名家丁值班/, '已推翻条目不得回喂冗长推翻理由浪费 Token');
  assert.doesNotMatch(plotActive, /\*\*/, 'plot 角色输出不得包含加粗标记');

  assert.match(updActive, /已有任务键时禁止整块 `replace`/, '已有笔记节点时应提示禁止整块 replace 任务键');
  assert.match(updActive, /禁止 `\/-`/, '必须明确禁止在笔记对象上使用 /-');
  assert.match(updActive, /笔记键:`q_well`（已存在，可用键:c5、c6）/, '已存在 c1/c3/c4 时可用键应从 c5 起顺延两槽不复用 c2');
  assert.match(updActive, /并同步移除笔记 \{ "op": "remove", "path": "\/事件\/任务情报板\/笔记\/q_well" \}/, '完结移出应附带对应笔记的 remove');
  assert.match(updActive, /原文见上文剧情引导/, '双条目变量更新条已有笔记时应做精简去重回喂');
  assert.doesNotMatch(updActive, /井绳被利刃齐根割断/, '双条目变量更新条不应重复回喂笔记正文');
  assert.doesNotMatch(updActive, /严禁|务必|切勿|尚无|建表|笔记桶|购物清单/, '定稿提示词不得含反回潮词与内部黑话');

  // 5) qa_event_hooks.notes 预留接口：关闭时 +0 Token；开启带 preset 时前后端与 EJS 完整贯通
  const hookNoteCfg = {
    clocktower_case: {
      active: true,
      title: '钟楼停摆调查',
      stage: '现场勘查',
      notes: {
        enabled: true,
        preset: [
          { 来源: '值班学徒', 标签: '反锁塔门', 状态: '待核实', 内容: '学徒坚称昨晚塔门一直从内部反锁' },
        ],
      },
    },
  };
  const stHookNotes = readState(sideOnlyStat, { eventHooks: hookNoteCfg });
  const hookCard = stHookNotes.questBoard.items.find((x) => x.id === 'event-hook:clocktower_case');
  assert.ok(hookCard, '启用 notes 的事件链卡应正常渲染');
  assert.equal(hookCard.noteCount, 1);
  assert.equal(hookCard.notes[0].tag, '反锁塔门');
  assert.equal(hookCard.notes[0].preset, true);

  const plotHookNotes = renderEjs(sideOnlyStat, { source: plotTpl, eventHooks: hookNoteCfg });
  const updHookNotes = renderEjs(sideOnlyStat, { source: updTpl, eventHooks: hookNoteCfg });
  assert.match(plotHookNotes, /钟楼停摆调查：p1｜值班学徒｜【反锁塔门】学徒坚称昨晚塔门一直从内部反锁/, '素纸备忘回喂应直接省略状态词');
  assert.doesNotMatch(plotHookNotes, /待核实|待准备/, '四态素纸备忘输出不得出现待核实或待准备催促词');
  assert.match(updHookNotes, /钟楼停摆调查｜笔记键:`clocktower_case`（待新建，首条用c1）/);

  // 6) 接取当轮放行（intent / mentioned）+ 刚接取空笔记首轮补录 + 常态不增耗 + relocate 换区护栏 + 全分支反回潮
  const antiArchaicRe = /严禁|务必|切勿|尚无|建表|笔记桶|购物清单/;
  assert.doesNotMatch(updActive, /未建立笔记的已接取任务|本轮同步接取项|首轮例外/, '常态已有笔记轮不得输出未建笔记或待接取规则');

  assert.match(updEmptyNotes, /未建立笔记的已接取任务仅本轮涉及该任务时，可结合上轮接取经过与本轮正文，从 `c1` 起顺延并入同一 `insert` 对象/, '刚接取空笔记轮仅在本轮涉及该任务时允许结合接取经过从 c1 起补建并沿用最多 2 条上限');
  assert.match(updEmptyNotes, /每轮每任务最多新增 2 条（按实际见闻记录，不强凑条数；只记 <user> 实际听见、看见或经手的事，不代记未注意到的隐晦推论/, '笔记规则应统一 2 条上限并防止凑数与代记推论');
  assert.doesNotMatch(updEmptyNotes, /最多新建 3 条/, '不得残留 3 条数字锚点');
  assert.doesNotMatch(updEmptyNotes, antiArchaicRe, '刚接取空笔记轮不得含反回潮词与内部黑话');

  const intentOnlyStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-20日',
        意向: ['q_m0'],
        列表: [
          { id: 'q_m0', 类别: '本地主线', 等级: 'C', 标题: '古井失踪案', 方式: '调查', 预期收益: ['300Z', '证物 ×1', '路费 ×1'] },
          { id: 'q_o1', 类别: '支线任务', 等级: 'D', 标题: '巡逻东门', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o2', 类别: '支线任务', 等级: 'D', 标题: '修补栅栏', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o3', 类别: '支线任务', 等级: 'D', 标题: '送达包裹', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o4', 类别: '支线任务', 等级: 'D', 标题: '清点货箱', 方式: '委托', 预期收益: ['40Z'] },
        ],
      },
    },
  };
  const plotIntent = renderEjs(intentOnlyStat, { source: plotTpl });
  const updIntent = renderEjs(intentOnlyStat, { source: updTpl });
  assert.doesNotMatch(plotIntent, /行动笔记|笔记键/, '仅待接取主线时剧情引导条必须保持 +0 Token');
  assert.match(updIntent, /仅面向下方列出的已接取主线\/剧情、本轮同步接取项或启用笔记的事件链/, '存在待接取主线时应扩展作用域');
  assert.match(updIntent, /待接取项仅当本轮同步接取并写入 `\/任务列表` 时新建笔记，从 `c1` 起顺延并入同一 `insert` 对象/, '纯待接取轮应提示仅同步写入任务列表时新建');
  assert.match(updIntent, /古井失踪案｜笔记键:`q_m0`（仅本轮接取时新建，首条用c1）/, '待接取对象应标明仅本轮接取时新建');
  assert.doesNotMatch(updIntent, antiArchaicRe, '纯待接取轮不得含反回潮词与内部黑话');

  const mentionChat = [{ is_user: true, mes: '我去查一下古井失踪案。' }];
  const updMentioned = renderEjs(sideOnlyStat, { source: updTpl, chat: mentionChat, lastUserMessageId: 0 });
  assert.match(updMentioned, /古井失踪案｜笔记键:`q_m0`（仅本轮接取时新建，首条用c1）/, '常规停留轮用户提及未接取主线时应放行接取当轮笔记');

  const relocateMentionStat = {
    ...sideOnlyStat,
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-6月-21日' },
  };
  const updRelocateMention = renderEjs(relocateMentionStat, { source: updTpl, chat: mentionChat, lastUserMessageId: 0 });
  assert.doesNotMatch(updRelocateMention, /行动笔记|笔记键:`q_m0`/, 'relocate 换区重置轮不得因旧区未锁定本地主线被提及而误触发行动笔记');

  const mixedNotesStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '矿道幽光': { 状态: '进行中', 进展: '刚抵矿口' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-20日',
        意向: ['q_m0'],
        列表: [
          { id: 'q_mine', 类别: '本地主线', 等级: 'C', 标题: '矿道幽光', 方式: '探索', 预期收益: ['300Z', '矿灯 ×1', '矿石 ×2'] },
          { id: 'q_m0', 类别: '剧情任务', 等级: 'B', 标题: '古井失踪案', 方式: '调查', 预期收益: ['600Z', '线索包 ×1', '徽章 ×1', '路费 ×1', '干粮 ×2', '人情 ×1'] },
          { id: 'q_o1', 类别: '支线任务', 等级: 'D', 标题: '巡逻东门', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o2', 类别: '支线任务', 等级: 'D', 标题: '修补栅栏', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o3', 类别: '支线任务', 等级: 'D', 标题: '送达包裹', 方式: '委托', 预期收益: ['40Z'] },
        ],
      },
    },
  };
  const updMixed = renderEjs(mixedNotesStat, { source: updTpl });
  assert.match(updMixed, /未建立笔记的已接取任务（仅本轮涉及该任务时，可结合上轮接取经过与本轮正文）与本轮同步写入 `\/任务列表` 的接取项，各按最多 2 条从 `c1` 起顺延并入同一 `insert` 对象（未接取项不写）/, '混合轮应同时覆盖未建笔记已接取与待接取任务并统一限最多 2 条');
  assert.doesNotMatch(updMixed, antiArchaicRe, '混合轮不得含反回潮词与内部黑话');

  // 已有笔记的已接取任务 + 待接取空桶：分支 3 必须明确主语「待接取项」
  const mixedExistingNotesStat = {
    ...mixedNotesStat,
    事件: {
      任务情报板: {
        ...mixedNotesStat.事件.任务情报板,
        笔记: {
          q_mine: { c1: { 来源: '矿工老李', 标签: '矿道渗水', 状态: '备忘', 内容: '老李说矿道深处昨晚开始往外渗冷水。' } },
        },
      },
    },
  };
  const updMixedExisting = renderEjs(mixedExistingNotesStat, { source: updTpl });
  assert.match(updMixedExisting, /待接取项仅当本轮同步接取并写入 `\/任务列表` 时新建笔记，从 `c1` 起顺延并入同一 `insert` 对象/, '已有笔记叠加待接取项时必须明确主语为待接取项');
  assert.doesNotMatch(updMixedExisting, antiArchaicRe, '混合已有笔记轮不得含反回潮词');
});

test('行动笔记一审回归：eventHooks 豁免防误删、仅超来源数裁剪、跨端哈希对齐、跨 realm 写入与冒泡保护', async () => {
  // 1) ignoreQuest 透传 eventHooks：忽略无关支线时绝不误删开启 notes 的活跃事件链笔记
  const igHookStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { id: 'q_s1', 类别: '支线任务', 等级: 'D', 标题: '采集药草', 方式: '委托' },
        ],
        笔记: {
          clock_arc: { c1: { 来源: '学徒', 标签: '反锁塔门', 状态: '待核实', 内容: '塔门从内反锁' } },
        },
      },
    },
  };
  const liveHooks = { clock_arc: { active: true, title: '钟楼停摆调查', notes: { enabled: true } } };
  const afterIg = ignoreQuest(igHookStat, 'q_s1', '采集药草', { eventHooks: liveHooks }).stat;
  assert.ok(afterIg['事件']['任务情报板']['笔记']?.clock_arc?.c1, '忽略普通支线时不得误删活跃事件链的行动笔记');

  // 2) 仅超 maxSources（本地主线 9 组来源 / 9 条，未超 10 条）：淘汰单条来源备忘并永不删已核实与未用完已准备
  const overSrcStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '港口密账': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [{ id: 'q_port', 类别: '本地主线', 等级: 'C', 标题: '港口密账', 方式: '调查' }],
        笔记: {
          q_port: {
            c1: { 来源: '源1', 标签: '铁证一', 状态: '已核实', 内容: '物证一' },
            c2: { 来源: '源2', 标签: '铁证二', 状态: '已核实', 内容: '物证二' },
            c3: { 来源: '源3', 标签: '铁证三', 状态: '已核实', 内容: '物证三' },
            c4: { 来源: '源4', 标签: '铁证四', 状态: '已核实', 内容: '物证四' },
            c5: { 来源: '源5', 标签: '铁证五', 状态: '已核实', 内容: '物证五' },
            c6: { 来源: '源6', 标签: '铁证六', 状态: '已核实', 内容: '物证六' },
            c7: { 来源: '源7', 标签: '铁证七', 状态: '已核实', 内容: '物证七' },
            c8: { 来源: '源8', 标签: '铁证八', 状态: '已核实', 内容: '物证八' },
            c9: { 来源: '源9', 标签: '可删疑点', 状态: '待核实', 内容: '第 9 组来源的单条待核实' },
          },
        },
      },
    },
  };
  const srcTrim = normalizeNotesContainer(overSrcStat).stat;
  const trimmedBucket = srcTrim['事件']['任务情报板']['笔记'].q_port;
  assert.equal(Object.keys(trimmedBucket).length, 8, '仅超 maxSources 时应将来源组数裁回上限 8');
  assert.equal(trimmedBucket.c9, undefined, '应淘汰第 9 来源的待核实条目');
  for (const k of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) {
    assert.ok(trimmedBucket[k], `核心已核实物证 ${k} 不得被删`);
  }

  // 2b) 已核实占满 maxSources=8 且总条数未满 maxItems=10 时，第 9 来源的未用完 [已准备]（如押金借车）绝不可被静默秒删
  const prepProtectedStat = {
    ...overSrcStat,
    事件: {
      任务情报板: {
        ...overSrcStat.事件.任务情报板,
        笔记: {
          q_port: {
            c1: { 来源: '源1', 标签: '铁证一', 状态: '已核实', 内容: '物证一' },
            c2: { 来源: '源2', 标签: '铁证二', 状态: '已核实', 内容: '物证二' },
            c3: { 来源: '源3', 标签: '铁证三', 状态: '已核实', 内容: '物证三' },
            c4: { 来源: '源4', 标签: '铁证四', 状态: '已核实', 内容: '物证四' },
            c5: { 来源: '源5', 标签: '铁证五', 状态: '已核实', 内容: '物证五' },
            c6: { 来源: '源6', 标签: '铁证六', 状态: '已核实', 内容: '物证六' },
            c7: { 来源: '源7', 标签: '铁证七', 状态: '已核实', 内容: '物证七' },
            c8: { 来源: '源8', 标签: '铁证八', 状态: '已核实', 内容: '物证八' },
            c9: { 来源: '老板娘', 标签: '押金借车', 状态: '已准备', 内容: '押200Z借来旧推车拉真酒' },
          },
        },
      },
    },
  };
  const prepProtectedRes = normalizeNotesContainer(prepProtectedStat);
  assert.equal(prepProtectedRes.skip, true, '未超 maxItems 时，仅超 maxSources 不得误删未用完的 [已准备]');

  // 3) 带 [B 级] / 【待演进:二章】 的老存档无 id 标题：前后端 stableQuestNoteId 完全一致，且同名 Hook 不双出目标
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updTpl = dual.entries['1'].content;
  const specialTitle = '[B 级]【待演进:二章】古井失踪案';
  const expectedHash = stableQuestNoteId('', specialTitle);
  const hashStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { [specialTitle]: { 状态: '进行中', 进展: '已核查' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { 类别: '本地主线', 等级: 'B', 标题: specialTitle, 方式: '调查', 预期收益: ['400Z'] },
          { id: 'q_o1', 类别: '支线任务', 等级: 'D', 标题: '巡逻东门', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o2', 类别: '支线任务', 等级: 'D', 标题: '修补栅栏', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o3', 类别: '支线任务', 等级: 'D', 标题: '送达包裹', 方式: '委托', 预期收益: ['40Z'] },
          { id: 'q_o4', 类别: '支线任务', 等级: 'D', 标题: '清点货箱', 方式: '委托', 预期收益: ['40Z'] },
        ],
      },
    },
  };
  const sameTitleHook = { well_hook: { active: true, title: '古井失踪案', notes: { enabled: true } } };
  const updHashOut = renderEjs(hashStat, { source: updTpl, eventHooks: sameTitleHook });
  assert.match(updHashOut, new RegExp(`笔记键:\`${expectedHash}\``), '前后端 _stripTaskTitle 对齐后稳定哈希必须完全一致');
  assert.equal((updHashOut.match(/笔记键:/g) || []).length, 1, '板上任务与同名活跃 Hook 不得重复输出两条笔记目标');

  // 4) appendInput 跨 realm 原生 setter 抛 TypeError 时自动回退直接赋值并回读通过
  function ForeignTextarea() {}
  Object.defineProperty(ForeignTextarea.prototype, 'value', {
    get() { return ''; },
    set() { throw new TypeError('Illegal invocation'); },
    configurable: true,
  });
  const localBox = { tagName: 'TEXTAREA', disabled: false, readOnly: false, value: '原句', dispatchEvent() {} };
  const crossRes = await appendInput('我想核实「账本」这条线索。', {
    box: localBox,
    win: { HTMLTextAreaElement: ForeignTextarea },
  });
  assert.equal(crossRes.ok, true);
  assert.equal(crossRes.mode, 'appended', '跨 realm setter 抛 TypeError 时应回退 box.value 成功写入');
  assert.equal(localBox.value, '原句\n我想核实「账本」这条线索。');

  // 5) 修改模式点击删除/确认按钮不触发行勾选（真实事件冒泡保护）
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const cls = new Set();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => cls.add(x)),
        remove: (...xs) => xs.forEach((x) => cls.delete(x)),
        contains: (x) => cls.has(x),
        toggle: (x, f) => (f === undefined ? (cls.has(x) ? cls.delete(x) : cls.add(x)) : (f ? cls.add(x) : cls.delete(x))),
      },
      get className() { return Array.from(cls).join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      closest(sel) {
        const want = sel.replace(/^\./, '');
        let cur = node;
        while (cur) {
          if (cur.classList?.contains(want)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev) {
        let stopped = false;
        let cur = node;
        const eventObj = { target: node, stopPropagation() { stopped = true; } };
        while (cur && !stopped) {
          eventObj.currentTarget = cur;
          for (const fn of listeners.get(ev) || []) {
            if (cur === node) fn(eventObj);
          }
          if (cur !== node) {
            for (const fn of cur._listeners?.get(ev) || []) fn(eventObj);
          }
          cur = cur.parentNode;
        }
      },
      _listeners: listeners,
      appendChild(it) { node.append(it); return it; },
      append(...items) {
        for (const it of items) {
          if (it === null || it === undefined || it === false) continue;
          if (typeof it === 'string' || typeof it === 'number') node.textContent += String(it);
          else { it.parentNode = node; node.children.push(it); }
        }
      },
    };
    return node;
  };
  const walk = (n, fn) => { fn(n); for (const c of n.children || []) walk(c, fn); };
  globalThis.document = { createElement: (t) => makeNode(t), createTextNode: (s) => String(s) };
  try {
    let selectCalls = 0;
    let confirmCalls = 0;
    const parsed = parseTaskNotesBucket({ c1: { 来源: '镇长', 标签: '钥匙', 状态: '待核实', 内容: '测试' } }, 'q_1');
    const pane = renderQuestNotesPane(
      { id: 'q_1', notesKey: 'q_1', notes: parsed.notes, noteGroups: parsed.groups, noteCounts: parsed.counts, noteCount: 1 },
      {
        editMode: true,
        onToggleSelect: () => { selectCalls += 1; },
        onToggleConfirmDelete: () => { confirmCalls += 1; },
      },
    );
    let delBtn = null;
    walk(pane, (n) => { if (n.classList.contains('is-delete')) delBtn = n; });
    assert.ok(delBtn);
    delBtn.dispatch('click');
    assert.equal(confirmCalls, 1, '点击删除应展开二次确认');
    assert.equal(selectCalls, 0, '点击删除按钮不得冒泡误触发条目勾选');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('生长式行动笔记、委托筹备公费常识、资源调度重塑与裁剪末位兜底回归', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const antiWordingRe = /严禁|务必|切勿|尚无|建表|笔记桶|购物清单|简报|弃单|按实核销|按实际开销报销|叶子|全知解说|另有所图/;

  // 1) 0 接取、0 锁定、0 提及的纯日常闲逛轮：委托筹备必须严格 +0 Token
  const idleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q_boar', 类别: '本地主线', 等级: 'C', 标题: '北坡铁角猪群抢收', 方式: '委托', 真相: '【多方竞速】[资源调度]测试真相', 预期收益: ['2800Z', '药水 ×1', '护腕 ×1'] },
          { id: 'q_s1', 类别: '支线任务', 等级: 'D', 标题: '蓝苔草采集', 方式: '委托', 预期收益: ['80Z', '干粮 ×1'] },
          { id: 'q_s2', 类别: '支线任务', 等级: 'D', 标题: '风车轴油护送', 方式: '委托', 预期收益: ['100Z', '绳索 ×1'] },
          { id: 'q_s3', 类别: '支线任务', 等级: 'C', 标题: '矿道蝙蝠驱离', 方式: '委托', 预期收益: ['200Z', '火把 ×2'] },
        ],
      },
    },
  };
  const plotIdle = renderEjs(idleStat, { source: plotTpl, chat: [{ is_user: true, mes: '今天天气不错，去酒馆喝一杯。' }], lastUserMessageId: 0 });
  const allIdle = renderEjs(idleStat, { source: ejsSource, chat: [{ is_user: true, mes: '今天天气不错，去酒馆喝一杯。' }], lastUserMessageId: 0 });
  assert.doesNotMatch(plotIdle, /委托权责:|委托筹备:/, '0 接取且未提及板上任务时 plot 角色不得注入委托权责');
  assert.doesNotMatch(allIdle, /委托权责:|委托筹备:/, '0 接取且未提及板上任务时 all 模式不得注入委托权责');

  // 2) 洽谈接取轮（用户提及板上任务）：plot/all 精准注入委托权责三层常识，update 不重复输出
  const talkChat = [{ is_user: true, mes: '我去找霍尔特聊聊北坡铁角猪群抢收的条件。' }];
  const plotTalk = renderEjs(idleStat, { source: plotTpl, chat: talkChat, lastUserMessageId: 0 });
  const updTalk = renderEjs(idleStat, { source: updTpl, chat: talkChat, lastUserMessageId: 0 });
  const allTalk = renderEjs(idleStat, { source: ejsSource, chat: talkChat, lastUserMessageId: 0 });
  assert.match(plotTalk, /委托权责:[\s\S]*个人装备、常规药水、干粮与随身工具由 <user> 自备[\s\S]*随行护卫伙食[\s\S]*指定赊账、调拨凭证或按实际花费结算[\s\S]*不要求 <user> 自费垫付公用开销[\s\S]*允许 <user> 先探明再筹备/, '洽谈接取轮 plot 必须注入完整三层委托权责常识');
  assert.match(allTalk, /委托权责:[\s\S]*指定赊账、调拨凭证或按实际花费结算[\s\S]*允许 <user> 先探明再筹备/, '洽谈接取轮 all 模式必须注入委托权责常识');
  assert.doesNotMatch(updTalk, /委托权责:|委托筹备:/, 'update 变量更新条不得重复注入剧情侧委托权责规则');
  assert.doesNotMatch(plotTalk, antiWordingRe, '洽谈轮 plot 输出不得含反回潮词与黑话');
  assert.doesNotMatch(updTalk, antiWordingRe, '洽谈轮 update 输出不得含反回潮词与黑话');

  // 3) 已接取含 [资源调度] 与行动笔记的活跃轮：生长式记事 + 资源调度新口径 + 非必做防滑坡 + 双可用键
  const activeBoarStat = {
    ...idleStat,
    任务列表: {
      北坡铁角猪群抢收: { 状态: '进行中', 进展: '已向霍尔特了解北坡情况' },
    },
    事件: {
      任务情报板: {
        ...idleStat.事件.任务情报板,
        笔记: {
          q_boar: {
            c1: { 来源: '霍尔特', 标签: '北坡抢收难处', 状态: '待准备', 内容: '霍尔特称北坡缺放哨人手、骡车、尖木桩猎网与止血药。' },
            c2: { 来源: '磨坊老约恩', 标签: '借到拉粮骡车', 状态: '已准备', 内容: '凭木牌借来两辆骡车，够撑两天拉粮。', 用完: true },
          },
        },
      },
    },
  };
  const plotActiveBoar = renderEjs(activeBoarStat, { source: plotTpl });
  const updActiveBoar = renderEjs(activeBoarStat, { source: updTpl });
  assert.match(plotActiveBoar, /重在侦察、护卫与交涉间的分配取舍（不要求 <user> 自费垫付）/, '资源调度微词条应强调有限资源调配而非自费包办');
  assert.match(plotActiveBoar, /不是待办清单或推进门槛。未核实的备忘不阻止推进[\s\S]*未准备不设死板道具门槛，但硬推跳过已显现阻力时仍要体现具体瑕疵与圆满折损/, '剧情引导必须明确备忘不是推进门槛且未准备不设死板道具门槛');
  assert.match(plotActiveBoar, /c1｜霍尔特｜【北坡抢收难处】霍尔特称北坡缺放哨人手、骡车、尖木桩猎网与止血药。/, '素纸备忘回喂应直接省略状态词');
  assert.doesNotMatch(plotActiveBoar, /待核实|待准备/, '活跃轮剧情引导不得残留待核实或待准备');
  assert.match(plotActiveBoar, /c2｜已准备\(已用\)｜【借到拉粮骡车】/, '已用完准备项应折叠为短标签回喂');
  assert.doesNotMatch(plotActiveBoar, /够撑两天拉粮/, '已用完准备项不应继续回喂正文');
  const updNotesSection = updActiveBoar.match(/^\s*行动笔记:.*$/m)?.[0] || '';
  const updNotesTarget = updActiveBoar.match(/行动笔记对象[\s\S]*$/)?.[0] || '';
  assert.ok(updNotesSection.length > 0 && updNotesTarget.length > 0, '活跃轮变量更新条必须包含行动笔记规则与对象段');
  assert.doesNotMatch(`${updNotesSection}\n${updNotesTarget}`, /同来源最多 1 条|待核实|待准备/, '行动笔记规则与对象段应取消同来源最多 1 条且清除待核实/待准备状态词');
  assert.match(updActiveBoar, /每轮每任务最多新增 2 条/, '常规轮应允许每任务最多新增 2 条');
  assert.match(updActiveBoar, /同一来源的不同独立线索可分条记录，单次罗列的多项并列缺口或建议按用途合并为 1 条实情备忘/, '应明确并列缺口合并备忘、不预拆采购清单');
  assert.match(updActiveBoar, /状态四选一：\(1\) `备忘`[\s\S]*无论真假都先标 `备忘`/, '应采用四态模型并保留无论真假先标备忘防剧透锚点');
  assert.match(updActiveBoar, /如果该项原本包含在某条并列缺口备忘中，改为新建一条独立的 `已准备` 记录并写明实际来源与办法/, '应落地生长式记事闭环规则');
  assert.match(updActiveBoar, /笔记键:`q_boar`（已存在，可用键:c3、c4）/, '已有桶应预供给双可用键 c3、c4');
  assert.doesNotMatch(plotActiveBoar, antiWordingRe, '活跃轮 plot 输出不得含反回潮词与黑话');
  assert.doesNotMatch(updActiveBoar, antiWordingRe, '活跃轮 update 输出不得含反回潮词与黑话');

  // 4) 裁剪末位兜底：全是 [已核实] + [备忘]/[已准备] 且超过本地主线 10 条上限时，先删最早 [备忘]、再删最早未用完 [已准备]，绝不删 [已核实]
  const prepOverflowStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    任务列表: { 北坡铁角猪群抢收: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q_boar', 类别: '本地主线', 等级: 'C', 标题: '北坡铁角猪群抢收', 方式: '委托', 预期收益: ['2800Z', '药水 ×1', '护腕 ×1'] },
        ],
        笔记: {
          q_boar: {
            c1: { 来源: '甲', 标签: '铁证1', 状态: '已核实', 内容: '核心铁证1' },
            c2: { 来源: '甲', 标签: '铁证2', 状态: '已核实', 内容: '核心铁证2' },
            c3: { 来源: '甲', 标签: '铁证3', 状态: '已核实', 内容: '核心铁证3' },
            c4: { 来源: '甲', 标签: '铁证4', 状态: '已核实', 内容: '核心铁证4' },
            c5: { 来源: '乙', 标签: '铁证5', 状态: '已核实', 内容: '核心铁证5' },
            c6: { 来源: '乙', 标签: '铁证6', 状态: '已核实', 内容: '核心铁证6' },
            c7: { 来源: '乙', 标签: '铁证7', 状态: '已核实', 内容: '核心铁证7' },
            c8: { 来源: '丙', 标签: '铁证8', 状态: '已核实', 内容: '核心铁证8' },
            c9: { 来源: '丙', 标签: '旧待准备', 状态: '待准备', 内容: '最早的待准备项' },
            c10: { 来源: '丙', 标签: '旧已准备', 状态: '已准备', 内容: '最早的未标用完已准备项' },
            c11: { 来源: '丁', 标签: '新已准备1', 状态: '已准备', 内容: '较新的已准备项1' },
            c12: { 来源: '丁', 标签: '新已准备2', 状态: '已准备', 内容: '较新的已准备项2' },
          },
        },
      },
    },
  };
  const trimmedRes = normalizeNotesContainer(prepOverflowStat);
  assert.ok(trimmedRes.stat);
  const trimmedBucket = trimmedRes.stat['事件']['任务情报板']['笔记']['q_boar'];
  assert.equal(Object.keys(trimmedBucket).length, 10, '超限准备卡应通过末位兜底裁剪回 10 条上限');
  assert.equal(trimmedBucket.c9, undefined, '应先于未用完已准备淘汰最早的 [待准备]');
  assert.equal(trimmedBucket.c10, undefined, '仍超限时应兜底淘汰最早的未用完 [已准备]');
  assert.ok(trimmedBucket.c11 && trimmedBucket.c12, '较新的 [已准备] 应保留');
  for (const k of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) {
    assert.ok(trimmedBucket[k], `核心 [已核实] ${k} 绝不可被淘汰`);
  }
});

test('性能与隔离回归：Ultra 图谱/见闻 O(1) 解析与 actions COW 局部拷贝零串改', () => {
  // 1) 40 区域 × 1,200 地点 + 40 组见闻/访问日/余波：冷热均须避开 O(R^2 * P) 退化
  const places = [];
  const lore = {};
  const visit = {};
  const aftermath = {};
  for (let r = 0; r < 40; r += 1) {
    places.push({ id: `reg_${r}`, name: `区域${r}城`, labels: ['城市'], is_geographic: true });
    for (let i = 1; i < 30; i += 1) {
      places.push({ id: `p_${r}_${i}`, name: `街道${r}_${i}号`, parent: `reg_${r}`, labels: ['街道'], is_geographic: true });
    }
    const rk = `区域${r}城`;
    visit[rk] = '488年-6月-10日';
    lore[rk] = [{ 日期: '488年-6月-10日', 分类: '风貌', 标题: `见闻${r}`, 正文: '内容' }];
    aftermath[rk] = ['[绿]【稳定】平安无事'];
  }
  const geoData = { places };
  const unrelatedBag = { heavy: Array.from({ length: 500 }, (_, i) => `item_${i}`) };
  const ultraStat = {
    世界: { 地点: '区域0城-街道0_1号', 时间: '488年-6月-12日' },
    背包: unrelatedBag,
    任务列表: { 城防巡查: { 状态: '进行中' }, 兄弟任务: { 状态: '进行中' } },
    事件: {
      其他模组大节点: { payload: unrelatedBag },
      任务情报板: {
        区域键: 'reg_0',
        区域: '区域0城',
        列表: [{ id: 'q_patrol', 类别: '本地主线', 等级: 'D', 标题: '城防巡查', 方式: '委托', 引导: '公告板接单', 摘要: '巡查' }],
        曾接取: ['城防巡查'],
        余波: aftermath,
        见闻: lore,
        区域访问日: visit,
      },
    },
  };

  const t0 = performance.now();
  const state1 = readState(ultraStat, { geoData });
  const coldMs = performance.now() - t0;
  const t1 = performance.now();
  const state2 = readState(ultraStat, { geoData });
  const warmMs = performance.now() - t1;
  assert.equal(state1.questBoard.lore.regions.length, 40);
  assert.equal(state2.questBoard.lore.current.regionName, '区域0城');
  assert.equal(state1.questBoard.aftermath.localEntries.length, 1, 'Ultra 测试应真实命中当前区域余波解析');
  assert.ok(coldMs < 300, `Ultra 冷启动 readState(${coldMs.toFixed(1)}ms) 须远低于 O(R^2*P) 量级`);
  assert.ok(warmMs < 80, `Ultra 热读取 readState(${warmMs.toFixed(1)}ms) 须保持毫秒级`);

  // 2) actions COW 隔离：透传无关大子树引用，绝不篡改原始 stat / 任务列表 / 事件容器
  const locked = toggleQuestIntent(ultraStat, 'q_patrol', '城防巡查');
  assert.equal(locked.stat['背包'], unrelatedBag, 'COW 应透传未修改的顶层大对象引用');
  assert.equal(locked.stat['事件']['其他模组大节点'], ultraStat['事件']['其他模组大节点'], 'COW 应透传无关事件兄弟节点');
  assert.deepEqual(ultraStat['事件']['任务情报板']['意向'], undefined, '原 stat 不可被突变');

  const abandoned = abandonQuest(locked.stat, 'q_patrol', '城防巡查', { formalTaskName: '城防巡查' });
  assert.equal(abandoned.stat['背包'], unrelatedBag);
  assert.equal(abandoned.stat['任务列表']['城防巡查'], undefined, '新 stat 应精准删除被放弃的正式任务');
  assert.ok(abandoned.stat['任务列表']['兄弟任务'], '新 stat 应保留其余正式任务');
  assert.ok(ultraStat['任务列表']['城防巡查'], '原 stat[' + '任务列表' + '] 不可被 delete 污染');
});

test('原版任务奖励括号感知拆分、领取方式剥离与括号首位品质识别（含 DOM 展示）', () => {
  // 1) 真实原版试炼奖励：括号内含 ｜ 与 ，，尾部带 领取方式:，必须严格保持 1 栏并剥离领取方式
  const rawTrial = '特殊: 凝练/升级圣痕（唯一｜数值对标史诗上限，推荐名 [圣痕·米洛·共鸣]）；领取方式: 完成试炼后由虚空万藏自动凝练';
  const parsedTrial = parseQuestRewardField(rawTrial);
  assert.deepEqual(parsedTrial.rewards, [
    '特殊: 凝练/升级圣痕（唯一｜数值对标史诗上限，推荐名 [圣痕·米洛·共鸣]）',
  ]);
  assert.equal(parsedTrial.claimMethod, '完成试炼后由虚空万藏自动凝练');
  const slotInfo = classifyRewardSlot(parsedTrial.rewards[0], {
    slot: 1,
    category: '支线任务',
    rank: 'B',
    totalSlots: 1,
    fromFormalOnly: true,
  });
  assert.equal(slotInfo.tier, 'unique', '括号首位「唯一｜」应识别为唯一品质，不得退化为 B 级默认稀有或误读史诗');
  assert.equal(slotInfo.label, '唯一');

  // 2) 多件带括号修饰 + 团队份额 + 领取方式 + 未闭合残缺括号防御 + 无效领取方式过滤
  const multiParsed = parseQuestRewardField(
    '2000 银币（总奖励 4000 银币 | 个人份额 2000 银币）、微光法杖（稀有｜冷却 10 秒，附魔微光）；领取方式：返回公会前台领取',
  );
  assert.equal(multiParsed.rewards.length, 2);
  assert.equal(multiParsed.rewards[0], '2000 银币（总奖励 4000 银币 | 个人份额 2000 银币）');
  assert.equal(multiParsed.rewards[1], '微光法杖（稀有｜冷却 10 秒，附魔微光）');
  assert.equal(multiParsed.claimMethod, '返回公会前台领取');
  assert.equal(classifyRewardSlot(multiParsed.rewards[1], { rank: 'D', fromFormalOnly: true }).tier, 'rare');
  // 括号内非首位提及品质词（如「曾由传说铁匠锻造」）不得误判为传说
  assert.equal(classifyRewardSlot('旧铁剑（曾由传说铁匠锻造）', { rank: 'D', fromFormalOnly: true }).tier, 'common');

  const unclosedParsed = parseQuestRewardField('精钢长剑（缺右括号、500 金币；领取方式: 无');
  assert.equal(unclosedParsed.rewards.length, 2, '未闭合残缺括号不应吞掉后续真实奖励');
  assert.equal(unclosedParsed.claimMethod, '', '「领取方式: 无」应忽略不显示');

  // 2b) 一审回归：数字千分位逗号、含逗号的领取方式子句、半全角混配括号、括号内「史诗级」比喻不劫持首位「唯一｜」与多分隔符
  const commaClaim = parseQuestRewardField('1,500 金币、圣痕（唯一｜数值对标史诗级上限)，法杖（稀有：附魔微光）；领取方式：返回公会前台，找接待员核验领取');
  assert.deepEqual(commaClaim.rewards, [
    '1,500 金币',
    '圣痕（唯一｜数值对标史诗级上限)',
    '法杖（稀有：附魔微光）',
  ], '千分位逗号与半全角混配括号不得拆碎，且领取方式中的逗号后半句不得误拆成奖励栏');
  assert.equal(commaClaim.claimMethod, '返回公会前台，找接待员核验领取');
  assert.equal(classifyRewardSlot(commaClaim.rewards[1], { rank: 'B', fromFormalOnly: true }).tier, 'unique', '括号后半句「史诗级」比喻不得劫持首位「唯一｜」');
  assert.equal(classifyRewardSlot(commaClaim.rewards[2], { rank: 'D', fromFormalOnly: true }).tier, 'rare', '括号首位「稀有：」应正确识别为稀有');
  assert.equal(classifyRewardSlot('矿石（罕见史诗级材料）', { rank: 'D', fromFormalOnly: true }).tier, 'epic', '首位未命中时非首位显式「XX级」仍应兜底识别');

  // 老档世界书字符串形态预期收益同样复用单一真源，不拆碎括号并剔除领取方式
  const legacyWbOut = renderEjs({
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-1月-3日' },
    任务列表: { 旧仓暗流: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '暮林城',
        区域: '暮林城',
        更新日: '复兴纪元488年-1月-3日',
        列表: [{
          id: 'q_old',
          类别: '本地主线',
          等级: 'B',
          标题: '旧仓暗流',
          方式: '调查',
          预期收益: '1,200 银币、凝练圣痕（唯一｜数值对标史诗上限）；领取方式：前台领取',
        }],
      },
    },
  });
  assert.match(legacyWbOut, /\[1□\]1,200 银币、\[2□\]凝练圣痕（唯一｜数值对标史诗上限）/, '世界书侧应共享同一奖励拆分规则');
  assert.doesNotMatch(legacyWbOut, /\[3□\]/, '世界书侧不应把领取方式或括号内文本拆成第 3 栏');

  // 3) questBoardState 端到端聚合 + 收益卡 DOM 渲染（仅 1 栏且底部展示领取方式附注）
  const stat = {
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-1月-3日' },
    任务列表: {
      '共鸣试炼：旧仓暗流 (个人)': {
        状态: '进行中',
        详情: '委托方: 命定之诗（第二幕试炼）｜等级: B级',
        目标: '探查暮林城西郊旧林务仓库；截止复兴纪元488年1月5日',
        奖励: rawTrial,
        进展: '已确认正门封条完整',
      },
    },
    事件: { 任务情报板: { 区域键: '暮林城', 区域: '暮林城', 列表: [] } },
  };
  const qb = questBoardState(stat);
  const formalItem = qb.items.find((x) => x.fromFormalOnly);
  assert.ok(formalItem);
  assert.equal(formalItem.rewardItems.length, 1);
  assert.equal(formalItem.rewardClaimMethod, '完成试炼后由虚空万藏自动凝练');

  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const cls = new Set();
    const attrs = new Map();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      textContent: '',
      classList: {
        add: (...xs) => xs.forEach((x) => cls.add(x)),
        remove: (...xs) => xs.forEach((x) => cls.delete(x)),
        contains: (x) => cls.has(x),
      },
      get className() { return Array.from(cls).join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      addEventListener() {},
      appendChild(it) { node.append(it); return it; },
      append(...items) {
        for (const it of items) {
          if (it === null || it === undefined || it === false) continue;
          if (typeof it === 'string' || typeof it === 'number') node.textContent += String(it);
          else node.children.push(it);
        }
      },
    };
    return node;
  };
  const walk = (n, fn) => { fn(n); for (const c of n.children || []) walk(c, fn); };
  globalThis.document = {
    createElement: (t) => makeNode(t),
    createElementNS: (_ns, t) => makeNode(t),
    createTextNode: (s) => String(s),
  };
  try {
    const box = renderQuestRewardsBox(formalItem, { rewardDisplayMode: 'mystery' });
    const envelopes = [];
    const claimNodes = [];
    walk(box, (n) => {
      if (n.classList.contains('qh-mystery-slot')) envelopes.push(n);
      if (n.classList.contains('qh-reward-claim-method')) claimNodes.push(n);
    });
    assert.equal(envelopes.length, 1, '盲盒模式只应渲染 1 枚唯一品质信封');
    assert.ok(envelopes[0].classList.contains('is-tier-unique'));
    assert.equal(claimNodes.length, 1, '收益卡底部应渲染 1 行领取方式附注');
    const claimText = claimNodes[0].children.map((c) => c.textContent).join(' ');
    assert.match(claimText, /完成试炼后由虚空万藏自动凝练/);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('原版任务与事件链按需行动笔记开关：默认 +0 Token、世界书双条目注入、孤儿/放弃自动回收与双端 DOM 交互', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const formalTitle = '共鸣试炼：旧仓暗流 (个人)';
  const formalStableId = stableQuestNoteId('', formalTitle);
  const chainTitle = '血姬之夜';
  const chainStableId = stableQuestNoteId('', chainTitle);

  const baseStat = {
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-1月-3日-20:00' },
    任务列表: {
      [formalTitle]: { 状态: '进行中', 等级: 'B级', 目标: '探查旧林务仓库', 进展: '已到外围' },
    },
    事件: {
      开启: true,
      结束: false,
      标题: chainTitle,
      阶段: '序幕暗涌',
      任务情报板: {
        区域键: '暮林城',
        区域: '暮林城',
        更新日: '复兴纪元488年-1月-3日',
        列表: [
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '护送暮光神殿药材车', 方式: '委托', 引导: '公告板接单', 摘要: '护送药材' },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '清理北门旧排水沟', 方式: '委托', 引导: '公告板接单', 摘要: '清理淤泥' },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '核对粮库夜班名册', 方式: '委托', 引导: '公告板接单', 摘要: '核对名册' },
        ],
        羁绊: { 进行中: { 角色: '艾莉娜', 档位: 50, 类型: '破冰', 标题: '旧伞微雨', 阶段: '破冰' } },
      },
    },
  };

  // 1) 默认关闭：原版任务、原版事件链与未设 notes 的 hook 事件链均严格 +0 Token
  const hooksOptIn = {
    hk_silent: { active: true, title: '星陨遗迹调查', stage: '初探' },
  };
  const qbOff = questBoardState(baseStat, { eventHooks: hooksOptIn });
  const sideItem = qbOff.items.find((x) => x.id === 's1');
  const formalItemOff = qbOff.items.find((x) => x.fromFormalOnly && !x.isEventChain);
  const chainItemOff = qbOff.items.find((x) => x.id === `event-chain:${chainTitle}`);
  const hookItemOff = qbOff.items.find((x) => x.eventHookId === 'hk_silent');
  assert.equal(sideItem.notesMode, 'none');
  assert.equal(sideItem.notesEnabled, false);
  assert.equal(formalItemOff.notesMode, 'opt-in');
  assert.equal(formalItemOff.notesEnabled, false);
  assert.equal(formalItemOff.notesToggleKey, formalStableId);
  assert.equal(chainItemOff.notesMode, 'opt-in');
  assert.equal(chainItemOff.notesEnabled, false);
  assert.equal(chainItemOff.notesToggleKey, chainStableId);
  assert.equal(hookItemOff.notesMode, 'opt-in');
  assert.equal(hookItemOff.notesEnabled, false);
  assert.equal(hookItemOff.notesToggleKey, 'hk_silent');

  const plotOff = renderEjs(baseStat, { source: plotTpl, eventHooks: hooksOptIn });
  const updOff = renderEjs(baseStat, { source: updTpl, eventHooks: hooksOptIn });
  assert.doesNotMatch(plotOff, /行动笔记（仅记录|行动笔记:/, '未开启外部笔记时剧情引导条不得注入笔记块');
  assert.doesNotMatch(updOff, /行动笔记:|行动笔记对象/, '未开启外部笔记时变量更新条必须严格 +0 Token');

  // 2) 开启原版任务、原版事件链与未设 notes 的 hook 事件链：写入 /事件/任务情报板/外部笔记，双条目立即生效
  const r1 = toggleExternalQuestNotes(baseStat, formalStableId, { enabled: true });
  assert.ok(r1.stat);
  const r2 = toggleExternalQuestNotes(r1.stat, chainStableId, { enabled: true });
  const r3 = toggleExternalQuestNotes(r2.stat, 'hk_silent', { enabled: true });
  const onStat = r3.stat;
  assert.deepEqual(onStat.事件.任务情报板.外部笔记, [formalStableId, chainStableId, 'hk_silent']);

  // 模拟已有笔记回喂 + 活跃角色羁绊笔记共存
  onStat.事件.任务情报板.笔记 = {
    [formalStableId]: {
      c1: { 来源: '仓库外围', 标签: '旧蜡封条', 状态: '已核实', 内容: '正门封条完整但偏北窄木侧门有新鲜窄距车辙。' },
    },
    bond_艾莉娜: {
      c1: { 来源: '雨夜回廊', 标签: '旧伞刻痕', 状态: '备忘', 内容: '伞骨内侧刻着旧镇钟楼徽记。' },
    },
  };

  const plotOn = renderEjs(onStat, { source: plotTpl, eventHooks: hooksOptIn });
  const updOn = renderEjs(onStat, { source: updTpl, eventHooks: hooksOptIn });
  assert.match(plotOn, /行动笔记（仅记录 <user> 已知内容）/);
  assert.match(plotOn, /体现具体瑕疵或代价/, '纯外部任务笔记时剧情红线应使用中性「代价」而非任务板折损词');
  assert.match(plotOn, /共鸣试炼：旧仓暗流 \(个人\)：c1｜仓库外围｜已核实｜【旧蜡封条】/);
  assert.match(updOn, /仅面向下方列出的启用笔记的原版任务或事件链/);
  assert.match(updOn, /有新见闻或准备变动时按上方「行动笔记」写入/, '常规停留本轮指令必须带出行动笔记写入抓手');
  assert.match(updOn, /已有笔记结案当轮用 `remove \/事件\/任务情报板\/笔记\/<笔记键>` 移除（不改写 `外部笔记`）/);
  assert.match(updOn, new RegExp(`笔记键:\`${formalStableId}\``));
  assert.match(updOn, new RegExp(`笔记键:\`${chainStableId}\``));
  assert.match(updOn, /笔记键:`hk_silent`/);

  // 换区重扫时保留清单必须动态保护「外部笔记」
  const relocOn = renderEjs({ ...onStat, 世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-4日' } }, { source: updTpl, eventHooks: hooksOptIn });
  assert.match(relocOn, /「外部笔记」/);

  // 3) 关闭开关：移出外部笔记标记（恢复 +0 Token），但保留历史笔记可读且不被孤儿清理误删
  const offFormal = toggleExternalQuestNotes(onStat, formalStableId, { enabled: false }).stat;
  const qbPaused = questBoardState(offFormal, { eventHooks: hooksOptIn });
  const pausedFormal = qbPaused.items.find((x) => x.fromFormalOnly && !x.isEventChain);
  assert.equal(pausedFormal.notesEnabled, false);
  assert.equal(pausedFormal.noteCount, 1, '关闭记录后历史笔记应保留可读');
  assert.equal(hasClosedQuestLeftovers(offFormal, { eventHooks: hooksOptIn }), false, '暂停态保留的历史笔记不得被孤儿清理误删');
  assert.deepEqual(maintainQuestBoard(offFormal, { eventHooks: hooksOptIn }), { skip: true });
  const updPaused = renderEjs(offFormal, { source: updTpl, eventHooks: hooksOptIn });
  assert.doesNotMatch(updPaused, new RegExp(`笔记键:\`${formalStableId}\``), '关闭后世界书不再向该原版任务注入笔记指令');

  // 3b) 无板空壳开启 -> 关闭后应彻底删除空的 /事件/任务情报板 节点，避免破坏无板判定
  const noBoardStat = {
    世界: { 地点: '暮林城-郊外森林', 时间: '复兴纪元488年-1月-3日' },
    任务列表: { [formalTitle]: { 状态: '进行中' } },
    事件: {},
  };
  const noBoardOn = toggleExternalQuestNotes(noBoardStat, formalStableId, { enabled: true }).stat;
  assert.deepEqual(noBoardOn.事件.任务情报板.外部笔记, [formalStableId]);
  const noBoardOff = toggleExternalQuestNotes(noBoardOn, formalStableId, { enabled: false }).stat;
  assert.equal(noBoardOff.事件.任务情报板, undefined, '无板空壳关闭外部笔记后应删除空对象，保持无板态');

  // 3c) 在板事件链条目的外部笔记开启键在 sweepClosedQuests 清理其他任务时不得被误删
  const inBoardChainStat = {
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-1月-3日' },
    任务列表: { 银月密约: { 状态: '进行中' }, 已了结旧活: { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '暮林城',
        区域: '暮林城',
        列表: [
          { id: 'ch_1', 类别: '剧情任务', 等级: 'B', 标题: '银月密约', 来源: '事件链', 方式: '事件推进' },
          { id: 'done_1', 类别: '支线任务', 等级: 'D', 标题: '已了结旧活', 方式: '委托' },
        ],
        外部笔记: ['ch_1'],
      },
    },
  };
  const sweptInBoardChain = sweepClosedQuests(inBoardChainStat, {}).stat;
  assert.deepEqual(sweptInBoardChain.事件.任务情报板.外部笔记, ['ch_1'], '清扫其他已完结任务时不得误删在板事件链的外部笔记键');

  // 3d) 在板普通主线与未设 notes 的同名 qa_event_hooks 合并时，不得继承旧 auto 的 notesEnabled=true 造成无法关闭的幽灵开启态
  const mergeHookStat = {
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-1月-3日' },
    任务列表: { 星陨遗迹调查: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '暮林城',
        区域: '暮林城',
        列表: [{ id: 'm_star', 类别: '本地主线', 等级: 'B', 标题: '星陨遗迹调查', 方式: '调查' }],
      },
    },
  };
  const mergedQb = questBoardState(mergeHookStat, { eventHooks: hooksOptIn });
  const mergedStar = mergedQb.items.find((x) => x.eventHookId === 'hk_silent');
  assert.equal(mergedStar.notesMode, 'opt-in');
  assert.equal(mergedStar.notesEnabled, false, '同名 hook 未开启 notes 时合并不得产生幽灵开启态');

  // 4) 孤儿清理与放弃保护：活跃原版/事件链/羁绊笔记不被误删；结案或放弃后自动清理 笔记 与 外部笔记
  assert.equal(hasClosedQuestLeftovers(onStat, { eventHooks: hooksOptIn }), false, '活跃原版/事件链/羁绊笔记与外部笔记不得被误判为孤儿');

  // 放弃原版任务 -> 同步删除其笔记桶与外部笔记标记，不影响事件链与羁绊
  const afterAbandon = abandonQuest(onStat, `formal:${formalTitle}`, formalTitle, {
    formalTaskName: formalTitle,
    eventHooks: hooksOptIn,
  }).stat;
  assert.equal(afterAbandon.事件.任务情报板.笔记[formalStableId], undefined, '放弃原版任务应清理其行动笔记桶');
  assert.ok(afterAbandon.事件.任务情报板.笔记.bond_艾莉娜, '活跃角色羁绊笔记不得被误删');
  assert.equal(afterAbandon.事件.任务情报板.外部笔记.includes(formalStableId), false, '放弃原版任务应清理其外部笔记开启键');
  assert.equal(afterAbandon.事件.任务情报板.外部笔记.includes(chainStableId), true);

  // 原版事件链结束 & hook 停用 -> 自动检测孤儿并清干净
  const closedChainStat = JSON.parse(JSON.stringify(afterAbandon));
  closedChainStat.事件.结束 = true;
  assert.equal(hasClosedQuestLeftovers(closedChainStat, { eventHooks: {} }), true);
  const swept = sweepClosedQuests(closedChainStat, { eventHooks: {} }).stat;
  assert.equal(swept.事件.任务情报板.外部笔记, undefined, '全部外部任务结束后 外部笔记 键应清空删除');

  // 5) 真实 DOM 验证：PC 端隐藏普通支线空便签 + 原版任务右上角 .is-optin-off 开关；手机端底栏 [+ 笔记] / [笔记 · 已开]
  const prevDoc = globalThis.document;
  const prevApp = ps.app;
  const prevRoot = ps.root;
  const prevSubTab = { ...ui.questSubTab };
  const makeNode = (tag) => {
    const cls = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => cls.add(x)),
        remove: (...xs) => xs.forEach((x) => cls.delete(x)),
        contains: (x) => cls.has(x),
      },
      get className() { return Array.from(cls).join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      appendChild(it) { node.append(it); return it; },
      append(...items) {
        for (const it of items) {
          if (it === null || it === undefined || it === false) continue;
          if (typeof it === 'string' || typeof it === 'number') node.textContent += String(it);
          else { it.parentNode = node; node.children.push(it); }
        }
      },
    };
    return node;
  };
  const walk = (n, fn) => { fn(n); for (const c of n.children || []) walk(c, fn); };
  const findAll = (n, pred) => { const out = []; walk(n, (x) => { if (pred(x)) out.push(x); }); return out; };
  globalThis.document = {
    createElement: (t) => makeNode(t),
    createElementNS: (_ns, t) => makeNode(t),
    createTextNode: (s) => String(s),
  };
  try {
    // PC 普通支线无笔记：不再渲染空壳便签
    const sideDom = renderQuestDossier(sideItem, { compact: false });
    assert.equal(findAll(sideDom, (n) => n.classList.contains('qh-notes-stack-btn')).length, 0, '普通支线无笔记时不应渲染空壳行动笔记便签');

    // PC 原版任务未开启：右上角渲染 .is-optin-off 一键开启便签
    const formalOffDom = renderQuestDossier(formalItemOff, { compact: false });
    const optInStack = findAll(formalOffDom, (n) => n.classList.contains('qh-notes-stack-btn'));
    assert.equal(optInStack.length, 1);
    assert.ok(optInStack[0].classList.contains('is-optin-off'));
    assert.equal(optInStack[0].getAttribute('data-dossier-tab'), 'optin-notes');

    // 手机端原版任务未开启：底栏渲染 [+ 笔记]
    const formalMobileOffDom = renderQuestDossier(formalItemOff, { compact: true });
    const mobileEnableBtns = findAll(formalMobileOffDom, (n) => n.getAttribute('data-optin-notes') === 'enable');
    assert.equal(mobileEnableBtns.length, 1);
    assert.equal(mobileEnableBtns[0].textContent, '+ 笔记');

    // 开启态原版任务（无旧笔记）：PC 右上角为 .is-optin-on 且笔记页顶栏含「关闭记录」；手机底栏为「笔记 · 已开」
    const formalItemOnEmpty = questBoardState(r1.stat).items.find((x) => x.fromFormalOnly && !x.isEventChain);
    const formalOnDom = renderQuestDossier(formalItemOnEmpty, { compact: false });
    assert.equal(findAll(formalOnDom, (n) => n.classList.contains('is-optin-on')).length, 1);
    const headDisableBtns = findAll(formalOnDom, (n) => n.getAttribute('data-optin-notes') === 'disable');
    assert.equal(headDisableBtns.length, 1);
    assert.equal(headDisableBtns[0].textContent, '关闭记录');

    const formalMobileOnDom = renderQuestDossier(formalItemOnEmpty, { compact: true });
    const mobileOpenBtns = findAll(formalMobileOnDom, (n) => n.classList.contains('qh-btn--optin-notes') && n.classList.contains('is-on'));
    assert.equal(mobileOpenBtns.length, 1);
    assert.equal(mobileOpenBtns[0].textContent, '笔记 · 已开');
    assert.equal(canOpenNotesSubView(formalItemOnEmpty, true), true, '手机端已开启但 0 线索任务应允许保持笔记页模式，避免重绘叠双顶栏');
    assert.equal(canOpenNotesSubView(formalItemOff, true), false, '手机端未开启且 0 线索任务不得残留笔记页模式');
    assert.equal(canOpenNotesSubView(sideItem, false), false, 'PC 端普通支线无笔记不得残留笔记页模式');
  } finally {
    globalThis.document = prevDoc;
    ps.app = prevApp;
    ps.root = prevRoot;
    ui.questSubTab = prevSubTab;
  }
});
