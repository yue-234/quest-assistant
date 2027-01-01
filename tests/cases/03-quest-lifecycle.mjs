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
  DATA,
  WORLDBOOK_VERSION,
  questBoardState,
  stripQuestBackendTags,
  effectiveChatCount,
  progressChatCount,
  isRescanWindowConsumed,
  normalizeQuestFocus,
  isOnceFocusExpired,
  rescanFresh,
  rescanInFlight,
  lastNonSystemIsAssistant,
  readState,
  stripTaskTitle,
  matchFormalTask,
  extractHistoryStats,
  wasInHistoryFormalTasks,
  cleanRewardText,
  mergeRewardMapEntries,
  parseClaimedSet,
  parseLostSet,
  normalizeDay,
  resolveRegionText,
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  normalizeQuestDeadline,
  isClosedTaskStatus,
  normalizeQuestRank,
  extractFormalQuestRank,
  formatQuestRankLabel,
  toggleQuestIntent,
  ignoreQuest,
  abandonQuest,
  toggleQuestRewardClaimed,
  cycleQuestRewardState,
  setQuestFocus,
  clearExpiredOnceFocus,
  hasExpiredDirectorLeads,
  sweepExpiredDirectorLeads,
  requestQuestRescan,
  cancelQuestRescan,
  questRescanDone,
  clearQuestRescan,
  needsQuestAcceptedRecord,
  recordAcceptedQuests,
  hasClosedQuestLeftovers,
  sweepClosedQuests,
  hasAiRemovedClosedEntries,
  captureAiRemovedReceipts,
  markReceiptsRead,
  dismissReceipt,
  hasExpiredReceipts,
  sweepExpiredReceipts,
  hasPendingMaintenance,
  maintainQuestBoard,
  formatQuestDeadline,
  countAllUnreadNotes,
  buildNotesSnapshot,
  diffNotesSnapshots,
  HIDDEN_CHAINS_KEY,
  hiddenChainsStorageKey,
  eventChainHideKey,
  eventChainMatchKeys,
  parseHiddenChains,
  readHiddenChains,
  writeHiddenChains,
  isEventChainHidden,
  hideEventChain,
  unhideEventChain,
  clearHiddenChains,
  classifyRewardSlot,
  clearReplySettle,
  commit,
  generating,
  markMvuSettled,
  markReplyReceived,
  replySettleRemainingMs,
  assembleWorldbookSource,
  buildWorldbookJson,
  renderQuestRewardsBox,
} from '../helpers/env.mjs';
import { isGenericQuestSlotId, matchDiaryEntry } from '../../shared/diaryMatch.js';
import { findDiaryIndex, parseDiaryEntries } from '../../src/state/diaryReceipts.js';

test('actions 全流程：锁定、忽略、100 FP 重扫、修改模式打勾', () => {
  let stat = {
    命运点数: '250',
    世界: { 地点: '白石镇-旅馆', 时间: '复兴纪元488年-3月-10日-08:00' },
    任务列表: {
      '白石暗潮（团队）': { 状态: '进行中', 进展: '已潜入酒窖' },
    },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        更新日: '复兴纪元488年-3月-10日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 预期收益: ['史诗武器 ×1', '金币 ×1000'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '商队失联', 方式: '调查', 预期收益: ['稀有材料 ×3'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '草药采集', 方式: '委托', 预期收益: ['药剂 ×2'] },
        ],
      },
    },
  };

  // 去后缀匹配
  assert.equal(stripTaskTitle('白石暗潮（团队）'), '白石暗潮');
  let st = readState(stat);
  assert.equal(st.questBoard.items.find((x) => x.id === 'q1').accepted, true);

  // 锁定与取消锁定
  let res = toggleQuestIntent(stat, 'q2', '商队失联');
  assert.ok(!res.error);
  stat = res.stat;
  assert.deepEqual(stat['事件']['任务情报板']['意向'], ['q2']);

  res = toggleQuestIntent(stat, 'q2', '商队失联');
  stat = res.stat;
  assert.deepEqual(stat['事件']['任务情报板']['意向'], []);

  // 修改模式打勾与取消
  res = toggleQuestRewardClaimed(stat, 'q1', 1, '白石暗潮');
  assert.ok(!res.error);
  stat = res.stat;
  assert.deepEqual(stat['事件']['任务情报板']['已兑现']['q1'], [1]);
  st = questBoardState(stat);
  assert.equal(st.items.find((x) => x.id === 'q1').claimedCount, 1);

  res = toggleQuestRewardClaimed(stat, 'q1', 1, '白石暗潮');
  stat = res.stat;
  assert.equal(stat['事件']['任务情报板']['已兑现']['q1'], undefined);

  // 忽略任务
  res = ignoreQuest(stat, 'q3', '草药采集');
  assert.ok(!res.error);
  stat = res.stat;
  assert.equal(stat['事件']['任务情报板']['列表'].length, 2);
  assert.deepEqual(stat['事件']['任务情报板']['忽略'], ['草药采集']);

  // 100 FP 重扫 + 防重复 + 过期清理（普通核心命运点数写回为数字）
  res = requestQuestRescan(stat, 10, 12);
  assert.ok(!res.error);
  stat = res.stat;
  assert.strictEqual(stat['命运点数'], 150);
  assert.equal(typeof stat['命运点数'], 'number');
  assert.equal(questBoardState(stat, { floor: 10, chatCount: 12 }).rescanPending, true);

  const dup = requestQuestRescan(stat, 10, 12);
  assert.ok(dup.error);

  // 主模型单轮重扫语义：chatCount <= 12 或 13 且末尾为用户消息时保持待重扫；AI 回复落楼（chatCount = 13 AI 尾）或 >= 14 时清理
  assert.equal(rescanFresh(stat['事件']['任务情报板']['待重扫'], { floor: 10, chatCount: 12 }), true);
  assert.equal(questRescanDone(stat, 10, 12), false);
  assert.equal(rescanFresh(stat['事件']['任务情报板']['待重扫'], { floor: 12, chatCount: 14 }), false);
  assert.equal(questRescanDone(stat, 12, 14), true);

  // 用户消息之后点重扫再 Regenerate（atCount = 12 → AI 回复落楼 chatCount = 13，末尾 is_user: false）同样可结束与清理
  const waitUserChat13 = [{ is_user: true, is_system: false, mes: '用户刚发消息等AI' }];
  const aiTailChat13 = [{ is_user: true, is_system: false, mes: '问' }, { is_user: false, is_system: false, mes: 'AI已恢复' }];
  assert.equal(lastNonSystemIsAssistant(waitUserChat13), false);
  assert.equal(lastNonSystemIsAssistant(aiTailChat13), true);
  assert.equal(rescanFresh(stat['事件']['任务情报板']['待重扫'], { chatCount: 13, chat: waitUserChat13 }), true);
  assert.equal(rescanFresh(stat['事件']['任务情报板']['待重扫'], { chatCount: 13, chat: aiTailChat13 }), false);
  assert.equal(questRescanDone(stat, 11, 13, { chat: waitUserChat13 }), false);
  assert.equal(questRescanDone(stat, 11, 13, { chat: aiTailChat13 }), true);

  stat = clearQuestRescan(stat).stat;
  assert.equal(stat['事件']['任务情报板']['待重扫'], undefined);
});

test('0 打勾单环支线：曾接取印记 + 历史楼层反查自动隐藏与清扫', () => {
  const boardList = [
    { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '找回丢失钥匙', 方式: '委托', 预期收益: ['金币 ×50'] },
    { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '清理地窖史莱姆', 方式: '悬赏', 预期收益: ['金币 ×80'] },
    { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '送信给铁匠', 方式: '委托', 预期收益: ['金币 ×40'] },
  ];

  // 场景 A：通过「曾接取」印记自动隐藏并清扫（0 打勾）
  const activeStat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-10日' },
    任务列表: { '找回丢失钥匙（个人）': { 状态: '进行中', 进展: '正在寻找' } },
    事件: { 任务情报板: { 区域键: '白石镇', 区域: '白石镇', 列表: boardList } },
  };
  assert.equal(needsQuestAcceptedRecord(activeStat), true);
  const recorded = recordAcceptedQuests(activeStat).stat;
  assert.deepEqual(recorded['事件']['任务情报板']['曾接取'], ['找回丢失钥匙']);

  // 下一轮任务已完成并从正式任务列表移除（且未打勾任何收益）
  const afterDone = JSON.parse(JSON.stringify(recorded));
  afterDone['任务列表'] = {};
  const viewA = questBoardState(afterDone);
  assert.equal(viewA.items.some((x) => x.title === '找回丢失钥匙'), false);
  assert.equal(hasClosedQuestLeftovers(afterDone), true);
  const sweptA = sweepClosedQuests(afterDone).stat;
  assert.equal(sweptA['事件']['任务情报板']['列表'].some((x) => x['标题'] === '找回丢失钥匙'), false);
  assert.equal(sweptA['事件']['任务情报板']['曾接取'], undefined);

  // 场景 B：玩家从未打开面板（无曾接取印记、0 打勾），仅靠历史楼层反查自动隐藏与清扫
  const historyChat = [
    {
      swipe_id: 0,
      variables: [
        {
          stat_data: {
            任务列表: { '清理地窖史莱姆（个人）': { 状态: '进行中' } },
            事件: { 任务情报板: { 列表: boardList } },
          },
        },
      ],
    },
  ];
  const currentWithoutRecord = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-10日' },
    任务列表: {},
    事件: { 任务情报板: { 区域键: '白石镇', 区域: '白石镇', 列表: boardList } },
  };
  const histStats = extractHistoryStats(historyChat);
  assert.equal(wasInHistoryFormalTasks(histStats, 'q2', '清理地窖史莱姆'), true);
  const viewB = questBoardState(currentWithoutRecord, { chat: historyChat });
  assert.equal(viewB.items.some((x) => x.title === '清理地窖史莱姆'), false);
  assert.equal(viewB.items.some((x) => x.title === '送信给铁匠'), true);
  assert.equal(hasClosedQuestLeftovers(currentWithoutRecord, { chat: historyChat }), true);
  const sweptB = sweepClosedQuests(currentWithoutRecord, { chat: historyChat }).stat;
  assert.equal(sweptB['事件']['任务情报板']['列表'].some((x) => x['标题'] === '清理地窖史莱姆'), false);
});

// ---------------------------------------------------------------------------
// 3. 配置一致性与边界回归测试
// ---------------------------------------------------------------------------

test('null核心 1 天 CD 免费重扫：不扣 FP、同日限 1 次、次日恢复、EJS 提示免费重扫', () => {
  const baseStat = {
    命运点数: 20,
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-3月-10日-10:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-3月-10日',
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '旧委托', 方式: '委托', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  };

  const st0 = readState(baseStat, { floor: 4, chatCount: 5, nullCore: true });
  assert.equal(st0.questBoard.nullCore, true);
  assert.equal(st0.questBoard.rescanCooldownToday, false);

  // 首次免费重扫：不扣 FP，即使 FP < 100 也放行，写入 上次重扫日
  const r1 = requestQuestRescan(baseStat, 4, 5, { nullCore: true });
  assert.ok(!r1.error);
  assert.strictEqual(r1.stat['命运点数'], 20);
  assert.equal(r1.stat['事件']['任务情报板']['上次重扫日'], '复兴纪元488年-3月-10日');

  // EJS 渲染 rescan 模式提示每日 1 次免费重扫，且保留 上次重扫日
  const out = renderEjs(r1.stat, { chat: new Array(6).fill({}), lastUserMessageId: 5, systemCore: 'null核心' });
  assertCleanOutput(out, 'nullcore-rescan');
  assert.match(out, /已启动今日免费地区情报重扫（每日 1 次）/);
  assert.match(out, /上次重扫日/);
  assert.doesNotMatch(out, /已支付 100 FP/);

  // 当 destinyImmersiveMode() 明确返回 false 时，即使聊天变量残留 'null核心' 也不再误判为 null核心
  const outOverridden = renderEjs(r1.stat, {
    chat: new Array(6).fill({}),
    lastUserMessageId: 5,
    systemCore: 'null核心',
    destinyImmersiveMode: () => false,
  });
  assert.match(outOverridden, /已支付 100 FP/);
  assert.doesNotMatch(outOverridden, /今日免费地区情报重扫/);

  // 兼容 SillyTavern variables 对象映射形态（Record<swipeId, vars>）
  const objVarHist = extractHistoryStats([
    {
      swipe_id: 1,
      variables: {
        1: { stat_data: { 任务列表: { '旧委托': { 状态: '进行中' } } } },
      },
    },
  ]);
  assert.equal(objVarHist.length, 1);
  assert.equal(objVarHist[0]['任务列表']['旧委托']['状态'], '进行中');

  // 清理 待重扫 后，同一天再次重扫应被 1 天 CD 拒绝
  const clearedSameDay = clearQuestRescan(r1.stat).stat;
  const stSame = readState(clearedSameDay, { floor: 6, chatCount: 8, nullCore: true });
  assert.equal(stSame.questBoard.rescanCooldownToday, true);
  const r2 = requestQuestRescan(clearedSameDay, 6, 8, { nullCore: true });
  assert.match(r2.error || '', /今日已重扫/);

  // 次日解除 CD，允许再次免费重扫
  const nextDayStat = JSON.parse(JSON.stringify(clearedSameDay));
  nextDayStat['世界']['时间'] = '复兴纪元488年-3月-11日-08:00';
  const stNext = readState(nextDayStat, { floor: 8, chatCount: 10, nullCore: true });
  assert.equal(stNext.questBoard.rescanCooldownToday, false);
  const r3 = requestQuestRescan(nextDayStat, 8, 10, { nullCore: true });
  assert.ok(!r3.error);
  assert.equal(r3.stat['事件']['任务情报板']['上次重扫日'], '复兴纪元488年-3月-11日');
});

test('收紧 matchFormalTask 防误杀 & 历史空板不误杀', () => {
  const formal = [{ key: '调查古堡密室', status: '进行中' }];
  // 短标题「调查」(< 4 字) 与长度比 < 0.75 的子串均不得误匹配
  assert.equal(matchFormalTask(formal, '调查'), null);
  assert.equal(matchFormalTask(formal, '调查古堡'), null); // 4/6 = 0.667 < 0.75
  // 长度均 >= 4 且比例 >= 0.75 可正常匹配
  assert.ok(matchFormalTask(formal, '调查古堡密室事件')); // 6/8 = 0.75
  // 去后缀精确匹配仍正常
  assert.ok(matchFormalTask([{ key: '短任务（个人）', status: '进行中' }], '短任务'));

  // 历史楼层有正式任务但无任务情报板列表时，不得误判已完结
  const histEmptyBoard = [
    {
      任务列表: { '护送商队': { 状态: '进行中' } },
      事件: {},
    },
  ];
  assert.equal(wasInHistoryFormalTasks(histEmptyBoard, 'q1', '护送商队'), false);

  // 未接取任务即使携带 进展:"尚未接取" 等占位/残留字段，前端也不得渲染「局势变动 / 最新进展」或触发红点
  const fakeProgStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日' },
    任务列表: {
      '已接主线': { 状态: '进行中', 进展: '[6月-24日] 已取得港口日志' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'q_story', 类别: '剧情任务', 等级: 'B', 标题: '失踪的紫雾匣', 方式: '悬赏', 进展: '尚未接取', 更新日: '复兴纪元488年-6月-24日' },
          { id: 'q_main', 类别: '本地主线', 等级: 'C', 标题: '已接主线', 方式: '调查' },
        ],
      },
    },
  };
  const fakeProgBoard = questBoardState(fakeProgStat);
  assert.equal(fakeProgBoard.items[0].accepted, false);
  assert.equal(fakeProgBoard.items[0].progress, '');
  assert.equal(fakeProgBoard.items[1].accepted, true);
  assert.equal(fakeProgBoard.items[1].progress, '[6月-24日] 已取得港口日志');
  assert.doesNotMatch(fakeProgBoard.progressSignature, /尚未接取/);
});

test('EJS 日期解析：支持无年份/无连字符中文日期，拒绝版本号与无效月日', () => {
  const makeStat = (progress) => ({
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-20日-10:00' },
    任务列表: {
      '白石暗潮': { 状态: '进行中', 进展: progress },
    },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        更新日: '复兴纪元488年-3月-19日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 预期收益: ['史诗护符 ×1'], 更新日: '复兴纪元488年-3月-19日' },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '商队失联', 方式: '调查', 预期收益: ['金币 ×300'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '草药采集', 方式: '委托', 预期收益: ['药剂 ×2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '信件投递', 方式: '委托', 预期收益: ['金币 ×80'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '修缮栅栏', 方式: '委托', 预期收益: ['金币 ×60'] },
        ],
      },
    },
  });

  // 无年份中文月日：[3月-10日] 距 3月-20日 搁置 10 日 -> 触发演进
  const outNoYear = renderEjs(makeStat('[3月-10日] 取得初步线索'));
  assertCleanOutput(outNoYear, 'date-no-year');
  assert.match(outNoYear, /待演进:已搁置 10 天/);

  // 无连字符中文年月日：[488年3月12日] 距 3月-20日 搁置 8 日 -> 触发演进
  const outNoDash = renderEjs(makeStat('[488年3月12日] 追踪到码头'));
  assertCleanOutput(outNoDash, 'date-no-dash');
  assert.match(outNoDash, /待演进:已搁置 8 天/);

  // 版本号 v1.2.3 与无效月日 488-13-40 不应被误判为旧日期（回退到更新日 3月-19日，仅 1 日不演进）
  const outVer = renderEjs(makeStat('检查了装置 v1.2.3 与编号 488-13-40'));
  assertCleanOutput(outVer, 'date-version-guard');
  assert.doesNotMatch(outVer, /待演进/);
});

test('字符串形态 已兑现/预期收益 切换与校验 & 重扫有效期前后端一致', () => {
  let stat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-10日' },
    任务列表: { '白石暗潮': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        已兑现: { q1: '1、金币 ×500' },
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 预期收益: '史诗武器 ×1、金币 ×500' },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '未命中收益测试', 方式: '委托', 预期收益: '药剂 ×2' },
        ],
      },
    },
  };

  // 字符串形态 已兑现 也能被 toggleQuestRewardClaimed 正确识别并取消勾选
  const res1 = toggleQuestRewardClaimed(stat, 'q1', 1, '白石暗潮');
  assert.ok(!res1.error);
  assert.deepEqual(res1.stat['事件']['任务情报板']['已兑现']['q1'], ['金币 ×500']);

  // 已兑现 写了不存在的栏号/无效文本时，isQuestEntryClosed 不得误判未接取任务已完结
  const invalidClaimStat = JSON.parse(JSON.stringify(stat));
  invalidClaimStat['事件']['任务情报板']['已兑现']['q2'] = ['不存在的奖励'];
  assert.equal(hasClosedQuestLeftovers(invalidClaimStat), false);

  // 重扫有效期前后端一致：atCount = 5 -> nowCount = 6 有效，nowCount = 7 失效
  const rescanStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-3月-10日' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-3月-10日',
        待重扫: { 楼层: '4', 消息数: '5' },
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '旧委托', 方式: '委托', 预期收益: ['金币 ×50'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '旧委托2', 方式: '委托', 预期收益: ['金币 ×50'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '旧委托3', 方式: '委托', 预期收益: ['金币 ×50'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '旧委托4', 方式: '委托', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  };
  assert.equal(questBoardState(rescanStat, { floor: 5, chatCount: 6 }).rescanPending, true);
  assert.match(renderEjs(rescanStat, { chat: new Array(6).fill({}), lastUserMessageId: 5 }), /启动地区情报重扫/);
  assert.equal(questBoardState(rescanStat, { floor: 6, chatCount: 7 }).rescanPending, false);
  assert.doesNotMatch(renderEjs(rescanStat, { chat: new Array(7).fill({}), lastUserMessageId: 6 }), /启动地区情报重扫/);
});

test('对象型列表 rawKey 保留、RFC 6901 转义、多条结案倒序提示与单次合并维护', () => {
  const stat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-10日' },
    任务列表: {
      '特殊键任务': { 状态: '进行中' },
      '已完结任务': { 状态: '已完成' },
    },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        更新日: '复兴纪元488年-3月-10日',
        待重扫: { 楼层: '1', 消息数: '2' },
        已兑现: {},
        列表: {
          'a/b~c': { id: 'inner_should_not_override', 类别: '支线任务', 等级: 'D', 标题: '特殊键任务', 方式: '委托', 预期收益: ['金币 ×50'] },
          'done_key': { 类别: '支线任务', 等级: 'D', 标题: '已完结任务', 方式: '委托', 预期收益: ['金币 ×30'] },
        },
      },
    },
  };

  // 对象型列表外层键名保留为 id，不被内层 id 覆盖
  const st = questBoardState(stat);
  const item = st.items.find((x) => x.title === '特殊键任务');
  assert.equal(item.id, 'a/b~c');

  // EJS 对 / 和 ~ 进行 RFC 6901 转义，且输出结案倒序规则与对象键名
  const out = renderEjs(stat, { chat: new Array(10).fill({}), lastUserMessageId: 9 });
  assertCleanOutput(out, 'obj-list-escape');
  assert.match(out, /\/事件\/任务情报板\/已兑现\/a~1b~0c/);
  assert.match(out, /\/事件\/任务情报板\/列表\/a~1b~0c/);
  assert.match(out, /按索引从大到小倒序 `remove`/);
  assert.match(out, /已完结任务\(键done_key\)/);

  // maintainQuestBoard 单次顺序完成清重扫 + 扫完结 + 登记曾接取
  const maintained = maintainQuestBoard(stat, { floor: 9, chatCount: 10 });
  assert.ok(!maintained.skip);
  assert.equal(maintained.stat['事件']['任务情报板']['待重扫'], undefined);
  assert.equal(maintained.stat['事件']['任务情报板']['列表']['done_key'], undefined);
  assert.deepEqual(maintained.stat['事件']['任务情报板']['曾接取'], ['特殊键任务']);
});

test('跨年无年份日期借用上年，正确触发搁置演进', () => {
  const crossYearStat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元489年-1月-2日-09:00' },
    任务列表: {
      '极夜裂隙': { 状态: '进行中', 进展: '[12月-26日] 发现裂隙扩散' },
    },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        更新日: '复兴纪元488年-12月-26日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'A', 标题: '极夜裂隙', 方式: '异象', 预期收益: ['传说武器 ×1'], 更新日: '复兴纪元488年-12月-26日' },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '商队失联', 方式: '调查', 预期收益: ['金币 ×300'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '草药采集', 方式: '委托', 预期收益: ['药剂 ×2'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '信件投递', 方式: '委托', 预期收益: ['金币 ×80'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '修缮栅栏', 方式: '委托', 预期收益: ['金币 ×60'] },
        ],
      },
    },
  };
  const out = renderEjs(crossYearStat);
  assertCleanOutput(out, 'cross-year-md');
  assert.match(out, /剧情任务搁置演进/);
  assert.match(out, /待演进:已搁置 7 天/);
});

test('前端自动聚合未上墙的原版 /任务列表 进行中任务（去重、过滤已完结、只读标记）', () => {
  const stat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-12日-10:00' },
    任务列表: {
      '白石暗潮（个人）': {
        状态: '进行中',
        详情: '已在板上接取的任务',
        目标: '潜入仓库',
        进展: '拿到钥匙',
        奖励: '金币 ×500',
      },
      '星辉遗迹的呼唤': {
        状态: '进行中',
        详情: '剧情向突发事件，A级高危遗迹调查。',
        目标: '前往星辉谷入口会合',
        进展: '已获得残破星图',
        奖励: '传说级法杖 ×1、星辰结晶 ×3',
      },
      '镇长失踪之谜': {
        状态: '进行中',
        详情: '本地主线调查，B 级难度。',
        目标: '盘问酒馆掌柜',
        进展: '锁定嫌疑人',
        奖励: '金币 ×800',
      },
      '帮铁匠送铁锤': {
        状态: '进行中',
        详情: '顺手帮铁匠铺送货到城门哨所。',
        目标: '交给北门卫兵',
        进展: '',
        奖励: '银币 ×30',
      },
      '已完成的旧委托': {
        状态: '已完成',
        详情: '应该被过滤掉',
        目标: '无',
        进展: '已交差',
        奖励: '金币 ×100',
      },
      '已失败的护送': {
        状态: '已失败',
        详情: '应该被过滤掉',
      },
    },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        更新日: '复兴纪元488年-3月-10日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 预期收益: ['史诗武器 ×1'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '草药采集', 方式: '委托', 预期收益: ['药剂 ×2'] },
        ],
      },
    },
  };

  const qb = questBoardState(stat);
  // 2 条板上任务 + 3 条未上墙进行中原版任务 = 5 条（2 条已完结不聚合，1 条已上墙不重复）
  assert.equal(qb.items.length, 5);
  assert.equal(qb.counts.total, 5);
  assert.equal(qb.counts.accepted, 4);
  assert.equal(qb.counts.editableAccepted, 1);

  const boardAccepted = qb.items.find((x) => x.id === 'q1');
  assert.equal(boardAccepted.accepted, true);
  assert.equal(boardAccepted.fromFormalOnly, false);

  const formalStory = qb.items.find((x) => x.id === 'formal:星辉遗迹的呼唤');
  assert.ok(formalStory);
  assert.equal(formalStory.fromFormalOnly, true);
  assert.equal(formalStory.accepted, true);
  assert.equal(formalStory.category, '支线任务', '原版任务底层统一保持支线任务兜底，不靠关键词猜成剧情任务');
  assert.equal(formalStory.rank, 'A');
  assert.equal(formalStory.way, '剧情触发');
  assert.equal(formalStory.guideLabel, '任务目标');
  assert.equal(formalStory.guide, '前往星辉谷入口会合');
  assert.equal(formalStory.progress, '已获得残破星图');
  assert.deepEqual(formalStory.rewards, ['传说级法杖 ×1', '星辰结晶 ×3']);

  const formalLocal = qb.items.find((x) => x.id === 'formal:镇长失踪之谜');
  assert.ok(formalLocal);
  assert.equal(formalLocal.fromFormalOnly, true);
  assert.equal(formalLocal.category, '支线任务');
  assert.equal(formalLocal.rank, 'B');

  const formalSide = qb.items.find((x) => x.id === 'formal:帮铁匠送铁锤');
  assert.ok(formalSide);
  assert.equal(formalSide.fromFormalOnly, true);
  assert.equal(formalSide.category, '支线任务');
  assert.equal(formalSide.rank, '原版');
  assert.equal(qb.counts.formal, 3, '纯展示分桶应准确统计 3 条原版任务');
  assert.equal(qb.counts.story, 1, '仅板上老 6 栏剧情任务计入 story，不被原版任务污染');
  assert.equal(
    qb.counts.eventChain + qb.counts.formal + qb.counts.story + qb.counts.local + qb.counts.side,
    qb.counts.total,
    '纯展示分桶各分项之和必须恒等于 total',
  );
  // 原版任务盲盒品质按原版等级直显不按支线降档
  assert.equal(
    classifyRewardSlot('星辰结晶 ×3', { slot: 2, category: formalStory.category, rank: formalStory.rank, totalSlots: 2, fromFormalOnly: true }).tier,
    'epic',
  );
  // 原版任务标题含「剧情」结案走途径 B（captureAiRemovedReceipts）：必须真实捕获回执且绝不误触 6 轮间章冷却
  const closedFormalStat = JSON.parse(JSON.stringify(stat));
  closedFormalStat['任务列表']['星辉遗迹的呼唤']['状态'] = '已完成';
  const capFormalRes = captureAiRemovedReceipts(closedFormalStat, { prevStat: stat, chatCount: 30 });
  const formalReceipts = capFormalRes.stat['事件']['任务情报板']?.['待阅回执'] || [];
  const formalStoryRec = formalReceipts.find((r) => r.id === 'formal:星辉遗迹的呼唤');
  assert.ok(formalStoryRec, '原版任务结案应经 captureAiRemovedReceipts 真实捕获待阅回执');
  assert.equal(formalStoryRec['类别'], '支线任务', '原版任务落盘回执应保持底层支线任务兜底');
  assert.equal(capFormalRes.stat['事件']['任务情报板']?.['导演状态']?.['间章至消息数'], undefined, '原版任务结案不得误触 6 轮间章冷却');

  // 板上原生【事件链】条目（常规 ID + 字母等级）结案回执须保留 事件链: true，解析后保持 isEventChainReceipt === true
  const nativeChainPrev = {
    世界: { 地点: '风语港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { 失落灯塔: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        列表: [
          {
            id: 'EC-T',
            类别: '支线任务',
            等级: 'B',
            标题: '【事件链】失落灯塔',
            预期收益: ['灯塔核心 ×1', '未知矿石 ×2'],
          },
        ],
      },
    },
  };
  const nativeChainCur = JSON.parse(JSON.stringify(nativeChainPrev));
  nativeChainCur['任务列表']['失落灯塔']['状态'] = '已完成';
  nativeChainCur['事件']['任务情报板']['列表'] = [];
  const nativeChainCap = captureAiRemovedReceipts(nativeChainCur, { prevStat: nativeChainPrev, chatCount: 32 }).stat;
  const rawNativeRec = (nativeChainCap['事件']['任务情报板']['待阅回执'] || []).find((r) => r.id === 'EC-T');
  assert.ok(rawNativeRec && rawNativeRec['事件链'] === true, '原生板上事件链结案回执须写入 事件链: true 标记');
  const parsedNativeRec = questBoardState(nativeChainCap).receipts.find((r) => r.id === 'EC-T');
  assert.equal(parsedNativeRec?.isEventChainReceipt, true, '原生板上事件链回执解析后须保持 isEventChainReceipt === true');

  assert.equal(qb.items.some((x) => x.title === '已完成的旧委托'), false);
  assert.equal(qb.items.some((x) => x.title === '已失败的护送'), false);

  // actions.recordAcceptedQuests / sweepClosedQuests 只处理板上真实条目，不被合成项污染
  const rec = recordAcceptedQuests(stat).stat;
  assert.deepEqual(rec['事件']['任务情报板']['曾接取'], ['白石暗潮']);
  assert.equal(hasClosedQuestLeftovers(stat), false);

  // 原版任务等级推断左边界：Boss级魔物 / NPC级 不误判为 S级 / C级
  const boundaryStat = {
    世界: { 地点: '白石镇' },
    任务列表: {
      '讨伐洞穴首领': { 状态: '进行中', 详情: '击败洞穴深处的Boss级魔物，保障商路安全。' },
      '护送重要学者': { 状态: '进行中', 详情: '护送NPC级关键人物抵达城门。' },
    },
    事件: { 任务情报板: { 区域键: '白石镇', 区域: '白石镇', 列表: [] } },
  };
  const qbBoundary = questBoardState(boundaryStat);
  assert.equal(qbBoundary.items.find((x) => x.title === '讨伐洞穴首领').rank, '原版');
  assert.equal(qbBoundary.items.find((x) => x.title === '护送重要学者').rank, '原版');
});

test('前端 已失效 解析、三态循环切换与 ignoreQuest / sweepClosedQuests 清理联动', () => {
  // 1) 正则防回溯与文本清理边界：数量乘号（含 × 2 宝石）不被误判或误删；[已作废] / × 宝石 / 宝石 × / [✓] 正确识别清理
  assert.equal(LOST_MARK_RE.test('金币 ×500'), false);
  assert.equal(LOST_MARK_RE.test('药水×3'), false);
  assert.equal(LOST_MARK_RE.test('秘银矿 × 12'), false);
  assert.equal(LOST_MARK_RE.test('× 2 宝石'), false);
  assert.equal(LOST_MARK_RE.test(`宝石${' '.repeat(80)}× 12`), false);
  assert.equal(cleanRewardText('金币 ×500'), '金币 ×500');
  assert.equal(cleanRewardText('药水×3'), '药水×3');
  assert.equal(cleanRewardText('× 2 宝石'), '× 2 宝石');
  assert.equal(LOST_MARK_RE.test('[已失效] 暗影典籍 ×1'), true);
  assert.equal(LOST_MARK_RE.test('[已作废] 龙晶'), true);
  assert.equal(LOST_MARK_RE.test('× 宝石'), true);
  assert.equal(LOST_MARK_RE.test('宝石 ×'), true);
  assert.equal(LOST_MARK_RE.test('[✕] 秘银锭 ×3'), true);
  assert.equal(LOST_MARK_RE.test('[4✕] 星辰碎屑 ×2'), true);
  assert.equal(cleanRewardText('[已失效] 暗影典籍 ×1'), '暗影典籍 ×1');
  assert.equal(cleanRewardText('[已作废] 龙晶'), '龙晶');
  assert.equal(cleanRewardText('× 宝石'), '宝石');
  assert.equal(cleanRewardText('宝石 ×'), '宝石');
  assert.equal(cleanRewardText('[4✕] 星辰碎屑 ×2'), '星辰碎屑 ×2');
  assert.equal(CLAIMED_MARK_RE.test('[1✓] 传说权杖 ×1'), true);
  assert.equal(CLAIMED_MARK_RE.test('[ 1 ✓ ] 传说权杖 ×1'), true);
  assert.equal(CLAIMED_MARK_RE.test('[✓] 圣杯'), true);
  assert.equal(cleanRewardText('[✓] 圣杯'), '圣杯');
  assert.equal(LOST_MARK_RE.test('宝石2×'), false);
  assert.equal(cleanRewardText('宝石2×'), '宝石2×');
  assert.equal(parseClaimedSet('1、3').slots.has(3), true);
  assert.equal(parseLostSet([2, '4']).slots.has(4), true);

  // 2) 旧存档无 已失效 字段：默认 lost=false, lostCount=0
  const oldStat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-12日' },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'B', 标题: '旧档任务', 方式: '委托', 预期收益: ['金币 ×500', '药水×3'] },
        ],
      },
    },
  };
  const oldQb = questBoardState(oldStat);
  assert.equal(oldQb.items.length, 1);
  assert.equal(oldQb.items[0].lostCount, 0);
  assert.deepEqual(oldQb.items[0].rewardItems.map((r) => r.lost), [false, false]);

  // 3) questBoardState 解析 已失效 + 已兑现优先 + 数量乘号免疫 + 未接取仅含已失效不被隐藏/不被判已完结
  const mixedStat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-12日' },
    任务列表: {
      '进行中剧情': { 状态: '进行中', 进展: '调查中' },
      '原版突发任务': { 状态: '进行中', 详情: '本地主线', 奖励: '[已失效] 秘宝 ×1、金币 ×500' },
    },
    事件: {
      任务情报板: {
        区域键: '白石镇',
        区域: '白石镇',
        已兑现: { q1: [1, 2] },
        已失效: { q1: [2, 3], qOpenLost: [1] },
        列表: [
          {
            id: 'q1',
            类别: '剧情任务',
            等级: 'A',
            标题: '进行中剧情',
            方式: '调查',
            预期收益: ['传说武器 ×1', '古龙鳞片 ×2', '秘银锭 ×3', '[已失效] 失窃卷轴 ×1', '金币 ×500', '药水×3'],
          },
          {
            id: 'qOpenLost',
            类别: '本地主线',
            等级: 'B',
            标题: '未接取但含失效收益',
            方式: '探索',
            预期收益: ['史诗护符 ×1', '[✕] 稀有矿石 ×2', '金币 ×300'],
          },
        ],
      },
    },
  };
  const mixedQb = questBoardState(mixedStat);
  const q1 = mixedQb.items.find((x) => x.id === 'q1');
  assert.ok(q1);
  assert.equal(q1.claimedCount, 2);
  assert.equal(q1.lostCount, 2);
  assert.deepEqual(
    q1.rewardItems.map((r) => ({ slot: r.slot, text: r.text, claimed: r.claimed, lost: r.lost })),
    [
      { slot: 1, text: '传说武器 ×1', claimed: true, lost: false },
      { slot: 2, text: '古龙鳞片 ×2', claimed: true, lost: false }, // 已兑现优先于已失效
      { slot: 3, text: '秘银锭 ×3', claimed: false, lost: true },
      { slot: 4, text: '失窃卷轴 ×1', claimed: false, lost: true },
      { slot: 5, text: '金币 ×500', claimed: false, lost: false },
      { slot: 6, text: '药水×3', claimed: false, lost: false },
    ],
  );

  // 未上墙原版进行中任务也能正确解析 [已失效] 且不误伤 金币 ×500
  const formalOnly = mixedQb.items.find((x) => x.id === 'formal:原版突发任务');
  assert.ok(formalOnly);
  assert.equal(formalOnly.lostCount, 1);
  assert.deepEqual(formalOnly.rewardItems.map((r) => ({ text: r.text, lost: r.lost })), [
    { text: '秘宝 ×1', lost: true },
    { text: '金币 ×500', lost: false },
  ]);

  // 未接取任务仅含 已失效 时，不被隐藏、不被 hasClosedQuestLeftovers/isQuestEntryClosed 误判为已完结
  const openLost = mixedQb.items.find((x) => x.id === 'qOpenLost');
  assert.ok(openLost, '未接取任务仅含 已失效 收益时不应被 questBoardState 隐藏');
  assert.equal(openLost.accepted, false);
  assert.equal(openLost.claimedCount, 0);
  assert.equal(openLost.lostCount, 2);
  assert.equal(hasClosedQuestLeftovers(mixedStat), false, '仅含 已失效 不应被判定为已完结残留');
  const sweptNoop = sweepClosedQuests(mixedStat);
  assert.equal(sweptNoop.stat.事件.任务情报板.列表.some((x) => x.id === 'qOpenLost'), true);
  assert.deepEqual(sweptNoop.stat.事件.任务情报板.已失效.qOpenLost, [1]);

  // 4) cycleQuestRewardState 三态循环：待获得 → 已兑现 ✓ → 已失效 ✕ → 待获得（含数组与对象型列表、title 别名键与行内清理、空数组删键）
  assert.ok(cycleQuestRewardState(oldStat, '', 1).error);
  assert.ok(cycleQuestRewardState(oldStat, 'q1', 0).error);

  const c1 = cycleQuestRewardState(oldStat, 'q1', 1, '旧档任务');
  assert.match(c1.done, /已兑现 ✓/);
  assert.deepEqual(c1.stat.事件.任务情报板.已兑现.q1, [1]);
  assert.equal(c1.stat.事件.任务情报板.已失效, undefined);

  const c2 = cycleQuestRewardState(c1.stat, 'q1', 1, '旧档任务');
  assert.match(c2.done, /已失效 ✕/);
  assert.equal(Object.prototype.hasOwnProperty.call(c2.stat.事件.任务情报板.已兑现, 'q1'), false, '已兑现删空后应删除键');
  assert.deepEqual(c2.stat.事件.任务情报板.已失效.q1, [1]);

  const c3 = cycleQuestRewardState(c2.stat, 'q1', 1, '旧档任务');
  assert.match(c3.done, /待获得/);
  assert.equal(Object.prototype.hasOwnProperty.call(c3.stat.事件.任务情报板.已失效, 'q1'), false, '已失效删空后应删除键');
  assert.equal(questBoardState(c3.stat).items[0].rewardItems[0].claimed, false);
  assert.equal(questBoardState(c3.stat).items[0].rewardItems[0].lost, false);

  // 对象型列表 + title 别名键 + 行内 [已失效] 清理
  const objListStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已失效: { '潮汐神殿': [1, 2] },
        列表: {
          'boss/1': {
            类别: '剧情任务',
            等级: 'A',
            标题: '潮汐神殿',
            方式: '探索',
            预期收益: ['[已失效] 圣物 ×1', '金币 ×500'],
          },
        },
      },
    },
  };
  const o1 = cycleQuestRewardState(objListStat, 'boss/1', 1, '潮汐神殿');
  assert.match(o1.done, /待获得/);
  assert.equal(o1.stat.事件.任务情报板.列表['boss/1'].预期收益[0], '圣物 ×1', '行内 [已失效] 应被清理干净');
  assert.equal(Object.prototype.hasOwnProperty.call(o1.stat.事件.任务情报板.已失效, '潮汐神殿'), false, '应清理 title 别名键');
  assert.deepEqual(o1.stat.事件.任务情报板.已失效['boss/1'], [2], '剩余栏位应规范迁移到主 key');

  const o2 = cycleQuestRewardState(o1.stat, 'boss/1', 2, '潮汐神殿');
  assert.match(o2.done, /待获得/);
  assert.equal(Object.prototype.hasOwnProperty.call(o2.stat.事件.任务情报板.已失效, 'boss/1'), false, '空数组应删除键');
  assert.equal(o2.stat.事件.任务情报板.列表['boss/1'].预期收益[1], '金币 ×500');

  const o3 = cycleQuestRewardState(o2.stat, 'boss/1', 2, '潮汐神殿');
  assert.match(o3.done, /已兑现 ✓/);
  assert.deepEqual(o3.stat.事件.任务情报板.已兑现['boss/1'], [2]);
  const o4 = cycleQuestRewardState(o3.stat, 'boss/1', 2, '潮汐神殿');
  assert.match(o4.done, /已失效 ✕/);
  assert.deepEqual(o4.stat.事件.任务情报板.已失效['boss/1'], [2]);
  assert.equal(o4.stat.事件.任务情报板.列表['boss/1'].预期收益[1], '金币 ×500');

  // 5) ignoreQuest 同步清理 board['已失效'] 对应 id 与 title 键，不影响其他任务
  const ignoreStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已兑现: { q1: [1], '要忽略的任务': [1] },
        已失效: { q1: [2], '要忽略的任务': [3], qKeep: [1] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'B', 标题: '要忽略的任务', 方式: '委托', 预期收益: ['甲', '乙', '丙'] },
          { id: 'qKeep', 类别: '本地主线', 等级: 'B', 标题: '保留的任务', 方式: '委托', 预期收益: ['丁', '戊'] },
        ],
      },
    },
  };
  const ignored = ignoreQuest(ignoreStat, 'q1', '要忽略的任务');
  assert.equal(Object.prototype.hasOwnProperty.call(ignored.stat.事件.任务情报板.已失效, 'q1'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(ignored.stat.事件.任务情报板.已失效, '要忽略的任务'), false);
  assert.deepEqual(ignored.stat.事件.任务情报板.已失效.qKeep, [1]);

  // 6) sweepClosedQuests（数组型 + 对象型列表）同步清理 board['已失效'] 对应键，保留未完结任务
  const sweepArrStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: {
      '已完结剧情': { 状态: '已失败', 进展: '结案' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        曾接取: ['曾接取已结案'],
        已兑现: { qDone1: [1], qDone2: [1] },
        已失效: { qDone1: [2, 3], '已完结剧情': [4], '曾接取已结案': [2], qOpen: [1] },
        列表: [
          { id: 'qDone1', 类别: '剧情任务', 等级: 'A', 标题: '已完结剧情', 方式: '调查', 预期收益: ['一', '二', '三', '四'] },
          { id: 'qDone2', 类别: '本地主线', 等级: 'B', 标题: '曾接取已结案', 方式: '探索', 预期收益: ['甲', '乙'] },
          { id: 'qOpen', 类别: '本地主线', 等级: 'B', 标题: '未完结任务', 方式: '探索', 预期收益: ['丙', '丁'] },
        ],
      },
    },
  };
  assert.equal(hasClosedQuestLeftovers(sweepArrStat), true);
  const sweptArr = sweepClosedQuests(sweepArrStat);
  assert.deepEqual(sweptArr.stat.事件.任务情报板.列表.map((x) => x.id), ['qOpen']);
  assert.deepEqual(sweptArr.stat.事件.任务情报板.已失效, { qOpen: [1] });

  const sweepObjStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: {
      '对象型已完结': { 状态: '已完成' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已失效: { 'k/done': [1], '对象型已完结': [2], 'k/open': [1] },
        列表: {
          'k/done': { 类别: '本地主线', 等级: 'B', 标题: '对象型已完结', 方式: '调查', 预期收益: ['甲', '乙'] },
          'k/open': { 类别: '本地主线', 等级: 'B', 标题: '对象型未完结', 方式: '调查', 预期收益: ['丙', '丁'] },
        },
      },
    },
  };
  const sweptObj = sweepClosedQuests(sweepObjStat);
  assert.deepEqual(Object.keys(sweptObj.stat.事件.任务情报板.列表), ['k/open']);
  assert.deepEqual(sweptObj.stat.事件.任务情报板.已失效, { 'k/open': [1] });

  // 回归：LLM 完结移出后残留的孤儿 已兑现/已失效 键应被 hasClosedQuestLeftovers 检出并由 sweepClosedQuests 清扫，防后续复用 q1 串台
  const orphanKeyStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: {
      '进行中任务': { 状态: '进行中' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已兑现: { qOld: [1, 2], qOpen: [1] },
        已失效: { qOld: [3], '已删除旧任务': [2], qOpen: [2] },
        列表: [
          { id: 'qOpen', 类别: '本地主线', 等级: 'B', 标题: '进行中任务', 方式: '探索', 预期收益: ['丙', '丁'] },
        ],
      },
    },
  };
  assert.equal(hasClosedQuestLeftovers(orphanKeyStat), true, '应检测到已脱离列表的孤儿 已兑现/已失效 键');
  const sweptOrphan = sweepClosedQuests(orphanKeyStat);
  assert.deepEqual(sweptOrphan.stat.事件.任务情报板.已兑现, { qOpen: [1] });
  assert.deepEqual(sweptOrphan.stat.事件.任务情报板.已失效, { qOpen: [2] });
  assert.equal(hasClosedQuestLeftovers(sweptOrphan.stat), false, '清扫孤儿键后不应再误报残留');

  // 7) P0 回归：id 与 title 双键并存时合并保留双方栏号，写回归并到 id 并删除 title 键不丢数据
  const dualKeyStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '双键合并任务': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已兑现: { qDual: [1], '双键合并任务': [2] },
        已失效: { qDual: [3], '双键合并任务': [4] },
        列表: [
          {
            id: 'qDual',
            类别: '本地主线',
            等级: 'B',
            标题: '双键合并任务',
            方式: '调查',
            预期收益: ['甲', '乙', '丙', '丁', '戊'],
          },
        ],
      },
    },
  };
  assert.deepEqual(mergeRewardMapEntries(dualKeyStat.事件.任务情报板.已兑现, 'qDual', '双键合并任务'), [1, 2]);
  assert.deepEqual(mergeRewardMapEntries(dualKeyStat.事件.任务情报板.已失效, 'qDual', '双键合并任务'), [3, 4]);
  const dualQb = questBoardState(dualKeyStat).items[0];
  assert.deepEqual(
    dualQb.rewardItems.map((r) => ({ slot: r.slot, claimed: r.claimed, lost: r.lost })),
    [
      { slot: 1, claimed: true, lost: false },
      { slot: 2, claimed: true, lost: false },
      { slot: 3, claimed: false, lost: true },
      { slot: 4, claimed: false, lost: true },
      { slot: 5, claimed: false, lost: false },
    ],
  );
  // 栏 5 打勾：已兑现归并 [1, 2, 5] 到 qDual 并删 title 键，不丢栏 2
  const dualClaim5 = cycleQuestRewardState(dualKeyStat, 'qDual', 5, '双键合并任务');
  assert.deepEqual(dualClaim5.stat.事件.任务情报板.已兑现.qDual, [1, 2, 5]);
  assert.equal(Object.prototype.hasOwnProperty.call(dualClaim5.stat.事件.任务情报板.已兑现, '双键合并任务'), false);
  // 栏 3 从已失效恢复待获得：已失效归并保留栏 4 到 qDual 并删 title 键，不丢栏 4
  const dualRestore3 = cycleQuestRewardState(dualClaim5.stat, 'qDual', 3, '双键合并任务');
  assert.deepEqual(dualRestore3.stat.事件.任务情报板.已失效.qDual, [4]);
  assert.equal(Object.prototype.hasOwnProperty.call(dualRestore3.stat.事件.任务情报板.已失效, '双键合并任务'), false);

  // 8) P0 回归：原 预期收益 数组含空串时，清除行内标记索引不错位
  const sparseRewardsStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '含空项收益任务': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          {
            id: 'qSparse',
            类别: '本地主线',
            等级: 'B',
            标题: '含空项收益任务',
            方式: '委托',
            预期收益: ['', '史诗武器 [✓]', '   ', '[已失效] 秘银 ×2'],
          },
        ],
      },
    },
  };
  const sparseQb = questBoardState(sparseRewardsStat).items[0];
  assert.deepEqual(
    sparseQb.rewardItems.map((r) => ({ slot: r.slot, text: r.text, claimed: r.claimed, lost: r.lost })),
    [
      { slot: 1, text: '史诗武器', claimed: true, lost: false },
      { slot: 2, text: '秘银 ×2', claimed: false, lost: true },
    ],
  );
  // toggleQuestRewardClaimed 取消栏 1 行内 [✓] 时不发生索引错位
  const sparseUntoggle = toggleQuestRewardClaimed(sparseRewardsStat, 'qSparse', 1, '含空项收益任务');
  assert.deepEqual(sparseUntoggle.stat.事件.任务情报板.列表[0].预期收益, ['史诗武器', '[已失效] 秘银 ×2']);
  // cycleQuestRewardState 对栏 1（待获得 -> 已兑现 -> 已失效）及栏 2（已失效 -> 待获得）索引完全准确
  const sparseCycle1 = cycleQuestRewardState(sparseRewardsStat, 'qSparse', 1, '含空项收益任务');
  assert.deepEqual(sparseCycle1.stat.事件.任务情报板.列表[0].预期收益, ['史诗武器', '[已失效] 秘银 ×2']);
  assert.deepEqual(sparseCycle1.stat.事件.任务情报板.已失效.qSparse, [1]);
  const sparseCycle2 = cycleQuestRewardState(sparseCycle1.stat, 'qSparse', 2, '含空项收益任务');
  assert.deepEqual(sparseCycle2.stat.事件.任务情报板.列表[0].预期收益, ['史诗武器', '秘银 ×2']);

  // 9) P0 回归：toggleQuestRewardClaimed 给已失效栏位打勾后同步清掉 已失效，再次取消打勾不会“复活”为已失效
  const reviveGuardStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '防复活校验': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已失效: { qGuard: [1] },
        列表: [
          {
            id: 'qGuard',
            类别: '本地主线',
            等级: 'B',
            标题: '防复活校验',
            方式: '调查',
            预期收益: ['传说护符 ×1', '[已失效] 古董 ×1'],
          },
        ],
      },
    },
  };
  const guardClaim1 = toggleQuestRewardClaimed(reviveGuardStat, 'qGuard', 1, '防复活校验');
  assert.deepEqual(guardClaim1.stat.事件.任务情报板.已兑现.qGuard, [1]);
  assert.equal(Object.prototype.hasOwnProperty.call(guardClaim1.stat.事件.任务情报板.已失效, 'qGuard'), false, '打勾后应同步清除 已失效 对应栏位并删空键');
  const guardUnclaim1 = toggleQuestRewardClaimed(guardClaim1.stat, 'qGuard', 1, '防复活校验');
  const guardItem1 = questBoardState(guardUnclaim1.stat).items[0].rewardItems[0];
  assert.equal(guardItem1.claimed, false);
  assert.equal(guardItem1.lost, false, '取消打勾后不得复活为已失效');

  // 行内 [已失效] 栏位打勾再取消同样不会复活为已失效
  const guardClaim2 = toggleQuestRewardClaimed(guardUnclaim1.stat, 'qGuard', 2, '防复活校验');
  assert.equal(guardClaim2.stat.事件.任务情报板.列表[0].预期收益[1], '古董 ×1');
  const guardUnclaim2 = toggleQuestRewardClaimed(guardClaim2.stat, 'qGuard', 2, '防复活校验');
  const guardItem2 = questBoardState(guardUnclaim2.stat).items[0].rewardItems[1];
  assert.equal(guardItem2.claimed, false);
  assert.equal(guardItem2.lost, false, '行内 [已失效] 栏位打勾再取消后不得复活为已失效');
});

test('轻量关注方向：归一化、重扫联动提交、仅本次宽限期保护与过期自动清理', () => {
  // 1) normalizeQuestFocus：字符串/对象兼容、换行压缩与 40 字截断
  assert.deepEqual(normalizeQuestFocus('  经营\n魔药铺  '), { text: '经营 魔药铺', mode: 'long', messageCount: '' });
  const longText = '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十超出';
  assert.equal(normalizeQuestFocus({ 文本: longText, 模式: 'once', 消息数: '8' }).text.length, 40);
  assert.equal(normalizeQuestFocus({ 文本: '  \n ', 模式: 'once' }).text, '');

  // 2) setQuestFocus 写入与清空、requestQuestRescan 协同保存/刷新消息数
  let stat = {
    命运点数: 300,
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 列表: [] } },
  };
  stat = setQuestFocus(stat, '典狱长追捕与押运', { mode: 'long' }).stat;
  assert.deepEqual(stat['事件']['任务情报板']['关注方向'], { 文本: '典狱长追捕与押运', 模式: 'long' });
  assert.deepEqual(questBoardState(stat).focus, { text: '典狱长追捕与押运', mode: 'long', active: true });

  // 不传 focusText 时，requestQuestRescan 不得误删原有长期关注方向
  stat = requestQuestRescan(stat, 9, 10).stat;
  assert.equal(stat['事件']['任务情报板']['关注方向']['文本'], '典狱长追捕与押运');
  stat = clearQuestRescan(stat).stat;

  // 传入 focusText & focusMode: 'once' 时，在单次重扫内原子切换
  stat = requestQuestRescan(stat, 9, 10, {
    focusText: '魔药铺供货',
    focusMode: 'once',
  }).stat;
  assert.deepEqual(stat['事件']['任务情报板']['关注方向'], { 文本: '魔药铺供货', 模式: 'once', 消息数: '10' });

  // 在 nc+1 用户尾等待回复时，仅本次方向不得提前清空；AI 回复落地成 nc+1 AI 尾后立即清理
  const waitUserChat11 = Array.from({ length: 11 }, (_, idx) => ({
    is_user: idx % 2 === 0,
    is_system: false,
    mes: 'x',
  }));
  const aiTailChat11 = Array.from({ length: 11 }, (_, idx) => ({
    is_user: idx !== 10 && idx % 2 === 0,
    is_system: false,
    mes: 'x',
  }));
  assert.equal(
    isOnceFocusExpired(stat['事件']['任务情报板'], {
      chat: waitUserChat11,
      chatCount: 11,
    }),
    false,
  );
  assert.equal(
    isOnceFocusExpired(stat['事件']['任务情报板'], {
      chat: aiTailChat11,
      chatCount: 11,
    }),
    true,
  );
  // 主模型回复落地成 AI 尾后，maintainQuestBoard 同步清掉 待重扫 与 once 关注方向
  const maint = maintainQuestBoard(stat, {
    floor: 10,
    chatCount: 11,
    chat: aiTailChat11,
  });
  assert.ok(!maint.skip);
  assert.equal(maint.stat['事件']['任务情报板']['待重扫'], undefined);
  assert.equal(maint.stat['事件']['任务情报板']['关注方向'], undefined);

  // 空文本调用 setQuestFocus 删除关注方向节点
  const cleared = setQuestFocus(setQuestFocus(stat, '测试').stat, '').stat;
  assert.equal(Object.prototype.hasOwnProperty.call(cleared['事件']['任务情报板'], '关注方向'), false);
});

test('隐藏导演状态：完结自动截获引信、假象余震冷却隔离与过期引信清理（零界面暴露）', () => {
  const baseStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: {
      '守门人正名': { 状态: '已完成' },
      '普通城防': { 状态: '已完成' },
      '港口急信': { 状态: '已完成' },
      '密库后续': { 状态: '已完成' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          {
            id: 'q_shock',
            类别: '本地主线',
            等级: 'C',
            标题: '守门人正名',
            方式: '调查',
            地点: '雾晶港-西门',
            真相: '【假象余震】【护送破局】镇长与治安官共同裁剪了档案｜余震引信：守门人账本造册早于案发前三日，真正被害另有其人',
            预期收益: ['金币 ×150'],
          },
          {
            id: 'q_seq1',
            类别: '本地主线',
            等级: 'C',
            标题: '普通城防',
            方式: '委托',
            真相: '【护送破局】押运途中遭遇夜袭｜后续引信：没收的暗纹箱被秘密转送往王都某密库',
            预期收益: ['金币 ×120'],
          },
          {
            id: 'q_seq2',
            类别: '支线任务',
            等级: 'D',
            标题: '港口急信',
            方式: '委托',
            真相: '后续引信：不应突破上限 2 的第三条引信',
            预期收益: ['金币 ×50'],
          },
          {
            id: 'q_shock2',
            类别: '本地主线',
            等级: 'C',
            标题: '密库后续',
            方式: '调查',
            真相: '【假象余震】另一条余震｜余震引信：只能保留 1 条假象余震',
            预期收益: ['金币 ×100'],
          },
        ],
      },
    },
  };

  // questBoardState 不暴露 导演状态 与 真相/骨架/引信
  const beforeState = questBoardState(baseStat);
  assert.equal(beforeState.director, undefined);
  assert.equal(beforeState.items[0]?.truth, undefined);

  // sweepClosedQuests 截获引信：上限最多 2 条、假象余震至多 1 条，并采用两段式顺序无关计算（同轮新种 假象余震 置冷却 4，不被同轮 q_seq1 误扣）
  const swept = sweepClosedQuests(baseStat, { chatCount: 10 }).stat;
  const director = swept['事件']['任务情报板']['导演状态'];
  assert.ok(director);
  assert.equal(director['余震冷却'], 4);
  assert.equal(director['待引爆'].length, 2);
  assert.equal(director['待引爆'][0]['标题'], '守门人正名');
  assert.equal(director['待引爆'][0]['类型'], '假象余震');
  assert.equal(director['待引爆'][0]['区域'], '雾晶港');
  assert.equal(director['待引爆'][0]['触发后消息数'], '13');
  assert.equal(director['待引爆'][0]['过期消息数'], '23');
  assert.equal(director['待引爆'][0]['触发日'], '复兴纪元488年-6月-11日');
  assert.equal(director['待引爆'][1]['标题'], '普通城防');
  assert.equal(director['待引爆'][1]['类型'], '因果后续');

  // 消息数未超过期窗口（23 <= 23）时不清理；超窗（24 > 23）时清理待引爆并保留余震冷却
  assert.equal(hasExpiredDirectorLeads(swept, { chatCount: 13 }), false);
  assert.equal(hasExpiredDirectorLeads(swept, { chatCount: 23 }), false);
  assert.equal(hasExpiredDirectorLeads(swept, { chatCount: 24 }), true);
  const expSwept = sweepExpiredDirectorLeads(swept, { chatCount: 24 }).stat;
  assert.equal(expSwept['事件']['任务情报板']['导演状态']['待引爆'], undefined);
  assert.equal(expSwept['事件']['任务情报板']['导演状态']['余震冷却'], 4);

  // 2 条普通主线结案递减冷却（4 -> 2），再结案 2 条降至 0 且队列为空时自动销毁整个 导演状态 节点
  const objCleanStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '主线乙': { 状态: '已完成' }, '主线丙': { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: expSwept['事件']['任务情报板']['导演状态'],
        列表: {
          a: { 类别: '本地主线', 等级: 'C', 标题: '主线乙', 真相: '【灾变探索】普通主线一' },
          b: { 类别: '剧情任务', 等级: 'B', 标题: '主线丙', 真相: '【多方竞速】普通剧情二' },
          c: { 类别: '本地主线', 等级: 'C', 标题: '主线丁', 真相: '【护送破局】普通主线三' },
          d: { 类别: '本地主线', 等级: 'C', 标题: '主线戊', 真相: '【收容干预】普通主线四' },
        },
      },
    },
  };
  const stepOneCd = sweepClosedQuests(objCleanStat, { chatCount: 25 }).stat;
  assert.equal(stepOneCd['事件']['任务情报板']['导演状态']['余震冷却'], 2);
  assert.equal(stepOneCd['事件']['任务情报板']['导演状态']['间章至消息数'], 31);
  stepOneCd['任务列表'] = { '主线丁': { 状态: '已完成' }, '主线戊': { 状态: '已完成' } };
  const zeroCd = sweepClosedQuests(stepOneCd, { chatCount: 26 }).stat;
  assert.deepEqual(zeroCd['事件']['任务情报板']['导演状态'], { 间章至消息数: 31 });
  assert.equal(hasExpiredDirectorLeads(zeroCd, { chatCount: 30 }), false);
  assert.equal(hasExpiredDirectorLeads(zeroCd, { chatCount: 31 }), true);
  const afterInterlude = sweepExpiredDirectorLeads(zeroCd, { chatCount: 31 }).stat;
  assert.equal(afterInterlude['事件']['任务情报板']['导演状态'], undefined);
});

test('EJS 关注方向、薄引子生成、老档假象余震/残留引信静默兼容与老档多骨架', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updateSrc = dual.entries['1'].content;

  // 1) gatingIdle（日常 0 接取）下即使挂着 关注方向 也必须 0 字节注入（不污染日常上下文）
  const idleBaseStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '迷雾港湾', 方式: '调查', 预期收益: ['史诗杖 ×1'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '港务核账', 方式: '委托', 预期收益: ['金币 ×150'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 方式: '委托', 预期收益: ['金币 ×40'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '清点海货', 方式: '委托', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  };
  const idleFocusStat = JSON.parse(JSON.stringify(idleBaseStat));
  idleFocusStat['事件']['任务情报板']['关注方向'] = { 文本: '经营魔药铺', 模式: 'long' };
  const chat2 = [{ is_user: true, mes: '四处逛逛' }, { is_user: false, mes: '海风阵阵' }];
  assert.equal(
    renderEjs(idleFocusStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc }),
    renderEjs(idleBaseStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc }),
  );
  assert.equal(
    renderEjs(idleFocusStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc }),
    renderEjs(idleBaseStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc }),
  );

  // 2) 生成期：存在 关注方向 时输出整板主导规则 + 薄引子字段约束（下线旧 21 骨架避重轮盘）+ 控制键保留 关注方向 + 原样保留老档已接旧案
  const genStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: { '已接旧案': { 状态: '进行中', 进展: '[6月-10日] 刚刚接取' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        关注方向: { 文本: '经营魔药铺', 模式: 'long' },
        待重扫: { 楼层: '1', 消息数: '2' },
        列表: [
          {
            id: 'q_keep',
            类别: '剧情任务',
            等级: 'A',
            标题: '已接旧案',
            方式: '调查',
            真相: '【悬疑反转】王庭线另有隐情',
            预期收益: ['传说武器 ×1'],
          },
        ],
      },
    },
  };
  const genOut = renderEjs(genStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assertCleanOutput(genOut, 'gen-focus-skeleton');
  assert.equal((genOut.match(/\*\*[^*]+\*\*/g) || []).length, 1);
  assert.match(genOut, /生成规格（薄引子架构/);
  assert.match(genOut, /字段（极简薄引子，禁止预写 `真相`、`预期收益`、`阶段`、`现状`、`进展`）:/);
  assert.match(genOut, /关注方向（经营魔药铺）:/);
  assert.match(genOut, /作为本轮整板的主导题材与立场视角，优先于常规原创，并优先按该方向切入解读本区现有词条；新生成的本地主线与支线任务都可以围绕该方向展开，不必再凑无关常规本地委托（已接取与 `★已锁定` 项照常保留）/);
  assert.doesNotMatch(genOut, /当前保留任务已占骨架|骨架与词条:|题材破框:/);
  assert.match(genOut, /已接旧案/);
  assert.match(genOut, /老档带 `真相`\/`预期收益` 的同样原样保留/);
  assert.match(genOut, /已有控制键「关注方向」未涉及本轮定向更新时保持原样（禁止覆写或误删），其余未触发控制键不预先创建空字段/);
  assert.doesNotMatch(genOut, /已有控制键[^；]*「(?:意向|已兑现|上次重扫日)」/);

  // 3) 老档带 【假象余震】+ 余震引信：新架构已下线假象余震留种，但 plot/update 仍严格剥离后台标签与引信正文不泄露，并按新推进铁律运行
  const aftershockStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '守门人风波': { 状态: '进行中', 进展: '[6月-11日] 正在查验文书' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          {
            id: 'q_as',
            类别: '本地主线',
            等级: 'C',
            标题: '【假象余震】守门人风波',
            方式: '调查',
            摘要: '治安官委托调查西门失职守门人。',
            真相: '【假象余震】所有证词与档案表面自洽｜余震引信：守门人账本早于案发前三日',
            预期收益: ['稀有披风 ×1', '金币 ×200'],
          },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '清理货栈', 方式: '委托', 预期收益: ['金币 ×50'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '运送炭石', 方式: '委托', 预期收益: ['金币 ×60'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '修补渔网', 方式: '委托', 预期收益: ['金币 ×40'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '清点海盐', 方式: '委托', 预期收益: ['金币 ×45'] },
        ],
      },
    },
  };
  const blindPlotOut = renderEjs(aftershockStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  assert.doesNotMatch(blindPlotOut, /undefined|NaN|variables_update_rules|兑现Patch|失效Patch/);
  assert.equal((blindPlotOut.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.doesNotMatch(blindPlotOut, /假象余震|余震引信|守门人账本早于案发前三日|只露疑点/);
  assert.match(blindPlotOut, /守门人风波/);
  assert.match(blindPlotOut, /后台实情: 所有证词与档案表面自洽/);
  assert.match(blindPlotOut, /防早泄与步幅:/);
  assert.match(blindPlotOut, /有感阻力不卡关:/);
  assert.match(blindPlotOut, /自由生长:/);

  const blindUpdateOut = renderEjs(aftershockStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assertCleanOutput(blindUpdateOut, 'aftershock-update');
  assert.equal((blindUpdateOut.match(/\*\*[^*]+\*\*/g) || []).length, 1);
  assert.doesNotMatch(blindUpdateOut, /【假象余震】守门人风波|假象余震|余震引信|守门人账本早于案发前三日|本轮结案留种：/);
  assert.match(blindUpdateOut, /已接取:守门人风波/);

  // 4) 老档推进期多骨架精准匹配：场上只有 【多方竞速】 与 【护送破局】（兼容映射为【护送突围】）时，只输出对应骨架节拍且无悬疑反转/灾变探索
  const multiSkelStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: {
      '商路争锋': { 状态: '进行中', 进展: '[6月-11日] 两家商会开始竞价' },
      '北境押运': { 状态: '进行中', 进展: '[6月-11日] 车队启程' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '商路争锋', 真相: '【多方竞速】南北航线权争夺', 预期收益: ['史诗罗盘 ×1'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '北境押运', 真相: '【护送破局】暴雪前赶过山口', 预期收益: ['稀有重铠 ×1'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修灯塔', 预期收益: ['金币 ×50'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '取海图', 预期收益: ['金币 ×50'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '购干粮', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  };
  const multiPlotOut = renderEjs(multiSkelStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  assert.match(multiPlotOut, /戏剧骨架: 【多方竞速】/);
  assert.match(multiPlotOut, /戏剧骨架: 【护送突围】/);
  assert.doesNotMatch(multiPlotOut, /【悬疑反转】|【灾变探索】/);

  // 5) 老档残留 待引爆：假象余震下线后，即使到达触发消息数，plot/update/swipe 均静默跳过不引爆、不泄露引信正文
  const dueStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-14日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: {
          余震冷却: 0,
          待引爆: [
            {
              标题: '守门人风波',
              类型: '假象余震',
              引信: '守门人私印账簿造册早于案发前三日',
              触发后消息数: '4',
              过期消息数: '14',
            },
          ],
        },
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '其他剧情线', 预期收益: ['史诗饰品 ×1'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '其他主线', 预期收益: ['稀有盾 ×1'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支线A', 预期收益: ['金币 ×40'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '支线B', 预期收益: ['金币 ×40'] },
        ],
      },
    },
  };
  const chat5 = Array.from({ length: 5 }, (_, idx) => ({ is_user: idx % 2 === 0, is_system: false, mes: '日常走动' }));
  const duePlotOut = renderEjs(dueStat, { chat: chat5, lastUserMessageId: 4, source: plotSrc });
  const dueUpdateOut = renderEjs(dueStat, { chat: chat5, lastUserMessageId: 4, source: updateSrc });
  const dueSwipeOut = renderEjs(dueStat, { chat: chat5, lastUserMessageId: 4, generateType: 'swipe', source: updateSrc });
  assert.equal((duePlotOut.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.doesNotMatch(duePlotOut, /异常细节:|守门人私印账簿造册早于案发前三日|假象余震/);
  assert.doesNotMatch(dueUpdateOut, /因果引爆|守门人私印账簿造册早于案发前三日|假象余震/);
  assert.doesNotMatch(dueSwipeOut, /因果引爆|守门人私印账簿造册早于案发前三日/);

  // 语体红线终检
  assert.doesNotMatch(
    `${genOut}\n${blindPlotOut}\n${blindUpdateOut}\n${duePlotOut}\n${dueUpdateOut}`,
    /严禁|务必|切勿|属于必执行的|另行额外|大部中坚|截胡|虐心|耍赖|以便与日常任务区分|多方竞价|危机倒计时/,
  );
});

test('审计回归：前端导演/关注方向契约（displayTitle、顺序无关冷却、二段识别、失败过滤与空once保留）', () => {
  // 1) stripQuestBackendTags 与 questBoardState displayTitle（不泄露骨架/余震标签且保留原始 title 供匹配）
  assert.equal(stripQuestBackendTags('【假象余震】【护送破局】押运旧档'), '押运旧档');
  assert.equal(stripQuestBackendTags('【假象余震二段】暗账源头'), '暗账源头');
  const displayStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: { '【假象余震】守门人风波': { 状态: '进行中' }, '【假象余震二段】未入板追查': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '【假象余震】守门人风波', 预期收益: ['金币 ×100'] },
        ],
      },
    },
  };
  const uiState = readState(displayStat);
  assert.equal(uiState.questBoard.items.length, 2);
  const boardEntry = uiState.questBoard.items.find((x) => x.id === 'q1');
  const formalOnlyEntry = uiState.questBoard.items.find((x) => x.id.startsWith('formal:'));
  assert.equal(boardEntry.title, '【假象余震】守门人风波');
  assert.equal(boardEntry.displayTitle, '守门人风波');
  assert.equal(formalOnlyEntry.displayTitle, '未入板追查');

  // 2) updateDirectorAfterSweep 顺序无关：先普通后余震 vs 先余震后普通，冷却均应准确停在 3
  const orderA = sweepClosedQuests({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: { '余震甲': { 状态: '已完成' }, '普通乙': { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'qa', 类别: '本地主线', 等级: 'C', 标题: '余震甲', 真相: '【假象余震】一阶段｜余震引信：账册年份错配', 预期收益: ['金币 ×100'] },
          { id: 'qb', 类别: '本地主线', 等级: 'C', 标题: '普通乙', 真相: '【灾变探索】一般清理', 预期收益: ['金币 ×100'] },
        ],
      },
    },
  }, { chatCount: 10 }).stat['事件']['任务情报板']['导演状态'];
  const orderB = sweepClosedQuests({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: { '余震甲': { 状态: '已完成' }, '普通乙': { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'qb', 类别: '本地主线', 等级: 'C', 标题: '普通乙', 真相: '【灾变探索】一般清理', 预期收益: ['金币 ×100'] },
          { id: 'qa', 类别: '本地主线', 等级: 'C', 标题: '余震甲', 真相: '【假象余震】一阶段｜余震引信：账册年份错配', 预期收益: ['金币 ×100'] },
        ],
      },
    },
  }, { chatCount: 10 }).stat['事件']['任务情报板']['导演状态'];
  assert.equal(orderA['余震冷却'], 4);
  assert.equal(orderB['余震冷却'], 4);

  // 3) 【假象余震二段】归入正常主线结案，递减冷却而不触发 Stage-1 保护；彻底失败/取消的一阶段假象余震不写余震引信
  const stage2AndFail = sweepClosedQuests({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: {
      '二段追查': { 状态: '已完成' },
      '中途失败的一阶段': { 状态: '已失败' },
      '放弃的一阶段': { 状态: '已取消' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: { 余震冷却: 2 },
        列表: [
          { id: 'q2nd', 类别: '本地主线', 等级: 'B', 标题: '二段追查', 真相: '【假象余震二段】彻查幕后账房', 预期收益: ['史诗印章 ×1'] },
          { id: 'qfail', 类别: '本地主线', 等级: 'C', 标题: '中途失败的一阶段', 真相: '【假象余震】｜余震引信：失败不应写引信', 预期收益: ['金币 ×100'] },
          { id: 'qcancel', 类别: '本地主线', 等级: 'C', 标题: '放弃的一阶段', 真相: '【假象余震】｜余震引信：取消不应写引信', 预期收益: ['金币 ×100'] },
        ],
      },
    },
  }, { chatCount: 15 }).stat['事件']['任务情报板']['导演状态'];
  assert.equal(stage2AndFail['余震冷却'], 1);
  assert.equal(stage2AndFail['待引爆'], undefined);

  // 4) 空 消息数 的 once 关注方向在不伴随 待重扫 时不自杀；已过期 once 在 maintainQuestBoard 清空后不复活
  const emptyOnceStat = setQuestFocus({
    命运点数: 300,
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 列表: [] } },
  }, '炼金采集', { mode: 'once' }).stat;
  assert.equal(isOnceFocusExpired(emptyOnceStat['事件']['任务情报板'], { chatCount: 10 }), false);
  assert.deepEqual(maintainQuestBoard(emptyOnceStat, { floor: 9, chatCount: 10 }), { skip: true });
  const notExpOnce = clearExpiredOnceFocus(emptyOnceStat, { chatCount: 10 });
  assert.equal(notExpOnce.done, '关注方向尚未过期');
  assert.equal(notExpOnce.stat['事件']['任务情报板']['关注方向']['文本'], '炼金采集');

  const expiredOnceWithRescan = requestQuestRescan(emptyOnceStat, 2, 3, {
    focusText: '限时工坊',
    focusMode: 'once',
  }).stat;
  assert.ok(expiredOnceWithRescan);
  const wipedOnce = maintainQuestBoard(expiredOnceWithRescan, {
    floor: 6,
    chatCount: 8,
    chat: Array.from({ length: 8 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })),
  }).stat;
  assert.equal(wipedOnce['事件']['任务情报板']['待重扫'], undefined);
  assert.equal(wipedOnce['事件']['任务情报板']['关注方向'], undefined);
});

test('审计回归：EJS 全审计修复（update零泄漏、all盲演与推进并存、二段、多引信合并与跨区引爆）', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updateSrc = dual.entries['1'].content;
  const chat2 = [{ is_user: true, mes: '日常走动' }, { is_user: false, mes: '街道安静' }];

  // 1) update gatingIdle（0 接取/0 锁定）+ 存在未到期 导演状态 时，必须 0 字节泄漏
  const idleNoDir = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '迷雾港湾', 预期收益: ['史诗杖 ×1'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '港务核账', 预期收益: ['金币 ×150'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 预期收益: ['金币 ×40'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '清点海货', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  };
  const idleWithDir = JSON.parse(JSON.stringify(idleNoDir));
  idleWithDir['事件']['任务情报板']['导演状态'] = {
    余震冷却: 3,
    待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '封条印章错位', 触发后消息数: '9', 过期消息数: '19' }],
  };
  assert.equal(
    renderEjs(idleWithDir, { chat: chat2, lastUserMessageId: 1, source: updateSrc }),
    renderEjs(idleNoDir, { chat: chat2, lastUserMessageId: 1, source: updateSrc }),
  );

  // 2) all 模式一阶段盲演遮蔽标签/引信 + 多骨架 护送破局/灾变探索 不强制阴谋暗线 + 生成期仍保留 推进与兑现
  const allBlindStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '守门人风波': { 状态: '进行中', 进展: '[6月-12日] 正在勘查' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: { 余震冷却: 2 },
        列表: [
          {
            id: 'q_as',
            类别: '本地主线',
            等级: 'C',
            标题: '【假象余震】守门人风波',
            方式: '调查',
            地点: '雾晶港-西门',
            摘要: '治安官委托排查西门门禁失职。',
            真相: '【假象余震】所有证词与档案表面自洽｜余震引信：守门人账本早于案发前三日',
            预期收益: ['稀有披风 ×1', '金币 ×200'],
          },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '搬木箱', 预期收益: ['金币 ×40'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '买海盐', 预期收益: ['金币 ×40'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '送急信', 预期收益: ['金币 ×40'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '刷船壳', 预期收益: ['金币 ×40'] },
        ],
      },
    },
  };
  const allBlindOut = renderEjs(allBlindStat, { chat: chat2, lastUserMessageId: 1 });
  assert.doesNotMatch(allBlindOut, /direct|提前查证、站队|含 1 次偏差或取舍/);
  assert.doesNotMatch(allBlindOut, /假象余震|余震引信|守门人账本早于案发前三日|本轮结案留种：/);
  assert.match(allBlindOut, /已接取:守门人风波/);
  assert.match(allBlindOut, /幕后真相：所有证词与档案表面自洽/);
  assert.match(allBlindOut, /防早泄与步幅:/);
  assert.match(allBlindOut, /有感阻力不卡关:/);
  assert.match(allBlindOut, /自由生长:/);

  // 单轮 all 模式在 重扫/迁入 同时保留活跃主线时，仍必须输出 推进与兑现、三条推进铁律 与 折损与失效
  const allRescanActive = renderEjs({
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '王庭密档': { 状态: '进行中', 进展: '[6月-10日] 刚刚接入' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          {
            id: 'q1',
            类别: '剧情任务',
            等级: 'A',
            标题: '王庭密档',
            真相: '【护送破局】全程护送密使过境',
            预期收益: ['传说武器 ×1'],
          },
        ],
      },
    },
  }, { chat: chat2, lastUserMessageId: 1 });
  assert.match(allRescanActive, /生成规格（薄引子架构/);
  assert.match(allRescanActive, /推进与兑现:/);
  assert.match(allRescanActive, /防早泄与步幅:/);
  assert.match(allRescanActive, /有感阻力不卡关:/);
  assert.match(allRescanActive, /自由生长:/);
  assert.match(allRescanActive, /折损与失效:/);
  assert.doesNotMatch(allRescanActive, /提前查证、站队|含 1 次偏差或取舍/);

  // 3) 老档多条带引信任务 + 残留待引爆：假象余震与因果引爆已下线，update 侧静默跳过不泄漏任何引信正文，且保留常规老档推进与兑现
  const multiLeadUpdateOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-14日' },
    任务列表: {
      '余震案A': { 状态: '进行中' },
      '后续案B': { 状态: '进行中' },
      '普通主线C': { 状态: '进行中' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: {
          余震冷却: 2,
          待引爆: [
            { 标题: '【假象余震】旧港旧案', 区域: '旧港城', 类型: '假象余震', 引信: '来信印泥发黑', 触发后消息数: '4', 过期消息数: '14' },
          ],
        },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '【假象余震】余震案A', 真相: '【假象余震】一阶段｜余震引信：账本错页', 预期收益: ['金币 ×100'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '后续案B', 真相: '【护送破局】正统护送｜后续引信：密函流向王都', 预期收益: ['金币 ×100'] },
          { id: 'q3', 类别: '本地主线', 等级: 'C', 标题: '普通主线C', 真相: '【灾变探索】治理潮闸', 预期收益: ['金币 ×100'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '支线四', 预期收益: ['金币 ×50'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '支线五', 预期收益: ['金币 ×50'] },
          { id: 'q6', 类别: '支线任务', 等级: 'D', 标题: '支线六', 预期收益: ['金币 ×50'] },
          { id: 'q7', 类别: '支线任务', 等级: 'D', 标题: '支线七', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  }, { chat: Array.from({ length: 5 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: 4, source: updateSrc });
  assert.doesNotMatch(multiLeadUpdateOut, /假象余震|余震引信|后续引信|来信印泥发黑|账本错页|密函流向王都|因果引爆|本轮结案留种：/);
  assert.match(multiLeadUpdateOut, /已接取:余震案A/);
  assert.match(multiLeadUpdateOut, /已接取:后续案B/);
  assert.match(multiLeadUpdateOut, /已接取:普通主线C/);
  assert.match(multiLeadUpdateOut, /收益兑现:/);

  // 同轮 relocate 同样不得引爆旧引信
  const relocateLeadOut = renderEjs({
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-14日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: {
          余震冷却: 0,
          待引爆: [{ 标题: '旧港旧案', 区域: '旧港城', 类型: '假象余震', 引信: '印泥异常', 触发后消息数: '4', 过期消息数: '14' }],
        },
        列表: [{ id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '主线', 预期收益: ['史诗盾 ×1'] }],
      },
    },
  }, { chat: Array.from({ length: 5 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: 4, source: updateSrc });
  assert.doesNotMatch(relocateLeadOut, /因果引爆|印泥异常/);

  // 4) 老档 【假象余震二段】与过期 once 关注方向在 EJS 中的表现：剥离二段标签与过期关注方向，保留后台实情与推进铁律
  const stage2PlotOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-16日' },
    任务列表: { '案卷重核': { 状态: '进行中', 进展: '[6月-15日] 启动二段追查' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        关注方向: { 文本: '过期单次关注', 模式: 'once', 消息数: '1' },
        待重扫: { 楼层: '5', 消息数: '6' },
        列表: [
          {
            id: 'q2nd',
            类别: '本地主线',
            等级: 'B',
            标题: '【假象余震二段】案卷重核',
            真相: '【假象余震二段】幕后总管借旧案掩盖军械失踪',
            预期收益: ['史诗披风 ×1', '金币 ×200'],
          },
        ],
      },
    },
  }, { chat: Array.from({ length: 6 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: 5, source: plotSrc });
  assert.doesNotMatch(stage2PlotOut, /假象余震二段|关注方向（过期单次关注）/);
  assert.match(stage2PlotOut, /案卷重核/);
  assert.match(stage2PlotOut, /后台实情: 幕后总管借旧案掩盖军械失踪/);
  assert.match(stage2PlotOut, /防早泄与步幅:/);

  // 过期 once 关注方向在 update 生成模板中也不再透出
  const expOnceUpdate = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-16日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        关注方向: { 文本: '过期单次关注', 模式: 'once', 消息数: '1' },
        待重扫: { 楼层: '5', 消息数: '6' },
        列表: [],
      },
    },
  }, { chat: Array.from({ length: 6 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: 5, source: updateSrc });
  assert.doesNotMatch(expOnceUpdate, /关注方向（过期单次关注）/);

  // 5) 同日同区多次 rescan（不同 待重扫.消息数）不会锁死同一批题材破框参考切面
  const makeRescanAt = (mc) => renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-16日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        待重扫: { 楼层: String(mc - 1), 消息数: String(mc) },
        列表: [{ id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '老剧情', 预期收益: ['史诗甲 ×1'] }],
      },
    },
  }, { chat: Array.from({ length: mc }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: mc - 1, source: updateSrc });
  const recLines = new Set(
    [2, 4, 6, 8, 10, 12]
      .map((mc) => (makeRescanAt(mc).match(/题材破框: [^\n]+/) || [])[0] || '')
      .filter(Boolean),
  );
  assert.ok(recLines.size >= 2);
});

test('二轮终审回归：多前缀映射、余震二段降冷、僵尸导演状态、边界与全语体收口', async () => {
  // 1) stripTaskTitle 剥离串联多前缀标签，恢复 接取 / 留种 / 完结清扫 全链路闭合
  assert.equal(stripTaskTitle('【假象余震】【护送破局】调查古井（团队）'), '调查古井');
  const multiTagStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    任务列表: { '调查古井': { 状态: '进行中', 进展: '[6月-10日] 勘查古井井台' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          {
            id: 'q_井',
            类别: '本地主线',
            等级: 'C',
            标题: '【假象余震】【护送破局】调查古井（团队）',
            方式: '调查',
            真相: '【假象余震】【护送破局】水面无波｜余震引信：井底刻痕比城史更古老',
            预期收益: ['金币 ×120'],
          },
        ],
      },
    },
  };
  const multiState = questBoardState(multiTagStat);
  assert.equal(multiState.items.length, 1);
  assert.equal(multiState.items[0].accepted, true);
  assert.equal(multiState.items[0].displayTitle, '调查古井（团队）');

  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updateSrc = dual.entries['1'].content;
  const chat2 = [{ is_user: true, mes: '查看古井' }, { is_user: false, mes: '井水平静' }];
  const multiPlotOut = renderEjs(multiTagStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  assert.match(multiPlotOut, /已接取:调查古井/);
  assert.doesNotMatch(multiPlotOut, /假象余震|余震引信/);

  // 结案后 sweepClosedQuests 必须准确清扫并抽取引信
  const multiDoneStat = JSON.parse(JSON.stringify(multiTagStat));
  multiDoneStat['任务列表']['调查古井'].状态 = '已完成';
  const multiSwept = sweepClosedQuests(multiDoneStat, { chatCount: 10 }).stat;
  assert.equal(multiSwept['事件']['任务情报板']['列表'].length, 0);
  assert.equal(multiSwept['事件']['任务情报板']['导演状态']['余震冷却'], 4);
  assert.equal(multiSwept['事件']['任务情报板']['导演状态']['待引爆'][0]['引信'], '井底刻痕比城史更古老');

  // 2) isAftershockQuestEntry 对同时含 来源:'余震衍生' 与 【假象余震二段】 正常递减冷却；toggleQuestIntent/ignoreQuest Toast 去标签
  const stage2DerivSwept = sweepClosedQuests({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '二段深挖': { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: { 余震冷却: 2 },
        列表: [
          {
            id: 'q_d2',
            类别: '本地主线',
            等级: 'B',
            来源: '余震衍生',
            标题: '【假象余震二段】二段深挖',
            真相: '【假象余震二段】追踪旧印来源',
            预期收益: ['史诗印戒 ×1'],
          },
        ],
      },
    },
  }, { chatCount: 12 }).stat;
  assert.equal(stage2DerivSwept['事件']['任务情报板']['导演状态']['余震冷却'], 1);

  const intentRes = toggleQuestIntent(multiTagStat, 'q_井', '【假象余震】【护送破局】调查古井（团队）');
  assert.doesNotMatch(intentRes.done, /假象余震|护送破局/);
  assert.match(intentRes.done, /调查古井（团队）/);
  const ignoreSpaced = ignoreQuest({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: { ' spaced ': { 类别: '支线任务', 等级: 'D', 标题: '【 悬疑反转 】空白键委托' } },
      },
    },
  }, ' spaced ', '【 悬疑反转 】空白键委托');
  assert.equal(Object.keys(ignoreSpaced.stat['事件']['任务情报板']['列表']).length, 0);
  assert.doesNotMatch(ignoreSpaced.done, /悬疑反转/);

  // 3) 僵尸/畸形 导演状态 自愈清理
  for (const zombieDir of [
    { 待引爆: [] },
    { 余震冷却: 0 },
    { 待引爆: 'bad_str', 余震冷却: 'bad' },
    { 待引爆: [null, { 引信: '' }], 余震冷却: 0 },
    'corrupted',
  ]) {
    const zStat = {
      世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
      事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 导演状态: zombieDir, 列表: [] } },
    };
    assert.equal(hasExpiredDirectorLeads(zStat, { chatCount: 10 }), true);
    const cleaned = sweepExpiredDirectorLeads(zStat, { chatCount: 10 }).stat;
    assert.equal(cleaned['事件']['任务情报板']['导演状态'], undefined);
  }

  // 4) 空 消息数 once 关注方向：带 楼层 回退 + 伴随已过期 待重扫 时前后端一致判定过期；relocate 消费清理 Patch
  const floorOnceStat = setQuestFocus({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日' },
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 列表: [] } },
  }, '楼层兜底测试', { mode: 'once', floor: 2 }).stat;
  assert.equal(floorOnceStat['事件']['任务情报板']['关注方向']['楼层'], '2');
  assert.equal(isOnceFocusExpired(floorOnceStat['事件']['任务情报板'], { floor: 5 }), true);

  const emptyOnceExpiredRescan = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        关注方向: { 文本: '遗留单次关注', 模式: 'once', 消息数: '' },
        待重扫: { 楼层: '1', 消息数: '2' },
        列表: [],
      },
    },
  };
  assert.equal(questBoardState(emptyOnceExpiredRescan, { chatCount: 10, floor: 9 }).focus.active, false);
  const expEmptyOnceUpdate = renderEjs(
    emptyOnceExpiredRescan,
    { chat: Array.from({ length: 10 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: 9, source: updateSrc },
  );
  assert.doesNotMatch(expEmptyOnceUpdate, /关注方向（遗留单次关注）/);

  const relocateEmptyOnce = renderEjs({
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        关注方向: { 文本: '锻造委托', 模式: 'once', 消息数: '' },
        列表: [{ id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '主线', 预期收益: ['史诗剑 ×1'] }],
      },
    },
  }, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.match(relocateEmptyOnce, /关注方向（锻造委托）:.*remove.*"path": "\/事件\/任务情报板\/关注方向"/);

  // 5) commit.js 跨聊天 chatId / swipe_id 写锁保护
  const { commit } = await import('../../src/commit.js');
  const savedGlobals = {
    Mvu: globalThis.Mvu,
    TavernHelper: globalThis.TavernHelper,
    SillyTavern: globalThis.SillyTavern,
  };
  try {
    let curChatId = 'chat-A';
    let curSwipeId = 0;
    let replacedCount = 0;
    globalThis.TavernHelper = { getLastMessageId: () => 5, refreshOneMessage: async () => {} };
    globalThis.SillyTavern = {
      getContext: () => ({
        chatId: curChatId,
        chat: Array.from({ length: 6 }, (_, i) => ({ is_user: i % 2 === 0, swipe_id: curSwipeId, mes: 'm' })),
        saveChat: async () => {},
      }),
    };
    globalThis.Mvu = {
      getMvuData: () => ({ stat_data: { 主角: {}, 事件: { 任务情报板: { 列表: [] } } } }),
      replaceMvuData: async () => { replacedCount += 1; },
    };
    const swipeAbort = await commit((s) => {
      curSwipeId = 1;
      return { stat: s, done: 'ok' };
    }, { redraw: false, expectedChatId: 'chat-A' });
    assert.match(swipeAbort.error || '', /已变化/);
    const chatAbort = await commit((s) => ({ stat: s, done: 'ok' }), { redraw: false, expectedChatId: 'chat-B' });
    assert.match(chatAbort.error || '', /聊天已切换/);
    assert.equal(replacedCount, 0);
  } finally {
    globalThis.Mvu = savedGlobals.Mvu;
    globalThis.TavernHelper = savedGlobals.TavernHelper;
    globalThis.SillyTavern = savedGlobals.SillyTavern;
  }

  // 6) panel.js 使用 displayTitle 渲染卡片标题且含 IME isComposing 守卫
  const panelCode = readPanelSources();
  assert.match(panelCode, /el\('h3', 'qh-quest-title', item\.displayTitle \|\| item\.title\)/);
  assert.equal((panelCode.match(/isComposing/g) || []).length >= 2, true);

  // 7) 语体去古风与同轮去重终检（老档残留待引爆静默不引爆、不泄露引信、新推进铁律与去重、无古风/黑话）
  const seqDueOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-14日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: {
          余震冷却: 2,
          待引爆: [
            { 标题: '普通后续案', 区域: '旧港城', 类型: '因果后续', 引信: '商队暗纹箱去向王都', 触发后消息数: '4', 过期消息数: '14' },
            { 标题: '另一条引信', 类型: '因果后续', 引信: '尚未到期', 触发后消息数: '99', 过期消息数: '120' },
          ],
        },
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '支线A', 预期收益: ['金币 ×40'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '支线B', 预期收益: ['金币 ×40'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支线C', 预期收益: ['金币 ×40'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '支线D', 预期收益: ['金币 ×40'] },
        ],
      },
    },
  }, { chat: Array.from({ length: 5 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: 4, source: plotSrc });
  assert.doesNotMatch(seqDueOut, /商队暗纹箱去向王都|异常细节:|露出物理裂痕|假象余震/);

  const seqDueUpdate = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-14日' },
    任务列表: { '已满队列测试': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: {
          余震冷却: 2,
          待引爆: [
            { 标题: '待引爆A', 类型: '因果后续', 引信: '线索A', 触发后消息数: '99', 过期消息数: '120' },
            { 标题: '待引爆B', 类型: '假象余震', 引信: '线索B', 触发后消息数: '99', 过期消息数: '120' },
          ],
        },
        列表: [
          { id: 'q_full', 类别: '本地主线', 等级: 'C', 标题: '已满队列测试', 真相: '【假象余震】一阶段｜余震引信：满2条时不应再留种', 预期收益: ['金币 ×100'] },
        ],
      },
    },
  }, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.doesNotMatch(seqDueUpdate, /本轮结案留种：|满2条时不应再留种|假象余震/);

  const allAllOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '护送线': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '护送线', 真相: '【护送破局】车队过境', 预期收益: ['史诗甲 ×1'] },
        ],
      },
    },
  }, { chat: chat2, lastUserMessageId: 1 });
  assert.match(allAllOut, /防早泄与步幅:/);
  assert.match(allAllOut, /有感阻力不卡关:/);
  assert.match(allAllOut, /自由生长:/);
  assert.match(allAllOut, /护送线/);
  assert.equal((allAllOut.match(/实际发放某栏收益时/g) || []).length, 1);
  assert.doesNotMatch(allAllOut, /明牌|抢跑|断链变数|正派立场|完全正直自洽|软倾斜|抓走|多方竞价|危机倒计时/);
});

test('三轮收口回归：toastr.ok映射、入队队列级swipe锁、额外键导演不死循环、空格键贯通与EJS分支同步', async () => {
  const { commit } = await import('../../src/commit.js');
  const hostMod = await import('../../src/host.js');

  // 1) host.toast 映射 ok -> success / err -> error；focusInput 在桌面带 preventScroll、触屏不弹键盘
  const saved = {
    toastr: globalThis.toastr,
    window: globalThis.window,
    Mvu: globalThis.Mvu,
    TavernHelper: globalThis.TavernHelper,
    SillyTavern: globalThis.SillyTavern,
  };
  try {
    const calls = [];
    let focusOpts = null;
    let coarse = false;
    const fakeBox = { focus: (opts) => { focusOpts = opts; } };
    globalThis.toastr = {
      success: (m) => calls.push(['success', m]),
      error: (m) => calls.push(['error', m]),
      info: (m) => calls.push(['info', m]),
    };
    assert.equal(hostMod.toast('填入成功', 'ok'), true);
    assert.equal(hostMod.toast('出错了', 'err'), true);
    assert.deepEqual(calls, [['success', '填入成功'], ['error', '出错了']]);

    if (typeof globalThis.window === 'undefined') {
      globalThis.window = {
        document: { querySelector: () => fakeBox },
        matchMedia: (q) => ({
          matches: q === '(pointer: coarse)' ? coarse : false,
        }),
      };
    }
    if (hostMod.parentWindow === globalThis.window) {
      globalThis.window.document = { querySelector: () => fakeBox };
      globalThis.window.matchMedia = (q) => ({
        matches: q === '(pointer: coarse)' ? coarse : false,
      });
      assert.equal(hostMod.focusInput(), true);
      assert.deepEqual(focusOpts, { preventScroll: true });
      coarse = true;
      assert.equal(hostMod.focusInput(), false);
    }

    // 2) commit.js 入队排队期间发生的 swipe_id 切换也必须被拦截
    let curSwipe = 0;
    let replaceCount = 0;
    let gateResolve;
    const gate = new Promise((res) => { gateResolve = res; });
    globalThis.TavernHelper = { getLastMessageId: () => 5, refreshOneMessage: async () => {} };
    globalThis.SillyTavern = {
      getContext: () => ({
        chatId: 'chat-queue',
        chat: Array.from({ length: 6 }, (_, i) => ({ is_user: i % 2 === 0, swipe_id: curSwipe, mes: 'm' })),
        saveChat: async () => {},
      }),
    };
    globalThis.Mvu = {
      getMvuData: () => ({ stat_data: { 主角: {}, 事件: { 任务情报板: { 列表: [] } } } }),
      replaceMvuData: async () => {
        replaceCount += 1;
        await gate;
      },
    };
    const p1 = commit((s) => ({ stat: s, done: 'first' }), { redraw: false });
    const p2 = commit((s) => ({ stat: s, done: 'second' }), { redraw: false });
    await new Promise((r) => setTimeout(r, 15));
    curSwipe = 1; // 在 p1 持锁等待写入期间用户切了 swipe
    gateResolve();
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.done, 'first');
    assert.match(r2.error || '', /已变化/);
    assert.equal(replaceCount, 1);
  } finally {
    globalThis.toastr = saved.toastr;
    if (saved.window === undefined) delete globalThis.window;
    else globalThis.window = saved.window;
    globalThis.Mvu = saved.Mvu;
    globalThis.TavernHelper = saved.TavernHelper;
    globalThis.SillyTavern = saved.SillyTavern;
  }

  // 3) 导演状态含额外未知键时彻底删除节点，二次 maintainQuestBoard 返回 skip 绝不死循环
  const extraKeyDirStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: { 余震冷却: 0, 异常备注: 'legacy' },
        列表: [],
      },
    },
  };
  assert.equal(hasExpiredDirectorLeads(extraKeyDirStat, { chatCount: 10 }), true);
  const firstMaint = maintainQuestBoard(extraKeyDirStat, { chatCount: 10 });
  assert.equal(firstMaint.stat['事件']['任务情报板']['导演状态'], undefined);
  const secondMaint = maintainQuestBoard(firstMaint.stat, { chatCount: 10 });
  assert.equal(secondMaint.skip, true);

  // 4) requestQuestRescan 保留并透传 once 关注方向的 楼层 兜底锚点
  const rescanFloorFocus = requestQuestRescan({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    命运点数: 200,
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        关注方向: { 文本: '旧关注', 模式: 'once', 消息数: '', 楼层: '2' },
        列表: [],
      },
    },
  }, 5, null, { focusText: '新矿脉', focusMode: 'once' });
  assert.equal(rescanFloorFocus.stat['事件']['任务情报板']['关注方向']['楼层'], '5');

  // 5) 对象型 列表 带空格键名贯通：read + 已兑现[' spaced '] + 锁定/取消 + EJS 完结移出路径
  const spacedObjStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '带空格任务': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        已兑现: { ' spaced ': [1] },
        列表: {
          ' spaced ': { 类别: '本地主线', 等级: 'C', 标题: '【护送破局】带空格任务', 预期收益: ['金币 ×100'] },
        },
      },
    },
  };
  const spacedState = questBoardState(spacedObjStat);
  assert.equal(spacedState.items[0].id, 'spaced');
  assert.equal(spacedState.items[0].rewardItems[0].claimed, true);
  const lockedSpaced = toggleQuestIntent(spacedObjStat, spacedState.items[0].id, spacedState.items[0].title);
  assert.equal(questBoardState(lockedSpaced.stat).items[0].intent, true);
  const unlockedSpaced = toggleQuestIntent(lockedSpaced.stat, spacedState.items[0].id, spacedState.items[0].title);
  assert.equal(questBoardState(unlockedSpaced.stat).items[0].intent, false);

  const ejsSource = fs.readFileSync(path.join(__dirname, '任务助手-世界书.ejs'), 'utf8');
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updateSrc = dual.entries['1'].content;
  const spacedUpdateOut = renderEjs(spacedObjStat, { chat: [{ is_user: true, mes: 'hi' }], lastUserMessageId: 0, source: updateSrc });
  assert.match(spacedUpdateOut, /\[1✓\]金币 ×100/);
  assert.match(spacedUpdateOut, /\/事件\/任务情报板\/列表\/ spaced /);

  // 6) 纯支线 refill 不误发 失效Patch；因果后续引爆 update/all 口径同步；引爆+降冷却合并；5处语体收口
  const sideRefillOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '找猫': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [
          { id: 'q_cat', 类别: '支线任务', 等级: 'D', 标题: '找猫', 预期收益: ['金币 ×20'] },
        ],
      },
    },
  }, { chat: [{ is_user: true, mes: 'hi' }], lastUserMessageId: 0 });
  assert.doesNotMatch(sideRefillOut, /因失败或局势恶化折损未兑现栏位时/);

  const causalDueAll = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-14日' },
    任务列表: { '普通线': { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        导演状态: {
          余震冷却: 1,
          待引爆: [
            { 标题: '走私案', 区域: '旧港城', 类型: '因果后续', 引信: '水手持有南境通行牌', 触发后消息数: '4', 过期消息数: '14' },
          ],
        },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '普通线', 真相: '【灾变探索】常规治理', 预期收益: ['金币 ×100'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '支A', 预期收益: ['金币 ×30'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支B', 预期收益: ['金币 ×30'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '支C', 预期收益: ['金币 ×30'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '支D', 预期收益: ['金币 ×30'] },
        ],
      },
    },
  }, { chat: Array.from({ length: 5 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: 'x' })), lastUserMessageId: 4 });
  assert.doesNotMatch(causalDueAll, /因果引爆|水手持有南境通行牌|露出物理裂痕|同轮多处涉及「导演状态」变更/);
  assert.match(causalDueAll, /防早泄与步幅:/);
  assert.match(causalDueAll, /演化与完结:/);
  assert.match(causalDueAll, /已接取:普通线[\s\S]*兑现Patch：/);
  assert.doesNotMatch(causalDueAll, /拿满核心奖励|属 `OTHER SPECIFIC REQUIREMENTS`|改写替换|另含多地脉络|全额发齐/);

  // 7) 防抢跑短窗口信号与 generating()
  const savedCommitGlobals = {
    document: globalThis.document,
    getComputedStyle: globalThis.getComputedStyle,
  };
  try {
    globalThis.document = { getElementById: () => ({ id: 'mes_stop' }) };
    globalThis.getComputedStyle = () => ({ display: 'inline-block' });
    assert.equal(generating(), true);
    globalThis.getComputedStyle = () => ({ display: 'none' });
    assert.equal(generating(), false);

    clearReplySettle();
    assert.equal(replySettleRemainingMs({ chatCount: 10, chatId: 'c1' }), 0);
    markReplyReceived(10, 'c1');
    assert.ok(replySettleRemainingMs({ chatCount: 10, chatId: 'c1', waitMs: 1200 }) > 0);
    assert.equal(replySettleRemainingMs({ chatCount: 11, chatId: 'c1', waitMs: 1200 }), 0);
    assert.equal(replySettleRemainingMs({ chatCount: 10, chatId: 'c2', waitMs: 1200 }), 0);
    markMvuSettled(10, 'c1');
    assert.equal(replySettleRemainingMs({ chatCount: 10, chatId: 'c1', waitMs: 1200 }), 0);
    // 删楼重发回到相同 chatCount=10 时，新一轮 markReplyReceived 必须清除旧 MVU 信号并重新生效
    markReplyReceived(10, 'c1');
    assert.ok(replySettleRemainingMs({ chatCount: 10, chatId: 'c1', waitMs: 1200 }) > 0);
    clearReplySettle();
  } finally {
    if (savedCommitGlobals.document === undefined) delete globalThis.document;
    else globalThis.document = savedCommitGlobals.document;
    if (savedCommitGlobals.getComputedStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = savedCommitGlobals.getComputedStyle;
  }
});

test('先词条后任务生成顺序、对象型薄引子建板与假象余震下线零注入约束', () => {
  const plotSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'plot';").replace('// @role all', '// @role plot');
  const updateSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');

  // 1) init 模式：先于任务列表写词条 + JSON 模板中 "余波" 位于对象型 "列表" 之前 + 本轮指令先写词条再生成薄引子任务 + 避免复述摘要
  const initHitStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-1日-12:00' },
    事件: {},
  };
  const initUpdateOut = renderEjs(initHitStat, { source: updateSrc });
  assertCleanOutput(initUpdateOut, 'aftermath-first-init');
  assert.match(initUpdateOut, /在生成任务列表前，先按当前世界书设定与近期剧情为当前区域默认写入 3 条常驻词条/);
  assert.match(initUpdateOut, /不复述待生成任务摘要/);
  assert.match(initUpdateOut, /"余波": \{ "雾晶港": \[ "\[绿\/黄\/红\]【短标签】\.\.\." \] \}, "列表": \{ "q1": \{ \.\.\. \}, "q2": \{ \.\.\. \} \}/);
  assert.match(initUpdateOut, /`列表` 优先用短 ID 对象字典便于增量增删/);
  assert.match(initUpdateOut, /本轮先写出本区 `余波` 词条，再按需展开）；新建任务不得复述词条内容，也不得与已有词条现状相矛盾/);
  assert.match(initUpdateOut, /首次初始化任务情报板：先为当前区域写入 3 条差异化色阶的初始常驻词条.*，并记录区域访问日；再生成 2~3 条本地主线薄引子 \+ 2~3 条支线任务/);

  // 2) 新架构下假象余震与稀缺伏笔槽全面下线，且极简薄引子禁止预写 真相/预期收益/阶段/现状/进展
  assert.match(initUpdateOut, /字段（极简薄引子，禁止预写 `真相`、`预期收益`、`阶段`、`现状`、`进展`）:/);
  assert.match(initUpdateOut, /本批新建本地主线与支线一律省略 `预期收益` 字段/);
  assert.doesNotMatch(initUpdateOut, /稀缺伏笔槽|假象余震|余震引信/);

  // plot 子条目严格静默，不注入变量写板模板、先词条指令与稀缺伏笔槽
  const initPlotOut = renderEjs(initHitStat, { source: plotSrc });
  assert.equal((initPlotOut.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.doesNotMatch(initPlotOut, /稀缺伏笔槽|余震引信|首次初始化任务情报板/);

  // 3) 老档带 导演状态.余震冷却 的跨区建板同样 0 注入伏笔槽/余震引信，并正常执行先词条后薄引子建板
  const initMissOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-2日-12:00' },
    事件: { 任务情报板: { 区域键: '铁炉堡', 区域: '铁炉堡', 导演状态: { 余震冷却: 2 }, 列表: [] } },
  }, { source: updateSrc });
  assertCleanOutput(initMissOut, 'aftershock-slot-off');
  assert.doesNotMatch(initMissOut, /稀缺伏笔槽|余震引信|假象余震/);
  assert.match(initMissOut, /字段（极简薄引子，禁止预写 `真相`、`预期收益`、`阶段`、`现状`、`进展`）:/);

  // 4) relocate 与 rescan 在本区无词条时同样先写词条再生成任务；已有词条的 refill 不注入先写词条提示
  const relocateNewOut = renderEjs({
    世界: { 地点: '瓦伦蒂亚-码头', 时间: '复兴纪元488年-6月-1日-12:00' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-5月-20日',
        列表: [{ id: 'q1', 类别: '剧情任务', 等级: 'A', 标题: '潮汐长线', 方式: '调查', 预期收益: ['史诗杖 ×1'] }],
      },
    },
  }, { source: updateSrc });
  assertCleanOutput(relocateNewOut, 'aftermath-first-relocate');
  assert.match(relocateNewOut, /已跨区域迁入「瓦伦蒂亚」（原「雾晶港」）：先为当前区域写入 3 条差异化色阶的初始常驻词条.*，并记录区域访问日；随后保留下方现有项.*按新区生成/);

  const rescanNoTraitOut = renderEjs({
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-6月-1日-12:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-20日',
        待重扫: { 楼层: '4', 消息数: '5' },
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '旧委托', 方式: '委托', 预期收益: ['金币 ×40'] }],
      },
    },
  }, { chat: new Array(6).fill({}), lastUserMessageId: 5, source: updateSrc });
  assertCleanOutput(rescanNoTraitOut, 'aftermath-first-rescan');
  assert.match(rescanNoTraitOut, /启动地区情报重扫：先为当前区域写入 3 条差异化色阶的初始常驻词条.*，并记录区域访问日；随后当前没有需保留的旧任务/);

  const refillHasTraitOut = renderEjs({
    世界: { 地点: '铁炉堡-商业街', 时间: '复兴纪元488年-6月-1日-12:00' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        余波: { 铁炉堡: ['[绿]【矿脉稳产】南区高炉运转平稳。'] },
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '运煤', 方式: '委托', 预期收益: ['金币 ×40'] }],
      },
    },
  }, { source: updateSrc });
  assertCleanOutput(refillHasTraitOut, 'aftermath-exists-refill');
  assert.doesNotMatch(refillHasTraitOut, /本轮先写出本区 `余波` 词条|在生成任务列表前，先按当前世界书设定/);
});

test('多方竞速短计时、信息隔绝藏 [✕] 延迟揭晓与第一视角任务日记（零历史回喂）', () => {
  const plotSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'plot';").replace('// @role all', '// @role plot');
  const updateSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');
  const chat2 = [{ is_user: true, mes: '继续前进' }, { is_user: false, mes: '四周寂静无声' }];

  assert.equal(DATA.questBoard.raceAdvanceDays, 2);
  assert.equal(DATA.questBoard.storyRaceAdvanceDays, 3);

  // 1) gatingIdle 0 字节增量：写入历史 任务日记 / 待阅回执 / 竞速暂存 时 plot 与 update 均 0 增量且 < 2200 字符
  const idleBase = {
    世界: { 地点: '雾晶港-北码头', 时间: '复兴纪元488年-6月-12日-10:00' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-12日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '迷雾长线', 方式: '调查', 预期收益: ['史诗杖 ×1'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '港口竞拍', 方式: '委托', 预期收益: ['金币 ×150'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 方式: '委托', 预期收益: ['金币 ×40'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '清点海货', 方式: '委托', 预期收益: ['金币 ×50'] },
        ],
      },
    },
  };
  const idleLoaded = JSON.parse(JSON.stringify(idleBase));
  idleLoaded['事件']['任务情报板']['待阅回执'] = [{ id: 'old1', 标题: '旧案秘闻', 终局: '已完成', 原因: '绝不能泄露给AI的回执正文' }];
  idleLoaded['事件']['任务情报板']['任务日记'] = [{
    id: 'd1',
    任务id: 'old1',
    标题: '旧案秘闻',
    日期: '复兴纪元488年-6月-10日',
    正文: '绝不能回喂给模型的历史日记长文内容XYZ999',
    角注: '私密角注ABC888',
    续篇: [{ 日期: '复兴纪元488年-6月-11日', 标签: '余震后续', 正文: '绝不能回喂的续篇DEF777' }],
  }];
  idleLoaded['事件']['任务情报板']['竞速暂存'] = { old1: { 标题: '旧案秘闻', 最近演化日: '复兴纪元488年-6月-11日', 待失效: [2] } };
  const idlePlotBase = renderEjs(idleBase, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  const idlePlotLoaded = renderEjs(idleLoaded, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  const idleUpdBase = renderEjs(idleBase, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  const idleUpdLoaded = renderEjs(idleLoaded, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.equal(idlePlotLoaded, idlePlotBase);
  assert.equal(idleUpdLoaded, idleUpdBase);
  assert.ok(renderEjs(idleLoaded, { chat: chat2, lastUserMessageId: 1 }).replace(/\r/g, '').length < 2900);

  // 2) 隔绝地点多级路径与「地下城」识别：铁炉堡-旧城区-地牢 / 黑石地下城 / 南郊荒野 均判隔绝；荒野-商队驿站 判可流通
  const makeRaceStat = (loc, day, extraBoard = {}, truth = '【多方竞速】两家商行争抢秘银匣') => ({
    世界: { 地点: loc, 时间: `${day}-12:00` },
    任务列表: { '秘银争锋': { 状态: '进行中', 进展: '[复兴纪元488年-6月-10日] 刚接下委托。' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-6月-10日',
        列表: [
          {
            id: 'q_race',
            类别: '本地主线',
            等级: 'C',
            标题: '秘银争锋',
            方式: '委托',
            摘要: '追回失窃的秘银匣',
            真相: truth,
            更新日: '复兴纪元488年-6月-10日',
            预期收益: ['稀有护符 ×1', '优良秘银 ×2', '优良工具 ×1', '金币 ×400', '商行凭证 ×1'],
          },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '支A', 预期收益: ['金币 ×30'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支B', 预期收益: ['金币 ×30'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '支C', 预期收益: ['金币 ×30'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '支D', 预期收益: ['金币 ×30'] },
        ],
        ...extraBoard,
      },
    },
  });

  for (const isoLoc of ['铁炉堡-旧城区-地牢', '艾尔登大陆-黑石地下城', '白港镇-南郊荒野']) {
    const isoUpd = renderEjs(makeRaceStat(isoLoc, '复兴纪元488年-6月-12日'), { chat: chat2, lastUserMessageId: 1, source: updateSrc });
    assertCleanOutput(isoUpd, `race-iso-${isoLoc}`);
    assert.match(isoUpd, /疑似与外界隔绝的区域，按正文实际场景判断/);
    assert.match(isoUpd, /隔绝暂存Patch/);
    assert.doesNotMatch(isoUpd, /无来源报点|请结合实际场景判断|有份量的|人设口吻|第三人称战报/);
  }

  // 同日隔绝防双扣：若 最近演化日 已为今日（6月-12日），即使位于黑石地下城（跨区域名）也不再重复演进
  const sameDayIso = renderEjs(
    makeRaceStat('艾尔登大陆-黑石地下城', '复兴纪元488年-6月-12日', {
      竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '复兴纪元488年-6月-12日', 待失效: [2], 待揭晓风声: ['昨夜北门有人急租快船'] } },
    }),
    { chat: chat2, lastUserMessageId: 1, source: updateSrc },
  );
  assert.doesNotMatch(sameDayIso, /待演进:竞速/);

  // 多日隔绝保留前日风声数组：6月-14日仍在铁炉堡-旧城区-地牢时，隔绝暂存Patch 保留前日风声数组且不覆写
  const day2Iso = renderEjs(
    makeRaceStat('铁炉堡-旧城区-地牢', '复兴纪元488年-6月-14日', {
      竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '复兴纪元488年-6月-12日', 待失效: [2], 待揭晓风声: ['昨夜北门有人急租快船'] } },
    }),
    { chat: chat2, lastUserMessageId: 1, source: updateSrc },
  );
  assert.match(day2Iso, /昨夜北门有人急租快船/);
  assert.match(day2Iso, /新增环境侧面风声/);

  // 回到可流通环境（荒野-商队驿站）：flush 释放暂存失效 + 清暂存Patch；plot 零加粗输出竞速风声
  const returnStat = makeRaceStat('铁炉堡-旧城区-商队驿站', '复兴纪元488年-6月-12日', {
    竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '复兴纪元488年-6月-12日', 待失效: [2], 待揭晓风声: ['昨夜北门有人急租快船'] } },
  });
  const returnPlot = renderEjs(returnStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  const returnUpd = renderEjs(returnStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.equal((returnPlot.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.match(returnPlot, /竞速风声:/);
  assert.match(returnPlot, /昨夜北门有人急租快船/);
  assert.match(returnUpd, /失效Patch.*"path":\s*"\/事件\/任务情报板\/已失效"/);
  assert.match(returnUpd, /清暂存Patch.*"op":\s*"remove",\s*"path":\s*"\/事件\/任务情报板\/竞速暂存"/);

  // 分级竞速节奏：本地主线 1 天不误扣（2 天才扣）；跨城剧情任务 2 天及正常跨区换城均不秒扣，满 3 天才触发竞速搁置
  const localDay1NoHit = renderEjs(makeRaceStat('铁炉堡-旧城区', '复兴纪元488年-6月-11日'), { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.doesNotMatch(localDay1NoHit, /待演进:竞速/);
  const storyRaceStat = (loc, day) => {
    const st = makeRaceStat(loc, day);
    st['事件']['任务情报板']['列表'][0]['类别'] = '剧情任务';
    return st;
  };
  const storyCrossDay2NoHit = renderEjs(storyRaceStat('暮林城-旅馆', '复兴纪元488年-6月-12日'), { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.doesNotMatch(storyCrossDay2NoHit, /待演进:竞速/, '跨城剧情任务正常跨区且未满 3 天时不应秒扣竞速');
  const storyDay3WithFreshBoard = storyRaceStat('暮林城-旅馆', '复兴纪元488年-6月-13日');
  storyDay3WithFreshBoard['事件']['任务情报板']['区域键'] = '暮林城';
  storyDay3WithFreshBoard['事件']['任务情报板']['区域'] = '暮林城';
  storyDay3WithFreshBoard['事件']['任务情报板']['更新日'] = '复兴纪元488年-6月-12日';
  delete storyDay3WithFreshBoard['事件']['任务情报板']['列表'][0]['更新日'];
  const storyDay3Hit = renderEjs(storyDay3WithFreshBoard, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.match(storyDay3Hit, /待演进:竞速搁置 3 天/, '全板更新日刷新不应吞掉单条竞速任务的进展日期');

  // 刚接取/点名尚未演进的本地【多方竞速】任务，plot 侧输出无数字剧透的 竞速窗口 模糊安全期提示；常规未接取未点名时 0 注入
  const raceWindowStat = makeRaceStat('铁炉堡-广场', '复兴纪元488年-6月-10日');
  const raceWindowPlot = renderEjs(raceWindowStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  assert.equal((raceWindowPlot.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.match(raceWindowPlot, /竞速窗口: 当前跟踪或点名的「秘银争锋」已有他方争夺先机/);
  assert.match(raceWindowPlot, /不写出具体天数上限或失效栏号/);
  assert.doesNotMatch(raceWindowPlot, /尚稳|乃至|失分|模糊安全预期/);

  // 3) 【假象余震】【多方竞速】一阶段 40% 软保护（5 栏最多 2 栏非核心）+ 触顶回城 warningOnly 仍补发未公开暂存的 失效Patch + plot 盲演不泄密
  const asRaceStat = makeRaceStat(
    '铁炉堡-商业街',
    '复兴纪元488年-6月-14日',
    {
      竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '复兴纪元488年-6月-12日', 待失效: [2, 3], 待揭晓风声: ['旧港仓连夜清空'] } },
    },
    '【假象余震】【多方竞速】学徒典当木匣给掮客｜余震引信：匣内残留不属于本地的暗紫色冻霜',
  );
  const asRacePlot = renderEjs(asRaceStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  const asRaceUpd = renderEjs(asRaceStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.doesNotMatch(asRacePlot, /假象余震|余震引信|暗紫色冻霜|悬疑反转/);
  assert.match(asRaceUpd, /暂不新增失效栏位（城镇揭晓时将暂存转入公开失效：\[2\].*\[3\]/);
  assert.match(asRaceUpd, /失效Patch.*"q_race":\s*\[2,\s*3\]/);
  assert.match(asRaceUpd, /清暂存Patch/);

  // 4) 任务日记续写索引（区分首次无 续篇 vs 已有 续篇 数组）、余震二段同源子串匹配与零旧正文泄露
  const diaryStat = makeRaceStat('铁炉堡-商业街', '复兴纪元488年-6月-12日', {
    任务日记: [
      { id: 'd0', 任务id: 'q_old', 标题: '秘银争锋', 日期: '复兴纪元488年-6月-10日', 正文: '历史隐私正文AAA111' },
      { id: 'd1', 任务id: 'q_other', 标题: '守门人风波', 日期: '复兴纪元488年-6月-10日', 正文: '历史隐私正文BBB222', 续篇: [{ 日期: '6月-11日', 正文: '旧续篇CCC333' }] },
    ],
  });
  diaryStat['任务列表']['守门人风波·暗账追查'] = { 状态: '进行中', 进展: '[复兴纪元488年-6月-12日] 追查旧账。' };
  diaryStat['事件']['任务情报板']['列表'].push({
    id: 'q_as2',
    类别: '本地主线',
    等级: 'B',
    标题: '【假象余震二段】守门人风波·暗账追查',
    方式: '调查',
    真相: '【假象余震二段】旧账指向城邦议会',
    预期收益: ['史诗饰品 ×1'],
  });
  const diaryUpd = renderEjs(diaryStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assertCleanOutput(diaryUpd, 'diary-update');
  assert.doesNotMatch(diaryUpd, /历史隐私正文AAA111|历史隐私正文BBB222|旧续篇CCC333/);
  assert.match(diaryUpd, /"op":"insert","path":"\/事件\/任务情报板\/任务日记\/0\/续篇","value":\[/);
  assert.match(diaryUpd, /"op":"insert","path":"\/事件\/任务情报板\/任务日记\/1\/续篇\/-"/);
  assert.match(diaryUpd, /原篇《秘银争锋》；最近已记：复兴纪元488年-6月-10日·已记主篇；续写Patch：/);
  assert.match(diaryUpd, /原篇《守门人风波》；最近已记：6月-11日·后续；续写Patch：/);
  assert.match(diaryUpd, /已建主篇，不重复新建：《守门人风波》\(6月-11日·后续\)、《秘银争锋》\(复兴纪元488年-6月-10日·已记主篇\)/);
  assert.match(diaryUpd, /按事件节点触发与防重，不按自然日设限/);
  assert.match(diaryUpd, /常规移动、普通战斗、一般询问及普通采集交付支线不写日记/);
  assert.match(diaryUpd, /普通完成、失败或折损时在第一人称视角内写明卡在哪个环节、未守住哪项门槛或为什么失手/);
  assert.match(diaryUpd, /失败或折损时必填复盘短句，点明本次问题所在/);
  assert.doesNotMatch(diaryUpd, /请勿重复新建|揭破|推进至|隐藏隐情|尚未建过|赶路|打听|跑腿|因何|讲明/);
  const relocateUpd = renderEjs(
    makeRaceStat('银帆城-广场', '复兴纪元488年-6月-12日', {
      竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '复兴纪元488年-6月-12日', 待失效: [2], 待揭晓风声: ['昨夜北门有人急租快船'] } },
    }),
    { chat: chat2, lastUserMessageId: 1, source: updateSrc },
  );
  assert.match(relocateUpd, /已有控制键「竞速暂存」未涉及本轮定向更新时保持原样（禁止覆写或误删），其余未触发控制键不预先创建空字段/);
  assert.doesNotMatch(relocateUpd, /已有控制键[^；]*「(?:意向|上次重扫日)」/);
});

test('待阅结案回执（双路截获、同楼层收起防重抓墓碑、先看后删、diaryIndex 原始索引与对象型列表别名清理）', () => {
  // 1) state.js：绝不泄露 竞速暂存 到 rewardItems.lost，不暴露 isRace，且 diaryIndex 返回原始 entry.index（跳过空项后不偏移）
  const hiddenStageStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '秘银争锋': { 状态: '进行中', 进展: '[6月-10日] 进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '6月-11日', 待失效: [2, 3], 待揭晓风声: ['风声'] } },
        任务日记: [
          null,
          { id: 'd_raw1', 任务id: 'q_race', 标题: '秘银争锋', 日期: '6月-11日', 心情: '紧张', 正文: '第一人称正文' },
        ],
        列表: [
          {
            id: 'q_race',
            类别: '本地主线',
            等级: 'C',
            标题: '秘银争锋',
            真相: '【多方竞速】公开竞夺',
            预期收益: ['稀有护符 ×1', '优良秘银 ×2', '优良工具 ×1', '金币 ×400', '凭证 ×1'],
          },
        ],
      },
    },
  };
  const stHidden = readState(hiddenStageStat);
  assert.equal(Object.prototype.hasOwnProperty.call(stHidden.questBoard.items[0], 'isRace'), false);
  assert.deepEqual(stHidden.questBoard.items[0].rewardItems.map((r) => r.lost), [false, false, false, false, false]);
  assert.equal(stHidden.questBoard.diaryEntries.length, 1);
  assert.equal(stHidden.questBoard.diaryEntries[0].index, 1);
  assert.equal(stHidden.questBoard.items[0].diaryIndex, 1);

  // 2) Path B（AI 直接 remove 列表，甚至删空 列表 键）截获回执，且重扫/迁区淘汰的未接取旧任务绝不误抓
  const prevStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '暗巷追截': { 状态: '进行中', 进展: '[6月-12日] 追查失窃货车。' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        曾接取: ['q_ai_rm'],
        已兑现: { q_ai_rm: [1] },
        已失效: { q_ai_rm: [2] },
        列表: [
          { id: 'q_ai_rm', 类别: '本地主线', 等级: 'C', 标题: '暗巷追截', 预期收益: ['稀有护符 ×1', '金币 ×200'] },
          { id: 'q_unacc', 类别: '支线任务', 等级: 'D', 标题: '未接取杂务', 预期收益: ['金币 ×30'] },
        ],
      },
    },
  };
  const curAfterAiRemove = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-13日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        // AI 甚至直接删掉了 列表 键
      },
    },
  };
  const chatTurn1 = [
    { is_user: true, mes: '交差' },
    { is_user: false, mes: '任务结案' },
  ];
  assert.equal(hasAiRemovedClosedEntries(curAfterAiRemove, { historyStats: [curAfterAiRemove, prevStat] }), true);
  assert.equal(hasPendingMaintenance(curAfterAiRemove, { chat: chatTurn1, chatCount: 2, historyStats: [curAfterAiRemove, prevStat] }), true);
  const captured = maintainQuestBoard(curAfterAiRemove, { chat: chatTurn1, chatCount: 2, historyStats: [curAfterAiRemove, prevStat] });
  assert.ok(!captured.skip);
  const stCap = readState(captured.stat);
  assert.equal(stCap.questBoard.receipts.length, 1, '只应捕获已接取结案的暗巷追截，不误抓未接取杂务');
  assert.equal(stCap.questBoard.receipts[0].displayTitle, '暗巷追截');
  assert.equal(stCap.questBoard.receipts[0].outcome, 'degraded');
  assert.equal(stCap.questBoard.receipts[0].outcomeLabel, '折损结案');
  assert.equal(stCap.questBoard.unreadReceiptCount, 1);

  // 3) dismissReceipt 同楼层打墓碑：立即从 readState 隐藏，且同楼层 maintainQuestBoard 绝不重新抓取复活！
  const dismissed = dismissReceipt(captured.stat, 'q_ai_rm', { chat: chatTurn1, chatCount: 2 });
  assert.ok(!dismissed.skip);
  const stDismissed = readState(dismissed.stat);
  assert.equal(stDismissed.questBoard.receipts.length, 0);
  assert.equal(stDismissed.questBoard.unreadReceiptCount, 0);
  assert.equal(hasAiRemovedClosedEntries(dismissed.stat, { historyStats: [dismissed.stat, prevStat] }), false);

  // 下一 AI 回复楼层（chatCount = 4）自动物理清理墓碑并删除空的 待阅回执
  const chatTurn2 = [...chatTurn1, { is_user: true, mes: '继续走' }, { is_user: false, mes: '来到广场' }];
  assert.equal(hasExpiredReceipts(dismissed.stat, { chat: chatTurn2, chatCount: 4 }), true);
  const sweptTombstone = sweepExpiredReceipts(dismissed.stat, { chat: chatTurn2, chatCount: 4 });
  assert.equal(Object.prototype.hasOwnProperty.call(sweptTombstone.stat['事件']['任务情报板'], '待阅回执'), false);

  // 4) markReceiptsRead → 同回合与用户回合保留 → 下一 AI 回复清理
  const marked = markReceiptsRead(captured.stat, { chat: chatTurn1, chatCount: 2 });
  assert.equal(readState(marked.stat).questBoard.receipts.length, 1);
  assert.equal(readState(marked.stat).questBoard.unreadReceiptCount, 0);
  assert.equal(hasExpiredReceipts(marked.stat, { chat: chatTurn1, chatCount: 2 }), false, '同回合不得清除');
  const chatUserNext = [...chatTurn1, { is_user: true, mes: '还没出 AI 回复' }];
  assert.equal(hasExpiredReceipts(marked.stat, { chat: chatUserNext, chatCount: 3 }), false, '用户回合尚未落地不得清除');
  assert.equal(hasExpiredReceipts(marked.stat, { chat: chatTurn2, chatCount: 4 }), true, '下一 AI 回复应触发清除');

  // 5) Path A（sweepClosedQuests 携带 prevBoard 识别竞速失败结案）+ 对象型列表 rawKey 别名清理 竞速暂存
  const prevFailStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { '海港竞速': { 状态: '进行中', 进展: '[6月-11日] 尚在赶路' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        竞速暂存: { q_fail_id: { 标题: '海港竞速', 最近演化日: '6月-12日', 待失效: [1, 2], 待揭晓风声: ['货船已提前起航'], 待失败结案: true } },
        列表: {
          slot_key_1: { id: 'q_fail_id', 类别: '本地主线', 等级: 'C', 标题: '海港竞速', 预期收益: ['稀有器 ×1', '金币 ×200'] },
          slot_key_2: { id: 'q_keep_id', 类别: '支线任务', 等级: 'D', 标题: '保留任务', 预期收益: ['金币 ×50'] },
        },
      },
    },
  };
  const curFailStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-13日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        曾接取: ['q_fail_id'],
        竞速暂存: {
          q_fail_id: { 标题: '海港竞速', 最近演化日: '6月-12日', 待失效: [1, 2], 待失败结案: true },
          q_keep_id: { 标题: '保留任务', 最近演化日: '6月-12日', 待失效: [] },
        },
        列表: {
          slot_key_1: { id: 'q_fail_id', 类别: '本地主线', 等级: 'C', 标题: '海港竞速', 预期收益: ['稀有器 ×1', '金币 ×200'] },
          slot_key_2: { id: 'q_keep_id', 类别: '支线任务', 等级: 'D', 标题: '保留任务', 预期收益: ['金币 ×50'] },
        },
      },
    },
  };
  const sweptFail = sweepClosedQuests(curFailStat, { chat: chatTurn1, chatCount: 2, historyStats: [curFailStat, prevFailStat] });
  const failBoard = sweptFail.stat['事件']['任务情报板'];
  assert.equal(Object.prototype.hasOwnProperty.call(failBoard['竞速暂存'] || {}, 'q_fail_id'), false, '已结案的别名键 竞速暂存 应清理');
  assert.equal(Object.prototype.hasOwnProperty.call(failBoard['竞速暂存'] || {}, 'q_keep_id'), true, '活跃对象型任务以 entry.id 为键的 竞速暂存 不得被误判孤儿清理');
  const failReceipt = readState(sweptFail.stat).questBoard.receipts[0];
  assert.equal(failReceipt.outcome, 'failed');
  assert.equal(failReceipt.outcomeLabel, '已失败');

  // ignoreQuest 同步清理对象型别名键 竞速暂存
  const ignored = ignoreQuest(sweptFail.stat, 'q_keep_id', '保留任务');
  assert.equal(Object.prototype.hasOwnProperty.call(ignored.stat['事件']['任务情报板'], '竞速暂存'), false);
});

test('边界加固：多回执墓碑上限、位置防撞、稀疏空洞、原型污染与状态/别名一致', async () => {
  // 1) >=11 条同时结案：活跃可见保留 10 条（未阅优先），超出部分写入 已收起 墓碑且同楼层二次维护不重复抓取
  const prev12List = Array.from({ length: 12 }, (_, i) => ({
    id: `q_cap_${i + 1}`,
    类别: '支线任务',
    等级: 'D',
    标题: `并发委托${i + 1}`,
    预期收益: [`金币 ×${(i + 1) * 10}`],
  }));
  const prev12Tasks = Object.fromEntries(prev12List.map((q) => [q['标题'], { 状态: '进行中', 进展: '[6月-12日] 执行中' }]));
  const prev12Stat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: prev12Tasks,
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 列表: prev12List } },
  };
  const cur12Empty = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-13日' },
    任务列表: {},
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港' } },
  };
  const chatCap = [
    { is_user: true, mes: '汇报结果' },
    { is_user: false, mes: '全部完成' },
  ];
  const m1 = maintainQuestBoard(cur12Empty, { chat: chatCap, chatCount: 2, historyStats: [cur12Empty, prev12Stat] });
  assert.ok(!m1.skip);
  const rawReceipts12 = m1.stat['事件']['任务情报板']['待阅回执'];
  assert.equal(rawReceipts12.length, 12, '10 条可见回执 + 2 条同楼层防重抓墓碑');
  assert.equal(readState(m1.stat).questBoard.receipts.length, 10, 'readState 仅暴露 10 条可见回执');
  const tombstones = rawReceipts12.filter((r) => r['已收起'] === true);
  assert.equal(tombstones.length, 2);
  assert.ok(tombstones.every((r) => r['已阅'] === true && r['已阅消息数'] === '2'));

  // 同一楼层再运行 maintainQuestBoard 必须收敛为 skip: true（无死循环）
  const m2 = maintainQuestBoard(m1.stat, { chat: chatCap, chatCount: 2, historyStats: [m1.stat, prev12Stat] });
  assert.equal(m2.skip, true);
  assert.equal(hasPendingMaintenance(m1.stat, { chat: chatCap, chatCount: 2, historyStats: [m1.stat, prev12Stat] }), false);

  // 2) clearQuestRescan 改写 cur 且同帧存在 Path B 竞速失败待抓时，prevStat 不得失真
  const prevMixedStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { 港湾夺标: { 状态: '进行中', 进展: '[6月-12日] 仍在追查。' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        竞速暂存: { q_race_mix: { 标题: '港湾夺标', 最近演化日: '6月-12日', 待失效: [1], 待失败结案: true } },
        列表: [{ id: 'q_race_mix', 类别: '本地主线', 等级: 'C', 标题: '港湾夺标', 预期收益: ['稀有甲 ×1'] }],
      },
    },
  };
  const curMixedStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-13日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        上次重扫日: '复兴纪元488年-6月-13日-msg2',
        竞速暂存: { q_race_mix: { 标题: '港湾夺标', 最近演化日: '6月-12日', 待失效: [1], 待失败结案: true } },
        列表: [],
      },
    },
  };
  const chatMixed = [{ is_user: true, mes: 'a' }, { is_user: false, mes: 'b' }];
  const mixedMaint = maintainQuestBoard(curMixedStat, { floor: 1, chatCount: 2, chat: chatMixed, historyStats: [curMixedStat, prevMixedStat] });
  assert.ok(!mixedMaint.skip);
  const mixRec = readState(mixedMaint.stat).questBoard.receipts.find((r) => r.id === 'q_race_mix');
  assert.ok(mixRec);
  assert.equal(mixRec.outcome, 'failed', 'clearQuestRescan 与 Path B 同帧不得丢失 prevStat 里的待失败竞速标志');

  // 3) 无显式 id 位置兜底 q1 防撞、已完成文本含「失利」不被覆盖、dismissReceipt 兜底值
  const prevNoId = {
    世界: { 地点: '雾晶港', 时间: '6月-12日' },
    任务列表: { '护送商队（个人）': { 状态: '已完成', 进展: '[6月-12日] 截杀刺客，敌方失利退走，护送圆满完成。' } },
    事件: { 任务情报板: { 区域键: '雾晶港', 列表: [{ 类别: '支线任务', 等级: 'D', 标题: '护送商队', 预期收益: ['金币 ×100'] }] } },
  };
  const curNoIdReplaced = {
    世界: { 地点: '雾晶港', 时间: '6月-13日' },
    任务列表: { 新城调查: { 状态: '进行中' } },
    事件: { 任务情报板: { 区域键: '雾晶港', 列表: [{ 类别: '支线任务', 等级: 'D', 标题: '新城调查', 预期收益: ['金币 ×50'] }] } },
  };
  const capNoId = captureAiRemovedReceipts(curNoIdReplaced, { chat: chatCap, chatCount: 2, historyStats: [curNoIdReplaced, prevNoId] });
  assert.ok(!capNoId.skip);
  const recNoId = readState(capNoId.stat).questBoard.receipts[0];
  assert.equal(recNoId.displayTitle, '护送商队');
  assert.equal(recNoId.outcome, 'done', '显式 已完成 绝不能被 progress 中「失利」字样覆盖为 已失败');
  assert.equal(recNoId.outcomeLabel, '已完成');

  // 无 chatCount 调用 dismissReceipt 也写入 '0' 墓碑，后续楼层可清理
  const disNoCount = dismissReceipt(capNoId.stat, recNoId.id);
  assert.equal(disNoCount.stat['事件']['任务情报板']['待阅回执'][0]['已阅消息数'], '0');
  assert.equal(hasExpiredReceipts(disNoCount.stat, { chatCount: 2, lastIsAssistant: true }), true);

  // 4) 稀疏数组空洞 + __proto__ 原型安全 + 对象型别名清理 + 无列表键孤儿清理
  const sparseArr = [];
  sparseArr[1] = { id: 'q_sp', 类别: '支线任务', 等级: 'D', 标题: '空洞旁委托', 预期收益: ['金币 ×20'] };
  const protoList = JSON.parse('{"__proto__":{"id":"__proto__","类别":"支线任务","标题":"原型键任务","预期收益":["金币 ×5"]}}');
  const weirdStat = {
    世界: { 地点: '雾晶港', 时间: { bad: 2 } },
    任务列表: { 空洞旁委托: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        关注方向: { bad: 3 },
        余波: { 雾晶港: [true, { bad: 4 }, '[绿]【港务通畅】正常运行。'] },
        列表: sparseArr,
      },
    },
  };
  assert.equal(normalizeDay(weirdStat['世界']['时间']), '');
  assert.equal(resolveRegionText({ bad: 1 }).name, '');
  const stWeird = readState(weirdStat);
  assert.equal(stWeird.questBoard.focus.text, '');
  assert.equal(stWeird.questBoard.focus.active, false);
  assert.equal(stWeird.questBoard.aftermath.local.length, 1);
  assert.equal(stWeird.questBoard.items.length, 1);
  assert.doesNotMatch(JSON.stringify(stWeird), /\[object Object\]|\bNaN\b/);

  const protoStat = {
    世界: { 地点: '雾晶港', 时间: '6月-12日' },
    事件: { 任务情报板: { 区域键: '雾晶港', 列表: protoList } },
  };
  const cycledProto = cycleQuestRewardState(protoStat, '__proto__', 1, '原型键任务');
  assert.equal(Object.prototype.hasOwnProperty.call(Object.prototype, '__proto__') && Object.prototype['__proto__']?.[0] !== undefined, false);
  assert.equal(Object.getPrototypeOf(cycledProto.stat['事件']['任务情报板']['已兑现']), Object.prototype);
  assert.equal(Object.prototype.hasOwnProperty.call(cycledProto.stat['事件']['任务情报板']['已兑现'], '__proto__'), true);

  // 无 列表 键时孤儿 意向 / 曾接取 / 已兑现 仍能触发并完成维护
  const orphanStat = {
    世界: { 地点: '雾晶港', 时间: '6月-12日' },
    事件: { 任务情报板: { 区域键: '雾晶港', 意向: ['q_ghost'], 曾接取: ['q_ghost'], 已兑现: { q_ghost: [1] } } },
  };
  assert.equal(hasPendingMaintenance(orphanStat, { chatCount: 2 }), true);
  const orphanMaint = maintainQuestBoard(orphanStat, { chatCount: 2 });
  assert.ok(!orphanMaint.skip);
  assert.equal(Object.keys(orphanMaint.stat['事件']['任务情报板']['已兑现'] || {}).length, 0);

  // 5) 对象型列表 r['id']/r['编号'] 合并 + ignoreQuest + 空白 rawKey
  const aliasStat = {
    世界: { 地点: '雾晶港', 时间: '6月-12日' },
    任务列表: { 港口密令: { 状态: '进行中', 进展: '[6月-12日] 进行中' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        已兑现: { NUM_8: [1] },
        已失效: { inner_alias_id: [2] },
        列表: {
          '  slot_padded ': {
            id: 'inner_alias_id',
            编号: 'NUM_8',
            类别: '支线任务',
            等级: 'D',
            标题: '【支线】港口密令',
            预期收益: ['护符 ×1', '金币 ×50'],
          },
        },
      },
    },
  };
  const stAlias = readState(aliasStat);
  assert.equal(stAlias.questBoard.items[0].rewardItems[0].claimed, true);
  assert.equal(stAlias.questBoard.items[0].rewardItems[1].lost, true);
  const ignoredAlias = ignoreQuest(aliasStat, 'inner_alias_id', '港口密令');
  assert.equal(Object.keys(ignoredAlias.stat['事件']['任务情报板']['列表'] || {}).length, 0);
  assert.equal(Object.keys(ignoredAlias.stat['事件']['任务情报板']['已兑现'] || {}).length, 0);
  assert.equal(Object.keys(ignoredAlias.stat['事件']['任务情报板']['已失效'] || {}).length, 0);

  // 6) commit.js latestSwipeId 跳过末尾 is_system: true 消息并拦截真实楼层 swipe 变更
  const savedGlobals = {
    Mvu: globalThis.Mvu,
    TavernHelper: globalThis.TavernHelper,
    SillyTavern: globalThis.SillyTavern,
    document: globalThis.document,
    getComputedStyle: globalThis.getComputedStyle,
  };
  try {
    let sysChat = [
      { is_user: true, mes: 'u1', swipe_id: 0 },
      { is_user: false, mes: 'a1', swipe_id: 0 },
      { is_user: false, is_system: true, mes: 'sys_note' },
    ];
    let sysStat = {
      主角: {},
      世界: { 地点: '雾晶港', 时间: '6月-12日' },
      事件: { 任务情报板: { 区域键: '雾晶港', 列表: [] } },
    };
    globalThis.document = { getElementById: () => ({ id: 'mes_stop' }) };
    globalThis.getComputedStyle = () => ({ display: 'none' });
    globalThis.TavernHelper = { getLastMessageId: () => sysChat.length - 1, refreshOneMessage: async () => {} };
    globalThis.SillyTavern = { getContext: () => ({ chatId: 'sys_swipe_test', chat: sysChat, saveChat: async () => {} }) };
    let gateResolve;
    const gate = new Promise((r) => { gateResolve = r; });
    globalThis.Mvu = {
      getMvuData: () => ({ stat_data: sysStat }),
      replaceMvuData: async () => { await gate; },
    };
    const pWait = commit((s) => ({ stat: s, done: 'first' }), { redraw: false });
    const pBlocked = commit((s) => ({ stat: { ...s, touched: true }, done: 'second' }), { redraw: false });
    await new Promise((r) => setTimeout(r, 10));
    sysChat[1].swipe_id = 1; // 即使末尾挂着 is_system 消息，也应精准侦测到 chat[1] 切页
    gateResolve();
    const [rWait, rBlocked] = await Promise.all([pWait, pBlocked]);
    assert.equal(rWait.done, 'first');
    assert.match(rBlocked.error || '', /操作期间聊天或最新楼层已变化|已变化|切换|刷新/);
  } finally {
    globalThis.Mvu = savedGlobals.Mvu;
    globalThis.TavernHelper = savedGlobals.TavernHelper;
    globalThis.SillyTavern = savedGlobals.SillyTavern;
    if (savedGlobals.document === undefined) delete globalThis.document;
    else globalThis.document = savedGlobals.document;
    if (savedGlobals.getComputedStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = savedGlobals.getComputedStyle;
  }
});

test('任务日记容器容错与后台数组化自愈：兼容 { "-": {...} }、数字键对象与单条对象', () => {
  const sampleDiary = {
    任务id: 'plot_fengyu_01',
    标题: '星辉平原的折光裂隙与旧纪元星骸',
    类别: '剧情任务',
    区域: '奥古斯提姆帝国',
    日期: '复兴纪元488年-5月-31日',
    结局: '完成（秘库折损止损结案）',
    心情: '欣慰与坦然',
    正文: '一天一夜的星夜兼程，总算赶在今晚大彗星升上天顶前陪西尔维娅回到了镜湖山谷。',
    角注: '有亚伯拉罕家族和宫廷法师这枚联合金印在手，以后办事就更方便了。',
  };

  // 1) MVU 首次对不存在的父路径执行 insert /任务日记/- 生成的 { "-": {...} } 形态
  const dashObjStat = {
    世界: { 地点: '奥古斯提姆帝国', 时间: '复兴纪元488年-5月-31日-22:00' },
    事件: {
      任务情报板: {
        区域键: '奥古斯提姆帝国',
        区域: '奥古斯提姆帝国',
        更新日: '复兴纪元488年-5月-31日',
        任务日记: { '-': sampleDiary },
        列表: [],
      },
    },
  };
  const stDash = readState(dashObjStat);
  assert.equal(stDash.questBoard.diaryCount, 1);
  assert.equal(stDash.questBoard.diaryEntries[0].questId, 'plot_fengyu_01');
  assert.equal(stDash.questBoard.diaryEntries[0].title, '星辉平原的折光裂隙与旧纪元星骸');
  assert.equal(stDash.questBoard.diaryEntries[0].note, sampleDiary.角注);

  // 后台维护应检出并静默修复为标准数组，修复后不再重复触发
  assert.equal(hasPendingMaintenance(dashObjStat), true);
  const maintained = maintainQuestBoard(dashObjStat);
  assert.equal(maintained.skip, undefined);
  assert.equal(Array.isArray(maintained.stat.事件.任务情报板.任务日记), true);
  assert.equal(maintained.stat.事件.任务情报板.任务日记.length, 1);
  assert.equal(maintained.stat.事件.任务情报板.任务日记[0].标题, sampleDiary.标题);
  assert.equal(hasPendingMaintenance(maintained.stat), false);

  // 2) 单条对象形态（忘记套外层数组 []）
  const singleObjStat = {
    世界: { 地点: '奥古斯提姆帝国', 时间: '复兴纪元488年-5月-31日-22:00' },
    事件: { 任务情报板: { 区域键: '奥古斯提姆帝国', 列表: [], 任务日记: sampleDiary } },
  };
  assert.equal(readState(singleObjStat).questBoard.diaryCount, 1);
  const fixedSingle = maintainQuestBoard(singleObjStat);
  assert.equal(Array.isArray(fixedSingle.stat.事件.任务情报板.任务日记), true);
  assert.equal(fixedSingle.stat.事件.任务情报板.任务日记.length, 1);

  // 3) 数字键对象形态（按数字升序还原顺序）
  const numericObjStat = {
    世界: { 地点: '奥古斯提姆帝国', 时间: '复兴纪元488年-5月-31日-22:00' },
    事件: {
      任务情报板: {
        区域键: '奥古斯提姆帝国',
        列表: [],
        任务日记: {
          '1': { 标题: '第二篇日记', 正文: '第二篇正文' },
          '0': { 标题: '第一篇日记', 正文: '第一篇正文' },
        },
      },
    },
  };
  const stNum = readState(numericObjStat);
  assert.equal(stNum.questBoard.diaryCount, 2);
  assert.equal(stNum.questBoard.diaryEntries[0].title, '第一篇日记');
  assert.equal(stNum.questBoard.diaryEntries[1].title, '第二篇日记');
});

test('演进防误杀：取消跨区恶化、时限联动窗口、行动记录与历史活跃日、未过时限与部分兑现禁彻底失败', () => {
  const rewards6 = ['神迹晶核 ×1', '秘法护符 ×1', '调阅许可 ×1', '帝冕币 ×300万', '稳流护符 ×2', '协会声望 +20'];
  const rewards3 = ['秘银徽记 ×1', '商路特许 ×1', '金币 ×400'];

  // 1) 精准复现玩家反馈：6/19 接取、6/22 更新日、6/24 无日期前缀行动记录、8/1 时限，6/29 从艾瑟尼亚省返铁炉堡
  const bugStat = {
    世界: { 地点: '巨龙山脉-铁炉堡-星穹回廊', 时间: '复兴纪元488年-6月-29日-11:00' },
    任务列表: {
      '北境云海裂隙余波追索（个人）': {
        状态: '进行中',
        行动记录: '北上寒脊风标塔查清磁偏，在白雾石坪斩杀占巢雄狮王并稳固裂隙喷流，已返铁炉堡等待协会上报回信。',
      },
    },
    事件: {
      任务情报板: {
        区域键: '艾瑟尼亚省',
        区域: '艾瑟尼亚省',
        更新日: '复兴纪元488年-6月-22日',
        列表: [
          {
            id: 'plot_01',
            类别: '剧情任务',
            等级: 'A',
            标题: '北境云海裂隙余波追索',
            方式: '调查',
            时限: '复兴纪元488年8月1日',
            摘要: '核实碎冕冰脊东北高空异常高频波动。',
            真相: '【灾变探索】引渡天轨松动引发裂隙余烬泄压。',
            预期收益: rewards6,
            更新日: '复兴纪元488年-6月-22日',
          },
          { id: 'q2', 类别: '本地主线', 等级: 'B', 标题: '铁砧商路风波', 方式: '周旋', 预期收益: rewards3 },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '核查风标塔', 方式: '委托', 预期收益: ['矿石 ×2', '金币 ×120'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '补给运送', 方式: '委托', 预期收益: ['药水 ×2', '金币 ×80'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '抄录观测表', 方式: '委托', 预期收益: ['纸卷 ×1', '金币 ×60'] },
        ],
      },
    },
  };
  const bugChat = [
    {
      is_user: false,
      variables: [{
        stat_data: {
          世界: { 地点: '艾瑟尼亚省', 时间: '复兴纪元488年-6月-19日-09:00' },
          任务列表: { '北境云海裂隙余波追索（个人）': { 状态: '进行中', 行动记录: '在观星台接下委托。' } },
          事件: { 任务情报板: { 区域: '艾瑟尼亚省', 列表: bugStat.事件.任务情报板.列表 } },
        },
      }],
    },
    {
      is_user: false,
      variables: [{
        stat_data: {
          世界: { 地点: '艾瑟尼亚省-白雾石坪', 时间: '复兴纪元488年-6月-24日-18:00' },
          任务列表: { '北境云海裂隙余波追索（个人）': { 状态: '进行中', 行动记录: bugStat.任务列表['北境云海裂隙余波追索（个人）'].行动记录 } },
          事件: { 任务情报板: { 区域: '艾瑟尼亚省', 列表: bugStat.事件.任务情报板.列表 } },
        },
      }],
    },
    {
      is_user: false,
      variables: [{
        stat_data: {
          世界: { 地点: '巨龙山脉-铁炉堡', 时间: '复兴纪元488年-6月-28日-20:00' },
          任务列表: { '北境云海裂隙余波追索（个人）': { 状态: '进行中', 行动记录: bugStat.任务列表['北境云海裂隙余波追索（个人）'].行动记录 } },
          事件: { 任务情报板: { 区域: '艾瑟尼亚省', 列表: bugStat.事件.任务情报板.列表 } },
        },
      }],
    },
  ];
  const bugOutWithChat = renderEjs(bugStat, { chat: bugChat });
  assertCleanOutput(bugOutWithChat, 'bug-repro-with-chat');
  assert.doesNotMatch(bugOutWithChat, /待演进:/, '跨区回城且距离 6/24 仅 5 天、时限 8/1，绝不应触发待演进');
  assert.doesNotMatch(bugOutWithChat, /本步演进：彻底失败|本步竞速揭晓：彻底失败/, '绝不应误触发彻底失败');
  const bugOutNoChat = renderEjs(bugStat);
  assertCleanOutput(bugOutNoChat, 'bug-repro-no-chat');
  assert.doesNotMatch(bugOutNoChat, /待演进:/, '即使无历史 chat，距离 6/22 仅 7 天且时限剩 33 天(>14天窗口=10天)，也不应触发待演进');
  // 前端 state.js 也应正确读取 行动记录
  const qbUi = questBoardState(bugStat);
  assert.match(qbUi.items[0].progress, /白雾石坪/);

  // 2) 普通剧情时限联动窗口（daysLeft > 14 -> 10 天；daysLeft <= 14 -> 5 天）与未过时限禁 failClose
  const makeStoryStat = ({ day, deadline, progressDay, lost = [], claimed = [] }) => ({
    世界: { 地点: '铁炉堡', 时间: `复兴纪元488年-${day}-10:00` },
    任务列表: { '北境追索': { 状态: '进行中', 进展: `[${progressDay}] 暂作休整` } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: `复兴纪元488年-${progressDay}`,
        ...(lost.length ? { 已失效: { q1: lost } } : {}),
        ...(claimed.length ? { 已兑现: { q1: claimed } } : {}),
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'A', 标题: '北境追索', 方式: '调查', ...(deadline ? { 时限: deadline } : {}), 预期收益: rewards6, 更新日: `复兴纪元488年-${progressDay}` },
          { id: 'q2', 类别: '本地主线', 等级: 'B', 标题: '铁砧商路', 方式: '周旋', 预期收益: rewards3 },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '清理路障', 方式: '委托', 预期收益: ['矿石 ×1', '金币 ×90'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '送达书信', 方式: '委托', 预期收益: ['药水 ×1', '金币 ×60'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '采集冰苔', 方式: '委托', 预期收益: ['草药 ×2', '金币 ×50'] },
        ],
      },
    },
  });
  // 剩 32 天(>14)：搁置 9 天不触发，搁置 10 天触发
  assert.doesNotMatch(renderEjs(makeStoryStat({ day: '6月-29日', deadline: '复兴纪元488年8月1日', progressDay: '6月-20日' })), /待演进:/);
  assert.match(renderEjs(makeStoryStat({ day: '6月-30日', deadline: '复兴纪元488年8月1日', progressDay: '6月-20日' })), /待演进:已搁置 10 天/);
  // 剩 10 天(<=14)：搁置 5 天触发
  assert.match(renderEjs(makeStoryStat({ day: '6月-25日', deadline: '复兴纪元488年7月5日', progressDay: '6月-20日' })), /待演进:已搁置 5 天/);
  // 未过时限（剩 20 天）即使已失 5 栏只剩最后 1 栏，也绝不 failClose，输出 止损警示 且无 失效Patch
  const outBeforeDeadlineEdge = renderEjs(makeStoryStat({ day: '6月-30日', deadline: '复兴纪元488年7月20日', progressDay: '6月-20日', lost: [1, 2, 3, 4, 5] }));
  assertCleanOutput(outBeforeDeadlineEdge, 'before-deadline-warning');
  assert.match(outBeforeDeadlineEdge, /本步演进（止损警示）：局势已到止损边缘但未过时限，暂不新增失效栏位，不触发彻底失败/);
  assert.doesNotMatch(outBeforeDeadlineEdge, /彻底失败（剩余全失效/);
  const q1WarnLine = outBeforeDeadlineEdge.split('\n').find((l) => l.includes('[q1｜'));
  assert.doesNotMatch(q1WarnLine || '', /｜失效Patch：/);
  // 已过时限（8/2 > 8/1）且 claimedCount === 0 且仅剩最后 1 栏：正常触发 已过时限 + 彻底失败
  const outAfterDeadline = renderEjs(makeStoryStat({ day: '8月-2日', deadline: '复兴纪元488年8月1日', progressDay: '7月-30日', lost: [1, 2, 3, 4, 5] }));
  assertCleanOutput(outAfterDeadline, 'after-deadline-fail');
  assert.match(outAfterDeadline, /待演进:已过时限/);
  assert.match(outAfterDeadline, /本步演进：彻底失败（剩余全失效：\[6\]/);

  // 3) 【多方竞速】全面取消跨区秒扣 + 时限联动（daysLeft > 10 放宽 +1 天）+ 已兑现禁 failClose
  const makeRaceStat = ({ loc = '铁炉堡', boardLoc = '铁炉堡', day = '6月-22日', deadline = '', progressDay = '6月-20日', claimed = [], staged = null, cat = '本地主线' }) => ({
    世界: { 地点: loc, 时间: `复兴纪元488年-${day}-10:00` },
    任务列表: { '秘库争先': { 状态: '进行中', 进展: `[${progressDay}] 正在追查线索` } },
    事件: {
      任务情报板: {
        区域键: boardLoc,
        区域: boardLoc,
        更新日: `复兴纪元488年-${progressDay}`,
        ...(claimed.length ? { 已兑现: { r1: claimed } } : {}),
        ...(staged ? { 竞速暂存: { r1: staged } } : {}),
        列表: [
          { id: 'r1', 类别: cat, 等级: 'B', 标题: '秘库争先', 方式: '探索', ...(deadline ? { 时限: deadline } : {}), 真相: '【多方竞速】三支探险队争抢先手。', 预期收益: cat === '剧情任务' ? rewards6 : rewards3, 更新日: `复兴纪元488年-${progressDay}` },
          { id: 'q2', 类别: '剧情任务', 等级: 'A', 标题: '远方星裂', 方式: '调查', 预期收益: rewards6 },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '寻回货箱', 方式: '委托', 预期收益: ['矿石 ×1', '金币 ×90'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '修补石阶', 方式: '委托', 预期收益: ['药水 ×1', '金币 ×60'] },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '送信北门', 方式: '委托', 预期收益: ['草药 ×1', '金币 ×50'] },
        ],
      },
    },
  });
  // 跨区离开 1 天不触发 竞速跨区
  const raceRelocateOut = renderEjs(makeRaceStat({ loc: '星光城', boardLoc: '铁炉堡', day: '6月-21日', progressDay: '6月-20日' }));
  assertCleanOutput(raceRelocateOut, 'race-no-cross-region');
  assert.doesNotMatch(raceRelocateOut, /待演进:竞速跨区/);
  assert.doesNotMatch(raceRelocateOut, /待演进:/);
  // 本地竞速剩 15 天(>10)：2 天不触发，3 天触发；剩 6 天(<=10)：2 天触发
  assert.doesNotMatch(renderEjs(makeRaceStat({ day: '6月-22日', deadline: '复兴纪元488年7月7日', progressDay: '6月-20日' })), /待演进:/);
  assert.match(renderEjs(makeRaceStat({ day: '6月-23日', deadline: '复兴纪元488年7月7日', progressDay: '6月-20日' })), /待演进:竞速搁置 3 天/);
  assert.match(renderEjs(makeRaceStat({ day: '6月-22日', deadline: '复兴纪元488年6月28日', progressDay: '6月-20日' })), /待演进:竞速搁置 2 天/);
  // 跨城老存档剧情竞速剩 15 天(>10)：3 天不触发，4 天触发
  assert.doesNotMatch(renderEjs(makeRaceStat({ cat: '剧情任务', day: '6月-23日', deadline: '复兴纪元488年7月8日', progressDay: '6月-20日' })), /待演进:/);
  assert.match(renderEjs(makeRaceStat({ cat: '剧情任务', day: '6月-24日', deadline: '复兴纪元488年7月8日', progressDay: '6月-20日' })), /待演进:竞速搁置 4 天/);
  // 竞速已兑现过栏位时，即使暂存带 待失败结案 揭晓也绝不触发彻底失败
  const raceClaimedFlush = renderEjs(makeRaceStat({
    day: '6月-21日',
    progressDay: '6月-20日',
    claimed: [3],
    staged: { 标题: '秘库争先', 最近演化日: '复兴纪元488年-6月-21日', 待失效: [1, 2], 待揭晓风声: '对手抢先一步', 待失败结案: true },
  }));
  assertCleanOutput(raceClaimedFlush, 'race-claimed-no-fail');
  assert.match(raceClaimedFlush, /本步竞速揭晓（竞速揭晓）：转入公开失效/);
  const r1FlushLine = raceClaimedFlush.split('\n').find((l) => l.includes('[r1｜'));
  assert.doesNotMatch(r1FlushLine || '', /彻底失败/);

  // 4) 双条目模型提示词均包含等回信/交割豁免（含 plot 侧竞速风声）与多方竞速短时限指引，且无古风/略写回潮
  const wbJson = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotAdv = renderEjs(makeStoryStat({ day: '6月-25日', deadline: '复兴纪元488年7月5日', progressDay: '6月-20日' }), { source: wbJson.entries['0'].content });
  const updAdv = renderEjs(makeStoryStat({ day: '6月-25日', deadline: '复兴纪元488年7月5日', progressDay: '6月-20日' }), { source: wbJson.entries['1'].content });
  const plotRaceAdv = renderEjs(makeRaceStat({ day: '6月-22日', deadline: '复兴纪元488年6月28日', progressDay: '6月-20日' }), { source: wbJson.entries['0'].content });
  assert.match(plotAdv, /正在等待委托方审核回信或领取报酬交割，跳过本条演进与失败提示/);
  assert.match(updAdv, /核对: 如果某条待演进任务近期仍在推进、正在跨城前往目标地，或主目标已达成、正在等待委托方审核回信或领取报酬交割，跳过该条演进与失败处理/);
  assert.match(plotRaceAdv, /竞速风声: 如果近期仍在推进、正在赶往目标地，或主目标已达成、正在等待委托方审核回信或领取报酬交割，跳过本条提示/);
  const initGen = renderEjs({
    世界: { 地点: '铁炉堡_1', 时间: '复兴纪元488年-6月-1日' },
    事件: {},
  });
  assert.match(initGen, /条件字段（`时限`）: 仅当存在明确外部截止节点.*常规任务省略 `时限` 键；同批带 `时限` 的总数控制在 0~2 条/);
  assert.doesNotMatch(initGen, /本轮本地主线推荐/);
  const plotRaceWindow = renderEjs(makeRaceStat({ day: '6月-21日', deadline: '复兴纪元488年6月28日', progressDay: '6月-20日' }), { source: wbJson.entries['0'].content });
  assert.match(plotRaceWindow, /竞速窗口:.*秘库争先.*不写出具体天数上限/);
  assert.match(plotRaceWindow, /戏剧骨架: 【多方竞速】/);
  for (const sample of [plotAdv, updAdv, plotRaceAdv, plotRaceWindow, initGen]) {
    assert.doesNotMatch(sample, /若正文|剩超|假宽裕|放宽至|尚未过时限|长期无人过问|确认确实|借故/);
  }
});

test('预约重扫取消：普通核心退还 FP、null 核心恢复免费次数与原上次重扫日、兼容老存档且过期不可退', () => {
  // 1) 普通核心：扣 100 FP 预约 -> 取消原路退回 100 FP 且允许重新预约
  const baseStat = {
    命运点数: 250,
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-6月-10日-10:00' },
    事件: { 任务情报板: { 区域键: '白石镇', 区域: '白石镇', 列表: [] } },
  };
  const reqNormal = requestQuestRescan(baseStat, 10, 12);
  assert.ok(!reqNormal.error);
  assert.strictEqual(reqNormal.stat['命运点数'], 150);
  assert.strictEqual(reqNormal.stat['事件']['任务情报板']['待重扫']['花费FP'], 100);
  assert.equal(questBoardState(reqNormal.stat, { floor: 10, chatCount: 12 }).rescanPending, true);

  // 哪怕取消时误传 nullCore: true，仍按待重扫记录的 花费FP 退还 FP
  const cancelNormal = cancelQuestRescan(reqNormal.stat, 10, 12, { nullCore: true });
  assert.ok(!cancelNormal.error);
  assert.strictEqual(cancelNormal.stat['命运点数'], 250);
  assert.equal(cancelNormal.stat['事件']['任务情报板']['待重扫'], undefined);
  assert.equal(questBoardState(cancelNormal.stat, { floor: 10, chatCount: 12 }).rescanPending, false);
  assert.match(cancelNormal.done, /退还 100 FP/);

  // 取消后已无待重扫，再次取消报错且不重复加 FP
  const dupCancel = cancelQuestRescan(cancelNormal.stat, 10, 12);
  assert.ok(dupCancel.error);

  // 2) 过期/已随 AI 回复消费的待重扫禁止取消与退费
  const aiTailChat = [{ is_user: true, is_system: false, mes: 'hi' }, { is_user: false, is_system: false, mes: 'ok' }];
  const expiredCancel = cancelQuestRescan(reqNormal.stat, 11, 13, { chat: aiTailChat });
  assert.ok(expiredCancel.error, '已随下一轮 AI 回复生效的重扫不得再退费');

  // 3) null 核心首次免费预约 -> 取消清除当日 上次重扫日，恢复今日免费资格
  const reqFree = requestQuestRescan(baseStat, 10, 12, { nullCore: true });
  assert.ok(!reqFree.error);
  assert.strictEqual(reqFree.stat['命运点数'], 250);
  assert.equal(reqFree.stat['事件']['任务情报板']['上次重扫日'], '复兴纪元488年-6月-10日');
  assert.equal(questBoardState(reqFree.stat, { floor: 10, chatCount: 12, nullCore: true }).rescanCooldownToday, true);
  const cancelFree = cancelQuestRescan(reqFree.stat, 10, 12, { nullCore: true });
  assert.ok(!cancelFree.error);
  assert.strictEqual(cancelFree.stat['命运点数'], 250);
  assert.equal(cancelFree.stat['事件']['任务情报板']['上次重扫日'], undefined);
  assert.equal(questBoardState(cancelFree.stat, { floor: 10, chatCount: 12, nullCore: true }).rescanCooldownToday, false);
  assert.match(cancelFree.done, /今日免费次数已恢复/);

  // 4) null 核心昨日曾重扫 -> 今日预约后取消应还原昨日 上次重扫日
  const prevDayStat = {
    命运点数: 250,
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-6月-10日-10:00' },
    事件: { 任务情报板: { 区域键: '白石镇', 区域: '白石镇', 上次重扫日: '复兴纪元488年-6月-9日', 列表: [] } },
  };
  const reqFree2 = requestQuestRescan(prevDayStat, 10, 12, { nullCore: true });
  assert.equal(reqFree2.stat['事件']['任务情报板']['上次重扫日'], '复兴纪元488年-6月-10日');
  const cancelFree2 = cancelQuestRescan(reqFree2.stat, 10, 12, { nullCore: true });
  assert.equal(cancelFree2.stat['事件']['任务情报板']['上次重扫日'], '复兴纪元488年-6月-9日');

  // 5) 兼容升级前旧版 待重扫（不含 花费FP / 免费重扫 元数据）
  const legacyNormalStat = {
    命运点数: 150,
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-6月-10日-10:00' },
    事件: { 任务情报板: { 区域键: '白石镇', 区域: '白石镇', 待重扫: { 楼层: '10', 消息数: '12' }, 列表: [] } },
  };
  const cancelLegacyNormal = cancelQuestRescan(legacyNormalStat, 10, 12, { nullCore: false });
  assert.ok(!cancelLegacyNormal.error);
  assert.strictEqual(cancelLegacyNormal.stat['命运点数'], 250);

  const legacyFreeStat = {
    命运点数: 250,
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-6月-10日-10:00' },
    事件: { 任务情报板: { 区域键: '白石镇', 区域: '白石镇', 上次重扫日: '复兴纪元488年-6月-10日', 待重扫: { 楼层: '10', 消息数: '12' }, 列表: [] } },
  };
  const cancelLegacyFree = cancelQuestRescan(legacyFreeStat, 10, 12, { nullCore: true });
  assert.ok(!cancelLegacyFree.error);
  assert.strictEqual(cancelLegacyFree.stat['命运点数'], 250);
  assert.equal(cancelLegacyFree.stat['事件']['任务情报板']['上次重扫日'], undefined);

  // 6) panel.js 与 panel.css 已接入取消按钮与 pending 样式
  const panelJs = readPanelSources();
  const panelCss = readPanelCss();
  assert.match(panelJs, /cancelQuestRescan/);
  assert.match(panelJs, /取消预约重扫/);
  assert.match(panelCss, /\.qh-btn--seal\.is-pending/);
});

test('三类事件链兼容（主线事件感知礼让、<event> 优先级豁免、松散事件链免骨架/空收益、紫色徽章与暗色高对比 CSS）', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotSrc = dual.entries['0'].content;
  const updateSrc = dual.entries['1'].content;

  // 1) 主线事件进行中（事件.开启=true）：自动暂停搁置演进与因果引爆，且允许任务日记、不抢主线戏
  const mainEvStat = {
    主角: { 等级: 5 },
    世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-25日' },
    任务列表: {
      '边城密信': { 状态: '进行中', 进展: '[复兴纪元488年-6月-10日] 尚未出发。' },
      '关于我战败后被血族女王变成女儿的那些事': { 状态: '进行中', 进展: '道中遭遇血族斥候。' },
    },
    事件: {
      开启: true,
      结束: false,
      标题: '关于我战败后被血族女王变成女儿的那些事',
      阶段: '道中',
      信号: ['SEED_INIT'],
      任务情报板: {
        区域键: '瓦伦蒂亚',
        区域: '瓦伦蒂亚',
        更新日: '复兴纪元488年-6月-10日',
        区域访问日: { 瓦伦蒂亚: '复兴纪元488年-6月-10日' },
        导演状态: {
          待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '印章纹路异常', 写入日: '复兴纪元488年-6月-10日', 触发后消息数: 1, 过期消息数: 99 }],
        },
        列表: [
          { id: 'st1', 类别: '剧情任务', 等级: 'B', 标题: '边城密信', 方式: '调查', 摘要: '追查失踪密信。', 预期收益: ['1', '2', '3', '4', '5', '6'], 更新日: '复兴纪元488年-6月-10日' },
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '采草药', 方式: '委托', 摘要: '采草药。', 预期收益: ['1', '2'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '修水车', 方式: '委托', 摘要: '修水车。', 预期收益: ['1', '2'] },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '送面粉', 方式: '委托', 摘要: '送面粉。', 预期收益: ['1', '2'] },
          { id: 's4', 类别: '支线任务', 等级: 'D', 标题: '清地鼠', 方式: '委托', 摘要: '清地鼠。', 预期收益: ['1', '2'] },
        ],
      },
    },
  };
  const chatLong = Array.from({ length: 10 }, (_, i) => ({ is_user: i % 2 === 0, mes: '继续推进主线' }));
  const plotMainEv = renderEjs(mainEvStat, { chat: chatLong, lastUserMessageId: 9, source: plotSrc });
  const updMainEv = renderEjs(mainEvStat, { chat: chatLong, lastUserMessageId: 9, source: updateSrc });
  assert.match(plotMainEv, /主线事件优先: 当前正在进行世界书主线事件「关于我战败后被血族女王变成女儿的那些事」（当前阶段：道中）/);
  assert.doesNotMatch(plotMainEv, /剧情演进:|异常细节:/, '主线事件进行中应暂停搁置演进与因果引爆');
  assert.doesNotMatch(updMainEv, /剧情演进:|因果引爆:/, '变量更新条在主线事件期间同样应暂停搁置演进与因果引爆');
  assert.match(updMainEv, /以 `<event>` 指令为准，暂缓搁置演进与因果引爆/);
  assert.doesNotMatch(updMainEv, /存在 `<event>` 时，原事件的规则、专属奖励与变量写入优先/, '主线事件轮协议不再与同步句重复双写 <event> 优先');
  assert.match(updMainEv, /禁止整块覆写 `\/事件`|禁止对 `\/事件` 执行 insert 或 replace/, '仍严守不覆写 /事件 保护红线以兼容 事件.信号');
  assert.match(updMainEv, /任务日记:/, '主线事件期间应保持任务日记规则可用');
  assert.doesNotMatch(plotMainEv, /\*\*[^*]+\*\*/, 'plot 仍应保持 0 加粗');

  // 主线事件结束后（开启=false）：自动恢复搁置演进与因果引爆
  const endedEvStat = JSON.parse(JSON.stringify(mainEvStat));
  endedEvStat.事件.开启 = false;
  endedEvStat.事件.结束 = true;
  delete endedEvStat.任务列表['关于我战败后被血族女王变成女儿的那些事'];
  const plotAfterEnd = renderEjs(endedEvStat, { chat: chatLong, lastUserMessageId: 9, source: plotSrc });
  assert.doesNotMatch(plotAfterEnd, /主线事件优先:/);
  assert.match(plotAfterEnd, /剧情演进:|异常细节:/, '主线事件结束后应恢复搁置演进或因果引爆');

  // 2) 仅松散【事件链】任务活跃时：输出事件链豁免且不误触支线节奏、骨架折损与收益边界
  const chainOnlyStat = {
    主角: { 等级: 5 },
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-25日' },
    任务列表: { '群星遗迹': { 状态: '进行中', 进展: '[复兴纪元488年-6月-10日] 刚拿到钥匙。' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-10日',
        区域访问日: { 雾晶港: '复兴纪元488年-6月-10日' },
        列表: [
          { id: 'ec1', 类别: '剧情任务', 等级: 'B', 标题: '【事件链】群星遗迹', 方式: '调查', 摘要: '星海残片异动。', 真相: '【事件链】按星海事件链推进。', 预期收益: [], 更新日: '复兴纪元488年-6月-10日' },
          { id: 's1', 类别: '支线任务', 等级: 'D', 标题: '送盐', 方式: '委托', 摘要: '送盐。', 预期收益: ['1', '2'] },
          { id: 's2', 类别: '支线任务', 等级: 'D', 标题: '修灯', 方式: '委托', 摘要: '修灯。', 预期收益: ['1', '2'] },
          { id: 's3', 类别: '支线任务', 等级: 'D', 标题: '巡夜', 方式: '委托', 摘要: '巡夜。', 预期收益: ['1', '2'] },
          { id: 's4', 类别: '支线任务', 等级: 'D', 标题: '送信', 方式: '委托', 摘要: '送信。', 预期收益: ['1', '2'] },
        ],
      },
    },
  };
  const plotChainOnly = renderEjs(chainOnlyStat, { source: plotSrc });
  const updChainOnly = renderEjs(chainOnlyStat, { source: updateSrc });
  assert.match(plotChainOnly, /事件链豁免:/);
  assert.match(plotChainOnly, /\[ec1｜剧情任务｜事件链｜B级｜已接取:群星遗迹\] 群星遗迹/);
  assert.doesNotMatch(plotChainOnly, /支线任务限本区单点闭环|波折节拍:|收益边界:|待演进:/, '纯事件链活跃时不得误注入支线节奏、骨架波折、收益边界与搁置演进');
  assert.match(updChainOnly, /\[ec1｜剧情任务｜事件链｜B级｜已接取:群星遗迹\]/);
  assert.doesNotMatch(updChainOnly, /推进与兑现:|折损与失效:|｜失效Patch：/, '纯事件链活跃时 update 不得注入折损与条目级失效Patch');

  // 3) 前端 readState：主线事件未写入 /任务列表 时自动合成只读事件链卡；已写入时合并标记不重复；stripQuestBackendTags 剥离【事件链】
  assert.equal(stripQuestBackendTags('【事件链】群星遗迹'), '群星遗迹');
  const pureMainEvStat = {
    世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-25日' },
    事件: {
      开启: true,
      结束: false,
      标题: '关于我战败后被血族女王变成女儿的那些事',
      阶段: '道中',
    },
  };
  const pureSt = readState(pureMainEvStat);
  assert.equal(pureSt.questBoard.items.length, 1);
  assert.equal(pureSt.questBoard.items[0].isEventChain, true);
  assert.equal(pureSt.questBoard.items[0].fromFormalOnly, true);
  assert.equal(pureSt.questBoard.items[0].rank, '事件链');
  assert.equal(pureSt.questBoard.items[0].guide, '道中');
  assert.equal(pureSt.questBoard.items[0].expectedSlots, 0);

  const mergedSt = readState(mainEvStat);
  const bloodItems = mergedSt.questBoard.items.filter((x) => x.title.includes('血族女王'));
  assert.equal(bloodItems.length, 1, '已在 /任务列表 的主线事件应合并标记，不重复展示两张卡');
  assert.equal(bloodItems[0].isEventChain, true);
  assert.equal(bloodItems[0].eventStage, '道中');

  // 4) 前端空收益事件链 UI 渲染与暗色亮紫样式存在性校验
  const prevDoc = globalThis.document;
  try {
    const mkEl = (tag) => ({
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      children: [],
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = String(v); },
      appendChild(x) { if (x) this.children.push(x); return x; },
      append(...xs) { xs.filter(Boolean).forEach((x) => this.children.push(typeof x === 'string' ? { textContent: x, children: [] } : x)); },
    });
    globalThis.document = { createElement: mkEl, createTextNode: (t) => ({ textContent: String(t), children: [] }) };
    const collectText = (n) => `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`;
    const chainBox = renderQuestRewardsBox(pureSt.questBoard.items[0]);
    const boxTxt = collectText(chainBox);
    assert.match(boxTxt, /预期收益 · 随事件链揭晓/);
    assert.match(boxTxt, /阶段报酬与最终收获以事件链实际推进为准/);
  } finally {
    globalThis.document = prevDoc;
  }
  const panelCss = readPanelCss();
  assert.match(panelCss, /\.qh-qbadge--chain\s*\{/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--chain\s*\{[^}]*#e7ceff/i, '暗色主题应使用高明度亮紫事件链徽章');
});

test('重扫防呆：null核心缺失世界时间报错阻断、生成中占位楼保持重扫进行态且 generating() 支持宿主信号兜底', () => {
  // 1) null核心缺失世界时间时拒绝静默跳过冷却，明确提示用户检查变量
  const noDayStat = {
    主角: { 姓名: '测试者' },
    命运点数: 0,
    世界: { 地点: '', 时间: '' },
    事件: { 任务情报板: { 列表: [] } },
  };
  const blocked = requestQuestRescan(noDayStat, 2, 3, { nullCore: true });
  assert.match(blocked.error || '', /世界时间/);
  assert.equal(blocked.stat, undefined);
  assert.equal(noDayStat['事件']['任务情报板']['待重扫'], undefined);

  // 2) 流式回复推入占位楼（atCount + 2, assistant）时，生成中 rescanInFlight=true，生成结束回落 false
  const normalStat = {
    主角: { 姓名: '测试者' },
    命运点数: 200,
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-10日-09:00' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [] } },
  };
  const req = requestQuestRescan(normalStat, 3, 4, { nullCore: true });
  assert.ok(!req.error);
  const pending = req.stat['事件']['任务情报板']['待重扫'];
  const userSentChat5 = Array.from({ length: 5 }, (_, i) => ({ is_user: i === 4, is_system: false, mes: 'x' }));
  const streamingPlaceholderChat6 = [
    ...userSentChat5,
    { is_user: false, is_system: false, mes: '' },
  ];
  const nextTurnChat7 = [
    ...streamingPlaceholderChat6,
    { is_user: true, is_system: false, mes: 'next' },
  ];

  // 发消息后生成中（C+1, user）
  assert.equal(rescanInFlight(pending, { chat: userSentChat5, generating: true }), true);
  // 流式占位楼已进入 chat（C+2, assistant）：rescanFresh 已 false，但 generating=true 时 rescanInFlight 为 true
  assert.equal(rescanFresh(pending, { chat: streamingPlaceholderChat6 }), false);
  assert.equal(rescanInFlight(pending, { chat: streamingPlaceholderChat6, generating: true }), true);
  assert.equal(
    questBoardState(req.stat, { chat: streamingPlaceholderChat6, nullCore: true, generating: true }).rescanInFlight,
    true,
  );
  // 回复结束（generating=false）后退出进行态
  assert.equal(rescanInFlight(pending, { chat: streamingPlaceholderChat6, generating: false }), false);
  assert.equal(
    questBoardState(req.stat, { chat: streamingPlaceholderChat6, nullCore: true, generating: false }).rescanInFlight,
    false,
  );
  // 已进入后续下一轮（C+3）即使 generating=true 也不再算本次重扫进行中
  assert.equal(rescanInFlight(pending, { chat: nextTurnChat7, generating: true }), false);

  // 3) generating() 在 #mes_stop 不可见时仍能通过 SillyTavern 上下文与流式处理器兜底识别
  const saved = {
    document: globalThis.document,
    getComputedStyle: globalThis.getComputedStyle,
    SillyTavern: globalThis.SillyTavern,
    is_send_press: globalThis.is_send_press,
    streamingProcessor: globalThis.streamingProcessor,
  };
  try {
    globalThis.document = { getElementById: () => ({ id: 'mes_stop' }) };
    globalThis.getComputedStyle = () => ({ display: 'none' });
    delete globalThis.is_send_press;
    delete globalThis.streamingProcessor;

    globalThis.SillyTavern = { getContext: () => ({ isGenerating: true }) };
    assert.equal(generating(), true);

    globalThis.SillyTavern = { getContext: () => ({ isGenerating: false, is_send_press: true }) };
    assert.equal(generating(), true);

    // 无明确空闲信号时，支持通过 ctx.streamingProcessor 与 window.streamingProcessor 兜底识别活跃流
    globalThis.SillyTavern = { getContext: () => ({ streamingProcessor: { isFinished: false } }) };
    assert.equal(generating(), true);
    globalThis.SillyTavern = { getContext: () => ({ streamingProcessor: { isFinished: false, isStopped: true } }) };
    assert.equal(generating(), false, '手动停止/中止的流处理器不得死锁 generating()');

    globalThis.SillyTavern = { getContext: () => ({}) };
    globalThis.streamingProcessor = { isFinished: false };
    assert.equal(generating(), true);
    globalThis.streamingProcessor = { isFinished: false, isStopped: true };
    assert.equal(generating(), false, 'window.streamingProcessor.isStopped=true 不得误判生成中');
    globalThis.streamingProcessor = { isFinished: false, isAborted: true };
    assert.equal(generating(), false, 'window.streamingProcessor.isAborted=true 不得误判生成中');
    globalThis.streamingProcessor = { isFinished: false, abortController: { signal: { aborted: true } } };
    assert.equal(generating(), false, '已 abort 的 abortController 不得误判生成中');

    // H1 回归：宿主明确复位空闲态时，残留的 isFinished:false 流对象不得覆盖为空闲死锁
    globalThis.SillyTavern = { getContext: () => ({ isGenerating: false, is_send_press: false }) };
    globalThis.streamingProcessor = { isFinished: false };
    assert.equal(generating(), false, '宿主明确复位空闲态时不得被残留 streamingProcessor 锁死');

    globalThis.streamingProcessor = { isFinished: true };
    assert.equal(generating(), false);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  }

  // 4) panel.js 透传 generating 并渲染生成中按钮与横幅
  const panelSrc = readPanelSources();
  assert.match(panelSrc, /generating:\s*generating\(\)/);
  assert.match(panelSrc, /if\s*\(qb\.rescanInFlight\)[\s\S]*?重扫生成中…/);
  assert.match(panelSrc, /地区情报重扫正在随当前 AI 回复生成中/);
});

test('间章静默冷却前后端联动、防无限串联、休整保护与小队协作规则回归', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const antiArchaicRe = /严禁|务必|切勿|专案队长|不限制队友|允许队友|硬拖|结清|见好就收|顺手帮手|跨国专案|拦路兜售|兜售|接活|闲逛|凑上前|套高|囤积|轻描淡写|向上嵌套|依各自|确需|未了痕迹/;

  // 1) 途径 A（sweepClosedQuests）与途径 B（captureAiRemovedReceipts）在剧情任务结案时写入间章；本地主线/支线不写入；同轮多结案取 max 不叠加
  assert.equal(DATA.questBoard.interludeMessages, 6);
  const sweepMixStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    任务列表: {
      古矿暗流: { 状态: '已完成' },
      酒馆纠纷: { 状态: '已完成' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { id: 'q_s1', 类别: '剧情任务', 等级: 'B', 标题: '古矿暗流', 真相: '【悬疑反转】旧矿脉异变｜后续引信：矿道深处仍有渗液', 预期收益: ['1', '2', '3', '4', '5', '6'] },
          { id: 'q_l1', 类别: '本地主线', 等级: 'C', 标题: '酒馆纠纷', 真相: '【契约追索】账册纠葛', 预期收益: ['1', '2', '3'] },
        ],
      },
    },
  };
  const sweptA = sweepClosedQuests(sweepMixStat, { chatCount: 10 }).stat;
  const dirA = sweptA['事件']['任务情报板']['导演状态'];
  assert.equal(dirA['间章至消息数'], 16, '剧情任务结案应写入 chatCount + 6 的间章冷却');
  assert.equal(dirA['待引爆'][0]['触发后消息数'], '16', '同轮留种待引爆的触发阈值不得早于间章结束');

  // 仅本地主线结案不开启间章
  const localOnlySwept = sweepClosedQuests({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    任务列表: { 酒馆纠纷: { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [{ id: 'q_l1', 类别: '本地主线', 等级: 'C', 标题: '酒馆纠纷', 真相: '【契约追索】账册纠葛', 预期收益: ['1', '2', '3'] }],
      },
    },
  }, { chatCount: 10 }).stat;
  assert.equal(localOnlySwept['事件']['任务情报板']['导演状态'], undefined);

  // 途径 B：AI 直接将剧情任务从板上移出并标已完成，captureAiRemovedReceipts 同步开启间章并顺延未过期的已有待引爆（不复活已过期引信）
  const prevStoryBoard = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    任务列表: { 失落的星盘: { 状态: '进行中', 进展: '接近塔顶' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [{ id: 'q_s2', 类别: '剧情任务', 等级: 'B', 标题: '失落的星盘', 方式: '调查', 预期收益: ['史诗星盘 ×1', '2', '3', '4', '5', '6'] }],
      },
    },
  };
  const curAiRemoved = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    任务列表: { 失落的星盘: { 状态: '已完成', 进展: '已交还星盘' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        导演状态: {
          待引爆: [
            { 标题: '未过期旧引信', 类型: '因果后续', 引信: '码头船票', 触发后消息数: '21', 过期消息数: '25' },
            { 标题: '已过期旧引信', 类型: '因果后续', 引信: '陈旧纸条', 触发后消息数: '5', 过期消息数: '15' },
          ],
        },
        列表: [],
      },
    },
  };
  const capRes = captureAiRemovedReceipts(curAiRemoved, { prevStat: prevStoryBoard, chatCount: 20 });
  assert.ok(capRes && capRes.stat);
  assert.equal(capRes.stat['事件']['任务情报板']['导演状态']?.['间章至消息数'], 26);
  assert.equal(capRes.stat['事件']['任务情报板']['导演状态']?.['待引爆']?.[0]?.['触发后消息数'], '26', '途径 B 开启间章时必须顺延未过期旧引信');
  assert.equal(capRes.stat['事件']['任务情报板']['导演状态']?.['待引爆']?.[0]?.['过期消息数'], '34');
  assert.equal(capRes.stat['事件']['任务情报板']['导演状态']?.['待引爆']?.[1]?.['过期消息数'], '15', '途径 B 不得复活已过期引信');

  // maintainQuestBoard 同轮并发途径 B（AI 移出剧情任务）与途径 A（清扫另一条完结任务）及 sweepExpiredDirectorLeads 顺延存活引信
  const concurrentPrev = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    任务列表: {
      AI已移出剧情: { 状态: '进行中' },
      残留本地主线: { 状态: '进行中' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { id: 'q_b', 类别: '剧情任务', 等级: 'B', 标题: 'AI已移出剧情', 方式: '调查', 预期收益: ['1', '2', '3', '4', '5', '6'] },
          { id: 'q_a', 类别: '本地主线', 等级: 'C', 标题: '残留本地主线', 方式: '委托', 预期收益: ['1', '2', '3'] },
        ],
      },
    },
  };
  const concurrentCur = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    任务列表: {
      AI已移出剧情: { 状态: '已完成' },
      残留本地主线: { 状态: '已完成' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        导演状态: {
          余震冷却: 1,
          待引爆: [{ 标题: '更早旧案', 类型: '因果后续', 引信: '残缺账本', 触发后消息数: '14', 过期消息数: '18' }],
        },
        列表: [
          { id: 'q_a', 类别: '本地主线', 等级: 'C', 标题: '残留本地主线', 方式: '委托', 预期收益: ['1', '2', '3'] },
        ],
      },
    },
  };
  const maintRes = maintainQuestBoard(concurrentCur, { historyStats: [concurrentPrev], chatCount: 12 });
  assert.ok(maintRes && maintRes.stat);
  const maintDir = maintRes.stat['事件']['任务情报板']['导演状态'];
  assert.equal(maintDir?.['间章至消息数'], 18);
  assert.equal(maintDir?.['余震冷却'], 0, '残留本地主线同时应正常降完最后 1 次余震冷却');
  assert.equal(maintDir?.['待引爆']?.[0]?.['触发后消息数'], '18');
  assert.equal(maintDir?.['待引爆']?.[0]?.['过期消息数'], '26');
  assert.equal(maintRes.stat['事件']['任务情报板']['待阅回执']?.length, 2, '途径 B 与途径 A 同轮并发应合并捕获 2 条待阅回执');

  // sweepExpiredDirectorLeads 在 keepInterlude 时顺延存活旧引信并清理已过期引信
  const sweepDeferStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        导演状态: {
          间章至消息数: 22,
          待引爆: [
            { 标题: '仍存活旧引信', 类型: '因果后续', 引信: '铜钥匙', 触发后消息数: '15', 过期消息数: '20' },
            { 标题: '过期废引信', 类型: '因果后续', 引信: '旧灰烬', 触发后消息数: '5', 过期消息数: '10' },
          ],
        },
        列表: [],
      },
    },
  };
  const sweepDeferRes = sweepExpiredDirectorLeads(sweepDeferStat, { chatCount: 16 }).stat['事件']['任务情报板']['导演状态'];
  assert.equal(sweepDeferRes['待引爆'].length, 1);
  assert.equal(sweepDeferRes['待引爆'][0]['触发后消息数'], '22');
  assert.equal(sweepDeferRes['待引爆'][0]['过期消息数'], '30');

  // 2) hasExpiredDirectorLeads / sweepExpiredDirectorLeads 间章存活与到期清理、畸形自愈与主线暂缓
  const interludeOnlyStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        导演状态: { 间章至消息数: 16 },
        列表: [],
      },
    },
  };
  assert.equal(hasExpiredDirectorLeads(interludeOnlyStat, { chatCount: 15 }), false);
  assert.equal(hasExpiredDirectorLeads(interludeOnlyStat, { chatCount: 16 }), true);
  assert.equal(sweepExpiredDirectorLeads(interludeOnlyStat, { chatCount: 16 }).stat['事件']['任务情报板']['导演状态'], undefined);

  // 主线事件进行中暂缓过期清理（与无主线事件同参数对照）
  const mainEvInterludeStat = {
    ...interludeOnlyStat,
    事件: { ...interludeOnlyStat.事件, 开启: true, 结束: false },
  };
  assert.equal(hasExpiredDirectorLeads(mainEvInterludeStat, { chatCount: 20 }), false);
  assert.equal(hasExpiredDirectorLeads(interludeOnlyStat, { chatCount: 20 }), true);

  // 字符串形式旧存档与畸形间章值（'', '0', 'invalid'）自愈清理，以及旧队列引信随间章顺延
  const strInterludeStat = {
    ...interludeOnlyStat,
    事件: {
      任务情报板: {
        ...interludeOnlyStat.事件.任务情报板,
        导演状态: { 间章至消息数: '16' },
      },
    },
  };
  assert.equal(hasExpiredDirectorLeads(strInterludeStat, { chatCount: 15 }), false);
  assert.equal(hasExpiredDirectorLeads(strInterludeStat, { chatCount: 16 }), true);

  for (const badVal of ['invalid', '', '0']) {
    const badInterludeStat = {
      ...interludeOnlyStat,
      事件: {
        任务情报板: {
          ...interludeOnlyStat.事件.任务情报板,
          导演状态: { 间章至消息数: badVal },
        },
      },
    };
    assert.equal(hasExpiredDirectorLeads(badInterludeStat, { chatCount: 10 }), true);
    assert.equal(sweepExpiredDirectorLeads(badInterludeStat, { chatCount: 10 }).stat['事件']['任务情报板']['导演状态'], undefined);
  }

  // 既有队列引信在遇到新剧情结案延长间章时同样顺延触发与过期阈值，避免在间章期被憋过期
  const queuedLeadStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    任务列表: { 残余线头: { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        导演状态: {
          待引爆: [{ 标题: '旧案遗留', 类型: '因果后续', 引信: '码头货单', 触发后消息数: '12', 过期消息数: '15' }],
        },
        列表: [{ id: 'q_s3', 类别: '剧情任务', 等级: 'B', 标题: '残余线头', 真相: '【拼图寻踪】收尾', 预期收益: ['1', '2', '3', '4', '5', '6'] }],
      },
    },
  };
  const queuedSwept = sweepClosedQuests(queuedLeadStat, { chatCount: 10 }).stat;
  assert.equal(queuedSwept['事件']['任务情报板']['导演状态']['间章至消息数'], 16);
  assert.equal(queuedSwept['事件']['任务情报板']['导演状态']['待引爆'][0]['触发后消息数'], '16');
  assert.equal(queuedSwept['事件']['任务情报板']['导演状态']['待引爆'][0]['过期消息数'], '24');

  // 3) EJS 间章硬门控：在板未接取 < 4 时抑制 refill 与待引爆、解锁旅途见闻、注入 间章静默，且重扫/跨城穿透
  const interludeBoardStat = {
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-4月-12日-14:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        导演状态: {
          间章至消息数: 16,
          待引爆: [{ 标题: '古矿暗流', 类型: '因果后续', 引信: '矿道渗液', 触发后消息数: '12', 过期消息数: '24' }],
        },
        列表: [
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '南坡修堤', 方式: '委托', 摘要: '修补防洪堤', 预期收益: ['1', '2', '3'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '清理路障', 方式: '委托', 摘要: '搬开碎石', 预期收益: ['1', '2'] },
        ],
        余波: { 风车镇: ['[绿]【晴空万里】天气平稳。', '[黄]【商队观望】北路关税未定。', '[绿]【集市如常】粮食供应充足。'] },
      },
    },
  };
  const chatInInterlude = Array.from({ length: 13 }, (_, idx) => ({ is_user: idx % 2 === 0, is_system: false, mes: '喝杯咖啡休息一下' }));
  const intPlot = renderEjs(interludeBoardStat, { chat: chatInInterlude, lastUserMessageId: 12, source: plotTpl });
  const intUpd = renderEjs(interludeBoardStat, { chat: chatInInterlude, lastUserMessageId: 12, source: updTpl });
  const intAll = renderEjs(interludeBoardStat, { chat: chatInInterlude, lastUserMessageId: 12, source: ejsSource });

  for (const out of [intPlot, intAll]) {
    assert.match(out, /间章静默: 刚结束大型剧情，当前处于短暂间章期：外部无人主动传话、送信或上门提出新委托；<user> 主动追问或查看告示时照常回应，否则只通过旁人只言片语、缺席者或环境遗留痕迹微弱透出暗流，由 <user> 自行决定何时介入/);
    assert.doesNotMatch(out, /异常细节:/, '间章期内不得引爆异常细节');
    assert.doesNotMatch(out, antiArchaicRe);
  }
  assert.doesNotMatch(intUpd, /补足空缺|因果引爆:|生成规格/, '间章期内 update 应静默屏蔽 refill 与因果引爆');
  assert.match(intUpd, /当前处于间章期：只记录已接任务或 <user> 主动追问的后续，不主动新增无关新委托/, '间章期内 update 剧情追加应带有间章边界约束');
  assert.match(intUpd, /旅途见闻:/, '间章期屏蔽 refill 后应为旅途见闻释放记录窗口');
  assert.doesNotMatch(intUpd, antiArchaicRe);

  // 含 is_system 系统消息时，前后端计数统一只计非系统消息（15 条非系统 + 2 条系统 = 总长 17，但 _msgCount 与 effectiveChatCount 均为 15 < 16）
  const sysChat = [
    { is_system: true, mes: '系统初始化' },
    ...Array.from({ length: 15 }, (_, idx) => ({ is_user: idx % 2 === 0, is_system: false, mes: '日常对话' })),
    { is_system: true, mes: '系统提示' },
  ];
  assert.equal(hasExpiredDirectorLeads(interludeOnlyStat, { chat: sysChat }), false);
  const sysPlot = renderEjs(interludeBoardStat, { chat: sysChat, lastUserMessageId: 15, source: plotTpl });
  assert.match(sysPlot, /间章静默:/, '含 2 条系统消息且非系统仅 15 条时，世界书与前端必须一致保持间章');

  // 主动重扫（rescan）与跨城迁移（relocate）穿透间章（双测 updTpl 与 plotTpl/ejsSource 确认间章静默与间章限制同步让位）
  const rescanStat = {
    ...interludeBoardStat,
    事件: {
      任务情报板: {
        ...interludeBoardStat.事件.任务情报板,
        待重扫: { 消息数: '13' },
      },
    },
  };
  const rescanInInterlude = renderEjs(rescanStat, { chat: chatInInterlude, lastUserMessageId: 12, source: updTpl });
  const rescanPlotInInterlude = renderEjs(rescanStat, { chat: chatInInterlude, lastUserMessageId: 12, source: plotTpl });
  const rescanAllInInterlude = renderEjs(rescanStat, { chat: chatInInterlude, lastUserMessageId: 12, source: ejsSource });
  assert.match(rescanInInterlude, /启动地区情报重扫/, '玩家主动重扫必须穿透间章');
  assert.doesNotMatch(rescanInInterlude, /当前处于间章期：只记录已接任务/, 'rescan 穿透轮剧情追加不得注入间章限制');
  assert.doesNotMatch(rescanPlotInInterlude, /间章静默:/, 'rescan 穿透轮 plotTpl 不得注入间章静默');
  assert.doesNotMatch(rescanAllInInterlude, /间章静默:|当前处于间章期：只记录已接任务/, 'rescan 穿透轮 all 模式不得注入间章提示');

  const relocateStat = {
    ...interludeBoardStat,
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-4月-12日-18:00' },
  };
  const relocateInInterlude = renderEjs(relocateStat, { chat: chatInInterlude, lastUserMessageId: 12, source: updTpl });
  const relocatePlotInInterlude = renderEjs(relocateStat, { chat: chatInInterlude, lastUserMessageId: 12, source: plotTpl });
  assert.match(relocateInInterlude, /已跨区域迁入「暮林城」/, '跨城迁移必须穿透间章');
  assert.doesNotMatch(relocateInInterlude, /当前处于间章期：只记录已接任务/, 'relocate 穿透轮剧情追加不得注入间章限制');
  assert.doesNotMatch(relocatePlotInInterlude, /间章静默:/, 'relocate 穿透轮 plotTpl 不得注入间章静默');

  // 间章期新接本地主线：既定联络照常推进，但外部不主动提出无关新委托；新接剧情任务：隐藏 间章静默 提示
  const localAcceptedInInterlude = renderEjs({
    ...interludeBoardStat,
    任务列表: { 南坡修堤: { 状态: '进行中', 进展: '[4月-12日] 前往南坡勘查' } },
  }, { chat: chatInInterlude, lastUserMessageId: 12, source: plotTpl });
  assert.match(localAcceptedInInterlude, /间章静默: 刚结束大型剧情，当前处于短暂间章期：已接取任务的既定联络照常推进，但外部不主动传话、送信或上门提出无关新委托/);
  assert.match(localAcceptedInInterlude, /防早泄与步幅:/, '间章内新接本地主线必须正常激活推进规则');
  assert.match(localAcceptedInInterlude, /有感阻力不卡关:/);
  assert.match(localAcceptedInInterlude, /自由生长:/);
  assert.doesNotMatch(localAcceptedInInterlude, antiArchaicRe);

  const storyAcceptedInInterlude = renderEjs({
    ...interludeBoardStat,
    任务列表: { 失落的星盘: { 状态: '进行中', 进展: '[4月-12日] 已启程' } },
    事件: {
      任务情报板: {
        ...interludeBoardStat.事件.任务情报板,
        列表: [
          ...interludeBoardStat.事件.任务情报板.列表,
          { id: 'q_s9', 类别: '剧情任务', 等级: 'B', 标题: '失落的星盘', 方式: '调查', 真相: '【拼图寻踪】旧观测塔残卷。', 预期收益: ['1', '2', '3', '4', '5', '6'] },
        ],
      },
    },
  }, { chat: chatInInterlude, lastUserMessageId: 12, source: plotTpl });
  assert.doesNotMatch(storyAcceptedInInterlude, /间章静默:/, '已主动接取新剧情任务时不得再输出间章静默提示');

  // 间章过期（chat length = 17 >= 16）：恢复 refill 与新委托传闻提示；老档残留待引爆静默跳过不再引爆
  const chatAfterInterlude = Array.from({ length: 17 }, (_, idx) => ({ is_user: idx % 2 === 0, is_system: false, mes: '继续走走' }));
  const afterAll = renderEjs(interludeBoardStat, { chat: chatAfterInterlude, lastUserMessageId: 16, source: ejsSource });
  const afterRefillNoLead = renderEjs({
    ...interludeBoardStat,
    事件: {
      任务情报板: {
        ...interludeBoardStat.事件.任务情报板,
        导演状态: { 间章至消息数: 16 },
      },
    },
  }, { chat: chatAfterInterlude, lastUserMessageId: 16, source: ejsSource });
  assert.match(afterRefillNoLead, /需要铺垫新委托传闻时/, '出间章 refill 应正常带出传闻提示');
  assert.doesNotMatch(afterAll, /间章静默:/);
  assert.match(afterAll, /补足空缺/, '出间章后应恢复补足空缺');
  assert.match(afterAll, /需要铺垫新委托传闻时/, '老档残留待引爆已下线不再静音 refill 新委托传闻');
  assert.doesNotMatch(afterAll, /因果引爆|矿道渗液/);

  // 4) 活跃剧情轮验证小队协作、防拖延收束、及时兑现与休整保护文案
  const activeStoryStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    任务列表: { 焦黑的封蜡麦车: { 状态: '进行中', 进展: '[4月-12日] 刚接下护送任务' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { id: 'q_st1', 类别: '剧情任务', 等级: 'C', 标题: '焦黑的封蜡麦车', 方式: '委托', 真相: '【护送破局】车箱藏火油。', 预期收益: ['护身饰品 ×1', '素材 ×2', '草药包 ×1', '1500Z 帝冕币', '通行凭证 ×1', '商会人情 ×1'] },
        ],
      },
    },
  };
  const activePlot = renderEjs(activeStoryStat, { source: plotTpl });
  assert.match(activePlot, /同伴仅按专长协助，不代替 <user> 跳过核心阻力；<user> 处于非指挥岗位时领队按编制运作，不越级征询/);
  assert.match(activePlot, /核心平息或既定目标完成后直接收束结算，结案当轮用自然白话写出至少 1 处当场可见变化、在场人物态度反馈或留下的实体痕迹，不强行续段/);
  assert.match(activePlot, /<user> 主动追查后续时，可自然延伸至邻镇或相邻区域并按「剧情追加」引出后续，休整或无意深入时直接收束，不强行无限拔高/);
  assert.doesNotMatch(activePlot, antiArchaicRe);
  assert.doesNotMatch(activePlot, /集邮|集邮闯关|接茬|套出|返工|第二趟|差事|假借|借口/);
  assert.doesNotMatch(activePlot, /预期收益.*主要部分仍为/);

  // 4b) 仅支线活跃轮 & 变量更新条（防单点交付后顺延加派 + 剧情追加薄引子省略真相/预期收益 + 老档残留待引爆静默跳过）
  const sideOnlyStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    任务列表: { 河畔仓库送货: { 状态: '进行中', 进展: '[4月-12日] 搬货出发' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q_sd1', 类别: '支线任务', 等级: 'D', 标题: '河畔仓库送货', 方式: '委托', 预期收益: ['120Z 铜币', '仓库折价券'] },
        ],
      },
    },
  };
  const sidePlot = renderEjs(sideOnlyStat, { source: plotTpl });
  assert.match(sidePlot, /达成单次目标或交付后直接完结，不顺延加派同类委托/);
  assert.doesNotMatch(sidePlot, /集邮|集邮闯关|接茬|套出|返工|第二趟|差事|假借|借口/);
  const updateTpl = buildWorldbookJson(assembleWorldbookSource(), WORLDBOOK_VERSION).entries['1'].content;
  const sideUpd = renderEjs(sideOnlyStat, { source: updateTpl });
  const sideAll = renderEjs(sideOnlyStat, { source: ejsSource });
  assert.doesNotMatch(sideUpd, /除「因果引爆」按到期引信写入外/, '无到期引信时不应多余输出因果引爆豁免前缀');
  assert.doesNotMatch(sideUpd, /不在单次交付或清剿完结时同场追加同类委托/, '双条目 update 侧不再与 plot 侧重复输出防顺延/钥匙收集长句');
  assert.match(sideAll, /不在单次交付或清剿完结时同场追加同类委托[\s\S]*集齐多枚钥匙解锁封印/, 'all 单条目模式仍完整保留防顺延与防钥匙收集红线');
  assert.doesNotMatch(sideUpd, /集邮|集邮闯关|接茬|套出|返工|第二趟|差事|假借|借口/);
  const sideMaintainDueStat = JSON.parse(JSON.stringify(sideOnlyStat));
  sideMaintainDueStat.事件.任务情报板.列表.push(
    { id: 'q_sd2', 类别: '支线任务', 等级: 'D', 标题: '采集草药', 方式: '委托', 预期收益: ['60Z', '药草'] },
    { id: 'q_sd3', 类别: '支线任务', 等级: 'D', 标题: '清点柴火', 方式: '委托', 预期收益: ['50Z', '面包'] },
    { id: 'q_sd4', 类别: '支线任务', 等级: 'D', 标题: '修补栅栏', 方式: '委托', 预期收益: ['70Z', '木料'] },
    { id: 'q_sd5', 类别: '本地主线', 等级: 'C', 标题: '南门检修', 方式: '委托', 预期收益: ['铁钳', '120Z', '人情'] },
  );
  sideMaintainDueStat.事件.任务情报板.导演状态 = {
    待引爆: [{ 标题: '水闸失修', 类型: '假象余震', 引信: '闸门渗黑水', 区域: '风车镇', 触发后消息数: 1, 过期消息数: 20 }],
  };
  const chatForDue = Array.from({ length: 4 }, (_, i) => ({ is_user: i % 2 === 0, mes: '继续' }));
  const sideDueUpd = renderEjs(sideMaintainDueStat, { chat: chatForDue, source: updateTpl });
  assert.doesNotMatch(sideDueUpd, /因果引爆|闸门渗黑水/);
  assert.match(sideDueUpd, /只写薄引子字段 `id`\/`类别`（本地主线 D~S 级 \/ 支线任务 D~B 级）\/`等级`\/`标题`[\s\S]*省略 `真相` 与 `预期收益`/);

  // 5) 挂载 [择时取舍] 微词条时验证团队分工与具体细节降维提示，且 0 接取态不额外增加字符
  const microChoiceStat = JSON.parse(JSON.stringify(activeStoryStat));
  microChoiceStat.事件.任务情报板.列表[0].真相 = '【护送破局】[择时取舍] 两路时间窗存在冲突。';
  const microChoicePlot = renderEjs(microChoiceStat, { source: plotTpl });
  assert.match(microChoicePlot, /同伴仅按专长协助，不代替 <user> 跳过核心阻力；<user> 处于非指挥岗位时领队按编制运作，不越级征询/);
  assert.match(microChoicePlot, /只按 <user> 实际身份与岗位安排具体细节或局部配合，不跨权派任也不把两路事务同时交给 <user> 一人/);
  assert.doesNotMatch(microChoicePlot, antiArchaicRe);
});

test('事件链前端隐藏与红点气泡过滤：稳定键优先级、chatId隔离、仅统计活跃隐藏项、笔记未读与气泡同步过滤与一键恢复', () => {
  const store = new Map();
  const readStorage = (k) => store.get(k) ?? null;
  const writeStorage = (k, v) => {
    if (!v) store.delete(k);
    else store.set(k, String(v));
  };

  assert.equal(hiddenChainsStorageKey('chat-a'), `${HIDDEN_CHAINS_KEY}:chat-a`);
  assert.equal(hiddenChainsStorageKey(''), HIDDEN_CHAINS_KEY);
  assert.deepEqual(
    parseHiddenChains(JSON.stringify(['event-hook:lunar', '__proto__', 'constructor', '  ', 'event-hook:lunar', 'title:血姬'])),
    ['event-hook:lunar', 'title:血姬'],
    '应剔除原型污染键、空键与重复键',
  );

  // 稳定键优先级：event-hook:<hid> > 显式 id > 归一化标题
  assert.equal(
    eventChainHideKey({ id: 'event-hook:lunar_choice', hasExplicitId: true, title: '裂月的选择', isEventChain: true }),
    'event-hook:lunar_choice',
  );
  assert.equal(
    eventChainHideKey({ id: 'chain_09', hasExplicitId: true, title: '【事件链】锈钟', isEventChain: true }),
    'id:chain_09',
  );
  assert.equal(
    eventChainHideKey({ id: 'event-chain:血姬', hasExplicitId: false, displayTitle: '血姬', title: '血姬', isEventChain: true }),
    'title:血姬',
  );
  assert.deepEqual(
    eventChainMatchKeys({ id: 'event-hook:lunar_choice', hasExplicitId: true, displayTitle: '裂月的选择', isEventChain: true }),
    ['event-hook:lunar_choice'],
    '有稳定 Hook ID 的事件链必须仅按稳定主键匹配，避免被无 ID 同名键误藏',
  );
  // 坏 JSON 容错
  store.set(hiddenChainsStorageKey('chat-corrupt'), '{bad json');
  assert.deepEqual(readHiddenChains(readStorage, 'chat-corrupt'), []);

  // 无 ID 同名键 title:裂月的选择 不得误藏拥有稳定 Hook ID 的独立事件链
  assert.equal(
    isEventChainHidden(
      { id: 'event-hook:lunar_choice', hasExplicitId: true, displayTitle: '裂月的选择', title: '裂月的选择', isEventChain: true },
      ['title:裂月的选择'],
    ),
    false,
    '无 ID 事件链的 title 键绝不能误藏独立稳定 ID 的同名事件链',
  );

  const stat = {
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {
      港口查账: { 状态: '进行中', 进展: '已核对南货栈账册。' },
    },
    事件: {
      开启: true,
      结束: false,
      标题: '血姬之夜',
      阶段: '序幕 · 红月升起',
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        更新日: '复兴纪元488年-4月-14日',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '港口查账', 方式: '调查', 摘要: '核对商栈旧账。', 预期收益: ['银币 ×100', '药膏 ×2', '徽章 ×1'] },
        ],
        笔记: {
          lunar_choice: {
            c1: { 来源: '线人', 标签: '月影密信', 状态: '备忘', 内容: '千里之外的旧信提到裂月祭坛。' },
          },
          q1: {
            c1: { 来源: '账房', 标签: '缺页', 状态: '备忘', 内容: '三月份的运费少了两页。' },
          },
        },
      },
    },
  };
  const eventHooks = {
    lunar_choice: {
      active: true,
      title: '裂月的选择',
      stage: '千里传闻',
      summary: '远方传来的事件链。',
      rewards: ['星纹信物 ×1'],
      notes: { enabled: true },
    },
    finished_arc: {
      active: false,
      title: '已结束旧事件',
      stage: '完结',
    },
  };

  // 未隐藏前：2 条事件链 + 1 条普通任务，共 3 条进行中
  const qbBefore = questBoardState(stat, { eventHooks });
  assert.equal(qbBefore.counts.total, 3);
  assert.equal(qbBefore.counts.accepted, 3);
  assert.equal(qbBefore.hiddenEventChains.length, 0);
  const lunarItem = qbBefore.items.find((x) => x.id === 'event-hook:lunar_choice');
  const normalItem = qbBefore.items.find((x) => x.id === 'q1');
  assert.ok(lunarItem && lunarItem.isEventChain && lunarItem.noteCount === 1);
  assert.ok(normalItem && !normalItem.isEventChain);

  // 禁止把普通任务写入隐藏事件链
  const denyNormal = hideEventChain(readStorage, writeStorage, 'chat-a', normalItem);
  assert.equal(denyNormal.changed, false);
  assert.equal(isEventChainHidden(normalItem, ['id:q1', 'title:港口查账']), false);

  // 隐藏 lunar_choice，并人为混入一条已结束事件链的旧隐藏键（验证 N 只统计当前仍活跃项）
  const hideRes = hideEventChain(readStorage, writeStorage, 'chat-a', lunarItem);
  assert.equal(hideRes.changed, true);
  assert.equal(hideRes.hideKey, 'event-hook:lunar_choice');
  writeHiddenChains(writeStorage, 'chat-a', [...readHiddenChains(readStorage, 'chat-a'), 'event-hook:finished_arc']);

  // chat-b 完全隔离，不受 chat-a 影响
  assert.deepEqual(readHiddenChains(readStorage, 'chat-b'), []);

  const hiddenKeysA = readHiddenChains(readStorage, 'chat-a');
  const qbAfter = questBoardState(stat, { eventHooks, hiddenChains: hiddenKeysA });
  assert.equal(qbAfter.counts.total, 2, '隐藏 1 条事件链后主列表计数应从 3 降为 2');
  assert.equal(qbAfter.counts.accepted, 2, '进行中计数应排除已隐藏事件链');
  assert.equal(qbAfter.counts.notesTotal, 1, '笔记总数应排除已隐藏事件链的笔记');
  assert.equal(qbAfter.counts.hiddenEventChains, 1, '已隐藏事件链计数只应统计当前仍活跃的 1 条，忽略已结束的 finished_arc');
  assert.equal(qbAfter.hiddenEventChains.length, 1);
  assert.equal(qbAfter.hiddenEventChains[0].id, 'event-hook:lunar_choice');
  assert.equal(qbAfter.items.some((x) => x.id === 'event-hook:lunar_choice'), false);
  assert.doesNotMatch(qbAfter.progressSignature, /event-hook:lunar_choice|千里传闻/, 'progressSignature 应排除已隐藏事件链以免误亮红点');

  // 关联笔记未读（含预置已读 seenMap 递减验证）与外部气泡差分同步过滤已隐藏事件链
  const seenEmpty = {};
  assert.equal(countAllUnreadNotes(seenEmpty, qbBefore.items), 2);
  assert.equal(countAllUnreadNotes(seenEmpty, qbAfter.items), 1, '魔法棒笔记未读统计应排除已隐藏事件链');
  const seenQ1 = { q1: { c1: `${normalItem.notes[0].tag}|${normalItem.notes[0].status}|${normalItem.notes[0].content.length}` } };
  assert.equal(countAllUnreadNotes(seenQ1, qbBefore.items), 1, '预置 q1 已读后隐藏前应仅剩事件链 1 条未读');
  assert.equal(countAllUnreadNotes(seenQ1, qbAfter.items), 0, '隐藏事件链后已读过滤叠加应精准归零');
  const snap1 = buildNotesSnapshot(qbAfter.items);
  stat.事件.任务情报板.笔记.lunar_choice.c2 = { 来源: '密探', 标签: '新异动', 状态: '备忘', 内容: '隐藏事件链新增线索。' };
  const qbAfterNewNote = questBoardState(stat, { eventHooks, hiddenChains: hiddenKeysA });
  const snap2 = buildNotesSnapshot(qbAfterNewNote.items);
  const diffHidden = diffNotesSnapshots(snap1, snap2);
  assert.equal(diffHidden.hasChange, false, '隐藏事件链新增笔记时外部气泡差分必须为 false');

  // 原版主线事件链（stat.事件.开启 / event-chain:血姬之夜）隐藏、恢复及事件变量零改动
  const mainChainItem = qbBefore.items.find((x) => x.id === 'event-chain:血姬之夜');
  assert.ok(mainChainItem && mainChainItem.isEventChain);
  const hideMainRes = hideEventChain(readStorage, writeStorage, 'chat-a', mainChainItem);
  assert.equal(hideMainRes.changed, true);
  assert.equal(hideMainRes.hideKey, 'title:血姬之夜');
  const qbHideBoth = questBoardState(stat, { eventHooks, hiddenChains: readHiddenChains(readStorage, 'chat-a') });
  assert.equal(qbHideBoth.counts.total, 1, '同时隐藏两条事件链后应仅剩 1 条普通任务');
  assert.equal(qbHideBoth.hiddenEventChains.length, 2);
  assert.equal(stat.事件.开启, true, '隐藏原版主线事件链绝不改动 stat.事件.开启');
  assert.equal(stat.事件.结束, false, '隐藏原版主线事件链绝不改动 stat.事件.结束');
  unhideEventChain(readStorage, writeStorage, 'chat-a', mainChainItem);
  assert.equal(questBoardState(stat, { eventHooks, hiddenChains: readHiddenChains(readStorage, 'chat-a') }).hiddenEventChains.length, 1);

  // qa_event_hooks 与 /任务列表 或 stat.事件 同标题合并时，eventHookId 必须稳定保持 event-hook:<hid> 主键不漂移
  const mergedStat = structuredClone(stat);
  mergedStat.任务列表['裂月的选择'] = { 状态: '进行中', 进展: '已写入原版列表。' };
  const qbMergedHidden = questBoardState(mergedStat, { eventHooks, hiddenChains: ['event-hook:lunar_choice'] });
  assert.equal(qbMergedHidden.items.some((x) => x.title === '裂月的选择'), false, '同标题 hook 合并 formal 条目后已隐藏事件链不得复活');
  assert.equal(qbMergedHidden.hiddenEventChains.length, 1);
  assert.equal(qbMergedHidden.hiddenEventChains[0].eventHookId, 'lunar_choice');
  assert.equal(eventChainHideKey(qbMergedHidden.hiddenEventChains[0]), 'event-hook:lunar_choice');

  // 原事件链变量与 eventHooks 零修改
  assert.equal(stat.事件.开启, true);
  assert.equal(eventHooks.lunar_choice.active, true);

  // 单条恢复显示
  const unhideRes = unhideEventChain(readStorage, writeStorage, 'chat-a', lunarItem);
  assert.equal(unhideRes.changed, true);
  const qbRestored = questBoardState(stat, { eventHooks, hiddenChains: readHiddenChains(readStorage, 'chat-a') });
  assert.equal(qbRestored.counts.total, 3);
  assert.equal(qbRestored.hiddenEventChains.length, 0);
  assert.equal(qbRestored.items.some((x) => x.id === 'event-hook:lunar_choice'), true);

  // 全部清空恢复
  hideEventChain(readStorage, writeStorage, 'chat-a', lunarItem);
  assert.equal(clearHiddenChains(writeStorage, 'chat-a'), true);
  assert.deepEqual(readHiddenChains(readStorage, 'chat-a'), []);
});

test('普通进行中委托放弃（abandonQuest）：真实前缀键删除并保留空对象、数组/对象列表与控制键清壳、防回执误抓及严格排除事件链与羁绊线', () => {
  // 1) 数组型列表 + /任务列表 带前缀差异键名 + 成为空对象时必须保留 stat.任务列表 = {}
  const prevStat = {
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {
      '【主线】港口查账': { 状态: '进行中', 进展: '已入港核查。' },
    },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        更新日: '复兴纪元488年-4月-14日',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '港口查账', 方式: '调查', 摘要: '核对旧账。', 预期收益: ['账簿 ×1', '200Z', '印信 ×1'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '清点缆绳', 方式: '委托', 摘要: '清点码头仓库。', 预期收益: ['100Z', '干粮 ×2'] },
        ],
        意向: ['q1'],
        已兑现: { q1: [2] },
        已失效: { q1: [3] },
        竞速暂存: { q1: { 待失效: [1] } },
        笔记: { q1: { c1: { 标签: '账目', 状态: '备忘', 内容: '少了三页。' } } },
        曾接取: ['港口查账'],
      },
    },
  };

  // 故意不传 formalTaskName，验证 abandonQuest 内部按真实前缀键名删除且绝不就地修改 prevStat
  const prevStatSnapshot = structuredClone(prevStat);
  const res1 = abandonQuest(prevStat, 'q1', '港口查账');
  assert.deepEqual(prevStat, prevStatSnapshot, 'abandonQuest 严禁就地修改入参 prevStat');
  assert.ok(res1.stat && !res1.error, res1.error);
  assert.match(res1.done, /已放弃委托「港口查账」/);
  assert.ok(Object.prototype.hasOwnProperty.call(res1.stat, '任务列表'), '任务列表清空后不得删除顶级节点 stat.任务列表');
  assert.deepEqual(res1.stat['任务列表'], {}, '带前缀真实键【主线】港口查账必须被精准删除且保留 {} 空对象');
  assert.equal(res1.stat.事件.任务情报板.列表.length, 1);
  assert.equal(res1.stat.事件.任务情报板.列表[0].id, 'q2');
  assert.equal(res1.stat.事件.任务情报板['意向'], undefined, '空壳意向应被清理');
  assert.equal(res1.stat.事件.任务情报板['已兑现'], undefined, '空壳已兑现应被清理');
  assert.equal(res1.stat.事件.任务情报板['已失效'], undefined, '空壳已失效应被清理');
  assert.equal(res1.stat.事件.任务情报板['竞速暂存'], undefined, '空壳竞速暂存应被清理');
  assert.equal(res1.stat.事件.任务情报板['笔记'], undefined, '空壳笔记应被清理');
  assert.equal(res1.stat.事件.任务情报板['曾接取'], undefined, '空壳曾接取应被清理');
  assert.ok(res1.stat.事件.任务情报板['忽略'].includes('港口查账'), '应记入忽略防止刷新重出与回执误抓');

  // 验证不会以「剧情同步」复活，也不会被后台维护误捕成待阅结案回执
  const qbAfter1 = questBoardState(res1.stat);
  assert.equal(qbAfter1.items.some((x) => x.title.includes('港口查账')), false, '放弃后绝不得以剧情同步复活');
  assert.equal(hasAiRemovedClosedEntries(res1.stat, { prevStat }), false, '玩家主动放弃后不得触发后台补捕回执');

  // 2) 对象型列表 + 带前后空格正式键 + 仅存在于原版 /任务列表 的「剧情同步」普通任务
  const objStat = {
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {
      ' 夜探盐仓 ': { 状态: '进行中', 进展: '刚到盐仓外。' },
      护送药商: { 状态: '进行中', 详情: '普通支线护送', 奖励: '150Z' },
    },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        列表: {
          k_salt: { 类别: '本地主线', 等级: 'C', 标题: '夜探盐仓', 方式: '调查', 摘要: '排查盐仓。', 预期收益: ['100Z', '盐晶 ×2', '钥匙 ×1'] },
          k_keep: { 类别: '支线任务', 等级: 'D', 标题: '修补渔网', 方式: '委托', 摘要: '帮老渔夫补网。', 预期收益: ['80Z', '干鱼 ×2'] },
        },
        笔记: {
          k_salt: { c1: { 标签: '脚印', 状态: '备忘', 内容: '西墙外有湿脚印。' } },
          k_keep: { c1: { 标签: '麻绳', 状态: '备忘', 内容: '需三卷细麻绳。' } },
        },
      },
    },
  };
  const resObj = abandonQuest(objStat, 'k_salt', '夜探盐仓');
  assert.ok(resObj.stat && !resObj.error, resObj.error);
  assert.equal(Object.keys(resObj.stat.任务列表).some((k) => k.includes('夜探盐仓')), false, '带首尾空格的真实键也应被准确删除');
  assert.ok(resObj.stat.任务列表['护送药商'], '其他进行中任务必须保持完好');
  assert.equal(resObj.stat.事件.任务情报板.列表.k_salt, undefined);
  assert.ok(resObj.stat.事件.任务情报板.列表.k_keep, '对象型列表中其余项必须保留');
  assert.equal(resObj.stat.事件.任务情报板.笔记.k_salt, undefined);
  assert.ok(resObj.stat.事件.任务情报板.笔记.k_keep, '其他任务的笔记必须保留');

  // 放弃仅在原版 /任务列表 的剧情同步普通任务（formal:护送药商）
  const resFormal = abandonQuest(resObj.stat, 'formal:护送药商', '护送药商', { formalTaskName: '护送药商' });
  assert.ok(resFormal.stat && !resFormal.error, resFormal.error);
  assert.deepEqual(resFormal.stat.任务列表, {}, '删空后仍应保留 {} 空对象');
  assert.equal(hasAiRemovedClosedEntries(resFormal.stat, { prevStat: resObj.stat }), false, '放弃剧情同步普通任务后不得误补回执');

  // 2b) 高度相似标题不连带误删 + 已结案项不误删 + q1/q2 混合控制键仅删 q1 保留 q2 + 无显式 ID 数组项仅传位置号拒绝误删
  const siblingStat = {
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {
      调查废弃矿洞: { 状态: '进行中', 进展: '已到矿口。' },
      调查废弃矿洞深处: { 状态: '进行中', 进展: '另一条矿脉任务。' },
      调查废弃矿洞群: { 状态: '进行中', 进展: '矿区总览。' },
      '【旧档】调查废弃矿洞': { 状态: '已完成', 进展: '早先已结案。' },
    },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '调查废弃矿洞', 方式: '调查', 摘要: '排查废矿。', 预期收益: ['矿石 ×2', '150Z', '地图 ×1'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '调查废弃矿洞深处', 方式: '探索', 摘要: '深入矿脉。', 预期收益: ['晶核 ×1', '200Z', '手套 ×1'] },
          { 类别: '支线任务', 等级: 'D', 标题: '运送火把', 方式: '委托', 摘要: '送一捆火把。', 预期收益: ['60Z', '火油 ×1'] },
        ],
        意向: ['q1', 'q2'],
        已兑现: { q1: [2], q2: [2] },
        已失效: { q1: [3], q2: [3] },
        竞速暂存: { q1: { 待失效: [1] }, q2: { 待失效: [1] } },
        笔记: {
          q1: { c1: { 标签: '矿口', 状态: '备忘', 内容: '塌方痕迹。' } },
          q2: { c1: { 标签: '深层', 状态: '备忘', 内容: '蓝光晶脉。' } },
        },
        曾接取: ['调查废弃矿洞', '调查废弃矿洞深处'],
      },
    },
  };
  const resSib = abandonQuest(siblingStat, 'q1', '调查废弃矿洞');
  assert.ok(resSib.stat && !resSib.error, resSib.error);
  assert.equal(resSib.stat.任务列表['调查废弃矿洞'], undefined, '目标任务必须被删除');
  assert.ok(resSib.stat.任务列表['调查废弃矿洞深处'], '高度相似标题兄弟任务绝不可被模糊匹配连带误删');
  assert.ok(resSib.stat.任务列表['调查废弃矿洞群'], '近形兄弟任务绝不可被连带误删');
  assert.ok(resSib.stat.任务列表['【旧档】调查废弃矿洞'], '已结案同名记录绝不可被误删');
  assert.deepEqual(resSib.stat.事件.任务情报板['意向'], ['q2'], '混合意向应仅删 q1 并保留 q2');
  assert.deepEqual(resSib.stat.事件.任务情报板['已兑现'], { q2: [2] }, '混合已兑现应仅删 q1 并保留 q2');
  assert.deepEqual(resSib.stat.事件.任务情报板['已失效'], { q2: [3] }, '混合已失效应仅删 q1 并保留 q2');
  assert.deepEqual(resSib.stat.事件.任务情报板['竞速暂存'], { q2: { 待失效: [1] } }, '混合竞速暂存应仅删 q1 并保留 q2');
  assert.ok(resSib.stat.事件.任务情报板['笔记'].q2 && !resSib.stat.事件.任务情报板['笔记'].q1, '混合笔记应仅删 q1 并保留 q2');
  assert.deepEqual(resSib.stat.事件.任务情报板['曾接取'], ['调查废弃矿洞深处'], '混合曾接取应仅删 q1 并保留 q2');

  // 无显式 ID 的数组项仅传真实所在位置号（siblingStat 下标 2 即 q3；posOnlyRes.stat 下标 0 即 q1）且无标题时必须拒绝误删
  const posNoIdOn3 = abandonQuest(siblingStat, 'q3', '');
  assert.ok(posNoIdOn3.error && !posNoIdOn3.stat, '无显式 ID 的第 3 项仅传位置号 q3 且无标题时必须拒绝删除');
  const posOnlyRes = abandonQuest(resSib.stat, 'q2', '');
  assert.ok(posOnlyRes.stat && posOnlyRes.stat.事件.任务情报板.列表.length === 1 && posOnlyRes.stat.事件.任务情报板.列表[0].标题 === '运送火把', '按显式 id q2 应仅删 q2 而保留无显式 ID 的运送火把');
  const posNoIdOn1 = abandonQuest(posOnlyRes.stat, 'q1', '');
  assert.ok(posNoIdOn1.error && !posNoIdOn1.stat, '仅剩 1 条无显式 ID 的数组项时仅传位置号 q1 且无标题必须拒绝删除');

  // 3) 严格排除所有形态事件链与进行中角色羁绊线（并断言原状态零改动）
  const guardedStat = {
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {
      血姬之夜: { 状态: '进行中' },
      裂月的选择: { 状态: '进行中' },
      钟楼暗语: { 状态: '进行中' },
      晨光誓言: { 状态: '进行中' },
    },
    事件: {
      开启: true,
      结束: false,
      标题: '血姬之夜',
      阶段: '序幕',
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        列表: [
          { id: 'ec1', 类别: '剧情任务', 等级: 'A', 标题: '钟楼暗语', 来源: '事件链', 真相: '【事件链】原事件真相', 摘要: '钟声异响。', 预期收益: [] },
        ],
        羁绊: {
          进行中: { 角色: '艾拉', 档位: 100, 类型: '终章', 标题: '晨光誓言', 阶段: '开端' },
        },
      },
    },
  };
  const guardedHooks = {
    lunar_choice: { active: true, title: '裂月的选择', stage: '千里传闻' },
  };
  const guardedSnapshot = structuredClone(guardedStat);
  for (const [label, res] of [
    ['event-chain id', abandonQuest(guardedStat, 'event-chain:血姬之夜', '血姬之夜', { eventHooks: guardedHooks })],
    ['event-hook id', abandonQuest(guardedStat, 'event-hook:lunar_choice', '裂月的选择', { eventHooks: guardedHooks })],
    ['main event title', abandonQuest(guardedStat, 'formal:血姬之夜', '血姬之夜', { formalTaskName: '血姬之夜', eventHooks: guardedHooks })],
    ['active hook title', abandonQuest(guardedStat, 'formal:裂月的选择', '裂月的选择', { formalTaskName: '裂月的选择', eventHooks: guardedHooks })],
    ['board event chain', abandonQuest(guardedStat, 'ec1', '钟楼暗语', { eventHooks: guardedHooks })],
    ['active bond quest', abandonQuest(guardedStat, 'formal:晨光誓言', '晨光誓言', { formalTaskName: '晨光誓言', eventHooks: guardedHooks })],
  ]) {
    assert.ok(res.error && !res.stat, `${label} 必须被 abandonQuest 严格拦截拒绝`);
  }
  assert.deepEqual(guardedStat, guardedSnapshot, '拦截拒绝后 guardedStat 必须保持零改动');
});

test('任务时限相对天数兜底换算与左侧目录兜底预览统一走 formatQuestDeadline', () => {
  // 1) normalizeQuestDeadline 相对天数兜底（基于更新日随世界日推进自然递减）
  assert.deepEqual(
    normalizeQuestDeadline('10天', '复兴纪元488年-4月-12日', '复兴纪元488年-4月-10日'),
    { deadline: '10天', daysLeft: 8 },
    '10天 距更新日已过 2 天应换算为剩 8 天',
  );
  assert.deepEqual(
    normalizeQuestDeadline('3日内', '复兴纪元488年-4月-15日', '复兴纪元488年-4月-12日'),
    { deadline: '3日内', daysLeft: 0 },
    '3日内 恰好到期应换算为今日截止 0 天',
  );
  assert.deepEqual(
    normalizeQuestDeadline('5天后', '复兴纪元488年-4月-19日', '复兴纪元488年-4月-12日'),
    { deadline: '5天后', daysLeft: -2 },
    '5天后 超出基准日 7 天应换算为已逾期 -2 天',
  );
  // 防误判：无基准日 / 未来脏基准日 / 复合区间 / 非天级时限不胡乱推算
  assert.deepEqual(normalizeQuestDeadline('10天', '复兴纪元488年-4月-12日', ''), { deadline: '10天', daysLeft: null });
  assert.deepEqual(
    normalizeQuestDeadline('10天', '复兴纪元488年-4月-10日', '复兴纪元488年-4月-12日'),
    { deadline: '10天', daysLeft: null },
    '基准日晚于当前世界日时不应强行倒加剩余天数',
  );
  assert.deepEqual(normalizeQuestDeadline('节点 3/8 天', '复兴纪元488年-4月-12日', '复兴纪元488年-4月-10日'), { deadline: '节点 3/8 天', daysLeft: null });
  assert.deepEqual(normalizeQuestDeadline('3~5天', '复兴纪元488年-4月-12日', '复兴纪元488年-4月-10日'), { deadline: '3~5天', daysLeft: null });
  assert.deepEqual(normalizeQuestDeadline('3小时内', '复兴纪元488年-4月-12日', '复兴纪元488年-4月-10日'), { deadline: '3小时内', daysLeft: null });

  // 2) readState 集成：任务自带更新日优先，无则回退看板更新日；/任务列表 原样抄录可复用基准日，独立改写相对天数及纯 /任务列表 任务不误借情报板更新日
  const stat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-15日' },
    任务列表: {
      '原版独立急件': { 状态: '进行中', 时限: '5天内', 详情: '外部任务' },
      '急送药材': { 状态: '进行中', 时限: '5天内', 进展: '已出发' },
      '仓库盘点': { 状态: '进行中', 时限: '剩余3天', 进展: '刚刷新宽限' },
    },
    事件: {
      任务情报板: {
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-10日',
        列表: [
          { id: 'q_rel1', 类别: '本地主线', 等级: 'C', 标题: '急送药材', 时限: '5天内', 更新日: '复兴纪元488年-4月-12日', 摘要: '五日内送达' },
          { id: 'q_rel2', 类别: '支线任务', 等级: 'D', 标题: '仓库盘点', 时限: '4天', 摘要: '借看板更新日推算已逾期' },
          { id: 'q_rel3', 类别: '支线任务', 等级: 'D', 标题: '夜巡清点', 时限: '4天', 摘要: '未接取借看板更新日推算已逾期' },
        ],
      },
    },
  };
  const st = readState(stat);
  const q1 = st.questBoard.items.find((x) => x.id === 'q_rel1');
  const q2 = st.questBoard.items.find((x) => x.id === 'q_rel2');
  const q3 = st.questBoard.items.find((x) => x.id === 'q_rel3');
  const qFormal = st.questBoard.items.find((x) => x.title === '原版独立急件');
  assert.equal(q1.deadlineDaysLeft, 2, 'q_rel1 /任务列表 原样抄录时限应按自身更新日 4/12 + 5 天 - 4/15 算出剩 2 天');
  assert.equal(formatQuestDeadline(q1).badgeText, '剩 2 天');
  assert.equal(formatQuestDeadline(q1).urgency, 'soon');
  assert.equal(formatQuestDeadline(q1).slipText, '时限 · 剩 2 天', '相对天数推算成功时 slipText 应直出倒计时，不再出现「5天内（剩 2 天）」复读/矛盾');
  assert.equal(q2.deadlineDaysLeft, null, 'q_rel2 在 /任务列表 独立改写为「剩余3天」后，绝不应误借旧情报板更新日错判逾期');
  assert.equal(formatQuestDeadline(q2).slipText, '时限 · 剩余3天');
  assert.equal(q3.deadlineDaysLeft, -1, 'q_rel3 无自身更新日时应回退看板更新日 4/10 + 4 天 - 4/15 算出已逾期 1 天');
  assert.equal(formatQuestDeadline(q3).badgeText, '已逾期');
  assert.equal(formatQuestDeadline(q3).slipText, '时限 · 已逾期 1 天');
  assert.equal(qFormal.deadlineDaysLeft, null, '纯 /任务列表 任务不应借用任务情报板更新日推算相对天数');
  assert.equal(
    formatQuestDeadline({ deadline: '复兴纪元488年-4月-17日', deadlineDaysLeft: 2 }).slipText,
    '时限 · 复兴纪元488年-4月-17日（剩 2 天）',
    '绝对日期时限仍应保留原截止日期与括号倒计时',
  );

  // 3) PC 左侧目录行兜底预览改走 formatQuestDeadline
  const panelSrc = readPanelSources();
  assert.doesNotMatch(panelSrc, /subParts\.push\(`时限 \$\{item\.deadline\}`\)/, '目录兜底预览不得再裸拼原始 item.deadline');
  assert.match(panelSrc, /const idxDlInfo = formatQuestDeadline\(item\);\s*\r?\n\s*if \(idxDlInfo\) subParts\.push\(idxDlInfo\.slipText\);/);
});

test('分段目标状态识别、终局回退守门与原版/DLC 任务等级兼容回归', () => {
  // 1) isClosedTaskStatus：分段完成、未满进度、待回公会交割与否定表述均须判定为未结案
  const openCases = [
    '',
    '进行中',
    '进行中（第一阶段已完成）',
    '进行中（阶段1交涉失败，转入强攻）',
    '推进中 - 已完成第一个小目标',
    '第一阶段已完成',
    '第一阶段顺利完成',
    '阶段1圆满完成',
    '前期调查顺利完成，准备进入下一阶段',
    '子任务已完成',
    '前置任务已完成',
    '分支任务完成',
    '阶段1完成',
    '阶段二已完成，前往阶段三',
    '第一阶段已完成（1/3）',
    '第一个小目标已完成',
    '子目标1完成，待进行子目标2',
    '已完成第一阶段',
    '已完成前期调查',
    '前期勘查完成，待讨伐核心',
    '本阶段已完成',
    '当前目标已完成',
    '部分完成',
    '初步完成',
    '阶段性完成',
    'P1已完成',
    'Phase 1 完成',
    '已完成 1/3',
    '已完成(2/5)',
    '1/4已完成',
    '进度 4/12 已完成',
    '完成度 33%',
    '已完成 50%',
    '未完成',
    '未能完成',
    '无法完成',
    '尚未完成',
    '待完成',
    '并未放弃',
    '强制执行（不可放弃）',
    '未失败',
    '目标已完成，待返回公会提交',
    '目标已完成，待回公会',
    '已完成，待领取奖励',
    '待结算（已完成）',
    '主目标已完成，待交付验收',
    '第一阶段已完结',
    '第一阶段交涉失败，转入备选方案',
    '第一阶段已失败，转入备选方案',
  ];
  for (const st of openCases) {
    assert.equal(isClosedTaskStatus(st), false, `未结案状态不应被误判为已结案: ${JSON.stringify(st)}`);
  }

  // 2) isClosedTaskStatus：真正结案（含全阶段收官、带进度硬失败/放弃、满进度与日期括号）须放行
  const closedCases = [
    '已完成',
    '完成',
    '已完结',
    '已结案',
    '圆满完成',
    '普通完成',
    '折损完成',
    '折损结案',
    '有憾完成',
    '已失败',
    '失败',
    '彻底失败',
    '任务失败',
    '任务失败（进度 1/3）',
    '彻底失败（完成度 33%）',
    '已放弃（2/5）',
    '已失败（未完成）',
    '任务失败，无需返回公会提交',
    '已结束',
    '已取消',
    '已放弃',
    '已作废',
    '已终止',
    '放弃',
    '全部阶段已完成',
    '最终阶段完成',
    '本任务已完成',
    '阶段1已完成，任务已结案',
    '第一阶段超时，任务已失败',
    '第一阶段失败，已放弃',
    '第一阶段失败，任务已完成',
    '已完成（4/12）',
    '已完成（6/24）',
    '已完成（2026/4/12）',
    '于4/5已完成',
    '已完成（3/3）',
    '全部目标已完成 3/3',
    '已完成 100%',
    '已完成（已领取奖励）',
    '已完成，待后续追查',
  ];
  for (const st of closedCases) {
    assert.equal(isClosedTaskStatus(st), true, `真正结案状态应判定为已结案: ${JSON.stringify(st)}`);
  }

  // 3) 玩家反馈复现：冒险者拓展 S 级分段任务完成第一个小目标或待回公会提交时，不得生成待阅结案回执或隐藏任务
  const prevDlcStat = {
    世界: { 地点: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城', 时间: '复兴纪元488年-5月-10日-10:00' },
    任务列表: {
      '深渊裂隙清剿': {
        等级: 'S级',
        状态: '进行中',
        详情: '冒险者公会S级大型团队委托，分三阶段推进。',
        进展: '已抵达外围哨站。',
        奖励: '传说级魔导核 ×1、金币 ×50000',
      },
      '【5阶晋升考核】霜原猎杀': {
        状态: '进行中',
        详情: '第一阶段调查足迹，五阶猎手晋升考核。',
        进展: '开始追踪目标。',
      },
    },
    事件: {
      任务情报板: {
        区域键: '诺瓦瓦伦蒂亚城',
        区域: '诺瓦·瓦伦蒂亚城',
        更新日: '复兴纪元488年-5月-10日',
        曾接取: ['深渊封锁线'],
        列表: [
          {
            id: 'q_s1',
            类别: '剧情任务',
            等级: 'S',
            标题: '深渊封锁线',
            方式: '危机',
            摘要: '封锁三处裂隙节点',
            真相: '【协同守防】[坚守阵地][控制损失] 三节点依次稳固后方能合拢。',
            更新日: '复兴纪元488年-5月-10日',
            预期收益: ['神话圣印 ×1', '传说魔核 ×1', '史诗护符 ×1', '稀有药剂 ×3', '金币 ×2000', '通行凭证 ×1'],
          },
        ],
        笔记: {
          q_s1: { c1: { 标签: '节点一', 状态: '已核实', 内容: '北侧裂隙已定位' } },
        },
      },
    },
  };
  prevDlcStat.任务列表['深渊封锁线'] = { 状态: '进行中', 进展: '已接取。' };

  const midStageStat = JSON.parse(JSON.stringify(prevDlcStat));
  midStageStat.任务列表['深渊裂隙清剿'].状态 = '第一阶段已完成（1/3），前往第二阶段';
  midStageStat.任务列表['【5阶晋升考核】霜原猎杀'].状态 = '目标已完成，待返回行会提交';
  midStageStat.任务列表['深渊封锁线'].状态 = '已完成第一阶段，推进第二阶段';

  const midBoard = questBoardState(midStageStat, { chat: [{ stat: prevDlcStat }, { stat: midStageStat }] });
  assert.ok(midBoard.items.some((x) => x.title === '深渊裂隙清剿' && x.accepted && x.rank === 'S'), 'DLC S级分段任务完成第一目标后应保持进行中');
  assert.ok(midBoard.items.some((x) => x.title === '【5阶晋升考核】霜原猎杀' && x.accepted && x.rank === '5阶'), '待回行会提交的5阶考核任务应保持进行中');
  assert.ok(midBoard.items.some((x) => x.title === '深渊封锁线' && x.accepted), '情报板分段推进中的任务应保持在板进行中');
  assert.equal(hasAiRemovedClosedEntries(midStageStat, { prevStat: prevDlcStat }), false, '分段完成/待提交不得触发途径 B 结案捕获');
  assert.equal(hasClosedQuestLeftovers(midStageStat, { prevStat: prevDlcStat }), false, '情报板分段进行中不得触发途径 A 清理');

  const midMaint = maintainQuestBoard(midStageStat, { historyStats: [prevDlcStat], chatCount: 4 });
  assert.equal(midMaint.skip, true, '分段完成与待交割阶段维护应完全跳过');
  assert.equal(midStageStat.事件.任务情报板['待阅回执'], undefined, '分段完成与待交割阶段绝不能弹出待阅结案回执');
  assert.equal(midStageStat.事件.任务情报板.列表.length, 1, '情报板分段任务不得被提前删除');
  assert.ok(midStageStat.事件.任务情报板.笔记?.q_s1?.c1, '情报板分段任务行动笔记不得被误删');

  // 世界书 EJS（双条目变量更新条）同样不得把分段状态误判为已结案，且正向断言已接取条目仍在输出
  const wbJsonForStage = JSON.parse(fs.readFileSync(path.join(__dirname, `命定任务助手世界书${WORLDBOOK_VERSION}.json`), 'utf8'));
  const updTplStage = Object.values(wbJsonForStage.entries).find((e) => e.order === 101500)?.content || ejsSource;
  const ejsMidUpdate = renderEjs(midStageStat, { source: updTplStage });
  assert.match(ejsMidUpdate, /已接取:深渊封锁线/, '世界书侧应正向保留分段进行中的已接取任务');
  assert.doesNotMatch(ejsMidUpdate, /同步将已完结任务移出任务情报板：[^\n]*深渊封锁线/, '世界书侧不得将分段进行中的板上任务归入已完结移出');

  // 世界书侧同步验证 H1/M1 关键用例（确保 _isClosedTaskStatus 与前端 100% 同源）
  const wbSyncOpenStat = JSON.parse(JSON.stringify(prevDlcStat));
  wbSyncOpenStat.任务列表['深渊封锁线'].状态 = '第一阶段顺利完成';
  const ejsSyncOpen = renderEjs(wbSyncOpenStat, { source: updTplStage });
  assert.match(ejsSyncOpen, /已接取:深渊封锁线/, '世界书侧「第一阶段顺利完成」不得被误判结案');
  const wbSyncAbortStat = JSON.parse(JSON.stringify(prevDlcStat));
  wbSyncAbortStat.任务列表['深渊封锁线'].状态 = '任务失败（进度 1/3）';
  const ejsSyncAbort = renderEjs(wbSyncAbortStat, { source: updTplStage });
  assert.match(ejsSyncAbort, /同步将已完结任务移出任务情报板：[^\n]*深渊封锁线/, '世界书侧「任务失败（进度 1/3）」应准确判为已结案');

  // 4) 终局回退守门（src/actions.js 三处 prevFormal?.status 防污染）
  // 4a) 上轮进行中含「阶段1交涉失败」，本轮强攻胜出被 AI 直接移除（formal === null）→ 必须判「已完成」而非「已失败」，且允许假象余震留种
  const prevWinStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: {
      '港湾暗礁': { 状态: '进行中（阶段1交涉失败，转入强攻）', 进展: '交涉破裂后改由正门突破。' },
      '公会清剿委托': { 等级: 'EX级', 状态: '进行中（第一阶段交涉失败）', 详情: '清剿深渊裂隙' },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-10日',
        曾接取: ['港湾暗礁'],
        列表: [
          {
            id: 'q_win',
            类别: '本地主线',
            等级: 'B',
            标题: '港湾暗礁',
            方式: '调查',
            摘要: '查清暗礁撞船事故',
            真相: '【假象余震】【异常处置】表层事故已结案｜余震引信：锚链内侧残留异界蚀刻。',
            更新日: '复兴纪元488年-6月-10日',
            预期收益: ['稀有罗盘 ×1', '优良魔晶 ×2', '金币 ×300'],
          },
        ],
      },
    },
  };
  const curWinStat = JSON.parse(JSON.stringify(prevWinStat));
  delete curWinStat.任务列表['港湾暗礁'];
  delete curWinStat.任务列表['公会清剿委托'];

  const winMaint = maintainQuestBoard(curWinStat, { historyStats: [prevWinStat], chatCount: 10 });
  const winReceipts = winMaint.stat.事件.任务情报板['待阅回执'] || [];
  const boardWinRcpt = winReceipts.find((r) => r['标题'] === '港湾暗礁');
  const dlcWinRcpt = winReceipts.find((r) => r['标题'] === '公会清剿委托');
  assert.equal(boardWinRcpt?.['终局'], '已完成', '上轮非终态的「阶段1交涉失败」不得把本轮正常结案污染成已失败');
  assert.equal(dlcWinRcpt?.['终局'], '已完成', '上轮非终态失败备注不得污染原版任务回执终局');
  assert.equal(dlcWinRcpt?.['等级'], 'EX', '原版 EX 级任务移除后应保留 EX 等级');
  assert.equal(winMaint.stat.事件.任务情报板?.['导演状态']?.['待引爆']?.[0]?.['类型'], '假象余震', '非终态失败备注不得误阻假象余震留种');

  // 4b) 上轮进行中含「第一阶段已完成」，本轮实际彻底失败被移除 → 必须判「已失败」而非被上轮已完成盖成「已完成」
  const prevLoseStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-15日-12:00' },
    任务列表: {
      '极北押运': {
        等级: '5阶',
        状态: '进行中（第一阶段已完成）',
        进展: '车队遭袭全毁，任务失败。',
        详情: '兽族狩猎行会5阶护送委托',
      },
    },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-10日',
        列表: [],
      },
    },
  };
  const curLoseStat = JSON.parse(JSON.stringify(prevLoseStat));
  delete curLoseStat.任务列表['极北押运'];
  const loseMaint = maintainQuestBoard(curLoseStat, { historyStats: [prevLoseStat], chatCount: 12 });
  const loseRcpt = (loseMaint.stat.事件.任务情报板['待阅回执'] || []).find((r) => r['标题'] === '极北押运');
  assert.equal(loseRcpt?.['终局'], '已失败', '上轮「第一阶段已完成」不得把本轮彻底失败覆盖成已完成');
  assert.equal(loseRcpt?.['等级'], '5阶', '原版 5阶 任务结案回执应准确保留 5阶 等级');

  // 4c) 本轮 formal 被精简为仅含 { 状态: '已完成' } 时，途径 B 回退保留上轮等级；parseReceipts 正确解析 EX 与 5阶
  const curSlimDone = JSON.parse(JSON.stringify(prevLoseStat));
  curSlimDone.任务列表['极北押运'] = { 状态: '已完成' };
  const slimMaint = maintainQuestBoard(curSlimDone, { historyStats: [prevLoseStat], chatCount: 14 });
  const slimBoard = questBoardState(slimMaint.stat);
  const slimRcpt = slimBoard.receipts.find((r) => r.displayTitle === '极北押运');
  assert.equal(slimRcpt?.rank, '5阶', 'parseReceipts 应完整保留 5阶 等级不退化为 C');
  assert.equal(slimRcpt?.outcomeLabel, '已完成');

  // 5) 原版/DLC 等级提取（防「第一阶段」误识别成「1阶」）与 UI 格式化（防拼出「5阶级」）
  assert.equal(extractFormalQuestRank({ key: '【S级晋升考核】', detail: '无奖励实战考核' }), 'S');
  assert.equal(extractFormalQuestRank({ key: '【EX级】失落神国调查', detail: '' }), 'EX');
  assert.equal(extractFormalQuestRank({ key: '荒野猎杀', rank: '五阶', detail: '' }), '5阶');
  assert.equal(extractFormalQuestRank({ key: '第一阶段勘查', detail: '先完成第一阶段地形测绘，不涉及阶位' }), '原版', '「第一阶段」绝不能被误提取成「1阶」');
  assert.equal(normalizeQuestRank('EX级'), 'EX');
  assert.equal(normalizeQuestRank('六阶'), '6阶');
  assert.equal(formatQuestRankLabel('S'), 'S级');
  assert.equal(formatQuestRankLabel('S', { spaced: true }), 'S 级');
  assert.equal(formatQuestRankLabel('EX'), 'EX级');
  assert.equal(formatQuestRankLabel('EX', { spaced: true }), 'EX 级');
  assert.equal(formatQuestRankLabel('5阶'), '5阶');
  assert.equal(formatQuestRankLabel('5阶', { spaced: true }), '5阶');
  assert.equal(formatQuestRankLabel('原版'), '原版');
  assert.equal(formatQuestRankLabel('事件链'), '事件链');
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '本地主线', rank: 'EX', totalSlots: 3 }).label, '神话');
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '本地主线', rank: '5阶', totalSlots: 3 }).label, '传说');
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '支线任务', rank: 'EX', totalSlots: 2 }).label, '稀有', '支线 EX 级应按支线稀有封顶，不得跌落普通');
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '支线任务', rank: '5阶', totalSlots: 2 }).label, '稀有', '支线 5阶 应按支线稀有封顶');
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '支线任务', rank: '2阶', totalSlots: 2 }).label, '优良', '支线 2阶 应对应优良');
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '剧情任务', rank: '5阶', totalSlots: 6 }).label, '传说', '默认原版写实 剧情 5阶 第1栏核心按原等级为传说');
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '剧情任务', rank: '5阶', totalSlots: 6, rewardScale: 'generous' }).label, '神话', '丰厚越级 剧情 5阶 第1栏核心应与 S 级一致升至神话');

  // 4d) L4：已作废/已终止归入已放弃（不触发 autoClaimFormal），复合终态「第一阶段失败，任务已完成」归入已完成
  const prevVoidStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-15日-12:00' },
    任务列表: {
      '作废委托': { 等级: 'B级', 状态: '进行中', 奖励: '稀有短剑 ×1' },
      '逆转委托': { 等级: 'A级', 状态: '进行中', 奖励: '史诗护符 ×1' },
    },
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 更新日: '复兴纪元488年-6月-10日', 列表: [] } },
  };
  const curVoidStat = JSON.parse(JSON.stringify(prevVoidStat));
  curVoidStat.任务列表['作废委托'].状态 = '已作废';
  curVoidStat.任务列表['逆转委托'].状态 = '第一阶段失败，任务已完成';
  const voidMaint = maintainQuestBoard(curVoidStat, { historyStats: [prevVoidStat], chatCount: 16 });
  const voidReceipts = voidMaint.stat.事件.任务情报板['待阅回执'] || [];
  const voidRcpt = voidReceipts.find((r) => r['标题'] === '作废委托');
  const revRcpt = voidReceipts.find((r) => r['标题'] === '逆转委托');
  assert.equal(voidRcpt?.['终局'], '已放弃', '已作废状态应归为已放弃');
  assert.equal(voidRcpt?.['收益结算']?.[0]?.['状态'], 'lost', '已作废任务剩余未领栏位应收口为 lost，不残留 open');
  assert.equal(revRcpt?.['终局'], '已完成', '复合终态「第一阶段失败，任务已完成」应归为已完成');

  // L3：qa_event_hooks 兼容 EX / 5阶 等级归一化
  const hookRankBoard = questBoardState(
    { 世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' }, 任务列表: {}, 事件: {} },
    { eventHooks: { h_ex: { active: true, title: '深渊回响', rank: 'EX级' }, h_5: { active: true, title: '雪原猎祭', rank: '五阶' } } },
  );
  assert.equal(hookRankBoard.items.find((x) => x.title === '深渊回响')?.rank, 'EX');
  assert.equal(hookRankBoard.items.find((x) => x.title === '雪原猎祭')?.rank, '5阶');

  // 6) 微调补强：待交割 0~10 字插词与 EX级 / 1~6阶 前后缀剥离
  for (const st of ['待返回冒险者公会提交', '等待公会结算', '需回公会交付', '待回到兽族狩猎行会提交', '待回分部领取奖励']) {
    assert.equal(isClosedTaskStatus(st), false, `带插词待交割状态应判未结案: ${st}`);
  }
  assert.equal(stripTaskTitle('【EX级】失落神国调查'), '失落神国调查');
  assert.equal(stripTaskTitle('【5阶】霜原猎杀'), '霜原猎杀');
  assert.equal(stripTaskTitle('[三阶] 巡查商路'), '巡查商路');
  assert.equal(stripTaskTitle('霜原猎杀[5阶]'), '霜原猎杀');
  assert.equal(stripTaskTitle('【第一阶段】裂隙勘查'), '[第一阶段]裂隙勘查', '不应把第一阶段当成1阶误剥离');
});

test('外部任务兼容分层与冒险者拓展惰性嗅探联动（0增量门控 + 兽盟双档案区分）', () => {
  const wbJson = JSON.parse(fs.readFileSync(path.join(__dirname, `命定任务助手世界书${WORLDBOOK_VERSION}.json`), 'utf8'));
  const wbEntries = Object.values(wbJson.entries);
  const plotTpl = wbEntries.find((e) => e.order === 1600)?.content;
  const updTpl = wbEntries.find((e) => e.order === 101500)?.content;
  assert.ok(plotTpl && updTpl, '应能读取导出的双条目剧情引导条与变量更新条');

  const defaultBoardList = () => [
    {
      id: 'p1',
      类别: '本地主线',
      等级: 'B',
      标题: '北港清剿海妖',
      方式: '悬赏',
      引导: '冒险者公会公告板',
      地点: '雾晶港',
      摘要: '清剿北港外礁盘聚群海妖',
      真相: '【正面强攻】[击倒头目] 礁盘深处藏有一头母体。',
      更新日: '复兴纪元488年-6月-24日',
      预期收益: ['稀有鱼叉 ×1', '优良海晶 ×2', '金币 ×260'],
    },
    {
      id: 'priv1',
      类别: '剧情任务',
      等级: 'A',
      标题: '暗巷密信追查',
      方式: '调查',
      引导: '黑市中间人私下转交密信',
      地点: '雾晶港',
      摘要: '私下查清港口失踪货箱去向',
      真相: '【悬疑反转】[核实真伪][隐秘行动] 幕后主使是港务副官。',
      更新日: '复兴纪元488年-6月-24日',
      预期收益: ['史诗印戒 ×1', '稀有密钥 ×1', '稀有情报 ×1', '优良魔石 ×2', '金币 ×400', '通行证 ×1'],
    },
    {
      id: 's1',
      类别: '支线任务',
      等级: 'C',
      标题: '护送盐商马车',
      方式: '委托',
      引导: '公会柜台公开招募护卫',
      地点: '雾晶港',
      摘要: '护送盐商车队前往近郊盐场',
      预期收益: ['金币 ×120', '常规药剂 ×2'],
    },
    {
      id: 's2',
      类别: '支线任务',
      等级: 'D',
      标题: '修补防波堤灯',
      方式: '委托',
      引导: '市政公告板张贴告示',
      地点: '雾晶港',
      摘要: '协助工匠更换防波堤旧灯芯',
      预期收益: ['金币 ×60', '照明油 ×2'],
    },
  ];
  const mkBoardStat = ({
    loc = '雾晶港',
    boardRegion = '雾晶港',
    formal = {},
    boardList = defaultBoardList(),
    extraEvents = {},
  } = {}) => ({
    世界: { 地点: loc, 时间: '复兴纪元488年-6月-24日-12:00' },
    任务列表: formal,
    事件: {
      ...extraEvents,
      任务情报板: {
        区域键: boardRegion,
        区域: boardRegion,
        更新日: '复兴纪元488年-6月-24日',
        余波: {
          [boardRegion]: ['[绿]【航运平稳】港口日常贸易秩序井然。', '[黄]【暗流涌动】外礁水域频现魔物踪影。'],
        },
        列表: boardList,
      },
    },
  });

  // 1) 纯外部态：plot 走轻量外部任务推进，update 保留完整词条与任务日记但关闭分批兑现/折损
  const formalOnlyStat = mkBoardStat({
    formal: {
      '深渊裂隙清剿': { 等级: 'S级', 状态: '第一阶段已完成（1/3）', 详情: '冒险者公会S级委托' },
    },
  });
  const plotFormalOnly = renderEjs(formalOnlyStat, { source: plotTpl });
  const updFormalOnly = renderEjs(formalOnlyStat, { source: updTpl });
  assert.doesNotMatch(plotFormalOnly, /\*\*/, 'plot 角色输出不得包含加粗标记');
  assertCleanOutput(updFormalOnly, 'external-only-update');
  assert.match(plotFormalOnly, /外部任务推进:/);
  assert.doesNotMatch(plotFormalOnly, /防早泄与步幅:|波折节拍:|收益边界:|演化与完结:/);
  assert.match(updFormalOnly, /任务日记:/, '纯外部态应保留常规任务日记触发资格');
  assert.match(updFormalOnly, /无论停留当地还是返回旧区域/, '纯外部态应保留完整区域与世界词条规则');
  assert.doesNotMatch(updFormalOnly, /收益兑现:|折损与失效:/, '纯外部态变量更新条不得注入收益兑现与折损规则');

  // 2) 混合态（情报板已有活跃任务 + 同时有纯外部任务）：保留板上规则并补「外部任务豁免」
  const mixedStat = mkBoardStat({
    formal: {
      '北港清剿海妖': { 状态: '进行中', 进展: '已接取。' },
      '深渊裂隙清剿': { 等级: 'S级', 状态: '进行中', 详情: '外部公会大委托' },
    },
  });
  const plotMixed = renderEjs(mixedStat, { source: plotTpl });
  assert.doesNotMatch(plotMixed, /\*\*/);
  assert.match(plotMixed, /外部任务豁免:/);
  assert.match(plotMixed, /防早泄与步幅:/, '混合态应继续保留板上主线的推进铁律规则');
  assert.match(plotMixed, /有感阻力不卡关:/);
  assert.match(plotMixed, /自由生长:/);
  assert.doesNotMatch(plotMixed, /外部任务推进:/, '混合态不应与纯外部推进重复');

  // 3) 冒险者拓展惰性嗅探：未装 DLC 与「已装 DLC 但常规逛街」均严格 0 字节增量
  const advProfile = {
    冒险者扩展: {
      冒险者等级: 'B',
      贡献值: { 总计: 900, 可用: 400 },
      履历: { D: 2, C: 3, B: 1, A: 0, S: 0, EX: 0 },
      导师系统: { 模式: '关闭', 对象: '' },
      团队系统: { 模式: '队长', 团队名: '银帆小队', 团队成员: ['艾琳'] },
    },
  };
  const huntProfile = {
    狩猎行会: {
      猎手阶位: '四阶',
      积分: { 总计: 5200, 可用: 1200 },
      履历: { 一阶: 1, 二阶: 2, 三阶: 3, 四阶: 1, 五阶: 0, 六阶: 0 },
      导师系统: { 模式: '关闭', 对象: '' },
      团队系统: { 模式: '成员', 团队名: '朔风猎团', 团队成员: ['巴尔'] },
    },
  };
  const idleNoDlc = mkBoardStat({ loc: '雾晶港-南街市场' });
  const idleWithDlc = mkBoardStat({ loc: '雾晶港-南街市场', extraEvents: advProfile });
  const strollChat = [{ is_user: true, mes: '我在集市买了点干粮，准备四处逛逛。' }];
  assert.equal(
    renderEjs(idleWithDlc, { source: plotTpl, chat: strollChat }),
    renderEjs(idleNoDlc, { source: plotTpl, chat: strollChat }),
    '已装 DLC 但平时逛街打怪时剧情引导条必须严格 0 字节增量',
  );
  assert.equal(
    renderEjs(idleWithDlc, { source: updTpl, chat: strollChat }),
    renderEjs(idleNoDlc, { source: updTpl, chat: strollChat }),
    '已装 DLC 但平时逛街打怪时变量更新条必须严格 0 字节增量',
  );
  // 未装 DLC 即使在公会查看委托板也绝不出现 DLC 联动文案
  const askBoardChat = [{ is_user: true, mes: '我去冒险者公会看看委托板有什么任务。' }];
  const noDlcAskPlot = renderEjs(mkBoardStat({ loc: '雾晶港-冒险者公会' }), { source: plotTpl, chat: askBoardChat });
  assert.doesNotMatch(noDlcAskPlot, /冒险者公会联动:|狩猎行会联动:|\[GuildBoard\]|\[HuntBoard\]/);

  // 4) 借板上市门控：靠近公会/询问委托板且存在公开待接条目时触发；仅有非公开条目时不触发
  const guildAskPlot = renderEjs(
    mkBoardStat({ loc: '雾晶港-冒险者公会', extraEvents: advProfile }),
    { source: plotTpl, chat: askBoardChat },
  );
  assert.doesNotMatch(guildAskPlot, /\*\*/);
  assert.match(guildAskPlot, /冒险者公会联动:/);
  assert.match(guildAskPlot, /\[GuildBoard\]/);
  assert.match(guildAskPlot, /按冒险者公会原规则与应有数量正常生成，不缩减委托数/);
  assert.match(guildAskPlot, /有适合当前冒险者公会的在板「公开」可接条目时顺带并入/);
  assert.match(guildAskPlot, /其余栏位照常按原规则补足/);
  assert.match(guildAskPlot, /禁止填入「非公开」条目/);
  assert.match(guildAskPlot, /另含对应品质额外收获/);
  assert.match(guildAskPlot, /不额外添加超标物品/);
  assert.doesNotMatch(guildAskPlot, /如实展示现有公开项|不必为凑满 3 项/, '不得再出现诱导模型掐断冒险者公会原版委托数量的旧措辞');
  assert.match(guildAskPlot, /并入的公开项仅用于 <user> 的常规栏位，高阶同伴或高阶队伍在冒险者公会另接高阶委托时不受低阶条目限制/);

  const privateOnlyBoard = mkBoardStat({
    loc: '雾晶港-冒险者公会',
    extraEvents: advProfile,
    boardList: [defaultBoardList()[1]],
  });
  const privateOnlyPlot = renderEjs(privateOnlyBoard, { source: plotTpl, chat: askBoardChat });
  assert.doesNotMatch(privateOnlyPlot, /冒险者公会联动:|\[GuildBoard\]/, '板上无未接取公开告示时不得触发借板上市');

  // 5) 已接取公开任务交割结算（剧情引导条 + 变量更新条分工无逐字重复）
  const acceptedPublicStat = mkBoardStat({
    loc: '雾晶港-码头',
    extraEvents: advProfile,
    formal: { '北港清剿海妖': { 状态: '进行中', 进展: '正在清理外围。' } },
  });
  const accPubPlot = renderEjs(acceptedPublicStat, { source: plotTpl, chat: strollChat });
  const accPubUpd = renderEjs(acceptedPublicStat, { source: updTpl, chat: strollChat });
  assert.doesNotMatch(accPubPlot, /\*\*/);
  assertCleanOutput(accPubUpd, 'adv-dlc-accepted-public-upd');
  assert.match(accPubPlot, /冒险者公会联动:[\s\S]*<task_info>[\s\S]*贡献值与履历结算/);
  assert.doesNotMatch(accPubPlot, /\[GuildBoard\]/, '非公会场景推进已接公开任务时不应触发借板上市');
  assert.match(accPubUpd, /冒险者公会交割结算:[\s\S]*不提前写入 `已兑现`[\s\S]*不改动原有贡献值与履历变量/);

  // 6) 建板读档参考 + 兽族联盟区域双档案区分（两者共存时按地区优先）
  const dualEvents = { ...advProfile, ...huntProfile };
  const beastAskStat = mkBoardStat({
    loc: '兽族联盟-风语草原-风信子城-狩猎行会',
    boardRegion: '风信子城',
    extraEvents: dualEvents,
  });
  const beastPlot = renderEjs(beastAskStat, { source: plotTpl, chat: [{ is_user: true, mes: '查看悬赏榜。' }] });
  assert.doesNotMatch(beastPlot, /\*\*/);
  assert.match(beastPlot, /狩猎行会联动:[\s\S]*\[HuntBoard\][\s\S]*D~S 级对应 1~5 阶[\s\S]*高阶同伴或高阶队伍在狩猎行会另接高阶委托时不受低阶条目限制[\s\S]*积分与履历结算/);
  assert.doesNotMatch(beastPlot, /冒险者公会联动:|\[GuildBoard\]/, '兽族区域双档案共存时应优先狩猎行会而非冒险者公会');

  const humanAskStat = mkBoardStat({
    loc: '瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城-冒险者公会',
    boardRegion: '诺瓦·瓦伦蒂亚城',
    extraEvents: dualEvents,
  });
  const humanPlot = renderEjs(humanAskStat, { source: plotTpl, chat: askBoardChat });
  assert.match(humanPlot, /冒险者公会联动:[\s\S]*\[GuildBoard\]/);
  assert.doesNotMatch(humanPlot, /狩猎行会联动:|\[HuntBoard\]/, '非兽族区域双档案共存时应优先冒险者公会');

  // 建板轮（init）双档案参考
  const beastInitStat = {
    世界: { 地点: '兽族联盟-风语草原-风信子城', 时间: '复兴纪元488年-6月-24日-12:00' },
    任务列表: {},
    事件: { ...dualEvents },
  };
  const beastInitUpd = renderEjs(beastInitStat, { source: updTpl });
  assertCleanOutput(beastInitUpd, 'adv-dlc-beast-init-upd');
  assert.match(beastInitUpd, /狩猎行会档案参考:[\s\S]*猎手阶位：四阶[\s\S]*成员（朔风猎团）[\s\S]*1~5 阶对应 D~S 级[\s\S]*贴合当前阶位/);

  const humanInitStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-24日-12:00' },
    任务列表: {},
    事件: { ...dualEvents },
  };
  const humanInitUpd = renderEjs(humanInitStat, { source: updTpl });
  assertCleanOutput(humanInitUpd, 'adv-dlc-human-init-upd');
  assert.match(humanInitUpd, /冒险者公会档案参考:[\s\S]*冒险者等级：B[\s\S]*队长（银帆小队）[\s\S]*贴合当前等级/);

  // 7) 一审补齐回归（M3 / M4 / M5 / L1 / L2 / L3 + 仅支线+外部、事件链+外部与 resolveRegionText）
  // 7a) M3：仅接取公开支线时，plot/update 均不得出现「微词条门槛」「核心奖励」「核心栏位」「已失效」
  const sideOnlyPubStat = mkBoardStat({
    loc: '雾晶港-码头',
    extraEvents: advProfile,
    formal: { '护送盐商马车': { 状态: '进行中', 进展: '刚出城门。' } },
  });
  const sidePubPlot = renderEjs(sideOnlyPubStat, { source: plotTpl, chat: strollChat });
  const sidePubUpd = renderEjs(sideOnlyPubStat, { source: updTpl, chat: strollChat });
  assert.match(sidePubPlot, /冒险者公会联动:[\s\S]*明面报酬留到返回交割/);
  assert.doesNotMatch(sidePubPlot, /微词条门槛|核心奖励|划除第 1 栏/, '仅接取公开支线时 plot 不得带微词条门槛或核心奖励说明');
  assert.match(sidePubUpd, /冒险者公会交割结算:[\s\S]*明面报酬在返回验收交割前不提前写入 `已兑现`/);
  assert.doesNotMatch(sidePubUpd, /微词条门槛|核心栏位|已失效/, '仅接取公开支线时 update 不得带微词条门槛、核心栏位或已失效说明');

  // 7b) M3：纯骨架无微词条的公开本地主线，保留核心奖励但省略微词条门槛半句
  const plainLocalList = defaultBoardList();
  plainLocalList[0].真相 = '【正面强攻】礁盘深处藏有一头母体。';
  const plainLocalStat = mkBoardStat({
    loc: '雾晶港-码头',
    extraEvents: advProfile,
    boardList: plainLocalList,
    formal: { '北港清剿海妖': { 状态: '进行中', 进展: '抵达礁盘。' } },
  });
  const plainLocalPlot = renderEjs(plainLocalStat, { source: plotTpl, chat: strollChat });
  const plainLocalUpd = renderEjs(plainLocalStat, { source: updTpl, chat: strollChat });
  assert.match(plainLocalPlot, /明面报酬与核心奖励留到返回交割/);
  assert.doesNotMatch(plainLocalPlot, /如果未满足微词条门槛/, '纯骨架无微词条公开主线不应带微词条门槛半句');
  assert.match(plainLocalUpd, /明面报酬与核心栏位在返回验收交割前不提前写入 `已兑现`/);
  assert.doesNotMatch(plainLocalUpd, /因未满足微词条门槛/, '纯骨架无微词条公开主线 update 侧不应带微词条门槛半句');

  // 7c) M4：仅 ★已锁定（intent、未接取）公开任务，逛街/换区严格 0 增量，去公会看榜照常触发借板上市
  const intentBoardList = [
    defaultBoardList()[1],
    { ...defaultBoardList()[1], id: 'priv2', 标题: '黑市失踪案' },
    defaultBoardList()[2],
  ];
  const intentOnlyPublicStat = mkBoardStat({
    loc: '雾晶港-南街市场',
    extraEvents: advProfile,
    boardList: intentBoardList,
  });
  intentOnlyPublicStat.事件.任务情报板['意向'] = ['s1'];
  const intentNoDlcStat = mkBoardStat({
    loc: '雾晶港-南街市场',
    boardList: intentBoardList,
  });
  intentNoDlcStat.事件.任务情报板['意向'] = ['s1'];
  assert.equal(
    renderEjs(intentOnlyPublicStat, { source: plotTpl, chat: strollChat }),
    renderEjs(intentNoDlcStat, { source: plotTpl, chat: strollChat }),
    '星标未接取公开任务平时逛街时剧情引导条必须 0 增量',
  );
  assert.equal(
    renderEjs(intentOnlyPublicStat, { source: updTpl, chat: strollChat }),
    renderEjs(intentNoDlcStat, { source: updTpl, chat: strollChat }),
    '星标未接取公开任务平时逛街时变量更新条必须 0 增量',
  );
  const intentAtGuildPlot = renderEjs(
    { ...intentOnlyPublicStat, 世界: { ...intentOnlyPublicStat.世界, 地点: '雾晶港-冒险者公会' } },
    { source: plotTpl, chat: askBoardChat },
  );
  assert.match(intentAtGuildPlot, /冒险者公会联动:[\s\S]*\[GuildBoard\]/, '星标未接取公开任务在公会看榜时仍应触发借板上市');

  // 7d) M5：旅馆前台等非公会高频词绝不误触借板上市
  const innStat = mkBoardStat({ loc: '雾晶港-橡木旅馆', extraEvents: advProfile });
  const innChat = [{ is_user: true, mes: '我走到旅馆前台向店主和接待员租一间房。' }];
  const innPlot = renderEjs(innStat, { source: plotTpl, chat: innChat });
  assert.doesNotMatch(innPlot, /冒险者公会联动:|\[GuildBoard\]/, '旅馆前台/接待员不得误触发冒险者公会借板上市');

  // 7e) L1 + resolveRegionText：风信子城-狩猎行会不误换区，风泣雪原-狩猎行会不误判隔绝
  assert.equal(resolveRegionText('兽族联盟-风语草原-风信子城-狩猎行会').name, '风信子城');
  const snowHuntStat = mkBoardStat({
    loc: '兽族联盟-风泣雪原-狩猎行会',
    boardRegion: '风泣雪原',
    extraEvents: dualEvents,
  });
  const snowHuntPlot = renderEjs(snowHuntStat, { source: plotTpl, chat: [{ is_user: true, mes: '查看悬赏榜。' }] });
  assert.doesNotMatch(snowHuntPlot, /当前处于隔绝环境/, '风泣雪原-狩猎行会属于有人场所，不得误判隔绝环境');
  assert.match(snowHuntPlot, /狩猎行会联动:[\s\S]*\[HuntBoard\]/);

  // 7f) L2：单条目合并模式（all）下已接取公开任务须保留「验收前不提前写入 已兑现」约束
  const accPubAll = renderEjs(acceptedPublicStat, { chat: strollChat });
  assertCleanOutput(accPubAll, 'adv-dlc-accepted-public-all');
  assert.match(accPubAll, /验收前不提前写入 `已兑现`/, '单条目 all 模式下已接取公开任务须保留不提前写入已兑现约束');

  // 7g) L3：世界书模板遇到 3阶 / B级 不拼出 3阶级 / B级级
  const stageRankList = defaultBoardList();
  stageRankList[0].等级 = '3阶';
  const stageRankStat = mkBoardStat({
    loc: '雾晶港-码头',
    boardList: stageRankList,
    formal: { '北港清剿海妖': { 状态: '进行中', 进展: '进行中。' } },
  });
  const stageRankPlot = renderEjs(stageRankStat, { source: plotTpl });
  const stageRankUpd = renderEjs(stageRankStat, { source: updTpl });
  assert.match(stageRankPlot, /｜3阶｜/);
  assert.doesNotMatch(stageRankPlot, /3阶级|B级级/);
  assert.match(stageRankUpd, /｜3阶｜/);
  assert.doesNotMatch(stageRankUpd, /3阶级|B级级/);

  // 7h) 仅支线 + 外部任务组合态、事件链 + 外部任务组合态
  const sidePlusFormalStat = mkBoardStat({
    formal: {
      '护送盐商马车': { 状态: '进行中', 进展: '出发。' },
      '深渊裂隙清剿': { 等级: 'S级', 状态: '进行中', 详情: '外部 S 级委托' },
    },
  });
  const sidePlusFormalPlot = renderEjs(sidePlusFormalStat, { source: plotTpl });
  assert.match(sidePlusFormalPlot, /外部任务豁免:/);
  assert.match(sidePlusFormalPlot, /支线任务限本区单点闭环直接推进/);
  assert.doesNotMatch(sidePlusFormalPlot, /防早泄与步幅:|波折节拍:/);

  const chainPlusFormalStat = mkBoardStat({
    boardList: [
      { ...defaultBoardList()[0], 标题: '【事件链】星海余波', 真相: '【事件链】原事件链独立推进' },
      defaultBoardList()[2],
    ],
    formal: {
      '星海余波': { 状态: '进行中' },
      '深渊裂隙清剿': { 等级: 'S级', 状态: '进行中' },
    },
  });
  const chainPlusFormalPlot = renderEjs(chainPlusFormalStat, { source: plotTpl });
  assert.match(chainPlusFormalPlot, /事件链豁免:/);
  assert.match(chainPlusFormalPlot, /外部任务推进:/);
});

test('记忆插件隐藏旧楼层（is_system: true）双轨免疫回归与末尾变量更新白名单兼容', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;

  // 构造模拟柏宝书（VOID_memory）开启滚动隐藏的聊天记录：
  // 开场白 + 前 10 轮真实对话全被置 is_system: true，穿插 3 条 is_user: false 的系统摘要卡片，仅保留最近 3 轮未隐藏对话（可见 6 条，真实进度 26）
  const buildHiddenWindowChat = ({ hiddenTurns = 10, visibleTurns = 3, summaryCards = 3, trailingUser = false, trailingExtraAi = false } = {}) => {
    const arr = [{ is_user: false, is_system: true, mes: '开场白（已隐藏）' }];
    for (let t = 0; t < hiddenTurns; t += 1) {
      arr.push({ is_user: true, is_system: true, mes: `隐藏用户#${t}` });
      arr.push({ is_user: false, is_system: true, mes: `隐藏AI#${t}` });
    }
    for (let s = 0; s < summaryCards; s += 1) {
      arr.push({ is_user: false, is_system: true, mes: `摘要卡片#${s}` });
    }
    for (let t = 0; t < visibleTurns; t += 1) {
      arr.push({ is_user: true, is_system: false, mes: `近期用户#${t}` });
      arr.push({ is_user: false, is_system: false, mes: `近期AI#${t}` });
    }
    if (trailingUser) arr.push({ is_user: true, is_system: false, mes: '新发玩家消息' });
    if (trailingExtraAi) arr.push({ is_user: false, is_system: false, mes: '新AI回复' });
    return arr;
  };

  // 1) 长周期计数（progressChatCount）vs 短周期计数（effectiveChatCount）严格分流：
  // 隐藏 10 轮 + 保留 3 轮 + 3 条摘要卡 -> 可见数卡在 6，但进度 = 6 + 10 * 2 = 26（绝不被摘要卡片虚增，也不因滚动隐藏卡死）
  const hidden10Chat = buildHiddenWindowChat({ hiddenTurns: 10, visibleTurns: 3, summaryCards: 3 });
  assert.equal(effectiveChatCount(hidden10Chat), 6);
  assert.equal(progressChatCount(hidden10Chat), 26);

  // 2) 间章冷却与因果引爆免疫滚动隐藏（前端透传旧 shortCount=6 也不能覆盖真实 chat 进度）
  const interludeStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-12日',
        导演状态: {
          间章至消息数: 27,
          待引爆: [{ 标题: '暗渠旧案', 类型: '假象余震', 引信: '木栓渗出机油', 触发后消息数: '27', 过期消息数: '37' }],
        },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '修补海堤', 方式: '委托', 摘要: '排查堤脚裂缝', 预期收益: ['金币 ×150'] },
        ],
        余波: { 雾晶港: ['[绿]【海港如常】通航平稳。', '[黄]【货栈偏紧】南货栈近几日人手吃紧。', '[绿]【鱼市兴旺】渔获充沛。'] },
      },
    },
  };
  // 进度 26 < 27：前后端均保持间章静默，抑制 refill 且不提前引爆引信
  assert.equal(hasExpiredDirectorLeads(interludeStat, { chat: hidden10Chat, chatCount: 6 }), false);
  const stillInterludePlot = renderEjs(interludeStat, { chat: hidden10Chat, lastUserMessageId: hidden10Chat.length - 1, source: plotTpl });
  const stillInterludeUpd = renderEjs(interludeStat, { chat: hidden10Chat, lastUserMessageId: hidden10Chat.length - 1, source: updTpl });
  assert.match(stillInterludePlot, /间章静默:/);
  assert.doesNotMatch(stillInterludePlot, /异常细节:|需要铺垫新委托传闻时/);
  assert.doesNotMatch(stillInterludeUpd, /补足空缺/);

  // 继续对话推进 1 轮并滚动隐藏最老 1 轮（隐藏 11 轮 + 保留 3 轮 + 再加 2 张摘要卡片）：可见消息数仍卡在 6，但进度升至 28 >= 27！
  const hidden11Chat = buildHiddenWindowChat({ hiddenTurns: 11, visibleTurns: 3, summaryCards: 5 });
  assert.equal(effectiveChatCount(hidden11Chat), 6);
  assert.equal(progressChatCount(hidden11Chat), 28);
  assert.equal(hasExpiredDirectorLeads(interludeStat, { chat: hidden11Chat, chatCount: 6 }), true, '即使前端透传旧 shortCount=6，有 chat 时长周期仍必须解封');
  const unlockedPlot = renderEjs(interludeStat, { chat: hidden11Chat, lastUserMessageId: hidden11Chat.length - 1, source: plotTpl });
  const unlockedUpd = renderEjs(interludeStat, { chat: hidden11Chat, lastUserMessageId: hidden11Chat.length - 1, source: updTpl });
  assert.doesNotMatch(unlockedPlot, /间章静默:/, '滚动隐藏下跨过 27 后必须正常解除间章静默');
  assert.match(unlockedPlot, /需要铺垫新委托传闻时/, '解除间章后世界书剧情引导条必须恢复补板传闻提示');
  assert.match(unlockedUpd, /补足空缺/, '解除间章后世界书变量更新条必须恢复补足空缺');
  assert.doesNotMatch(unlockedPlot, /异常细节:|木栓渗出机油/, '假象余震下线后老档残留引信应静默跳过不泄露');

  // 继续滚动隐藏至进度 38 > 37（可见数依然停在 6）：待引爆应正常过期清理
  const hidden16Chat = buildHiddenWindowChat({ hiddenTurns: 16, visibleTurns: 3, summaryCards: 8 });
  assert.equal(effectiveChatCount(hidden16Chat), 6);
  assert.equal(progressChatCount(hidden16Chat), 38);
  assert.equal(hasExpiredDirectorLeads(interludeStat, { chat: hidden16Chat }), true);
  assert.equal(sweepExpiredDirectorLeads(interludeStat, { chat: hidden16Chat }).stat['事件']['任务情报板']['导演状态'], undefined);

  // 3) 短周期窗口（待重扫 / 仅本次关注方向）在滚动隐藏下：发消息等待期内新鲜，AI 回复落地同期即使隐藏旧楼也绝不连环重扫
  const rescanBaseStat = {
    命运点数: 300,
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 更新日: '复兴纪元488年-6月-12日', 列表: [] } },
  };
  const reqRes = requestQuestRescan(rescanBaseStat, hidden10Chat.length - 1, effectiveChatCount(hidden10Chat), {
    chat: hidden10Chat,
    focusText: '港湾黑市',
    focusMode: 'once',
  });
  assert.ok(!reqRes.error);
  const pendingStat = reqRes.stat;
  assert.equal(pendingStat['事件']['任务情报板']['待重扫']['消息数'], '6');
  assert.equal(pendingStat['事件']['任务情报板']['待重扫']['进度'], '26');
  assert.equal(pendingStat['事件']['任务情报板']['关注方向']['进度'], '26');

  // 用户发送新消息、同时柏宝书立刻滚动隐藏 1 轮（可见数反而从 6 掉到 5，但进度 27 = 26+1 且末尾是 user）-> 必须保持新鲜！
  const userWaitAfterHide = [
    ...buildHiddenWindowChat({ hiddenTurns: 11, visibleTurns: 2, summaryCards: 3 }),
    { is_user: true, is_system: false, mes: '我发了重扫指令' },
  ];
  assert.equal(effectiveChatCount(userWaitAfterHide), 5);
  assert.equal(progressChatCount(userWaitAfterHide), 27);
  assert.equal(rescanFresh(pendingStat['事件']['任务情报板']['待重扫'], { chat: userWaitAfterHide, floor: userWaitAfterHide.length - 1 }), true);
  assert.equal(questRescanDone(pendingStat, userWaitAfterHide.length - 1, effectiveChatCount(userWaitAfterHide), { chat: userWaitAfterHide }), false);
  assert.equal(isOnceFocusExpired(pendingStat['事件']['任务情报板'], { chat: userWaitAfterHide, floor: userWaitAfterHide.length - 1 }), false);
  const waitRescanUpd = renderEjs(pendingStat, { chat: userWaitAfterHide, lastUserMessageId: userWaitAfterHide.length - 1, source: updTpl });
  const waitRescanPlot = renderEjs(pendingStat, { chat: userWaitAfterHide, lastUserMessageId: userWaitAfterHide.length - 1, source: plotTpl });
  assert.match(waitRescanUpd, /已支付 100 FP 启动地区情报重扫/, '等待 AI 回复的隐藏窗口期仍须正常注入重扫指令');
  assert.match(waitRescanPlot, /已启动地区情报重扫/);
  assert.match(waitRescanPlot, /港湾黑市/);

  // 流式占位推入 AI 回复且同时保持可见 6 条（generating: true）：rescanFresh 变 false，但 rescanInFlight 必须保持 true
  assert.equal(rescanFresh(pendingStat['事件']['任务情报板']['待重扫'], { chat: hidden11Chat, floor: hidden11Chat.length - 1 }), false);
  assert.equal(rescanInFlight(pendingStat['事件']['任务情报板']['待重扫'], { chat: hidden11Chat, floor: hidden11Chat.length - 1, generating: true }), true);

  // AI 回复落地（visible 仍为 6 <= 6，但进度 28 = 26+2）：前后端与世界书必须同步判定已消费，绝不连环重扫！
  assert.equal(isRescanWindowConsumed(pendingStat['事件']['任务情报板']['待重扫'], { chat: hidden11Chat, floor: hidden11Chat.length - 1 }), true);
  assert.equal(questRescanDone(pendingStat, hidden11Chat.length - 1, effectiveChatCount(hidden11Chat), { chat: hidden11Chat }), true);
  assert.equal(isOnceFocusExpired(pendingStat['事件']['任务情报板'], { chat: hidden11Chat, floor: hidden11Chat.length - 1 }), true);
  const afterRescanUpd = renderEjs(pendingStat, { chat: hidden11Chat, lastUserMessageId: hidden11Chat.length - 1, source: updTpl });
  const afterRescanPlot = renderEjs(pendingStat, { chat: hidden11Chat, lastUserMessageId: hidden11Chat.length - 1, source: plotTpl });
  assert.doesNotMatch(afterRescanUpd, /启动地区情报重扫/, 'AI 回复落地后即使可见消息数停留在 6，世界书也不得连环重扫');
  assert.doesNotMatch(afterRescanPlot, /已启动地区情报重扫/);
  const maintAfter = maintainQuestBoard(pendingStat, { chat: hidden11Chat, chatCount: 6, floor: hidden11Chat.length - 1 });
  assert.ok(!maintAfter.skip);
  assert.equal(maintAfter.stat['事件']['任务情报板']['待重扫'], undefined);
  assert.equal(maintAfter.stat['事件']['任务情报板']['关注方向'], undefined);

  // 4) 待阅回执在滚动隐藏下已阅/收起与清理、取消隐藏不误清及 liveChat=null 不覆写旧计数
  const rcptStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        待阅回执: [{ id: 'q_r1', 标题: '旧案卷', 终局: '已完成', 原因: '顺利交差', 已阅: false }],
      },
    },
  };
  const markedHidden = markReceiptsRead(rcptStat, { chat: hidden10Chat, chatCount: 6 }).stat;
  assert.equal(markedHidden['事件']['任务情报板']['待阅回执'][0]['已阅消息数'], '6');
  assert.equal(markedHidden['事件']['任务情报板']['待阅回执'][0]['已阅进度'], '26');
  assert.equal(hasExpiredReceipts(markedHidden, { chat: userWaitAfterHide, chatCount: 5 }), false, '用户未得 AI 回复前不得清除已阅回执');
  // 取消隐藏 1 轮旧消息（可见条数变为 8 > 6，但进度仍为 26）时，不得误判推进并提前清掉回执
  const unhidden10Chat = buildHiddenWindowChat({ hiddenTurns: 9, visibleTurns: 4, summaryCards: 3 });
  assert.equal(effectiveChatCount(unhidden10Chat), 8);
  assert.equal(progressChatCount(unhidden10Chat), 26);
  assert.equal(hasExpiredReceipts(markedHidden, { chat: unhidden10Chat }), false, '取消隐藏旧楼层未推进新回合时绝不能误清已阅回执');
  assert.equal(hasExpiredReceipts(markedHidden, { chat: hidden11Chat, chatCount: 6 }), true, 'AI 回复后即使可见数仍为 6，已阅回执也必须正常清理');
  assert.equal(sweepExpiredReceipts(markedHidden, { chat: hidden11Chat, chatCount: 6 }).stat['事件']['任务情报板']['待阅回执'], undefined);

  // dismissReceipt 在滚动隐藏下的已阅进度写入 + 宿主 chat=null 时不得写 '0' 覆盖既有已阅消息数/进度
  const dismissedHidden = dismissReceipt(rcptStat, 'q_r1', { chat: hidden10Chat, chatCount: effectiveChatCount(hidden10Chat) }).stat;
  assert.equal(dismissedHidden['事件']['任务情报板']['待阅回执'][0]['已阅消息数'], '6');
  assert.equal(dismissedHidden['事件']['任务情报板']['待阅回执'][0]['已阅进度'], '26');
  const dismissedNullChat = dismissReceipt(markedHidden, 'q_r1', { chat: null, chatCount: effectiveChatCount(null) }).stat;
  assert.equal(dismissedNullChat['事件']['任务情报板']['待阅回执'][0]['已阅消息数'], '6', 'chat=null 时不得覆写原已阅消息数');
  assert.equal(dismissedNullChat['事件']['任务情报板']['待阅回执'][0]['已阅进度'], '26', 'chat=null 时不得丢失原已阅进度');

  // 5) 补充一审全边界：取消隐藏不误废重扫、老存档无进度插摘要卡、cancelQuestRescan/readState/once/sweepClosedQuests(messages) 与 MVU 防抢跑信号
  // 5a) 取消隐藏旧消息后发新消息等待 AI 回复（visible 9 > 6+1，但 progress 27 = 26+1 && !assistant）：有 进度 锚点时不得被旧可见数提前判废
  const unhiddenUserWait = [
    ...buildHiddenWindowChat({ hiddenTurns: 9, visibleTurns: 4, summaryCards: 3 }),
    { is_user: true, is_system: false, mes: '取消隐藏后新发消息' },
  ];
  assert.equal(effectiveChatCount(unhiddenUserWait), 9);
  assert.equal(progressChatCount(unhiddenUserWait), 27);
  assert.equal(rescanFresh(pendingStat['事件']['任务情报板']['待重扫'], { chat: unhiddenUserWait, floor: unhiddenUserWait.length - 1 }), true);

  // 5b) 老存档无 进度 字段、仅有 楼层:'24' 与 消息数:'6'，玩家发新消息同时记忆插件插 1 张摘要卡（floor=26, count=7, !assistant）：不得被 floor 抢先误废
  const legacyPending = { 楼层: '24', 消息数: '6' };
  assert.equal(rescanFresh(legacyPending, { chatCount: 7, floor: 26, lastIsAssistant: false }), true);
  // 若滚动隐藏导致可见数卡在 6 且 floor 跨到 26（AI 落地）：老存档仍能靠楼层防连环重扫
  assert.equal(rescanFresh(legacyPending, { chatCount: 6, floor: 26, lastIsAssistant: true }), false);

  // 5c) readState 输出、cancelQuestRescan、单独 setQuestFocus({ mode:'once' }) 与 rescanInFlight 边界
  const stateWait = readState(pendingStat, { chat: userWaitAfterHide, floor: userWaitAfterHide.length - 1 });
  assert.equal(stateWait.questBoard.rescanPending, true);
  assert.equal(stateWait.questBoard.focus.active, true);
  const stateInFlight = readState(pendingStat, { chat: hidden11Chat, floor: hidden11Chat.length - 1, generating: true });
  assert.equal(stateInFlight.questBoard.rescanInFlight, true);
  assert.equal(rescanInFlight({ 消息数: '6', 进度: '26' }, { chat: buildHiddenWindowChat({ hiddenTurns: 10, visibleTurns: 3 }), lastIsAssistant: true, progressCount: 27, generating: true }), true);
  assert.equal(rescanInFlight({ 消息数: '6', 进度: '26' }, { chat: buildHiddenWindowChat({ hiddenTurns: 12, visibleTurns: 3 }), generating: true }), false);
  const canceledRescan = cancelQuestRescan(pendingStat, userWaitAfterHide.length - 1, effectiveChatCount(userWaitAfterHide), { chat: userWaitAfterHide });
  assert.ok(!canceledRescan.error);
  assert.equal(canceledRescan.stat['事件']['任务情报板']['待重扫'], undefined);

  const standaloneOnce = setQuestFocus(rescanBaseStat, '深海遗物', { mode: 'once', chat: hidden10Chat, floor: hidden10Chat.length - 1 }).stat;
  assert.equal(standaloneOnce['事件']['任务情报板']['关注方向']['进度'], '26');
  assert.equal(isOnceFocusExpired(standaloneOnce['事件']['任务情报板'], { chat: userWaitAfterHide }), false);
  assert.equal(isOnceFocusExpired(standaloneOnce['事件']['任务情报板'], { chat: hidden11Chat }), true);

  // 5d) sweepClosedQuests 仅传 { messages } 时仍必须用 progressChatCount 写入导演引信与间章冷却
  const msgOnlyCloseStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-12日' },
    任务列表: { 港湾密谋: { 状态: '已完成' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        列表: [{ id: 'q_s_msg', 类别: '剧情任务', 等级: 'B', 标题: '港湾密谋', 真相: '【拼图寻踪】结案｜后续引信：码头残印', 预期收益: ['1', '2', '3', '4', '5', '6'] }],
      },
    },
  };
  const msgSweptDir = sweepClosedQuests(msgOnlyCloseStat, { messages: hidden10Chat }).stat['事件']['任务情报板']['导演状态'];
  assert.equal(msgSweptDir['间章至消息数'], 32);
  assert.equal(msgSweptDir['待引爆'][0]['触发后消息数'], '32');
  assert.equal(msgSweptDir['待引爆'][0]['过期消息数'], '40');

  // 5e) MVU 落盘防抢跑：按长周期 progressChatCount 登记信号，异步隐藏 1 轮后仍守住缓冲窗
  try {
    clearReplySettle();
    const progBeforeAsyncHide = progressChatCount(hidden10Chat);
    markReplyReceived(progBeforeAsyncHide, 'hide-chat-1');
    const hiddenSameProgAfterAsync = buildHiddenWindowChat({ hiddenTurns: 11, visibleTurns: 2, summaryCards: 4 });
    assert.equal(effectiveChatCount(hiddenSameProgAfterAsync), 4);
    assert.equal(progressChatCount(hiddenSameProgAfterAsync), progBeforeAsyncHide);
    assert.ok(replySettleRemainingMs({ chatCount: progressChatCount(hiddenSameProgAfterAsync), chatId: 'hide-chat-1', waitMs: 1200 }) > 0, '异步隐藏旧轮次后 MVU 防抢跑等待期不得被击穿');
  } finally {
    clearReplySettle();
  }

  // 5f) 空白字符串输入不得被 toFiniteNum 误当 0
  assert.equal(rescanFresh({ 消息数: '   ' }, { chatCount: 5 }), false);

  // 6) 末尾 101500 协议渲染输出放行已授权共存世界书节点（不出现排他绝对措辞，且 L8/L24 口径统一）
  const updRendered = renderEjs(rescanBaseStat, { chat: hidden10Chat, source: updTpl });
  assert.match(updRendered, /本条目仅授权维护 `\/事件\/任务情报板` 与联动的 `\/任务列表`，不修改原卡无关或未授权变量，也不影响其他已明确授权的世界书条目对应节点并行写入/);
  assert.doesNotMatch(updRendered, /外不修改无关变量/);
  const allRendered = renderEjs(rescanBaseStat, { chat: hidden10Chat, source: ejsSource });
  assert.match(allRendered, /联动 `\/任务列表`，不修改原卡无关或未授权变量，也不影响其他已明确授权的世界书条目对应节点并行写入/);
  assert.doesNotMatch(allRendered, /且不动其他无关变量/);
});

test('日记续写与回执关联防误撞：屏蔽通用槽位 ID（q1/q2/loc_01）并校验自定义 ID 标题关联度', () => {
  // 1) 通用位置编号识别边界（含 q1/q2/loc_01/side_01/ev1/c1/rcpt1/任务1，不误伤语义 ID）
  for (const genId of ['', 'q1', 'q2', 'Q10', 'q_2', 'ev1', 'r1', 'c1', 'loc_01', 'side_01', 'main_1', 'story_02', 'rcpt1', 'd1', '12', '任务_1']) {
    assert.equal(isGenericQuestSlotId(genId), true, `${genId || '(空)'} 应识别为通用槽位 ID`);
  }
  for (const customId of ['q_silver_old', 'q_s2', 'q_race', 'arc_wind_old', 'crimson_manor']) {
    assert.equal(isGenericQuestSlotId(customId), false, `${customId} 不得误判为通用槽位 ID`);
  }

  // 2) 真实复现：新接取或回执中的普通任务撞上 q2 / loc_01 / 无关自定义 ID，前后端与世界书均不得误挂原日记续篇
  const wbSrc = assembleWorldbookSource();
  const updTpl = buildWorldbookJson(wbSrc).entries['1'].content;
  const chat = [{ is_user: true, mes: '今天接了北坡野猪和东郊采药单子并交差。' }];
  const collideStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    任务列表: {
      东郊采药委托: { 状态: '进行中', 进展: '[4月-12日] 前往东郊。' },
      北坡野猪清剿: { 状态: '进行中', 进展: '[4月-12日] 端掉野猪窝。' },
      港口运货防卫: { 状态: '进行中', 进展: '[4月-12日] 护卫码头。' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        任务日记: [
          { id: 'd0', 任务id: 'q2', 标题: '西坡酒坊铜阀失窃', 类别: '本地主线', 区域: '风车镇', 日期: '4月-8日', 结局: '完成', 正文: '历史隐私铜阀正文' },
          { id: 'd1', 任务id: 'loc_01', 标题: '南门哨所补给线', 类别: '本地主线', 区域: '风车镇', 日期: '4月-9日', 结局: '完成', 正文: '历史隐私哨所正文' },
          { id: 'd2', 任务id: 'arc_wind_old', 标题: '北塔钟楼迷案', 类别: '剧情任务', 区域: '风车镇', 日期: '4月-10日', 结局: '完成', 正文: '历史隐私钟楼正文' },
        ],
        待阅回执: [
          { id: 'q2', 标题: '北坡野猪清剿', 类别: '本地主线', 等级: 'C', 终局: '完成', 结案日: '4月-12日' },
        ],
        列表: [
          { id: 'loc_01', 类别: '本地主线', 等级: 'C', 标题: '东郊采药委托', 方式: '委托', 预期收益: ['100Z'] },
          // 第 2 项不写显式 id，默认顺位退化为 q2
          { 类别: '本地主线', 等级: 'C', 标题: '北坡野猪清剿', 方式: '悬赏', 预期收益: ['2400Z'] },
          // 非通用自定义 ID 被意外复用，但标题与原日记毫无关联（港口运货防卫 vs 北塔钟楼迷案）
          { id: 'arc_wind_old', 类别: '剧情任务', 等级: 'B', 标题: '港口运货防卫', 方式: '委托', 预期收益: ['500Z'] },
        ],
      },
    },
  };
  const stCollide = readState(collideStat);
  assert.deepEqual(stCollide.questBoard.items.map((x) => x.diaryIndex), [-1, -1, -1], 'q2 / loc_01 / 无标题关联自定义 ID 均不得误连旧日记');
  assert.equal(stCollide.questBoard.receipts[0].diaryIndex, -1, '待阅回执 q2 不得误连 西坡酒坊铜阀失窃');
  const updCollide = renderEjs(collideStat, { chat, lastUserMessageId: 0, source: updTpl });
  assert.doesNotMatch(updCollide, /日记续写索引：|"path":"\/事件\/任务情报板\/任务日记\/\d+\/续篇/, '世界书不得向无关任务注入 日记续写索引： 或具体 续写Patch');

  // 3) 精准边界校验：
  //    a) trustCustomId=true 对语义 ID 放行跨标题续写，但仍屏蔽通用槽位 ID；
  //    b) 同语义 ID 保留最小共享核心（如 酒坊）可正常续写；
  //    c) 纯停用词标题（调查事件）不误作子串包含，精确同名时仍可命中并按 questId 消歧
  const parsedDiaries = parseDiaryEntries([
    { id: 'd0', 任务id: 'q2', 标题: '西坡酒坊铜阀失窃', 正文: '正文0' },
    { id: 'd1', 任务id: 'arc_copper', 标题: '西坡酒坊铜阀失窃', 正文: '正文1' },
    { id: 'd2', 任务id: 'q1', 标题: '调查事件', 正文: '正文2' },
    { id: 'd3', 任务id: 'arc_wind_old', 标题: '北塔钟楼迷案', 正文: '正文3' },
  ]);
  assert.equal(findDiaryIndex(parsedDiaries, 'arc_wind_old', '古堡终幕'), -1, '默认模式不放行毫无共享字的自定义 ID');
  assert.equal(findDiaryIndex(parsedDiaries, 'arc_wind_old', '古堡终幕', { trustCustomId: true }), 3, '事件链 hook 开启 trustCustomId 时允许语义 ID 改名续写');
  assert.equal(findDiaryIndex(parsedDiaries, 'q2', '古堡终幕', { trustCustomId: true }), -1, '即使开启 trustCustomId 仍须拒绝通用槽位 ID q2');
  assert.equal(findDiaryIndex(parsedDiaries, 'arc_copper', '酒坊暗渠排查'), 1, '同语义 ID 且共享核心字（酒坊）应命中索引 1');
  assert.equal(findDiaryIndex(parsedDiaries, 'q1', '商队调查事件'), -1, '纯停用词 调查事件 不得误命中 商队调查事件');
  assert.equal(findDiaryIndex(parsedDiaries, 'q1', '调查事件'), 2, '精确同名 调查事件 仍正常命中');
  assert.equal(findDiaryIndex(parsedDiaries, 'arc_copper', '西坡酒坊铜阀失窃'), 1, '重名日记 优先按同 questId 消歧');
  assert.equal(findDiaryIndex(parsedDiaries, 'q1', '西坡铜阀·幕后黑手'), 0, '二段升格剧情拆词标题（西坡 + 铜阀双组 2 字核心）应命中原日记');
  assert.equal(findDiaryIndex(parsedDiaries, 'q1', '西坡黑市账目'), -1, '仅共享单组 2 字（西坡）不得跨任务误撞');
  assert.equal(matchDiaryEntry(parsedDiaries, 'q_none', '完全无关新任务', { stripTaskTitle }), null);

  // 4) 世界书 _diaryIndexMeta 端到端集成（拆词正例 + 重名消歧）与防御边界（子串择长、防跨停用词粘连、2 字短标题、数组/null/混合大小写）
  const wbPositiveStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    任务列表: {
      '西坡铜阀·幕后黑手': { 状态: '进行中', 进展: '[4月-12日] 顺藤摸瓜。' },
      '重名委托': { 状态: '进行中', 进展: '[4月-12日] 跟进二号档案。' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        任务日记: [
          { id: 'd0', 任务id: 'q2', 标题: '西坡酒坊铜阀失窃', 日期: '4月-8日', 结局: '完成', 正文: '铜阀旧文' },
          { id: 'd1', 任务id: 'arc_first', 标题: '重名委托', 日期: '4月-9日', 结局: '完成', 正文: '重名旧文1' },
          { id: 'd2', 任务id: 'arc_second', 标题: '重名委托', 日期: '4月-10日', 结局: '转折', 正文: '重名旧文2' },
        ],
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '【假象余震二段】西坡铜阀·幕后黑手', 真相: '【假象余震二段】幕后源头', 预期收益: ['史诗杖 ×1'] },
          { id: 'arc_second', 类别: '本地主线', 等级: 'C', 标题: '重名委托', 预期收益: ['金币 ×100'] },
        ],
      },
    },
  };
  const updPositive = renderEjs(wbPositiveStat, { chat, lastUserMessageId: 0, source: updTpl });
  assert.match(updPositive, /日记续写索引：0（原篇《西坡酒坊铜阀失窃》；[^\n]*"path":"\/事件\/任务情报板\/任务日记\/0\/续篇"/, '世界书端拆词二段应精准命中索引 0 并输出原篇标题');
  assert.match(updPositive, /日记续写索引：2（原篇《重名委托》；最近已记：4月-10日·转折；[^\n]*"path":"\/事件\/任务情报板\/任务日记\/2\/续篇"/, '世界书端重名日记应按自定义 questId 消歧到索引 2');

  const edgeEntries = [
    null,
    ['bad_array'],
    { index: 0, questId: 'ev1', title: '东郊河流', displayTitle: '东郊河流' },
    { index: 1, questId: 'q_long', title: '东郊河流污染', displayTitle: '东郊河流污染' },
    { index: 2, questId: 'arc_short', title: '采药', displayTitle: '采药' },
    { index: 3, questId: 'q_mix', title: 'Alpha_01 巡检', displayTitle: 'Alpha_01 巡检' },
    { index: 4, questId: 'q_stop', title: '东门调查失窃', displayTitle: '东门调查失窃' },
  ];
  assert.equal(findDiaryIndex(edgeEntries, 'q9', '东郊河流污染追查'), 1, '多条子串命中时应优先匹配较长的 东郊河流污染');
  assert.equal(findDiaryIndex(edgeEntries, 'arc_short', '锻造'), -1, '2 字短标题撞同自定义 ID 时须通过关联校验并拒绝无关项');
  assert.equal(findDiaryIndex(edgeEntries, 'q_other', 'alpha01巡检'), 3, '英数混合标题大小写与下划线归一化后应命中');
  assert.equal(findDiaryIndex(edgeEntries, 'q_stop2', '西门失窃传闻'), -1, '停用词 调查 前后字符不得粘连拼出 门失 伪双字');
});

test('待阅结案回执全终局收口与旧存档读时兜底（盲盒不残留问号）', () => {
  // 1) 实测场景回归：《老矿场暗水渗漏》途径 B 圆满结案（中途已兑现 [2]，结案同轮移出两板未补写 [1, 3]）
  const prevMineStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-8日-15:00' },
    任务列表: {
      老矿场暗水渗漏: {
        状态: '进行中',
        进展: '已清剿蟹群并撬开溶洞水眼使暗水退去，返抵三号井外取得验收签押及3块优质寒铁矿锭，待回风车镇冒险者公会柜台领取剩余报酬。',
      },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-8日',
        已兑现: { mine01: [2] },
        列表: [{
          id: 'mine01',
          类别: '本地主线',
          等级: 'C',
          标题: '老矿场暗水渗漏',
          方式: '委托',
          预期收益: ['矿脉护符（优良饰品）×1', '优质寒铁矿锭（普通材料）×3', '3500Z 帝冕币'],
        }],
      },
    },
  };
  const curMineStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-8日-17:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-8日',
        已兑现: { mine01: [2] },
        列表: [],
      },
    },
  };
  const mineCap = captureAiRemovedReceipts(curMineStat, { prevStat: prevMineStat, chatCount: 12 });
  assert.ok(!mineCap.skip && mineCap.stat, '途径 B 应捕获《老矿场暗水渗漏》结案回执');
  const mineRcpt = mineCap.stat.事件.任务情报板['待阅回执'][0];
  assert.equal(mineRcpt['终局'], '已完成');
  assert.deepEqual(
    mineRcpt['收益结算'].map((x) => x['状态']),
    ['claimed', 'claimed', 'claimed'],
    '圆满结案同轮直接移出未补写兑现Patch时，所有未失效栏位须收口为 claimed',
  );

  // 2) 途径 A（sweepClosedQuests）圆满结案未补写 已兑现 -> 全栏落盘为 claimed
  const sweepDoneStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-9日-10:00' },
    任务列表: { 谷仓防鼠清查: { 状态: '已完成', 进展: '已交差结清报酬。' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-9日',
        列表: [{
          id: 'doneA',
          类别: '本地主线',
          等级: 'C',
          标题: '谷仓防鼠清查',
          预期收益: ['优良哨戒铃×1', '普通石灰粉×2', '2400Z 帝冕币'],
        }],
      },
    },
  };
  const sweptDone = sweepClosedQuests(sweepDoneStat, { chatCount: 14 }).stat;
  const doneARcpt = sweptDone.事件.任务情报板['待阅回执'][0];
  assert.equal(doneARcpt['终局'], '已完成');
  assert.deepEqual(doneARcpt['收益结算'].map((x) => x['状态']), ['claimed', 'claimed', 'claimed']);

  // 3) 折损结案 / 普通完成三分支
  // 3a) 显式 已失效: [1]，未补写 [2, 3]
  const degExplicitStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-9日-12:00' },
    任务列表: { 古桥修缮护航: { 状态: '已完成', 进展: '桥墩保住但遗失了古老印章。' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        已失效: { deg1: [1] },
        列表: [{
          id: 'deg1',
          类别: '本地主线',
          等级: 'C',
          标题: '古桥修缮护航',
          预期收益: ['优良石雕护符×1', '普通修补胶×2', '2000Z 帝冕币'],
        }],
      },
    },
  };
  const deg1Rcpt = sweepClosedQuests(degExplicitStat, { chatCount: 15 }).stat.事件.任务情报板['待阅回执'][0];
  assert.equal(deg1Rcpt['终局'], '折损结案');
  assert.deepEqual(deg1Rcpt['收益结算'].map((x) => x['状态']), ['lost', 'claimed', 'claimed']);

  // 3b) 状态标「普通完成」且未写 已失效 -> 主线第 1 栏自动 lost、第 2/3 栏 claimed；支线全 claimed
  const partialMixedStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-9日-14:00' },
    任务列表: {
      钟楼齿轮追回: { 状态: '普通完成', 进展: '追回齿轮但未能查出幕后主使。' },
      码头送盐: { 状态: '普通完成', 进展: '准时送达。' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [
          { id: 'pm1', 类别: '本地主线', 等级: 'C', 标题: '钟楼齿轮追回', 预期收益: ['优良发条怀表×1', '普通润滑油×2', '2200Z 帝冕币'] },
          { id: 'ps1', 类别: '支线任务', 等级: 'D', 标题: '码头送盐', 预期收益: ['普通海盐包×2', '400Z 帝冕币'] },
        ],
      },
    },
  };
  const partialRcpts = sweepClosedQuests(partialMixedStat, { chatCount: 16 }).stat.事件.任务情报板['待阅回执'];
  const pm1Rcpt = partialRcpts.find((x) => x.id === 'pm1');
  const ps1Rcpt = partialRcpts.find((x) => x.id === 'ps1');
  assert.equal(pm1Rcpt['终局'], '折损结案');
  assert.deepEqual(pm1Rcpt['收益结算'].map((x) => x['状态']), ['lost', 'claimed', 'claimed']);
  assert.equal(ps1Rcpt['终局'], '折损结案');
  assert.deepEqual(ps1Rcpt['收益结算'].map((x) => x['状态']), ['claimed', 'claimed'], '支线标普通完成不误划第 1 栏');

  // 4) 中途领奖后途径 B 强失败 vs 否定/险情词逆转结案
  const mkRouteB = (progressText, claimedSlots) => {
    const prev = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-12:00' },
      任务列表: { 商队押运: { 状态: '进行中', 进展: progressText } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          ...(claimedSlots.length ? { 已兑现: { esc1: claimedSlots } } : {}),
          列表: [{
            id: 'esc1',
            类别: '本地主线',
            等级: 'C',
            标题: '商队押运',
            预期收益: ['优良商队印戒×1', '普通补给箱×1', '3000Z 帝冕币'],
          }],
        },
      },
    };
    const cur = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-10日-16:00' },
      任务列表: {},
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          ...(claimedSlots.length ? { 已兑现: { esc1: claimedSlots } } : {}),
          列表: [],
        },
      },
    };
    return captureAiRemovedReceipts(cur, { prevStat: prev, chatCount: 18 }).stat.事件.任务情报板['待阅回执'][0];
  };
  const failAfterClaimRcpt = mkRouteB('车队遭袭全毁，任务失败，余款作废。', [2]);
  assert.equal(failAfterClaimRcpt['终局'], '已失败', '中途领奖后出现强失败词「任务失败」应判已失败');
  assert.deepEqual(failAfterClaimRcpt['收益结算'].map((x) => x['状态']), ['lost', 'claimed', 'lost'], '中途已领保留 claimed，未领栏位收口为 lost');

  const failTotalRcpt = mkRouteB('外围阵线崩盘导致彻底失败。', [2]);
  assert.equal(failTotalRcpt['终局'], '已失败');
  assert.deepEqual(failTotalRcpt['收益结算'].map((x) => x['状态']), ['lost', 'claimed', 'lost']);

  const negatedNearFailRcpt = mkRouteB('途经峡谷时险些彻底失败，现已稳住局势护送抵城。', [2]);
  assert.equal(negatedNearFailRcpt['终局'], '已完成', '「险些彻底失败」被否定词剥离，不得误杀逆转结案');
  assert.deepEqual(negatedNearFailRcpt['收益结算'].map((x) => x['状态']), ['claimed', 'claimed', 'claimed']);

  const avoidedFailRcpt = mkRouteB('及时堵住缺口避免全线失败，全员平安返镇。', []);
  assert.equal(avoidedFailRcpt['终局'], '已完成', '「避免全线失败」不得误判为已失败');
  assert.deepEqual(avoidedFailRcpt['收益结算'].map((x) => x['状态']), ['claimed', 'claimed', 'claimed']);

  // 5) 旧存档读时兜底（parseReceipts 纯内存归一化，不原地改写 stat_data）
  const legacyStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-11日-10:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        待阅回执: [
          {
            id: 'old_done',
            标题: '老矿场旧回执',
            类别: '本地主线',
            等级: 'C',
            终局: '已完成',
            收益结算: [
              { 栏号: 1, 文本: '矿脉护符（优良饰品）×1', 状态: 'open' },
              { 栏号: 2, 文本: '优质寒铁矿锭×3', 状态: 'claimed' },
              { 栏号: 3, 文本: '3500Z 帝冕币', 状态: 'open' },
            ],
          },
          {
            id: 'old_partial',
            标题: '旧主线普通完成',
            类别: '本地主线',
            等级: 'C',
            终局: '普通完成',
            收益结算: [
              { 栏号: 1, 文本: '优良核心物×1', 状态: 'open' },
              { 栏号: 2, 文本: '普通材料×2', 状态: 'open' },
              { 栏号: 3, 文本: '2000Z 帝冕币', 状态: 'open' },
            ],
          },
          {
            id: 'old_chain',
            标题: '旧事件链折损',
            类别: '剧情任务',
            等级: '事件链',
            终局: '折损结案',
            收益结算: [
              { 栏号: 1, 文本: '事件链专属物×1', 状态: 'open' },
              { 栏号: 2, 文本: '1000Z 帝冕币', 状态: 'open' },
            ],
          },
          {
            id: 'old_fail',
            标题: '旧任务失败',
            类别: '本地主线',
            等级: 'C',
            终局: '已失败',
            收益结算: [
              { 栏号: 1, 文本: '优良护腕×1', 状态: 'open' },
              { 栏号: 2, 文本: '中途草药×2', 状态: 'claimed' },
              { 栏号: 3, 文本: '2000Z 帝冕币', 状态: 'open' },
            ],
          },
          {
            id: 'old_void',
            标题: '旧任务已作废',
            类别: '支线任务',
            等级: 'D',
            终局: '已作废',
            收益结算: [
              { 栏号: 1, 文本: '普通短刀×1', 状态: 'open' },
            ],
          },
          {
            id: 'old_term',
            标题: '旧任务已终止',
            类别: '支线任务',
            等级: 'D',
            终局: '已终止',
            收益结算: [
              { 栏号: 1, 文本: '普通皮袋×1', 状态: 'open' },
            ],
          },
        ],
      },
    },
  };
  const legacySnapshotBefore = JSON.stringify(legacyStat);
  const parsedLegacy = questBoardState(legacyStat);
  assert.equal(JSON.stringify(legacyStat), legacySnapshotBefore, 'parseReceipts 读时兜底不得原地改写 stat_data');

  const byId = Object.fromEntries(parsedLegacy.receipts.map((r) => [r.id, r]));
  assert.deepEqual(byId.old_done.rewards.map((x) => x.state), ['claimed', 'claimed', 'claimed']);
  assert.deepEqual(byId.old_partial.rewards.map((x) => x.state), ['lost', 'claimed', 'claimed']);
  assert.deepEqual(byId.old_chain.rewards.map((x) => x.state), ['claimed', 'claimed'], '事件链折损旧回执不误划第 1 栏');
  assert.deepEqual(byId.old_fail.rewards.map((x) => x.state), ['lost', 'claimed', 'lost']);
  assert.equal(byId.old_void.outcome, 'abandoned');
  assert.deepEqual(byId.old_void.rewards.map((x) => x.state), ['lost'], '已作废旧回执不得反向翻为 claimed');
  assert.equal(byId.old_term.outcome, 'abandoned');
  assert.deepEqual(byId.old_term.rewards.map((x) => x.state), ['lost'], '已终止旧回执不得反向翻为 claimed');
});

test('潜行与斩首词条留出生路约束：仅命中时注入防堵死与禁临时反堵规则', () => {
  const plotSrc = ejsSource
    .replace("const _wbRole = 'all';", "const _wbRole = 'plot';")
    .replace('// @role all', '// @role plot');
  const stealthStat = {
    世界: { 地点: '红叶镇', 时间: '复兴纪元488年-6月-24日-12:00' },
    任务列表: {
      荒林石哨奇袭: { 状态: '进行中', 目标: '潜入石哨并制服匪首' },
    },
    事件: {
      任务情报板: {
        区域键: '红叶镇',
        区域: '红叶镇',
        更新日: '复兴纪元488年-6月-24日',
        列表: [
          {
            id: 'stl1',
            类别: '本地主线',
            等级: 'C',
            标题: '荒林石哨奇袭',
            方式: '危机',
            引导: '林间巡逻迹与山坡哨塔',
            地点: '红叶镇',
            摘要: '查清石哨布防并瓦解匪首指挥',
            真相: '【斩首行动】[隐秘行动] 匪首夜宿内院石屋，惊动后将毁账逃散。',
            更新日: '复兴纪元488年-6月-24日',
            预期收益: ['优良实用具 ×1', '金币 ×160', '常规药剂 ×2'],
          },
        ],
      },
    },
  };
  const out = renderEjs(stealthStat, { source: plotSrc, chat: [{ is_user: true, mes: '观察石哨外围布防' }] });
  assert.match(out, /留出 1~2 处可切入的薄弱缺口（不把全部路线用暗哨和陷阱堵死）/, '【斩首行动】应注入留出薄弱缺口与禁全路线堵死约束');
  assert.match(out, /同时呈现正面戒备（严密岗哨、惊动后销毁或转移目标的迹象）与 1~2 处可用缺口/, '[隐秘行动] 应同步呈现戒备与可用缺口');
  assert.match(out, /不把每条路线都布满陷阱与交叉警戒堵死/, '[隐秘行动] 应明文禁止把每条路线堵死');
  assert.match(out, /借漏洞潜入、引开守卫.*顺势走通，不临时增设暗哨或盘查阻拦/, '[隐秘行动] 应要求利用漏洞时顺势走通且不临时增设暗哨阻拦');

  const idleOut = renderEjs(
    {
      世界: { 地点: '红叶镇', 时间: '复兴纪元488年-6月-24日-12:00' },
      事件: { 任务情报板: { 区域键: '红叶镇', 区域: '红叶镇', 更新日: '复兴纪元488年-6月-24日', 列表: [] } },
    },
    { source: plotSrc, chat: [{ is_user: true, mes: '在酒馆休息' }] },
  );
  assert.doesNotMatch(idleOut, /不把每条路线都布满陷阱与交叉警戒堵死|可切入的薄弱缺口/, '空闲态不得泄露潜行或斩首词条文案');
});
