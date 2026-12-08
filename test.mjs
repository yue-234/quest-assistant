import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

import { DATA, SCRIPT_VERSION, WORLDBOOK_VERSION } from './src/data.js';
import {
  questBoardState,
  stripQuestBackendTags,
  effectiveChatCount,
  normalizeQuestFocus,
  normalizeQuestStance,
  isOnceFocusExpired,
  rescanFresh,
  rescanInFlight,
  lastNonSystemIsAssistant,
  readState,
  parseAftermathEntry,
  isAftermathEntryExpired,
  stripTaskTitle,
  matchFormalTask,
  extractHistoryStats,
  wasInHistoryFormalTasks,
  cleanRewardText,
  mergeRewardMapEntries,
  parseClaimedSet,
  parseLostSet,
  normalizeDay,
  parseEraYmd,
  classifyLoreNote,
  classifyQuestChannel,
  normalizeRawLoreItems,
  resolveRegionText,
  isWildRegion,
  isIsolatedLoc,
  sameRegion,
  isDirectProvinceChild,
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  NOTE_STATUS_LIST,
  normalizeNoteStatus,
  stableQuestNoteId,
  parseTaskNotesBucket,
  normalizeQuestDeadline,
  isClosedTaskStatus,
  normalizeQuestRank,
  extractFormalQuestRank,
  formatQuestRankLabel,
} from './src/state.js';
import {
  toggleQuestIntent,
  ignoreQuest,
  abandonQuest,
  toggleQuestRewardClaimed,
  cycleQuestRewardState,
  deleteAftermathEntry,
  hasLoreMaintenance,
  maintainLoreNotes,
  deleteLoreNote,
  hasNotesMaintenance,
  normalizeNotesContainer,
  deleteQuestNote,
  hasExpiredAftermath,
  sweepExpiredAftermath,
  setQuestStance,
  setQuestFocus,
  setQuestGenPrefs,
  hasExpiredOnceFocus,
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
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  manualUnlockBond50,
  abandonActiveBondQuest,
  needsProvinceRegionRefine,
} from './src/actions.js';
import {
  BOND_LOCK_KEY,
  BOND_MIN_AFFECTION_KEY,
  BOND_MIN_AFFECTION_DEFAULT,
  readBondLockEnabled,
  writeBondLockEnabled,
  normalizeBondMinAffection,
  readBondMinAffection,
  writeBondMinAffection,
  filterBondCharacters,
  readBondState,
  filterBondAffectionCommands,
  enforceBond50OnMvuEnded,
  clampPendingBond50Stat,
  computeBondMaintenance,
} from './src/bond.js';
import {
  ENTRY_MODES,
  ENTRY_MODE_KEY,
  CLUE_NOTIFY_KEY,
  normalizeEntryMode,
  readEntryMode,
  writeEntryMode,
  normalizeClueNotify,
  readClueNotifyEnabled,
  writeClueNotifyEnabled,
} from './src/entryMode.js';
import {
  MOTION_PREFS,
  MOTION_PREF_KEY,
  normalizeMotionPref,
  readMotionEnabled,
  writeMotionEnabled,
} from './src/motionPref.js';
import {
  THEME_PREFS,
  THEME_PREF_KEY,
  normalizeThemePref,
  resolveTheme,
  readThemePref,
  writeThemePref,
} from './src/themePref.js';
import {
  renderQuestNotesPane,
  renderNotesStickyBar,
  buildNoteActionText,
  defaultNoteActionKind,
  MAX_NOTE_SELECTION,
  formatQuestDeadline,
  renderDiaryView,
  renderBondView,
} from './src/panelViews.js';
import { appendInput, undoAppend } from './src/host.js';
import {
  NOTES_SEEN_KEY,
  notesSeenStorageKey,
  noteFingerprint,
  readNotesSeen,
  writeNotesSeen,
  isNoteUnread,
  countUnreadNotes,
  countAllUnreadNotes,
  markQuestNotesSeen,
  buildNotesSnapshot,
  diffNotesSnapshots,
} from './src/notesSeen.js';
import {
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
} from './src/hiddenChains.js';
import {
  REWARD_DISPLAY_KEY,
  REWARD_DISPLAY_MODES,
  normalizeRewardDisplayMode,
  readRewardDisplayMode,
  writeRewardDisplayMode,
  cleanRewardDisplayText,
  classifyRewardSlot,
} from './src/rewardDisplay.js';
import { mountFab } from './src/fab.js';
import { mountWand } from './src/wand.js';
import {
  FRAME_ID,
  FRAME_STYLE,
  FRAME_STYLE_ID,
  FRAME_HOST_CSS,
  resolveHostWindow,
  readSafeProp,
  readHostViewportBox,
  ensureFrameHostStyle,
  setFrameVisible,
  syncFrameBox,
} from './src/frameLayout.js';
import {
  DEFAULT_SCRIPT_REF,
  SCRIPT_REF_KEY,
  CDN_ORIGIN_KEY,
  CDN_ORIGINS,
  normalizeScriptRef,
  readScriptRef,
  resolveSwitchMinVersion,
  writeScriptRef,
  compareSemverTags,
  fetchLatestScriptTag,
  fetchRemoteScriptTags,
  hasNewerScriptVersion,
  extractVersionFromText,
  extractScriptHeaderVersion,
  isMutableScriptRef,
  buildCandidateScriptOrigins,
  resolveWorldbookVersionForScript,
  isQuestAssistantEntry,
  inspectWorldbookEntries,
  checkWorldbookCompatibility,
  detectScriptMetaConflict,
  summarizeWorldbookReleaseCompatibility,
  evaluateSettingsUpdateNotice,
  buildImportSnippet,
  parseScriptIdFromIframeName,
  rewriteImportScriptContent,
  scanHostScriptEntry,
  persistHostScriptRef,
  fetchAvailableScriptRefs,
  fetchScriptByRef,
  worldbookCompatibilityBadge,
} from './src/scriptRef.js';
import {
  clearReplySettle,
  commit,
  generating,
  markMvuSettled,
  markReplyReceived,
  replySettleRemainingMs,
} from './src/commit.js';
import {
  readMessages,
  readActiveWorldbookInfo,
  readGeoData,
} from './src/host.js';
import {
  assembleWorldbookSource,
  WORLDBOOK_AUTOGEN_BANNER,
  stripWorldbookAutogenBanner,
  buildWorldbookJson,
  worldbookFilename,
  scriptFilename,
  offlineScriptFilename,
  OFFLINE_BUNDLE_PRELUDE,
  buildRemoteLoaderCode,
  buildScriptJson,
  buildOfflineScriptJson,
} from './build.mjs';
import { renderLoreView, renderQuestRewardsBox, renderPrefsResetModal, renderQuestCustomizeView } from './src/panelViews.js';
import {
  PREF_GROUPS,
  PREF_GROUP_MODES,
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
  QUEST_CUSTOM_PRESETS_LIMIT,
  QUEST_CUSTOM_PRESETS_STORAGE_KEY,
  QUEST_PREF_EXPORT_FORMAT,
  countEnabledMicroRoles,
  defaultQuestGenPrefs,
  deleteCustomQuestPreset,
  dismissQuestPrefsResetNotice,
  exportQuestPrefsBundle,
  hasCurrentGenPrefsVersion,
  hasQuestPrefsResetNotice,
  isLegacyBoardGenPrefsValue,
  isQuestPrefsResetNoticeDismissed,
  markQuestPrefsResetNotice,
  migrateLegacyQuestPrefsStorage,
  normalizeQuestGenPrefs,
  isDefaultQuestGenPrefs,
  isMatchingQuestPrefs,
  serializeQuestGenPrefs,
  validateQuestGenPrefs,
  isMatchingPreset,
  parseImportedQuestPrefs,
  summarizeQuestGenPrefs,
  readCustomQuestPresets,
  readStoredQuestPrefs,
  upsertCustomQuestPreset,
  writeCustomQuestPresets,
  writeStoredQuestPrefs,
  hasChatPrefsSeeded,
  markChatPrefsSeeded,
} from './src/questPrefs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function loadEjs() {
  if (process.env.EJS_PATH && fs.existsSync(process.env.EJS_PATH)) {
    return require(process.env.EJS_PATH);
  }
  try {
    return require('ejs');
  } catch {
    /* 继续尝试本地回退路径 */
  }
  const fallbackRoots = [
    path.resolve(__dirname, 'node_modules/.pnpm'),
    'f:/git/Destined-Poem-Card/node_modules/.pnpm',
  ];
  for (const pnpmRoot of fallbackRoots) {
    if (!fs.existsSync(pnpmRoot)) continue;
    const dirs = fs.readdirSync(pnpmRoot).filter((d) => d.startsWith('ejs@'));
    for (const d of dirs) {
      const candidate = path.join(pnpmRoot, d, 'node_modules', 'ejs', 'lib', 'ejs.js');
      if (fs.existsSync(candidate)) return require(candidate);
    }
  }
  const fallbackPkg = 'f:/git/Destined-Poem-Card';
  if (fs.existsSync(fallbackPkg)) {
    return require(require.resolve('ejs', { paths: [fallbackPkg] }));
  }
  throw new Error('未找到 ejs，请先安装 ejs 或设置环境变量 EJS_PATH');
}

const ejs = loadEjs();
const ejsSource = fs.readFileSync(path.join(__dirname, '任务助手-世界书.ejs'), 'utf8');
const builtDistScriptPath = path.join(__dirname, 'dist', 'quest-assistant.js');
const builtScriptJsonName = scriptFilename(SCRIPT_VERSION);
const builtScriptJsonPath = path.join(__dirname, builtScriptJsonName);
const builtOfflineScriptJsonName = offlineScriptFilename(SCRIPT_VERSION);
const builtOfflineScriptJsonPath = path.join(__dirname, builtOfflineScriptJsonName);
const builtWorldbookName = worldbookFilename(WORLDBOOK_VERSION);
const builtWorldbookPath = path.join(__dirname, builtWorldbookName);

function renderEjs(statData, { chat = [], lastUserMessageId = 0, geoData = {}, eventHooks, systemCore = '', destinyImmersiveMode, generateType = '', Mvu, source = ejsSource } = {}) {
  const ctx = {
    getvar: (k) => {
      if (k === 'stat_data') return statData;
      if (k === '系统核心') return systemCore;
      if (k === 'qa_event_hooks') return eventHooks;
      return undefined;
    },
    getLocalVar: (k) => (k === 'runtime_geo_compact_data' ? geoData : {}),
    SillyTavern: { getContext: () => ({ chat }) },
    lastUserMessageId,
    ...(typeof destinyImmersiveMode === 'function' ? { destinyImmersiveMode } : {}),
    ...(generateType ? { generateType } : {}),
    ...(Mvu ? { Mvu } : {}),
  };
  return ejs.render(source, ctx);
}

function assertCleanOutput(out, label) {
  assert.match(out, /\/事件\/任务情报板/, `${label}: 应使用 /事件/任务情报板 路径`);
  assert.doesNotMatch(out, /UNN|多尼|凯特|<unn>|演播室/i, `${label}: 不得包含任何 UNN 相关残留`);
  const boldMatches = out.match(/\*\*[^*]+\*\*/g) || [];
  assert.equal(boldMatches.length, 1, `${label}: ** 加粗应恰好只有 1 处，实际为 ${boldMatches.length} 处: ${boldMatches.join(' | ')}`);
}

// ---------------------------------------------------------------------------
// 1. EJS 六种模式渲染测试
// ---------------------------------------------------------------------------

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
  assert.match(out, /生成规格/);
  assert.match(out, /普通城镇 C 级起步.*可出 S 级/);
  assert.match(out, /收益 6 栏/);
  assert.match(out, /高危、大范围的跨城或跨大区事件/);
  assert.match(out, /第一阶段切入线索与首个行动目标落在当前驻地或相邻周边/);
  assert.match(out, /设在当前驻地或直接相邻的周边区域.*禁止用 `→` 或「A至B」串联多站跨镇路线.*远程任务/);
  assert.match(out, /长期放任会导致局势失控并波及多个区域与世界/);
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
  assert.doesNotMatch(out, /群山远征/, '未接取且未锁定的旧剧情任务在主动重扫时应被隐藏刷新');
  assert.match(out, /没有保留剧情任务时全新生成 1 条剧情任务/);
  assert.match(out, /已锁定支线/);
  assert.match(out, /进行中主线/);
  assert.doesNotMatch(out, /旧委托/);
  assert.match(out, /保持原 `id`\/等级\/内容\/更新日不变，不重编、不新增 `进展`/);
  assert.match(out, /未列出的旧未接取未锁定任务不保留，整个列表用 `replace` 写入 `列表`/);
  assert.match(out, /未接取时不写 `进展` 字段/);
  assert.match(out, /同步附 `更新日`（填 `复兴纪元488年-3月-11日`，不留空，支线不写）/);
  const noDayInitOut = renderEjs({ 世界: { 地点: '铁炉堡-东区' }, 事件: {} });
  assert.match(noDayInitOut, /同步附 `更新日`（填当前世界日期，不留空，支线不写）/);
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
  assert.doesNotMatch(allDropUpdate, /校准风向仪/);
  assert.doesNotMatch(allDropAll, /校准风向仪/);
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
  // 常规长显仅输出无剧透的公开摘要目录，绝不泄露幕后真相与未兑现具体收益
  assert.match(frozenOut, /在板可接（/);
  assert.match(frozenOut, /白石暗潮：远方商路异动/);
  assert.match(frozenOut, /商队失联/);
  assert.doesNotMatch(frozenOut, /教团跨城筹备仪式|史诗护符|金币 ×300/);
  assert.doesNotMatch(frozenOut, /板上任务(?:（[^）]+）)?:/);

  const mentionedOut = renderEjs(stat, {
    chat: [{ mes: '根据手头的地区情报，我顺着线索动身前往「白石暗潮」。' }],
    lastUserMessageId: 0,
  });
  assertCleanOutput(mentionedOut, 'mentioned');
  assert.match(mentionedOut, /板上任务（`幕后真相` 仅作演绎，不提前查出或透露）:/);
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

test('配置一致性：EJS @data-begin..@data-end 与 src/data.js 的 DATA 完全一致', () => {
  const m = ejsSource.match(/\/\/\s*@data-begin\s*\r?\nconst\s+_data\s*=\s*(\{[\s\S]*?\});\s*\r?\n\/\/\s*@data-end/);
  assert.ok(m, '未在 EJS 中找到 @data-begin..@data-end 区块');
  const ejsData = JSON.parse(m[1]);
  assert.deepEqual(ejsData, DATA);
});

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
  assert.match(out, /仅含控制字段，分别用 `insert` 写入 `\/事件\/任务情报板` 下的 `区域键`/);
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
  assert.match(outNone, /支线任务与日常琐事不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);
  assert.match(outNone, /发生重大剧情或事件链变故时按规则更新区域或世界词条/);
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

test('剧情追加规则与参考配额非硬上限断言', () => {
  const stat = {
    世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-10日-12:00' },
    事件: {},
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'story-on-wall');
  assert.match(out, /剧情追加/);
  assert.match(out, /不受参考配额限制/);
  assert.match(out, /\/事件\/任务情报板\/列表\/-/);
  assert.match(out, /按下方对应体量的等级、栏位与字段规格补全/);
  assert.match(out, /剧情任务与本地主线附加 `真相`/);
  assert.match(out, /下列条数为参考配额，剧情追加不受上限限制/);
});

test('EJS 长线波折结构（init）：分级波折、三要素暗牌真相与余波衍生任务', () => {
  const stat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-10日-12:00' },
    事件: {},
  };
  const out = renderEjs(stat);
  assertCleanOutput(out, 'twist-init');
  assert.match(out, /开头写定所选骨架标签 `【4字骨架】` 并按下方推荐紧跟微词条标签（剧情任务附 2 个 `\[4字词条\]`，本地主线附 0~1 个 `\[4字词条\]`/);
  assert.match(out, /本轮剧情推荐：/);
  assert.match(out, /本轮本地主线推荐（一半单微词条、一半纯骨架）：/);
  assert.match(out, /禁止预设固定线性步骤或唯一解法/);
  assert.match(out, /按上方推荐的跨城骨架轮换/);
  assert.doesNotMatch(out, /悬疑反转、灾变探索、护送破局等骨架/);
  assert.match(out, /单城局部矛盾与中篇事件，附 0~1 个微词条/);
  assert.match(out, /直接推进不设反转/);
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
  assert.match(out, /已接取的剧情任务跨城多线推进并错开骨架/);
  assert.match(out, /单轮步幅:/);
  assert.match(out, /没有针对性追问或实地撞见矛盾前，委托人及其他 NPC 只按 `幕后真相` 演绎立场与微弱破绽，不主动点名嫌疑人，也不主动找出、出示或点明隐藏破绽与关键物证/);
  assert.match(out, /波折节拍:/);
  assert.match(out, /按 `预期收益` 累计已结算份额（已兑现与已失效合计，栏位高价值在前、基础在后）控制节奏/);
  assert.match(out, /允许 <user> 凭借策略、情报或实力提前解决核心矛盾/);
  assert.match(out, /动态刷新该条 `时限` 与 `地点`/);
  assert.match(out, /终局按达成度结算第 1 栏核心奖励并承担不可逆后果/);
  assert.match(out, /不临时引入缺乏铺垫的反派或万能解法/);
  assert.match(out, /交涉破裂、潜入暴露或击杀关键 NPC 时不阻断推进/);
  assert.match(out, /限时项拖过关键节点关闭最优窗口转入补救/);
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
  assert.equal(formalStory.category, '剧情任务');
  assert.equal(formalStory.rank, 'A');
  assert.equal(formalStory.way, '剧情触发');
  assert.equal(formalStory.guideLabel, '任务目标');
  assert.equal(formalStory.guide, '前往星辉谷入口会合');
  assert.equal(formalStory.progress, '已获得残破星图');
  assert.deepEqual(formalStory.rewards, ['传说级法杖 ×1', '星辰结晶 ×3']);

  const formalLocal = qb.items.find((x) => x.id === 'formal:镇长失踪之谜');
  assert.ok(formalLocal);
  assert.equal(formalLocal.category, '本地主线');
  assert.equal(formalLocal.rank, 'B');

  const formalSide = qb.items.find((x) => x.id === 'formal:帮铁匠送铁锤');
  assert.ok(formalSide);
  assert.equal(formalSide.category, '支线任务');
  assert.equal(formalSide.rank, '原版');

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

test('EJS 收益高→低分层、4 档失败折损、追回边界与 [n✓]/[n✕]/[n□] 渲染', () => {
  // 1) init 输出：收益高→低分层规格（剧情 1 / 2~3 / 4~6；本地主线 1 / 2 / 3；支线 2 栏最高 B 级；未限定等级区域常规最高 A 级）
  const initOut = renderEjs({
    世界: { 地点: '雾晶港-主城', 时间: '复兴纪元488年-6月-10日-12:00' },
    事件: {},
  });
  assertCleanOutput(initOut, 'reward-tier-init');
  assert.match(initOut, /生成规格（品质与禁项沿用<任务与委托规则>；按区域危险度与世界书等级范围生成，未限定时常规最高为 A 级/);
  assert.match(initOut, /支线任务（2~3 条，D~B 级，常规城镇以 D~C 级为主，限本区｜默认不设时限｜原等级封顶｜收益 2 栏）/);
  assert.match(initOut, /C 级本地主线与支线全栏最高优良，C 级剧情第 1 栏圆满可为稀有，C 级任务同样禁止武器与上述防具（C 级本地主线第 1 栏核心可放至多 1 件实用工具，团队 C 级主线或 C 级剧情第 1 栏核心可放至多 1 件饰品或实用工具）/);
  assert.match(initOut, /剧情任务（6 栏：第 1 栏核心圆满结案可\+1 档，最高神话，整个任务的成品装备至多 1 件；第 2~3 栏中坚按原等级/);
  assert.match(initOut, /本地主线（3 栏：第 1 栏原等级核心，高阶或契合线至多 1 件成品核心物，S 级最高传说；第 2 栏中坚比任务等级降 1 档，最低普通/);
  assert.match(initOut, /支线任务（2 栏，D~B 级原等级封顶：第 1 栏按原等级/);
  assert.match(initOut, /禁止生成「唯一」品质及声望、经验、积分等虚构数值/);
  assert.match(initOut, /D普通\/C优良\/B稀有\/A史诗\/S传说/);
  assert.match(initOut, /语体: 标题、引导、摘要与词条使用自然现代白话与西幻语境，避免半文言公文腔（如须\/若\/则\/将至\/三百步\/五日内）、中式古代称谓（如老汉\/脚夫\/掌柜\/衙门）、职场黑话（如排期\/窗口期\/统筹交付）及「一层\/二层\/C级」等系统等级或生命层级术语（仅后台 `真相` 可用）/);
  assert.match(initOut, /公开委托\/悬赏保持可公开张贴的直白措辞；包括非公开传闻或调查起手项，每条只在「有委托或收购方」与「无雇主主动机会」间自洽二选一：有委托或收购方时（特别是调查、调停、交涉、护送、验收、货币报酬或通行折扣凭证类）写明委托方或悬赏收购方是谁、完成后向谁交付结算；无雇主主动机会只用于从现场战利品、秘藏劫掠、黑市变现或应对自身危机中直接获益，如实交代目标动向、戒备与潜在收获，不强设委托方，也不强加替无关方守禁忌或保留渠道的要求；涉及护物、限损、活捉、场所禁忌或善后等明面要求时从委托方嘱咐或场所行规自然写入，不算泄露真相，也不得以旁白口吻提前警告未出场各方互握筹码；不得在结尾用「但\/可\/却……私下……」点破异常疑点、暗中插手的势力或内部隐患，疑点留到接取后的实地接触中暴露；诉求只写已知现象的排查或表面处置，不把未查实的作案定性（如「私改\/掉包\/投毒」）或未出现的特定证据形态（如「人证账本\/密信」）写成既定前提或验收条件/);
  assert.match(initOut, /两者都写明至少一条不违背微词条前提的可行处置与交割获益路径（明确由谁兑现或如何变现第 1 栏核心奖励），避免只列限制却缺少收尾方案/);
  assert.match(initOut, /层级匹配: 任务等级与正面敌对生命层级对应（D一层\/C二层\/B三层\/A四层\/S五层及以上）/);
  assert.match(initOut, /仅 S 级剧情任务可出现六层神话与七层成神对手/);
  assert.match(initOut, /更高层级的人物与势力只作为背景存在、幕后授意者或线索来源，留作后续高阶任务引子/);
  assert.match(initOut, /圆满达标全额兑现，未满足微词条门槛或出现客观失误按普通完成划除第 1 栏核心，其余有效栏位照常发放/);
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
  assert.match(maintainOut, /层级与串联: 任务中正面敌对、阻拦、主动攻击或追杀 <user> 的角色，生命层级不得超过任务对应层级（D一层\/C二层\/B三层\/A四层\/S五层及以上；仅 S 级剧情线可出现六层神话与七层成神对手，且不提高奖励上限）/);
  assert.doesNotMatch(maintainOut, /未限区域|止于|不使用主观|不靠主观/);
  assert.match(maintainOut, /如果 <user> 主动挑衅、袭击或强闯高于本任务等级的人物与核心禁地，对方按真实生命层级反击/);
  assert.match(maintainOut, /高于任务等级的人物与势力只作为背景存在、幕后授意者或线索来源（不主动出面攻击）；仅在 <user> 主动追查幕后牵连时，才借相关线索按「剧情追加」引出后续新任务，不以幕后仍有更大阴谋为由把局部委托一路拔高成跨国大案；<user> 停止追查或转入休整时立即收束，不无限向上串联/);
  assert.match(maintainOut, /中度折损划除剧情 2 栏或本地主线 1~2 栏（核心层尽量保留至少 1 栏）/);
  assert.match(maintainOut, /重度折损（濒临失败转入止损）划至剧情仅留 1~2 栏、本地主线仅留 1 栏，优先剥离核心与大部分中坚，仅留基础栏位或次要补给/);
  assert.match(maintainOut, /彻底失败将剩余 `\[□\]` 全部视为失效，零新收益结案、直接移出 `\/任务列表` 与任务情报板并写入 `\[黄\/红\]` 词条，无需更新进展或写 `失效Patch`/);
  assert.match(maintainOut, /标记 `\[✕\]` 的栏位本任务不再发放，剩余有效 `\[□\]` 照常兑现/);
  assert.match(maintainOut, /如果 <user> 后续在剧情外另行设法追回对应物件，按正常剧情判定成败，不得因曾标记 `\[✕\]` 而强行判定失败/);
  assert.match(maintainOut, /无需再写 `兑现Patch` 或 `失效Patch`/);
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
  assert.ok(outIdleLen < 2400, `0 接取日常渲染（见闻开放态）应控制在 2400 字符以内，实际为 ${outIdleLen}`);
  const mutedIdleStat = baseStat({});
  mutedIdleStat.事件.任务情报板.见闻 = { 雾晶港: [{ 日期: '复兴纪元488年-6月-24日', 分类: '风貌', 标题: '潮雾钟楼', 正文: '今早雾气很重。' }] };
  const outIdleMuted = renderEjs(mutedIdleStat);
  const outIdleMutedLen = outIdleMuted.replace(/\r/g, '').length;
  assert.ok(outIdleMutedLen < 2200, `0 接取日常渲染（见闻静音态）应瘦身至 2200 字符以内，实际为 ${outIdleMutedLen}`);
  assert.doesNotMatch(outIdle, /层级护栏:/, '0 接取闲聊轮不应冗余输出层级护栏');
  assert.match(outIdle, /禁止整块覆写 `\/事件` 或 `\/事件\/任务情报板`/);
  assert.match(outIdle, /剧情追加:/);
  assert.match(outIdle, /未接取支线单回合接取并完结时从 `\/事件\/任务情报板\/列表` 移除/);
  assert.doesNotMatch(outIdle, /波折节拍:|折损与失效:|默认写入 3 条常驻词条|离开满 14 天|锁定与换区:/);

  // 2) 仅 1 条支线已接取：关闭波折/演化/4档折损，但保留支线节奏、层级与串联及分批兑现
  const outSideOnly = renderEjs(baseStat({ 校准风向仪: { 状态: '进行中' } }));
  assertCleanOutput(outSideOnly, 'gating-side-only');
  assert.match(outSideOnly, /支线任务限本区单点闭环直接推进，不设反转/);
  assert.match(outSideOnly, /层级与串联:/);
  assert.match(outSideOnly, /分批兑现:/);
  assert.doesNotMatch(outSideOnly, /波折节拍:|演化与完结:|折损与失效:/);

  // 3) 板上 0 接取但原版 /任务列表 有未上墙进行中任务：走轻量「外部任务推进」，不再强套情报板波折/折损/分批兑现
  const outFormalOnly = renderEjs(baseStat({ 学院突发委托: { 状态: '进行中', 进展: '正在调查' } }));
  assertCleanOutput(outFormalOnly, 'gating-formal-only');
  assert.match(outFormalOnly, /外部任务推进:/);
  assert.match(outFormalOnly, /单轮只推进 1 个场面或行动节点/);
  assert.doesNotMatch(outFormalOnly, /波折节拍:|折损与失效:|分批兑现:/);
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

test('入口模式配置：默认悬浮框、读写归一化与持久化', () => {
  const mem = new Map();
  const read = (k) => mem.get(k) || '';
  const write = (k, v) => mem.set(k, v);

  assert.equal(readEntryMode(read), ENTRY_MODES.FAB);
  assert.equal(normalizeEntryMode('WAND'), ENTRY_MODES.WAND);
  assert.equal(normalizeEntryMode('invalid'), ENTRY_MODES.FAB);

  assert.equal(writeEntryMode(write, 'wand'), ENTRY_MODES.WAND);
  assert.equal(mem.get(ENTRY_MODE_KEY), 'wand');
  assert.equal(readEntryMode(read), ENTRY_MODES.WAND);

  assert.equal(writeEntryMode(write, 'anything-else'), ENTRY_MODES.FAB);
  assert.equal(mem.get(ENTRY_MODE_KEY), 'fab');
  assert.equal(readEntryMode(read), ENTRY_MODES.FAB);
});

function createMiniDom() {
  const byId = new Map();
  const docListeners = new Map();
  const makeClassList = (el) => ({
    contains: (c) => el._classes.has(c),
    add: (...cs) => cs.forEach((c) => el._classes.add(c)),
    remove: (...cs) => cs.forEach((c) => el._classes.delete(c)),
    toggle: (c, force) => {
      const next = force === undefined ? !el._classes.has(c) : !!force;
      if (next) el._classes.add(c);
      else el._classes.delete(c);
      return next;
    },
  });
  const createEl = (tag) => {
    const node = {
      tagName: String(tag).toUpperCase(),
      _id: '',
      _classes: new Set(),
      _attrs: new Map(),
      _listeners: new Map(),
      children: [],
      parentElement: null,
      style: {},
      textContent: '',
      _innerHTML: '',
      set innerHTML(v) {
        this._innerHTML = String(v ?? '');
      },
      get innerHTML() {
        if (this._innerHTML) return this._innerHTML;
        if (!this.children.length) return this.textContent || '';
        return this.children
          .map((c) => {
            const cls = c.className ? ` class="${c.className}"` : '';
            const tagLower = String(c.tagName || 'div').toLowerCase();
            return `<${tagLower}${cls}>${c.innerHTML}</${tagLower}>`;
          })
          .join('');
      },
      set id(v) {
        if (this._id && byId.get(this._id) === this) byId.delete(this._id);
        this._id = String(v || '');
        if (this._id && this.isConnected) byId.set(this._id, this);
      },
      get id() {
        return this._id;
      },
      set className(v) {
        this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean));
      },
      get className() {
        return Array.from(this._classes).join(' ');
      },
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === doc.documentElement) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      setAttribute(k, v) {
        this._attrs.set(k, String(v));
      },
      getAttribute(k) {
        return this._attrs.get(k) ?? null;
      },
      removeAttribute(k) {
        this._attrs.delete(k);
      },
      append(...nodes) {
        for (const n of nodes) {
          if (!n) continue;
          n.parentElement = this;
          this.children.push(n);
          const registerTree = (cur) => {
            if (cur._id && cur.isConnected) byId.set(cur._id, cur);
            cur.children?.forEach(registerTree);
          };
          registerTree(n);
        }
      },
      remove() {
        const unregisterTree = (cur) => {
          if (cur._id && byId.get(cur._id) === cur) byId.delete(cur._id);
          cur.children?.forEach(unregisterTree);
        };
        unregisterTree(this);
        if (this.parentElement) {
          this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
          this.parentElement = null;
        }
      },
      closest(sel) {
        if (sel.startsWith('#') && this._id === sel.slice(1)) return this;
        return null;
      },
      appendChild(n) {
        this.append(n);
        return n;
      },
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, []);
        this._listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!this._listeners.has(type)) return;
        this._listeners.set(type, this._listeners.get(type).filter((x) => x !== fn));
      },
      dispatchEvent(ev) {
        const list = this._listeners.get(ev.type) || [];
        for (const fn of list) fn(ev);
      },
    };
    node.classList = makeClassList(node);
    return node;
  };
  const doc = {
    documentElement: null,
    head: null,
    body: null,
    createElement: createEl,
    getElementById: (id) => byId.get(id) || null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!docListeners.has(type)) return;
      docListeners.set(type, docListeners.get(type).filter((x) => x !== fn));
    },
    dispatchDocClick(target) {
      const list = docListeners.get('click') || [];
      for (const fn of list) fn({ target });
    },
  };
  doc.documentElement = createEl('html');
  doc.head = createEl('head');
  doc.body = createEl('body');
  doc.documentElement.append(doc.head, doc.body);
  return doc;
}

test('魔法棒菜单入口：挂载 #extensionsMenu、同步未读、点击收起并打开、销毁清理', async () => {
  const doc = createMiniDom();
  const win = { getComputedStyle: (el) => ({ display: el.style.display || 'block' }) };

  const menu = doc.createElement('div');
  menu.id = 'extensionsMenu';
  menu.style.display = 'block';
  const triggerBtn = doc.createElement('div');
  triggerBtn.id = 'extensionsMenuButton';
  doc.body.append(menu, triggerBtn);

  let opened = 0;
  const wand = mountWand(doc, win, { onOpen: () => { opened += 1; } });

  const item = doc.getElementById('quest-helper-wand-item');
  assert.ok(item, '应挂载到 #extensionsMenu');
  assert.equal(item.parentElement, menu);
  assert.ok(doc.getElementById('quest-helper-wand-style'), '应注入样式节点');

  wand.setUnread(true);
  assert.equal(item.classList.contains('has-unread'), true);

  item.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  assert.equal(opened, 1);
  assert.equal(menu.style.display, 'none', '点击后应顺手收起魔法棒菜单');

  // 若 #extensionsMenu 晚于挂载出现，点击魔法棒触发按钮时自动补挂并保留未读状态
  item.remove();
  assert.equal(doc.getElementById('quest-helper-wand-item'), null);
  doc.dispatchDocClick(triggerBtn);
  const reattached = doc.getElementById('quest-helper-wand-item');
  assert.ok(reattached, '点击魔法棒按钮时应自动补挂缺失菜单项');
  assert.equal(reattached.classList.contains('has-unread'), true);

  wand.destroy();
  assert.equal(doc.getElementById('quest-helper-wand-item'), null);
  assert.equal(doc.getElementById('quest-helper-wand-style'), null);

  // 1) 已存在 #extensionsMenu 时，MutationObserver 不得对 doc.body 开启全树 subtree: true
  const observeCalls = [];
  const activeObservers = [];
  let disconnectCount = 0;
  class MockObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      activeObservers.push(this);
    }
    observe(target, opts) {
      this.targets.push({ target, id: target._id || target.tagName, opts });
      observeCalls.push({ target, id: target._id || target.tagName, opts });
    }
    disconnect() {
      disconnectCount += 1;
    }
    trigger() {
      this.cb([]);
    }
  }
  const winWithObs = {
    ...win,
    MutationObserver: MockObserver,
  };
  const wandObs = mountWand(doc, winWithObs, { onOpen: () => {} });
  assert.ok(observeCalls.length >= 1);
  assert.equal(
    observeCalls.some((c) => c.target === doc.body && c.opts?.subtree === true),
    false,
    '已存在 #extensionsMenu 时严禁对 doc.body 开启 subtree: true 流式全树观察',
  );
  assert.equal(
    observeCalls.some((c) => c.id === 'extensionsMenu' && c.opts?.childList === true && !c.opts?.subtree),
    true,
    '应精准仅监听 #extensionsMenu 及祖先链直接子节点',
  );

  // 2) 若原有 #extensionsMenu 被移除，触发观察者后应回退 doc.body subtree 等待，待新 menu2 出现后重新切回局部观察
  menu.remove();
  doc.getElementById('quest-helper-wand-item')?.remove();
  activeObservers[activeObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 90));
  assert.ok(disconnectCount >= 1, '切换观察模式时必须断开旧 observer');
  assert.equal(
    observeCalls.some((c) => c.target === doc.body && c.opts?.subtree === true),
    true,
    '菜单整体消失后应临时回退到 doc.body subtree 等待新菜单创建',
  );

  const menu2 = doc.createElement('div');
  menu2.id = 'extensionsMenu';
  doc.body.append(menu2);
  activeObservers[activeObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 90));
  const reboundItem = doc.getElementById('quest-helper-wand-item');
  assert.ok(reboundItem && reboundItem.parentElement === menu2, '新菜单重建后应自动重新挂载到新 menu2');
  const latestObs = activeObservers[activeObservers.length - 1];
  assert.equal(
    latestObs.targets.some((t) => t.target === doc.body && t.opts?.subtree === true),
    false,
    '新菜单创建后必须切回局部精确观察，退出 body subtree',
  );

  const prevDisconnect = disconnectCount;
  wandObs.destroy();
  assert.equal(disconnectCount, prevDisconnect + 1, 'destroy() 时必须调用 observer.disconnect()');

  // 3) 初始不存在 #extensionsMenu 时先进入等待观察，出现后自动切回局部监听，并覆盖交叉时序与 destroy 清理
  const docLazy = createMiniDom();
  const lazyCalls = [];
  const lazyObservers = [];
  let lazyDisconnectCount = 0;
  class LazyMockObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      lazyObservers.push(this);
    }
    observe(target, opts) {
      this.targets.push({ target, id: target._id || target.tagName, opts });
      lazyCalls.push({ target, id: target._id || target.tagName, opts });
    }
    disconnect() {
      lazyDisconnectCount += 1;
    }
    trigger() {
      this.cb([]);
    }
  }
  const wandLazy = mountWand(docLazy, { ...win, MutationObserver: LazyMockObserver }, { onOpen: () => {} });
  assert.equal(
    lazyCalls.some((c) => c.target === docLazy.body && c.opts?.subtree === true),
    true,
    '初始缺少菜单时允许暂用 doc.body subtree 等待',
  );
  const lazyMenu = docLazy.createElement('div');
  lazyMenu.id = 'extensionsMenu';
  docLazy.body.append(lazyMenu);
  lazyObservers[lazyObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(docLazy.getElementById('quest-helper-wand-item')?.parentElement, lazyMenu);
  assert.equal(
    lazyObservers[lazyObservers.length - 1].targets.some((t) => t.target === docLazy.body && t.opts?.subtree === true),
    false,
    '延迟挂载到 #extensionsMenu 后必须退出 doc.body subtree',
  );

  // 交叉时序：菜单被移除触发 60ms timer，在 timer 到期前插入新菜单 lazyMenu3 并点击魔法棒按钮触发 attach()，随后 timer 到期不得重复挂载或冗余重绑
  lazyMenu.remove();
  docLazy.getElementById('quest-helper-wand-item')?.remove();
  lazyObservers[lazyObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 15));
  const lazyMenu3 = docLazy.createElement('div');
  lazyMenu3.id = 'extensionsMenu';
  const lazyBtn3 = docLazy.createElement('div');
  lazyBtn3.id = 'extensionsMenuButton';
  docLazy.body.append(lazyMenu3, lazyBtn3);
  docLazy.dispatchDocClick(lazyBtn3);
  const obsCountBeforeTimer = lazyObservers.length;
  await new Promise((r) => setTimeout(r, 85));
  assert.equal(docLazy.getElementById('quest-helper-wand-item')?.parentElement, lazyMenu3, '交叉时序后应稳稳挂载在 lazyMenu3');
  assert.equal(lazyMenu3.children.filter((c) => c._id === 'quest-helper-wand-item').length, 1, '绝不可重复挂载多个菜单项');
  assert.equal(lazyObservers.length, obsCountBeforeTimer, '已由点击完成重绑时，过期 timer 不得再次冗余重建观察者');

  const lazyPrevDisconnect = lazyDisconnectCount;
  wandLazy.destroy();
  assert.equal(lazyDisconnectCount, lazyPrevDisconnect + 1, 'wandLazy.destroy() 时必须调用 observer.disconnect()');
});

// ---------------------------------------------------------------------------
// 4. 最终构建产物校验
// ---------------------------------------------------------------------------

test(`构建产物 dist/quest-assistant.js、${builtScriptJsonName}、${builtOfflineScriptJsonName} 与 ${builtWorldbookName} 合法且一致`, () => {
  assert.equal(fs.existsSync(builtDistScriptPath), true, '应先运行 build.mjs 生成 dist/quest-assistant.js 供 jsDelivr 分发');
  assert.equal(fs.existsSync(builtScriptJsonPath), true, `应同步生成 ${builtScriptJsonName} 交付物`);
  assert.equal(fs.existsSync(builtOfflineScriptJsonPath), true, `应同步生成 ${builtOfflineScriptJsonName} 本地离线版交付物`);
  assert.equal(fs.existsSync(builtWorldbookPath), true, `应同步生成 ${builtWorldbookName} 交付物`);
  assert.equal(fs.existsSync(path.join(__dirname, '⭐粘这个-任务助手脚本.js')), false, '旧版离线粘贴 .js 脚本应已清理');
  assert.equal(fs.existsSync(path.join(__dirname, '⭐粘这个-任务助手脚本.txt')), false, '旧版离线粘贴 .txt 脚本应已清理');
  assert.equal(fs.existsSync(path.join(__dirname, '⭐粘这个-远程自动更新脚本.js')), false, '旧版手动粘贴远程脚本应已清理');
  assert.equal(fs.existsSync(path.join(__dirname, '⭐导入这个-命定任务助手世界书.json')), false, '旧版固定名称世界书文件应已清理');
  const strayWb = fs.readdirSync(__dirname).filter(
    (name) => /^命定任务助手世界书v\d+\.\d+\.\d+.*\.json$/i.test(name) && name !== builtWorldbookName,
  );
  assert.deepEqual(strayWb, [], '不应残留历史版本的世界书交付 JSON');
  const strayScript = fs.readdirSync(__dirname).filter(
    (name) => /^命定任务助手脚本(?:-本地版)?(?:-v\d+\.\d+\.\d+.*)?\.json$/i.test(name)
      && name !== builtScriptJsonName
      && name !== builtOfflineScriptJsonName,
  );
  assert.deepEqual(strayScript, [], '不应残留历史版本的脚本交付 JSON');
  const code = fs.readFileSync(builtDistScriptPath, 'utf8');
  const scriptJson = JSON.parse(fs.readFileSync(builtScriptJsonPath, 'utf8'));
  const builtScriptJson = buildScriptJson(SCRIPT_VERSION, WORLDBOOK_VERSION);
  assert.deepEqual(scriptJson, builtScriptJson, `${builtScriptJsonName} 应与 buildScriptJson 产物完全一致`);
  assert.equal(scriptJson.type, 'script');
  assert.equal(scriptJson.enabled, true);
  assert.doesNotThrow(() => new Function(scriptJson.content), 'JSON 内嵌远程加载器必须语法合法');
  const offlineScriptJson = JSON.parse(fs.readFileSync(builtOfflineScriptJsonPath, 'utf8'));
  const builtOfflineJson = buildOfflineScriptJson(code, SCRIPT_VERSION, WORLDBOOK_VERSION);
  assert.deepEqual(offlineScriptJson, builtOfflineJson, `${builtOfflineScriptJsonName} 应与 buildOfflineScriptJson 产物完全一致`);
  assert.equal(offlineScriptJson.type, 'script');
  assert.equal(offlineScriptJson.content, `${OFFLINE_BUNDLE_PRELUDE}${code}`, '本地离线版 JSON 正文应包含离线防劫持前导与完整 dist/quest-assistant.js');
  assert.match(offlineScriptJson.content, /__QuestHelperOfflineBundle\s*=\s*true/, '本地离线版必须声明离线隔离标记');
  assert.doesNotThrow(() => new Function(offlineScriptJson.content), '本地离线版 JSON 正文必须语法合法');
  assert.notEqual(offlineScriptJson.id, scriptJson.id, '本地离线版与远程版 ID 不得冲突');
  // 四通道（正式远程 / 测试远程 / 正式离线 / 测试离线）独立文件名与互异 UUID 硬断言
  const stableRemote = buildScriptJson('v3.1.0', 'v3.1.0');
  const devRemote = buildScriptJson('v3.1.0-dev', 'v3.1.0-dev');
  const stableOffline = buildOfflineScriptJson(code, 'v3.1.0', 'v3.1.0');
  const devOffline = buildOfflineScriptJson(code, 'v3.1.0-dev', 'v3.1.0-dev');
  assert.equal(scriptFilename('v3.1.0'), '命定任务助手脚本.json');
  assert.equal(scriptFilename('v3.1.0-dev'), '命定任务助手脚本-v3.1.0-dev.json');
  assert.equal(offlineScriptFilename('v3.1.0'), '命定任务助手脚本-本地版-v3.1.0.json');
  assert.equal(offlineScriptFilename('v3.1.0-dev'), '命定任务助手脚本-本地版-v3.1.0-dev.json');
  assert.equal(new Set([stableRemote.id, devRemote.id, stableOffline.id, devOffline.id]).size, 4, '四通道脚本 UUID 必须两两互异');
  // 防产物陈旧：dist 必须同步包含最新 UI 重构与 [hidden] 兜底规则
  assert.match(code, /qh-env-svg/, 'dist 产物必须包含最新三态信封 UI 重构');
  assert.match(code, /qh-notes-stack-btn/, 'dist 产物必须包含回形针行动笔记入口');
  assert.match(code, /--qh-env-letter/, 'dist 产物必须包含暗色信封内纸变量');
  assert.match(code, /\.qh \[hidden\]\{display:none!important\}/, 'dist 产物必须包含顶层 [hidden] 隐藏规则');
  const wbJson = JSON.parse(fs.readFileSync(builtWorldbookPath, 'utf8'));
  const builtWbJson = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  assert.deepEqual(wbJson, builtWbJson, `${builtWorldbookName} 应与 buildWorldbookJson 产物完全一致`);
  assert.equal(wbJson?.entries?.['0']?.comment, `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`);
  assert.equal(wbJson?.entries?.['0']?.order, 1150);
  assert.equal(wbJson?.entries?.['0']?.constant, true);
  assert.equal(wbJson?.entries?.['0']?.disable, false);
  assert.equal(wbJson?.entries?.['1']?.comment, `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`);
  assert.equal(wbJson?.entries?.['1']?.order, 99999);
  assert.equal(wbJson?.entries?.['1']?.constant, true);
  assert.equal(wbJson?.entries?.['1']?.disable, false);
  assert.ok(code.length > 5000, '产物内容过短');
  assert.doesNotMatch(code, /<\/script>/i, '产物不得包含未转义 </script>');
  assert.doesNotMatch(code, /UNNCore|unn-core-studio|unn-core-fab|unn_studio_fab_pos_v1|unn_qb_seen_progress/, '不得与 UNN 命名空间冲突');
  assert.match(code, /QuestHelperApp/);
  assert.match(code, /quest-helper-studio/);
  assert.match(code, /quest-helper-fab/);
  assert.match(code, /quest-helper-wand-item/);
  assert.match(code, /quest_helper_entry_mode_v1/);
  assert.match(code, /quest_helper_theme_v1/);
  assert.match(code, /quest_helper_reward_display_v1/);
  assert.match(code, /quest_helper_script_ref_v1/);
  assert.match(code, /v1\.4\.0/);
  assert.match(code, new RegExp(SCRIPT_VERSION.replace(/\./g, '\\.')));
  assert.match(code.slice(0, 512), new RegExp(`^//\\s*@version\\s+${SCRIPT_VERSION.replace(/[.+]/g, '\\$&')}`, 'm'), 'dist 头部必须写入 // @version 显式指纹');
  assert.doesNotThrow(() => new Function(code), '产物必须通过 new Function 语法校验');
  assert.doesNotThrow(() => new Function(`"use strict";\n${code}`), '产物必须兼容严格模式 / ES Module import');
});

test('worldbook/ 分片源码拼装结果与根目录 任务助手-世界书.ejs 及双条目导出完全一致', () => {
  const wbDir = path.join(__dirname, 'worldbook');
  assert.equal(fs.existsSync(wbDir), true, '应存在 worldbook/ 模块化源码目录');
  const expectedParts = [
    '00-header-data.ejs',
    '10-utils-region.js',
    '20-skeletons-micros.js',
    '30-rewards.js',
    '35-calendar-lore.js',
    '40-notes-board-state.js',
    '45-bond-state.js',
    '50-prompt-rules.js',
    '60-tpl-plot.ejs',
    '70-tpl-update.ejs',
  ];
  const actualParts = fs
    .readdirSync(wbDir)
    .filter((name) => /^\d{2}-.+\.(?:ejs|js)$/i.test(name))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.deepEqual(actualParts, expectedParts, 'worldbook/ 分片列表与顺序必须完整且无游离碎片');

  // 纯 .js 分片不得混入 EJS 定界符，且拼合后必须通过 JS 语法解析
  const jsParts = actualParts.filter((name) => name.endsWith('.js'));
  const jsCombined = jsParts
    .map((name) => fs.readFileSync(path.join(wbDir, name), 'utf8'))
    .join('');
  assert.doesNotMatch(jsCombined, /<%|%>/, 'worldbook/*.js 纯脚本分片不得包含 EJS 标签');
  assert.doesNotThrow(
    () => new Function('const _wbRole = "all"; const _emitPlot = true; const _emitUpdate = true; const _data = {};\n' + jsCombined),
    'worldbook/*.js 分片拼合后必须语法合法',
  );

  // 根目录整编文件必须与 worldbook/* 自动拼装结果逐字符完全一致，防止手工改写造成漂移
  const assembledWithBanner = assembleWorldbookSource();
  assert.equal(ejsSource, assembledWithBanner, '任务助手-世界书.ejs 必须与 assembleWorldbookSource() 拼装结果完全一致（勿直接手改生成产物）');
  assert.equal(ejsSource.startsWith(`${WORLDBOOK_AUTOGEN_BANNER}\r\n`), true, '任务助手-世界书.ejs 首行须标注由 worldbook/* 自动拼装生成');
  assert.match(ejsSource.split(/\r?\n/)[0], /由\s*worldbook\/\*\s*自动拼装生成/);

  // 剥除自动生成首行注释后与无头注释拼装完全相等，且双条目导出不受头注释影响
  const assembledRaw = assembleWorldbookSource({ includeBanner: false });
  assert.equal(stripWorldbookAutogenBanner(ejsSource), assembledRaw, '剥除自动生成头注释后须与无头注释分片拼装逐字节一致');
  assert.deepEqual(
    buildWorldbookJson(ejsSource, WORLDBOOK_VERSION),
    buildWorldbookJson(assembledRaw, WORLDBOOK_VERSION),
    '首行自动生成注释不得进入导出双条目世界书 JSON',
  );

  // 带头注释的整编 EJS 与无头注释拼装在各模式下渲染输出完全一致（0 字节偏差）
  const samples = [
    { stat: { 主角: { 等级: 5 }, 世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-3月-10日-12:00' }, 事件: {} }, opts: {} },
    {
      stat: {
        主角: { 等级: 8 },
        世界: { 地点: '雾晶港-北码头', 时间: '复兴纪元488年-3月-12日-09:00' },
        任务列表: { '雾港走私案（个人）': { 状态: '进行中' } },
        事件: {
          任务情报板: {
            区域键: '雾晶港',
            区域: '雾晶港',
            更新日: '复兴纪元488年-3月-11日',
            列表: [
              { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '雾港走私案', 方式: '调查', 真相: '【悬疑反转】商盟转移禁运核', 预期收益: ['武器 ×1', '材料 ×2'] },
            ],
          },
        },
      },
      opts: { chat: [{ is_user: true, mes: '我去码头看看。' }], lastUserMessageId: 0 },
    },
    {
      stat: {
        世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-16日-10:00' },
        任务列表: { 白石暗潮: { 状态: '进行中' } },
        事件: {
          任务情报板: {
            区域键: '白石镇',
            区域: '白石镇',
            更新日: '复兴纪元488年-3月-10日',
            列表: [
              { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 预期收益: ['护符 ×1'], 更新日: '复兴纪元488年-3月-10日' },
            ],
          },
        },
      },
      opts: {},
    },
  ];
  for (const { stat, opts } of samples) {
    assert.equal(
      renderEjs(stat, { ...opts, source: ejsSource }),
      renderEjs(stat, { ...opts, source: assembledRaw }),
      '整编拼装版与无头注释分片版渲染输出必须逐字符相等',
    );
  }
});

test('脚本版本号配置与实时最新版本拉取：归一化、Semver排序与 GitHub / jsDelivr 回退', async () => {
  assert.equal(DEFAULT_SCRIPT_REF, 'main');
  assert.equal(normalizeScriptRef(' @v1.4.0 '), 'v1.4.0');
  assert.equal(normalizeScriptRef('main'), 'main');
  assert.equal(normalizeScriptRef('../evil'), '');
  assert.equal(normalizeScriptRef('/v1.4.0'), '');
  assert.equal(normalizeScriptRef('v1.4.0?x=1'), '');
  assert.ok(compareSemverTags('v1.10.0', 'v1.4.2') < 0);
  assert.ok(compareSemverTags('v1.4.2', 'v1.4.1') < 0);

  // 更新红点判定边界
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'v1.4.3', scriptVersion: 'v1.4.3' }), true);
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'v1.4.4', scriptVersion: 'v1.4.4' }), false);
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'main', scriptVersion: 'v1.4.3' }), true);
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'main', scriptVersion: 'v1.4.4' }), false);
  assert.equal(hasNewerScriptVersion('', { loadedRef: 'v1.4.3', scriptVersion: 'v1.4.3' }), false);

  // 世界书子标题识别与脚本版本匹配校验（决定红点提醒）
  assert.equal(extractVersionFromText('任务助手v1.4.4'), 'v1.4.4');
  assert.equal(extractVersionFromText('任务助手 1.4.5'), 'v1.4.5');
  assert.equal(extractVersionFromText('任务助手'), '');

  const wbMatched = inspectWorldbookEntries([
    {
      bookName: '其他世界书',
      entries: [{ name: '无关设定', enabled: true, content: '一些设定' }],
    },
    {
      bookName: '命定任务助手v1.4.4',
      entries: [
        { name: '任务助手v1.4.3', enabled: false, content: '/事件/任务情报板' },
        { name: '任务助手v1.4.4', enabled: true, content: '/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbMatched.found, true);
  assert.equal(wbMatched.enabled, true);
  assert.equal(wbMatched.version, 'v1.4.4');
  assert.equal(wbMatched.title, '任务助手v1.4.4');

  // 兜底从正文 @version 或世界书书名读取版本
  const wbContentVer = inspectWorldbookEntries([
    { bookName: '自定义世界书', entries: [{ name: '自定义标题', enabled: true, content: '// @version v1.4.5\n/事件/任务情报板' }] },
  ]);
  assert.equal(wbContentVer.version, 'v1.4.5');

  // 匹配时不显示红点，不匹配时亮红点建议更新
  assert.deepEqual(
    checkWorldbookCompatibility(wbMatched, { loadedRef: '1.4.4', scriptVersion: 'v1.4.5' }).mismatch,
    false,
  );
  assert.equal(
    checkWorldbookCompatibility(wbMatched, { loadedRef: '1.4.4', scriptVersion: 'v1.4.5' }).status,
    'matched',
  );
  const wbMismatch = checkWorldbookCompatibility(wbMatched, { loadedRef: 'v1.4.5', scriptVersion: 'v1.4.5' });
  assert.equal(wbMismatch.status, 'mismatch');
  assert.equal(wbMismatch.mismatch, true);
  const wbMainMatched = checkWorldbookCompatibility(wbContentVer, { loadedRef: 'main', scriptVersion: 'v1.4.5' });
  assert.equal(wbMainMatched.status, 'matched');
  assert.equal(wbMainMatched.mismatch, false);
  assert.equal(
    checkWorldbookCompatibility({ supported: true, found: false }, { loadedRef: 'v1.4.5' }).mismatch,
    false,
  );
  assert.equal(
    checkWorldbookCompatibility({ supported: true, found: true, enabled: false, version: 'v1.4.5' }, { loadedRef: 'v1.4.5' }).mismatch,
    true,
  );

  // 双条目世界书（双 [mvu_plot]）检测：完整匹配 / 半启用提醒 / 旧 [mvu_update] 迁移提醒 / 版本冲突提醒
  const wbDualOk = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbDualOk.dualMode, true);
  assert.equal(wbDualOk.enabled, true);
  assert.equal(wbDualOk.legacyMvuUpdate, undefined);
  assert.equal(wbDualOk.version, 'v1.4.8');
  assert.deepEqual(wbDualOk.titles, ['[mvu_plot]任务助手-剧情引导v1.4.8', '[mvu_plot]任务助手-变量更新v1.4.8']);
  assert.equal(checkWorldbookCompatibility(wbDualOk, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'matched');

  const wbDualLegacyUpdate = inspectWorldbookEntries([
    {
      bookName: '旧版命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_update]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbDualLegacyUpdate.dualMode, true);
  assert.equal(wbDualLegacyUpdate.legacyMvuUpdate, true);
  const compatLegacyUpdate = checkWorldbookCompatibility(wbDualLegacyUpdate, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' });
  assert.equal(compatLegacyUpdate.status, 'legacy_mvu_update');
  assert.equal(compatLegacyUpdate.mismatch, true);

  const wbDualPartial = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: false, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbDualPartial.partialDisabled, true);
  assert.equal(wbDualPartial.missingRole, 'update');
  const compatPartial = checkWorldbookCompatibility(wbDualPartial, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' });
  assert.equal(compatPartial.status, 'partial_disabled');
  assert.equal(compatPartial.mismatch, true);

  // 旧版已禁用 + 仅启用半边双条目时，仍应报 partial_disabled
  const wbDisabledLegacyPlusHalfDual = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot][mvu_update]任务助手v1.4.8', enabled: false, content: '// @version v1.4.8\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-剧情引导v1.4.9', enabled: true, content: '// @role plot\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbDisabledLegacyPlusHalfDual.partialDisabled, true);
  assert.equal(wbDisabledLegacyPlusHalfDual.missingRole, 'update');

  // 旧版联合条目与分拆条目混开：报 legacy_dual_mixed
  const wbLegacyMixed = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot][mvu_update]任务助手v1.4.8', enabled: true, content: '// @version v1.4.8\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.9', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbLegacyMixed.legacyDualMixed, true);
  assert.equal(checkWorldbookCompatibility(wbLegacyMixed, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' }).status, 'legacy_dual_mixed');

  // 同角色条目重复启用：报 duplicate_role
  const wbDupRole = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.9', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.9', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
        { name: '[mvu_plot]任务助手-变量更新副本', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbDupRole.duplicateConflict, true);
  assert.equal(checkWorldbookCompatibility(wbDupRole, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' }).status, 'duplicate_role');

  // 双条目其中一条缺版本号：报 version_unannotated（不再误判 matched）
  const wbMissingRoleVer = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.9', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbMissingRoleVer.missingRoleVersion, true);
  const compatUnannotated = checkWorldbookCompatibility(wbMissingRoleVer, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' });
  assert.equal(compatUnannotated.status, 'version_unannotated');
  assert.equal(compatUnannotated.mismatch, true);

  const wbDualConflict = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.9', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbDualConflict.versionConflict, true);
  const compatConflict = checkWorldbookCompatibility(wbDualConflict, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' });
  assert.equal(compatConflict.status, 'mismatch');
  assert.equal(compatConflict.mismatch, true);

  // 主世界书防误伤 & 版本提取边界（多数字标题取末段、主世界书书名不污染、缺 [mvu_plot] 标签告警、多书合并、partial_disabled 指明角色）
  assert.equal(extractVersionFromText('2.0版 任务助手v1.4.8'), 'v1.4.8');
  assert.equal(isQuestAssistantEntry({ name: '事件链路与任务情报板适配说明', enabled: true, content: '请勿手改 /事件/任务情报板 字段。' }), false);
  // 命定之诗原版主世界书自带的 [mvu_update] 条目（含"变量更新"字样）绝不能被误判为任务助手条目
  assert.equal(
    isQuestAssistantEntry({
      name: '[本体][变量][mvu_update]变量更新规则',
      enabled: true,
      content: 'variables_update_rules: ...',
    }),
    false,
  );
  assert.equal(
    isQuestAssistantEntry({
      name: '[DLC][扩展][边陲之国][mvu_update]莉莉变量更新规则',
      enabled: true,
      content: 'variables_update_rules: ...',
    }),
    false,
  );
  const wbMainBookSafe = inspectWorldbookEntries([
    {
      bookName: '命定之诗v4.3.4',
      entries: [
        { name: '[本体][变量][mvu_update]变量更新规则', enabled: true, content: 'variables_update_rules: ...' },
        { name: '[DLC][扩展][边陲之国][mvu_update]莉莉变量更新规则', enabled: true, content: 'variables_update_rules: ...' },
        { name: '事件适配备忘', enabled: true, content: '可参考 /事件/任务情报板 与 任务情报板 路径' },
        { name: '[mvu_plot]任务助手-剧情引导', enabled: true, content: '// @role plot\n<任务情报板>...</任务情报板>' },
      ],
    },
    {
      bookName: '自建补充书',
      entries: [
        { name: '[mvu_plot]任务助手-变量更新', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbMainBookSafe.version, '');
  assert.equal(wbMainBookSafe.duplicateConflict, undefined);
  assert.equal(wbMainBookSafe.legacyDualMixed, undefined);
  assert.equal(wbMainBookSafe.bookName, '命定之诗v4.3.4 / 自建补充书');

  const wbMissingMvuTag = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '剧情引导v1.4.8', enabled: true, content: '// @role plot\n<任务情报板>...</任务情报板>' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbMissingMvuTag.missingMvuTag, true);
  const compatMissingTag = checkWorldbookCompatibility(wbMissingMvuTag, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' });
  assert.equal(compatMissingTag.status, 'missing_mvu_tag');
  assert.equal(compatMissingTag.mismatch, true);
  assert.match(compatPartial.message, /变量更新 \[mvu_plot\]/);

  // buildWorldbookJson 双 [mvu_plot] 子条目派生、版本一致性校验、角色隔离、主模型单轮重扫时序与标准协议校验
  assert.throws(() => buildWorldbookJson('no role marker', WORLDBOOK_VERSION), /_wbRole/);
  assert.throws(() => buildWorldbookJson(ejsSource, 'v9.9.9'), /@version/);
  const dualJson = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  assert.equal(dualJson.entries['0'].comment, `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`);
  assert.equal(dualJson.entries['0'].order, 1150);
  assert.equal(dualJson.entries['1'].comment, `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`);

  // 纯前端升级兼容：脚本 v2.0.1（worldbookVersion: v2.0.0）与 v2.0.0 世界书应判定 matched（0 告警），旧版 v1.4.13 仍报 mismatch
  const wbV200 = { supported: true, found: true, enabled: true, version: 'v2.0.0' };
  const compatV201 = checkWorldbookCompatibility(wbV200, { loadedRef: 'main', scriptVersion: 'v2.0.1', worldbookVersion: 'v2.0.0' });
  assert.equal(compatV201.status, 'matched');
  assert.equal(compatV201.mismatch, false);
  assert.match(compatV201.message, /沿用 v2\.0\.0/);
  const compatV201Tag = checkWorldbookCompatibility(wbV200, { loadedRef: 'v2.0.1', scriptVersion: 'v2.0.1', worldbookVersion: 'v2.0.0' });
  assert.equal(compatV201Tag.status, 'matched');
  assert.equal(compatV201Tag.mismatch, false);
  const compatV1413 = checkWorldbookCompatibility({ supported: true, found: true, enabled: true, version: 'v1.4.13' }, { loadedRef: 'main', scriptVersion: 'v2.0.1', worldbookVersion: 'v2.0.0' });
  assert.equal(compatV1413.status, 'mismatch');
  assert.equal(compatV1413.mismatch, true);
  assert.equal(compatV1413.mismatchDirection, 'worldbook_outdated');
  assert.match(compatV1413.message, /建议更新世界书至 v2\.0\.0/);

  // 世界书高于当前脚本时（例如已导入 v2.1.0 世界书但脚本还停留在 v2.0.3），必须引导更新脚本而非退回旧版世界书
  const compatWbNewer = checkWorldbookCompatibility(
    { supported: true, found: true, enabled: true, version: 'v2.1.0' },
    { loadedRef: 'v2.0.3', scriptVersion: 'v2.0.3', worldbookVersion: 'v2.0.3' },
  );
  assert.equal(compatWbNewer.status, 'mismatch');
  assert.equal(compatWbNewer.mismatch, true);
  assert.equal(compatWbNewer.mismatchDirection, 'script_outdated');
  assert.match(compatWbNewer.message, /高于当前脚本.*请更新或切换脚本/);
  assert.doesNotMatch(compatWbNewer.message, /建议更新世界书/);
  assert.deepEqual(worldbookCompatibilityBadge(compatWbNewer, {}), { text: '脚本偏低 · 请更新脚本', tone: 'warn' });

  assert.equal(dualJson.entries['1'].order, 99999);
  assert.doesNotMatch(dualJson.entries['0'].comment, /\[mvu_update\]/i);
  assert.doesNotMatch(dualJson.entries['1'].comment, /\[mvu_update\]/i);

  // 边界兼容补充：无 @role 单条目不因 [mvu_plot] 误报半启用、禁用旧 [mvu_update] 不误报、legacy_mvu_update 优先及徽章全覆盖
  const wbSingleWithPlotTag = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot]任务助手v1.4.8', enabled: true, content: '<任务情报板>...</任务情报板>\n任务情报板变量更新规则' },
      ],
    },
  ]);
  assert.equal(checkWorldbookCompatibility(wbSingleWithPlotTag, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'matched');

  const wbSingleLegacyUpdateTag = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_update]任务助手v1.4.8', enabled: true, content: '// @version v1.4.8\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(checkWorldbookCompatibility(wbSingleLegacyUpdateTag, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'legacy_mvu_update');

  const wbDualWithDisabledLegacy = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
        { name: '[mvu_update]任务助手-变量更新v1.4.7', enabled: false, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(checkWorldbookCompatibility(wbDualWithDisabledLegacy, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'matched');

  assert.deepEqual(
    worldbookCompatibilityBadge({ status: 'legacy_mvu_update', mismatch: true }, {}),
    { text: '含旧 [mvu_update] 前缀', tone: 'warn' },
  );
  assert.deepEqual(
    worldbookCompatibilityBadge({ status: 'missing_mvu_tag', mismatch: true }, {}),
    { text: '缺少 [mvu_plot] 标签', tone: 'warn' },
  );
  assert.deepEqual(
    worldbookCompatibilityBadge({ status: 'matched', mismatch: false }, {}),
    { text: '✓ 与脚本匹配', tone: 'ok' },
  );

  const plotSrc = dualJson.entries['0'].content;
  const updateSrc = dualJson.entries['1'].content;

  // 主模型单轮重扫时序：点重扫时消息数=10，用户发消息后消息数=11（末尾 is_user: true）→ plot 与 update 同步命中 rescan 且空板补剧情与词条
  const mainTurnChat11 = Array.from({ length: 11 }, (_, idx) => ({
    is_user: idx % 2 === 0,
    is_system: false,
    mes: idx === 10 ? '我们先打听一下潮汐后续的情况。' : '对话',
  }));
  const extraChat12 = [
    ...mainTurnChat11,
    { is_user: false, is_system: false, mes: 'AI 正文刚落地' },
  ];
  const extraRescanStat = {
    世界: { 地点: '卡拉什利亚斯-巡天王庭', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-26日',
        意向: ['q_locked'],
        待重扫: { 楼层: '9', 消息数: '10' },
        列表: [
          {
            id: 'q_locked',
            类别: '支线任务',
            等级: 'B',
            标题: '潮汐后续',
            方式: '调查',
            摘要: '港务官密报异常',
          },
          {
            id: 'q_old_side',
            类别: '支线任务',
            等级: 'D',
            标题: '旧城巡逻',
            方式: '委托',
            摘要: '常规巡防工作',
          },
        ],
      },
    },
  };
  const storyRelocateStat = {
    世界: { 地点: '卡拉什利亚斯-巡天王庭', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {
      '王庭裂隙': { 状态: '进行中', 进展: '[5月-25日] 收到王庭密函' },
    },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-26日',
        列表: [
          {
            id: 'q_story',
            类别: '剧情任务',
            等级: 'A',
            标题: '王庭裂隙',
            方式: '调查',
            摘要: '王庭深处魔力紊乱',
            真相: '旧日封印松动',
            预期收益: ['传说王庭徽章 ×1', '金币 ×300'],
          },
        ],
      },
    },
  };
  const plotOut = renderEjs(storyRelocateStat, { chat: extraChat12, lastUserMessageId: 10, source: plotSrc });
  const plotRescanOut = renderEjs(extraRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10, source: plotSrc });
  const updateOut = renderEjs(extraRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10, source: updateSrc });

  // plot 零加粗、零 Patch、零变量协议，且在 relocate + 活跃剧情任务下仍保留波折节拍、收益边界与当前环境
  assert.equal((plotOut.match(/\*\*[^*]+\*\*/g) || []).length, 0, 'plot 模式不得包含加粗红线');
  assert.doesNotMatch(plotOut, /variables_update_rules|任务情报板变量更新协议|兑现Patch|失效Patch|完结移出|生成规格|严禁/);
  assert.match(plotOut, /当前环境:/);
  assert.match(plotOut, /波折节拍:/);
  assert.match(plotOut, /收益边界:/);
  assert.match(plotOut, /支线限本区单点闭环直接推进，不设反转/);
  assert.match(plotRescanOut, /已启动地区情报重扫|已预约地区情报重扫|正在刷新本区情报/);

  // update 严格 1 处加粗、含标准隐形节点变量更新协议、零纯剧情波折重复、能识别用户消息提及的锁定任务、精准命中 rescan 且补剧情与词条
  assert.equal((updateOut.match(/\*\*[^*]+\*\*/g) || []).length, 1, 'update 模式应严格保留 1 处加粗红线');
  assert.match(updateOut, /<任务情报板变量更新协议>/);
  assert.match(updateOut, /<任务情报板当前状态>/);
  assert.match(updateOut, /当前区余波键：未建立/);
  assert.match(updateOut, /任务情报板变量更新规则（路径为 `事件\.任务情报板`）:/);
  assert.doesNotMatch(updateOut, /^variables_update_rules:/m);
  assert.doesNotMatch(updateOut, /波折节拍:|演化与完结:|层级与串联:|层级护栏:/);
  assert.match(updateOut, /潮汐后续/);
  assert.match(updateOut, /启动地区情报重扫：先为当前区域写入 3 条差异化色阶的初始常驻词条.*并记录区域访问日；随后仅保留已接取与 `★已锁定` 项（未接取且未锁定的旧任务含旧剧情任务同步刷新），按当前区域重新生成 1~2 条本地主线 \+ 2~3 条支线任务/);
  assert.match(updateOut, /没有保留剧情任务时全新生成 1 条剧情任务/);
  assert.match(updateOut, /为当前区域写入 3 条差异化色阶的初始常驻词条/);
  assert.match(updateOut, /"op": "remove", "path": "\/事件\/任务情报板\/待重扫"/);
  assert.match(updateOut, /禁止预设固定线性步骤或唯一解法/);
  assert.match(updateOut, /不把多条主线合并为一战收尾/);

  // maintain 模式下正文未直呼锁定任务标题时，update 轮仍保留 ★已锁定 项与兑现Patch，且不重复输出词条正文
  const maintainLockedStat = {
    世界: { 地点: '铁炉堡-北区', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-26日',
        意向: ['q_locked'],
        余波: { 铁炉堡: ['[绿]【矿炉稳产】高炉运转稳定，武器工坊供应充足。'] },
        列表: [
          { id: 'q_locked', 类别: '支线任务', 等级: 'D', 标题: '潮汐后续', 方式: '调查', 摘要: '港务官密报异常', 预期收益: ['金币 ×60'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '北区巡防', 方式: '委托', 摘要: '核查夜巡班次' },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修理风箱', 方式: '委托', 摘要: '铁匠铺需要修风箱' },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '核对矿单', 方式: '委托', 摘要: '清点今日运矿清单' },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '清理炉灰', 方式: '委托', 摘要: '清理炉膛积灰' },
        ],
      },
    },
  };
  const maintainLockedUpdateOut = renderEjs(maintainLockedStat, {
    chat: [{ is_user: true, is_system: false, mes: '我去港务官办公室直接看一眼情况。' }],
    lastUserMessageId: 0,
    source: updateSrc,
  });
  assert.match(maintainLockedUpdateOut, /潮汐后续/);
  assert.match(maintainLockedUpdateOut, /兑现Patch/);
  assert.match(maintainLockedUpdateOut, /当前区余波键：已存在（铁炉堡）/);
  assert.match(maintainLockedUpdateOut, /本区词条（键: `铁炉堡`，已存在）:/);
  assert.doesNotMatch(maintainLockedUpdateOut, /高炉运转稳定，武器工坊供应充足/);

  // init 模式下将首批余波并入整板 insert 示例，不重复要求独立 insert 余波，并保留生成完结约束
  const initUpdateOut = renderEjs({ 世界: { 地点: '雾晶港', 时间: '复兴纪元488年-5月-26日' }, 事件: {} }, { source: updateSrc });
  assert.match(initUpdateOut, /"余波": \{ "雾晶港": /);
  assert.match(initUpdateOut, /不再单独 `insert \/事件\/任务情报板\/余波`/);
  assert.match(initUpdateOut, /禁止预设固定线性步骤或唯一解法/);

  // 续写（continue/append/appendFinal）与重Roll（swipe）在 nc+1 与 nc+2 下均不得触发重扫
  const extraChat11Ai = extraChat12.slice(0, 11);
  extraChat11Ai[10] = { is_user: false, is_system: false, mes: 'AI在nc+1直接落地' };
  for (const genType of ['continue', 'swipe', 'append', 'appendFinal']) {
    const gatedPlotOut = renderEjs(extraRescanStat, {
      chat: mainTurnChat11,
      lastUserMessageId: 10,
      generateType: genType,
      source: plotSrc,
    });
    const gatedUpdateOut = renderEjs(extraRescanStat, {
      chat: mainTurnChat11,
      lastUserMessageId: 10,
      generateType: genType,
      source: updateSrc,
    });
    const gatedWithinWindow = renderEjs(extraRescanStat, {
      chat: extraChat11Ai,
      lastUserMessageId: 9,
      generateType: genType,
      source: updateSrc,
    });
    assert.doesNotMatch(gatedPlotOut, /已预约地区情报重扫/, `${genType} 不应误触发 plot 重扫提示`);
    assert.doesNotMatch(gatedUpdateOut, /启动地区情报重扫/, `${genType} 不应放宽 update 重扫窗口`);
    assert.doesNotMatch(gatedWithinWindow, /启动地区情报重扫/, `${genType} 在 <= nc+1 内同样不应触发重扫`);
  }
  // nc+1 末尾为 AI 回复或 nc+2 时，plot 与 update 均不再触发重扫（单主模型窗口，不再放宽到额外模型）
  assert.doesNotMatch(
    renderEjs(extraRescanStat, { chat: extraChat11Ai, lastUserMessageId: 9, Mvu: { isDuringExtraAnalysis: () => true }, source: updateSrc }),
    /启动地区情报重扫/,
  );
  assert.doesNotMatch(
    renderEjs(extraRescanStat, { chat: extraChat12, lastUserMessageId: 10, Mvu: { isDuringExtraAnalysis: () => true }, source: updateSrc }),
    /启动地区情报重扫/,
  );

  // plot 通用规则兼容原版 <task_info> 单据
  assert.match(plotOut, /正文不打印任务情报板清单/);

  // 仅有 楼层 字段（无 消息数）的旧待重扫也应在 swipe/continue 时被屏蔽
  const floorOnlyRescanStat = {
    世界: { 地点: '卡拉什利亚斯-巡天王庭', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: { 任务情报板: { 区域键: '铁炉堡', 区域: '铁炉堡', 待重扫: { 楼层: '9' }, 列表: [] } },
  };
  assert.doesNotMatch(
    renderEjs(floorOnlyRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10, generateType: 'swipe', source: updateSrc }),
    /启动地区情报重扫/,
  );

  // 下一轮玩家再发消息（消息数=13，末尾 is_user: true）时 rescan 正常过期，不重复触发
  const extraChat13 = [...extraChat12, { is_user: true, is_system: false, mes: '下一轮' }];
  const updateNextOut = renderEjs(extraRescanStat, { chat: extraChat13, lastUserMessageId: 12, source: updateSrc });
  assert.doesNotMatch(updateNextOut, /启动地区情报重扫/);

  // 语体红线回归：plot / update / all 输出均不得出现已清理的冗余防备或文言残余
  const allOut = renderEjs(extraRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10 });
  assert.doesNotMatch(
    `${plotOut}\n${updateOut}\n${allOut}`,
    /属于必执行的|另行额外|严禁|务必|切勿|大部中坚|不泄真相|不另行重复|无可用线索时|一并移出|须写出|须给出|不泄伏击|硬拆|吃亏|底牌|有据可备|路况风声/,
  );

  // effectiveChatCount & EJS system 隐藏消息排除 + rescan 保留同区 地点/引导/更新日 及 预期收益 去前缀说明
  const chatWithHiddenSys = [
    ...mainTurnChat11,
    { is_user: false, is_system: true, mes: '系统摘要提示' },
  ];
  assert.equal(effectiveChatCount(chatWithHiddenSys), 11);
  const rescanAfterSysOut = renderEjs(extraRescanStat, {
    chat: chatWithHiddenSys,
    generateType: 'normal',
    source: updateSrc,
  });
  assert.match(rescanAfterSysOut, /启动地区情报重扫/, '结尾 is_system 隐藏楼层不得破坏消息计数窗口');
  const rescanAiRecoveredChat = Array.from({ length: 11 }, (_, idx) => ({
    is_user: idx !== 10 && idx % 2 === 0,
    is_system: false,
    mes: '对话',
  }));
  const allowRetryRescan = requestQuestRescan(
    {
      命运点数: 200,
      事件: { 任务情报板: { 区域键: '铁炉堡', 区域: '铁炉堡', 待重扫: { 楼层: '9', 消息数: '10' }, 列表: [] } },
    },
    10,
    11,
    { chat: rescanAiRecoveredChat },
  );
  assert.ok(!allowRetryRescan.error, '上一轮 nc+1 AI 落楼结束后，应允许再次预约重扫');
  const rescanPreserveFieldStat = {
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-5月-26日' },
    任务列表: { '铁炉旧案': { 状态: '进行中', 进展: '[5月-25日] 已接触线人' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        待重扫: { 楼层: '9', 消息数: '10' },
        已兑现: { q_keep: [1] },
        列表: [
          {
            id: 'q_keep',
            类别: '本地主线',
            等级: 'C',
            标题: '铁炉旧案',
            方式: '调查',
            引导: '下城区酒馆接头人',
            地点: '铁炉堡',
            摘要: '旧案档案出现缺页',
            更新日: '复兴纪元488年-5月-20日',
            预期收益: ['稀有护腕 ×1', '金币 ×200'],
          },
        ],
      },
    },
  };
  const rescanPreserveOut = renderEjs(rescanPreserveFieldStat, {
    chat: mainTurnChat11,
    lastUserMessageId: 10,
    source: updateSrc,
  });
  assert.match(rescanPreserveOut, /铁炉堡，更新日 复兴纪元488年-5月-20日/, '整表 replace 时应保留同区域 地点 与非剧情保留项 更新日');
  assert.match(rescanPreserveOut, /引导：下城区酒馆接头人/, '整表 replace 时应保留已接取任务的原始 引导');
  assert.match(rescanPreserveOut, /写回 `预期收益` 时去掉 `\[n□\]`\/`\[n✓\]`\/`\[n✕\]` 前缀/);

  // host 边界回归：空聊天（getLastMessageId=-1）不调用 0--1；readActiveWorldbookInfo 读取人设世界书且排除命定原版规则条目
  const prevGetChat = globalThis.getChatMessages;
  const prevGetLast = globalThis.getLastMessageId;
  const prevGetCharBooks = globalThis.getCharWorldbookNames;
  const prevGetGlobalBooks = globalThis.getGlobalWorldbookNames;
  const prevGetPersona = globalThis.getPersona;
  const prevGetWorldbook = globalThis.getWorldbook;
  try {
    globalThis.getLastMessageId = () => -1;
    globalThis.getChatMessages = () => {
      throw new Error('空聊天不得请求 getChatMessages');
    };
    assert.deepEqual(readMessages(10), []);

    globalThis.getCharWorldbookNames = () => ({ primary: '命定之诗v4.3.4', additional: [] });
    globalThis.getGlobalWorldbookNames = () => [];
    globalThis.getPersona = () => ({ lorebook: '人设绑定任务书' });
    globalThis.getWorldbook = async (name) => {
      if (name === '命定之诗v4.3.4') {
        return [{ name: '[本体][变量][mvu_update]变量更新规则', enabled: true, content: 'variables_update_rules: ...' }];
      }
      if (name === '人设绑定任务书') {
        return [
          { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n<任务情报板>...</任务情报板>' },
          { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
        ];
      }
      return [];
    };
    const personaWbInfo = await readActiveWorldbookInfo();
    assert.equal(personaWbInfo.found, true);
    assert.equal(personaWbInfo.dualMode, true);
    assert.equal(personaWbInfo.legacyMvuUpdate, undefined);
    assert.equal(personaWbInfo.version, 'v1.4.8');
    assert.equal(personaWbInfo.duplicateConflict, undefined);
    assert.equal(personaWbInfo.bookName, '人设绑定任务书');
  } finally {
    if (prevGetChat === undefined) delete globalThis.getChatMessages;
    else globalThis.getChatMessages = prevGetChat;
    if (prevGetLast === undefined) delete globalThis.getLastMessageId;
    else globalThis.getLastMessageId = prevGetLast;
    if (prevGetCharBooks === undefined) delete globalThis.getCharWorldbookNames;
    else globalThis.getCharWorldbookNames = prevGetCharBooks;
    if (prevGetGlobalBooks === undefined) delete globalThis.getGlobalWorldbookNames;
    else globalThis.getGlobalWorldbookNames = prevGetGlobalBooks;
    if (prevGetPersona === undefined) delete globalThis.getPersona;
    else globalThis.getPersona = prevGetPersona;
    if (prevGetWorldbook === undefined) delete globalThis.getWorldbook;
    else globalThis.getWorldbook = prevGetWorldbook;
  }

  const mem = new Map();
  const read = (k) => mem.get(k) || '';
  const write = (k, v) => mem.set(k, v);
  assert.equal(readScriptRef(read), '');
  assert.equal(writeScriptRef(write, '@v1.4.2'), 'v1.4.2');
  assert.equal(mem.get(SCRIPT_REF_KEY), 'v1.4.2');
  assert.equal(readScriptRef(read), 'v1.4.2');
  assert.equal(writeScriptRef(write, ''), '');
  assert.equal(readScriptRef(read), '');

  // 优先实时查询 GitHub Tags API 并按语义化版本号取最高 Tag
  const latestFromGh = await fetchLatestScriptTag(async (url) => {
    if (url.includes('api.github.com')) {
      return {
        ok: true,
        json: async () => ([{ name: 'v1.4.0' }, { name: 'v1.10.0' }, { name: 'v1.4.2' }]),
      };
    }
    return { ok: false };
  });
  assert.equal(latestFromGh, 'v1.10.0');

  // GitHub API 失败或返回空时自动回退 jsDelivr 版本接口
  const latestFromJsd = await fetchLatestScriptTag(async (url) => {
    if (url.includes('api.github.com')) return { ok: false, status: 403 };
    return {
      ok: true,
      json: async () => ({ versions: [{ version: 'v1.4.0' }, { version: 'v1.4.2' }] }),
    };
  });
  assert.equal(latestFromJsd, 'v1.4.2');

  const refs = await fetchAvailableScriptRefs(async (url) => {
    if (url.includes('api.github.com')) return { ok: true, json: async () => [] };
    return { ok: true, json: async () => ({ versions: [{ version: 'v1.4.0' }, { version: 'v1.4.2' }] }) };
  });
  assert.deepEqual(refs, ['main', 'v1.4.2', 'v1.4.0']);

  const offlineLatest = await fetchLatestScriptTag(async () => {
    throw new Error('offline');
  });
  assert.equal(offlineLatest, '');

  const fallbackRefs = await fetchAvailableScriptRefs(async () => {
    throw new Error('offline');
  });
  assert.deepEqual(fallbackRefs, ['main', 'v1.4.0']);
});

test('版本兼容映射与适配当前世界书最新前端推算：v2.0.3 / v2.0.4 / v2.1.0 规则验证', async () => {
  // 1) 版本 -> 世界书基准映射规则
  assert.equal(resolveWorldbookVersionForScript('v2.0.0'), 'v2.0.0');
  assert.equal(resolveWorldbookVersionForScript('v2.0.2'), 'v2.0.0');
  assert.equal(resolveWorldbookVersionForScript('v2.0.3'), 'v2.0.3');
  assert.equal(resolveWorldbookVersionForScript('v2.0.4'), 'v2.0.3');
  assert.equal(resolveWorldbookVersionForScript('v2.1.0'), 'v2.1.0');
  assert.equal(resolveWorldbookVersionForScript('v2.1.3'), 'v2.1.0');
  assert.equal(resolveWorldbookVersionForScript('v3.0.2'), 'v3.0.0');
  assert.equal(resolveWorldbookVersionForScript('v1.4.12'), 'v1.4.12');
  assert.equal(resolveWorldbookVersionForScript('main'), '');

  // 热切换旧兼容版未显式传 worldbookVersion 时，也能按版本号推导对应世界书基准
  const wb203 = { supported: true, found: true, enabled: true, version: 'v2.0.3' };
  const compat204 = checkWorldbookCompatibility(wb203, { loadedRef: 'v2.0.4', scriptVersion: 'v2.1.0' });
  assert.equal(compat204.status, 'matched');
  assert.equal(compat204.mismatch, false);
  assert.match(compat204.message, /沿用 v2\.0\.3/);

  // 2) 拉取正式语义版本列表（排除非正式/分支标签、降序去重）
  const remoteTags = await fetchRemoteScriptTags(async (url) => {
    if (url.includes('api.github.com')) {
      return {
        ok: true,
        json: async () => ([
          { name: 'main' },
          { name: 'v2.0.3' },
          { name: 'v2.1.1' },
          { name: 'v2.0.4' },
          { name: 'v2.1.0' },
          { name: 'v2.0.0' },
        ]),
      };
    }
    return { ok: false };
  });
  assert.deepEqual(remoteTags, ['v2.1.1', 'v2.1.0', 'v2.0.4', 'v2.0.3', 'v2.0.0']);

  // 3) 场景 A：远端已发布 2.1.0/2.1.1，玩家仍使用 2.0.3 世界书 + 2.0.3 前端
  const sumA = summarizeWorldbookReleaseCompatibility(remoteTags, wb203, { loadedRef: 'v2.0.3', scriptVersion: 'v2.0.3' });
  assert.equal(sumA.latestWorldbookVersion, 'v2.1.0');
  assert.equal(sumA.latestScriptVersion, 'v2.1.1');
  assert.equal(sumA.compatibleScriptVersion, 'v2.0.4');
  assert.equal(sumA.hasWorldbookUpdate, true);
  assert.equal(sumA.hasCompatibleScriptUpdate, true);
  assert.equal(sumA.hasAnyScriptUpdate, true);

  // 4) 场景 B：玩家仍用 2.0.3 世界书，已升到适配最新前端 2.0.4
  const sumB = summarizeWorldbookReleaseCompatibility(remoteTags, wb203, { loadedRef: 'v2.0.4', scriptVersion: 'v2.0.4' });
  assert.equal(sumB.compatibleScriptVersion, 'v2.0.4');
  assert.equal(sumB.hasWorldbookUpdate, true);
  assert.equal(sumB.hasCompatibleScriptUpdate, false);

  // 5) 场景 C：玩家已升级世界书到 2.1.0，脚本停留在 2.1.0，提醒可升至 2.1.1
  const sumC = summarizeWorldbookReleaseCompatibility(
    remoteTags,
    { supported: true, found: true, enabled: true, version: 'v2.1.0' },
    { loadedRef: 'v2.1.0', scriptVersion: 'v2.1.0' },
  );
  assert.equal(sumC.latestWorldbookVersion, 'v2.1.0');
  assert.equal(sumC.compatibleScriptVersion, 'v2.1.1');
  assert.equal(sumC.hasWorldbookUpdate, false);
  assert.equal(sumC.hasCompatibleScriptUpdate, true);

  // 6) 场景 D：纯前端发版阶段（远端最高仅到 2.0.4，世界书仍以 2.0.3 为最新）
  const sumD = summarizeWorldbookReleaseCompatibility(
    ['v2.0.4', 'v2.0.3', 'v2.0.2', 'v2.0.0'],
    wb203,
    { loadedRef: 'v2.0.3', scriptVersion: 'v2.0.3' },
  );
  assert.equal(sumD.latestWorldbookVersion, 'v2.0.3');
  assert.equal(sumD.compatibleScriptVersion, 'v2.0.4');
  assert.equal(sumD.hasWorldbookUpdate, false);
  assert.equal(sumD.hasCompatibleScriptUpdate, true);

  // 7) 场景 E：仅 1.4.x 老世界书不误跨到 2.x 前端
  const sumE = summarizeWorldbookReleaseCompatibility(
    ['v2.1.0', 'v2.0.4', 'v1.4.12'],
    { supported: true, found: true, enabled: true, version: 'v1.4.12' },
    { loadedRef: 'v1.4.12', scriptVersion: 'v1.4.12' },
  );
  assert.equal(sumE.compatibleScriptVersion, 'v1.4.12');
  assert.equal(sumE.hasWorldbookUpdate, true);
  assert.equal(sumE.hasCompatibleScriptUpdate, false);
});

test('内置 fetchScriptByRef：四节点回退、内容校验与记住可用节点', async () => {
  const mem = new Map([[CDN_ORIGIN_KEY, 'https://gcore.jsdelivr.net']]);
  const urls = [];
  const res = await fetchScriptByRef('@v1.4.0', {
    readStorage: (k) => mem.get(k) || '',
    writeStorage: (k, v) => mem.set(k, v),
    fetchFn: async (url) => {
      urls.push(url);
      if (url.startsWith('https://gcore.jsdelivr.net')) {
        return { ok: false, status: 502, text: async () => '' };
      }
      return {
        ok: true,
        status: 200,
        text: async () => 'window.QuestHelperApp = {};',
      };
    },
  });
  assert.equal(res.ref, 'v1.4.0');
  assert.equal(res.origin, 'https://fastly.jsdelivr.net');
  assert.equal(mem.get(CDN_ORIGIN_KEY), 'https://fastly.jsdelivr.net');
  assert.deepEqual(urls, [
    'https://gcore.jsdelivr.net/gh/yue-234/quest-assistant@v1.4.0/dist/quest-assistant.js',
    'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v1.4.0/dist/quest-assistant.js',
  ]);

  // 历史记忆为易卡旧缓存的 testingcf 时必须自动跳过，优先走 fastly
  const cfMem = new Map([[CDN_ORIGIN_KEY, 'https://testingcf.jsdelivr.net']]);
  const cfUrls = [];
  const cfRes = await fetchScriptByRef('main', {
    readStorage: (k) => cfMem.get(k) || '',
    writeStorage: (k, v) => cfMem.set(k, v),
    fetchFn: async (url) => {
      cfUrls.push(url);
      return { ok: true, status: 200, text: async () => 'window.QuestHelperApp = {};' };
    },
  });
  assert.equal(cfRes.origin, 'https://fastly.jsdelivr.net');
  assert.equal(cfUrls.length, 1);
  assert.match(
    cfUrls[0],
    /^https:\/\/fastly\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/,
    '可变分支 main 必须绕开 testingcf 并附带 ?t= 穿透边缘缓存',
  );

  // 远程加载器与 scriptRef.js 的 CDN_ORIGINS 优先级数组必须完全一致
  const loaderOriginsMatch = buildRemoteLoaderCode('main').match(/const CDN_ORIGINS = \[([\s\S]*?)\];/);
  assert.ok(loaderOriginsMatch, '远程加载器必须声明 CDN_ORIGINS');
  const loaderOrigins = [...loaderOriginsMatch[1].matchAll(/'(https:\/\/[^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(loaderOrigins, CDN_ORIGINS, 'build.mjs 与 src/scriptRef.js 的 CDN_ORIGINS 顺序必须完全一致');
});

test('jsDelivr 远程自动更新脚本：默认 main 追新、多节点回退、热切固定老版本与失效回退', async () => {
  const loaderCode = buildRemoteLoaderCode('main');
  assert.doesNotThrow(() => new Function(loaderCode), '远程加载器必须语法合法');
  assert.match(loaderCode, /DEFAULT_REF = "main"/);
  assert.match(loaderCode, /testingcf\.jsdelivr\.net/);
  assert.match(loaderCode, /cdn\.jsdelivr\.net/);
  assert.match(loaderCode, /fastly\.jsdelivr\.net/);
  assert.match(loaderCode, /gcore\.jsdelivr\.net/);
  assert.match(loaderCode, /dist\/quest-assistant\.js/);

  // 场景 1：默认拉取 main，前两节点异常/返回伪装页面，自动回退第三节点并支持 switchRef 固定老版本
  const storage = new Map();
  const requestedUrls = [];
  const errors = [];
  let stopCalls = 0;
  let openCalls = 0;
  let loadedTags = [];
  const ctx1 = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => storage.set(k, String(v)),
      },
    },
    toastr: { error: (m) => errors.push(m) },
    fetch: async (url) => {
      requestedUrls.push(url);
      if (url.includes('@main/') && url.startsWith('https://fastly.jsdelivr.net')) {
        return { ok: false, status: 503, text: async () => '' };
      }
      if (url.includes('@main/') && url.startsWith('https://cdn.jsdelivr.net')) {
        return { ok: true, status: 200, text: async () => '<html>blocked</html>' };
      }
      if (url.includes('@missing-tag/') || url.includes('/missing-tag/')) {
        return { ok: false, status: 404, text: async () => '' };
      }
      const tagMatch = url.match(/@([^/]+)\//);
      const tag = tagMatch ? tagMatch[1] : '';
      return {
        ok: true,
        status: 200,
        text: async () =>
          `window.QuestHelperApp = { stop: () => __onStop(), open: () => __onOpen() }; __onLoad(${JSON.stringify(tag)});`,
      };
    },
    __onStop: () => { stopCalls += 1; },
    __onOpen: () => { openCalls += 1; },
    __onLoad: (tag) => { loadedTags.push(tag); },
  };
  ctx1.globalThis = ctx1;
  ctx1.window.parent = ctx1.window;
  vm.runInNewContext(loaderCode, ctx1);
  await new Promise((r) => setTimeout(r, 30));

  assert.deepEqual(loadedTags, ['main']);
  assert.equal(errors.length, 0);
  assert.equal(requestedUrls.length, 3);
  assert.match(requestedUrls[0], /^https:\/\/fastly\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/);
  assert.match(requestedUrls[1], /^https:\/\/cdn\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/);
  assert.match(requestedUrls[2], /^https:\/\/testingcf\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/, '拉取可变分支 main 必须跳过 gcore 脏缓存节点');
  assert.equal(storage.get('quest_helper_cdn_origin_v1'), 'https://testingcf.jsdelivr.net');
  assert.equal(ctx1.window.__QuestHelperRemoteLoader.loadedRef, 'main');

  // 热切换并固定至老版本 v1.4.0（应先拉取校验，停止旧实例并重新执行和打开）
  const switched = await ctx1.window.__QuestHelperRemoteLoader.switchRef('v1.4.0', { reopen: true });
  assert.equal(switched.ref, 'v1.4.0');
  assert.equal(stopCalls, 1);
  assert.equal(openCalls, 1);
  assert.deepEqual(loadedTags, ['main', 'v1.4.0']);
  assert.equal(storage.get(SCRIPT_REF_KEY), 'v1.4.0');

  // 切换到一个不存在的 tag 应抛错且保留原有固定版本 v1.4.0
  await assert.rejects(() => ctx1.window.__QuestHelperRemoteLoader.switchRef('missing-tag'));
  assert.equal(storage.get(SCRIPT_REF_KEY), 'v1.4.0');
  assert.equal(ctx1.window.__QuestHelperRemoteLoader.loadedRef, 'v1.4.0');

  // 切换到 eval 顶层抛错的脚本版本时，应回滚配置、重新加载并恢复弹窗、提示错误
  const origFetch = ctx1.fetch;
  ctx1.fetch = async (url) => {
    if (url.includes('@broken-eval/')) {
      return {
        ok: true,
        status: 200,
        text: async () => '/* QuestHelperApp */ throw new Error("boom in new build");',
      };
    }
    return origFetch(url);
  };
  await assert.rejects(
    () => ctx1.window.__QuestHelperRemoteLoader.switchRef('broken-eval', { reopen: true }),
    /boom in new build/,
  );
  assert.equal(storage.get(SCRIPT_REF_KEY), 'v1.4.0');
  assert.equal(ctx1.window.__QuestHelperRemoteLoader.loadedRef, 'v1.4.0');
  assert.deepEqual(loadedTags, ['main', 'v1.4.0', 'v1.4.0']);
  assert.equal(openCalls, 2);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /回退 v1\.4\.0/);

  // 切回 DEFAULT_REF（main）时应清空 SCRIPT_REF_KEY 为空串（默认同步最新）
  const backMain = await ctx1.window.__QuestHelperRemoteLoader.switchRef('main');
  assert.equal(backMain.ref, 'main');
  assert.equal(storage.get(SCRIPT_REF_KEY), '');

  // 场景 2：启动时保存的自定义版本失效（全节点 404），应自动清除并回退默认 main
  const fallbackStorage = new Map([[SCRIPT_REF_KEY, 'bad-tag']]);
  const fallbackErrors = [];
  const fallbackLoaded = [];
  const ctx2 = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => fallbackStorage.get(k) ?? null,
        setItem: (k, v) => fallbackStorage.set(k, String(v)),
      },
    },
    toastr: { error: (m) => fallbackErrors.push(m) },
    fetch: async (url) => {
      if (url.includes('@bad-tag/') || url.includes('/bad-tag/')) return { ok: false, status: 404, text: async () => '' };
      return {
        ok: true,
        status: 200,
        text: async () => 'window.QuestHelperApp = {}; __record("main");',
      };
    },
    __record: (v) => fallbackLoaded.push(v),
  };
  ctx2.globalThis = ctx2;
  ctx2.window.parent = ctx2.window;
  vm.runInNewContext(loaderCode, ctx2);
  await new Promise((r) => setTimeout(r, 30));

  assert.deepEqual(fallbackLoaded, ['main']);
  assert.equal(fallbackStorage.get(SCRIPT_REF_KEY), '');
  assert.equal(fallbackErrors.length, 1);
  assert.match(fallbackErrors[0], /main/);

  // 场景 2b：仅单节点异常返 404、其余节点超时（混合失败）时，必须保留用户固定版本不得误清
  const mixedStorage = new Map([[SCRIPT_REF_KEY, 'v3.0.0']]);
  const mixedErrors = [];
  const mixedLoaded = [];
  const ctx2b = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => mixedStorage.get(k) ?? null,
        setItem: (k, v) => mixedStorage.set(k, String(v)),
      },
    },
    toastr: { error: (m) => mixedErrors.push(m) },
    fetch: async (url) => {
      if (url.includes('@v3.0.0/') || url.includes('/v3.0.0/')) {
        if (url.startsWith('https://fastly.jsdelivr.net')) {
          return { ok: false, status: 404, text: async () => '' };
        }
        throw new Error('network timeout');
      }
      return {
        ok: true,
        status: 200,
        text: async () => 'window.QuestHelperApp = {}; __record("main");',
      };
    },
    __record: (v) => mixedLoaded.push(v),
  };
  ctx2b.globalThis = ctx2b;
  ctx2b.window.parent = ctx2b.window;
  vm.runInNewContext(loaderCode, ctx2b);
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(mixedLoaded, ['main']);
  assert.equal(mixedStorage.get(SCRIPT_REF_KEY), 'v3.0.0', '仅单节点 404 + 其他节点超时不得误清空用户固定版本');
  assert.equal(mixedErrors.length, 1);
  assert.match(mixedErrors[0], /已保留你的版本设置/);

  // 场景 3：所有节点彻底不可达时触发 toastr.error 提醒改用离线版
  const failErrors = [];
  const ctx3 = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: { localStorage: { getItem: () => null, setItem: () => {} } },
    toastr: { error: (m) => failErrors.push(m) },
    fetch: async () => {
      throw new Error('network down');
    },
  };
  ctx3.globalThis = ctx3;
  ctx3.window.parent = ctx3.window;
  vm.runInNewContext(loaderCode, ctx3);
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(failErrors.length, 1);
  assert.match(failErrors[0], /jsDelivr/);
  assert.match(failErrors[0], /请检查网络或稍后重试/);

  // 场景 4：dev 测试版加载器必须隔离正式版 quest_helper_script_ref_v1，且忽略易卡旧缓存的 testingcf 历史记忆节点
  const devLoaderCode = buildRemoteLoaderCode('dev');
  const devStorage = new Map([
    ['quest_helper_script_ref_v1', 'v2.5.0'],
    ['quest_helper_cdn_origin_v1', 'https://testingcf.jsdelivr.net'],
  ]);
  const devUrls = [];
  const ctxDev = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => devStorage.get(k) ?? null,
        setItem: (k, v) => devStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      devUrls.push(url);
      return {
        ok: true,
        status: 200,
        text: async () => 'globalThis.QuestHelperApp = { stop() {}, open() {} };',
      };
    },
  };
  ctxDev.globalThis = ctxDev;
  ctxDev.window.parent = ctxDev.window;
  vm.runInNewContext(devLoaderCode, ctxDev);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(devUrls.length, 1);
  assert.match(
    devUrls[0],
    /^https:\/\/fastly\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@dev\/dist\/quest-assistant\.js\?t=\d+$/,
    'dev 测试版必须绕开 testingcf 历史缓存优先走 fastly 拉取 @dev 并附带 ?t= 穿透边缘缓存',
  );
  assert.equal(devStorage.get('quest_helper_script_ref_v1'), 'v2.5.0', 'dev 测试版不得污染正式版存储的版本锁定');
});

test('热更新增强回归：+dev 比较、头部 @version 脏缓存拦截与 raw 兜底、分级红点与脚本库固定', async () => {
  // 1) +dev 本地约定严格高于基础版且低于下一修订号；-dev 严格低于正式版
  assert.equal(normalizeScriptRef('v3.2.0+dev'), 'v3.2.0+dev');
  assert.ok(compareSemverTags('v3.2.1', 'v3.2.0+dev') < 0);
  assert.ok(compareSemverTags('v3.2.0+dev', 'v3.2.0') < 0);
  assert.ok(compareSemverTags('v3.2.0', 'v3.2.0-dev') < 0);
  assert.ok(compareSemverTags('v3.2.0-dev', 'v3.2.0-beta.1') < 0);
  assert.equal(extractVersionFromText('任务助手v3.2.0+dev'), 'v3.2.0+dev');

  // 2) 头部 @version 精确提取与防脏缓存降级（同时放行显式旧 Tag 热回退）
  assert.equal(extractScriptHeaderVersion('// @version v3.2.0\n// other v1.4.0'), 'v3.2.0');
  assert.equal(isMutableScriptRef('main'), true);
  assert.equal(isMutableScriptRef('v3.2.0'), false);
  assert.equal(isMutableScriptRef('a1b2c3d'), false);
  assert.equal(
    buildCandidateScriptOrigins('main', 'https://gcore.jsdelivr.net').includes('https://gcore.jsdelivr.net'),
    false,
    '可变分支不应使用 gcore 节点',
  );
  assert.equal(
    buildCandidateScriptOrigins('v3.2.0', 'https://gcore.jsdelivr.net')[0],
    'https://gcore.jsdelivr.net',
    '不可变 Tag 允许使用 gcore 记忆节点',
  );

  // 拉取 main 时：fastly 吐出旧版脏缓存 v3.1.0 被拒，cdn 返回 503，testingcf 返回 200 HTML 被拒，最终命中 raw.githubusercontent.com 兜底
  const seenUrls = [];
  const rawHit = await fetchScriptByRef('main', {
    currentVersion: 'v3.2.0',
    fetchFn: async (url) => {
      seenUrls.push(url);
      if (url.startsWith('https://fastly.jsdelivr.net')) {
        return { ok: true, status: 200, text: async () => '// @version v3.1.0\nwindow.QuestHelperApp={};' };
      }
      if (url.startsWith('https://cdn.jsdelivr.net')) {
        return { ok: false, status: 503, text: async () => '' };
      }
      if (url.startsWith('https://testingcf.jsdelivr.net')) {
        return { ok: true, status: 200, text: async () => '<!doctype html><html>QuestHelperApp</html>' };
      }
      if (url.startsWith('https://raw.githubusercontent.com')) {
        return { ok: true, status: 200, text: async () => '// @version v3.2.0\nwindow.QuestHelperApp={};' };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });
  assert.equal(rawHit.origin, 'https://raw.githubusercontent.com');
  assert.equal(rawHit.version, 'v3.2.0');
  assert.equal(seenUrls.some((u) => u.startsWith('https://gcore.jsdelivr.net')), false);

  // 显式允许降级到老 Tag 时（带 // @version v1.4.0 头部）不得被 currentVersion 误杀；若错版则返回拒绝
  const downgradeHit = await fetchScriptByRef('v1.4.0', {
    currentVersion: 'v3.2.0',
    allowDowngrade: true,
    fetchFn: async () => ({
      ok: true,
      status: 200,
      text: async () => '// @version v1.4.0\nwindow.QuestHelperApp={};',
    }),
  });
  assert.equal(downgradeHit.ref, 'v1.4.0');
  assert.equal(downgradeHit.version, 'v1.4.0');
  await assert.rejects(
    () => fetchScriptByRef('v1.4.0', {
      currentVersion: 'v3.2.0',
      allowDowngrade: true,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        text: async () => '// @version v3.2.0\nwindow.QuestHelperApp={};',
      }),
    }),
    /与目标\(v1\.4\.0\)不符/,
    '即使允许降级，目标 Tag 与头部 @version 不一致的错版缓存必须拒绝',
  );

  // 2.5) fetchRemoteScriptTags / fetchLatestScriptTag / fetchAvailableScriptRefs / summarizeWorldbookReleaseCompatibility 统一过滤 -dev/-beta/+dev
  const mixedTagStream = ['v3.3.0-dev', 'v3.2.1-dev', 'v3.2.1-beta.1', 'v3.2.0+dev', 'v3.2.0', 'v3.1.0'];
  const mockMixedTagFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => mixedTagStream.map((name) => ({ name })),
  });
  const filteredRemoteTags = await fetchRemoteScriptTags(mockMixedTagFetch);
  assert.deepEqual(filteredRemoteTags, ['v3.2.0', 'v3.1.0'], '正式版本列表必须过滤预发布与 +dev 后缀');
  assert.equal(await fetchLatestScriptTag(mockMixedTagFetch), 'v3.2.0', 'fetchLatestScriptTag 不得返回预发布或 +dev Tag');
  assert.deepEqual(
    await fetchAvailableScriptRefs(mockMixedTagFetch),
    ['main', 'v3.2.0', 'v3.1.0', 'v1.4.0'],
    'fetchAvailableScriptRefs 默认只列正式版 + main + 基线',
  );
  assert.equal(
    (await fetchAvailableScriptRefs(mockMixedTagFetch, 'dev', { includePrerelease: true })).includes('v3.2.1-dev'),
    true,
    '显式开启 includePrerelease 时才包含测试 Tag',
  );
  assert.equal(resolveSwitchMinVersion({ targetRef: 'main', currentVersion: 'v3.2.0+dev' }), 'v3.2.0');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'dev', currentVersion: 'v3.2.1-dev', loadedRef: 'dev' }), 'v3.2.1-dev', '切向 dev 不得剥除 -dev 抬高门槛');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'main', currentVersion: 'v3.3.0-dev', loadedRef: 'dev' }), '', '从超前测试版切回 main 必须放行');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'dev', currentVersion: 'v3.2.0', loadedRef: 'main' }), '', '从正式版切入 dev 不应以正式版卡死预发布');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'v1.4.0', currentVersion: 'v3.2.0' }), '');
  const compatNoPre = summarizeWorldbookReleaseCompatibility(
    mixedTagStream,
    { supported: true, found: true, enabled: true, version: 'v3.2.0' },
    { loadedRef: 'v3.2.0', scriptVersion: 'v3.2.0' },
  );
  assert.equal(compatNoPre.latestScriptVersion, 'v3.2.0');
  assert.equal(compatNoPre.hasCompatibleScriptUpdate, false, '同线存在 v3.2.1-dev 时不得向正式版用户亮补丁红点');

  // 2.6) 三级兜底：GitHub 限流且 data.jsdelivr.com 遭遇 TLS 重置时，走静态 CDN 多节点读 CHANGELOG.md / src/data.js 并跳过 gcore
  const tier3Urls = [];
  const tier3FromChangelog = await fetchRemoteScriptTags(async (url) => {
    tier3Urls.push(url);
    if (url.includes('api.github.com')) return { ok: false, status: 403 };
    if (url.includes('data.jsdelivr.com')) throw new Error('ECONNRESET');
    if (url.includes('fastly.jsdelivr.net') && url.includes('CHANGELOG.md')) {
      return { ok: false, status: 404 };
    }
    if (url.includes('cdn.jsdelivr.net') && url.includes('CHANGELOG.md')) {
      throw new Error('timeout');
    }
    if (url.includes('testingcf.jsdelivr.net') && url.includes('CHANGELOG.md')) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          '## 2026-12-04\n### `v3.2.0`（发版）\n### `v3.1.0`（发版）\n## 版本说明\n3.9.9 起支持\n正文不误提 v9.9.9\n',
      };
    }
    return { ok: false, status: 404 };
  });
  assert.deepEqual(tier3FromChangelog, ['v3.2.0', 'v3.1.0'], '三级 CDN CHANGELOG 兜底应支持跨节点失败回退至 testingcf，并忽略跨行或正文假版本号');
  assert.equal(tier3Urls.some((u) => u.includes('gcore.jsdelivr.net')), false, '可变分支 @main 静态元数据兜底必须跳过 gcore');

  const dataJsUrls = [];
  const tier3FromDataJs = await fetchLatestScriptTag(async (url) => {
    dataJsUrls.push(url);
    if (url.includes('api.github.com') || url.includes('data.jsdelivr.com')) return { ok: false, status: 503 };
    if (url.includes('raw.githubusercontent.com') && url.includes('/main/src/data.js')) {
      return {
        ok: true,
        status: 200,
        text: async () => "// export const SCRIPT_VERSION = 'v0.0.1';\nexport const SCRIPT_VERSION = 'v3.2.0';\n",
      };
    }
    return { ok: false, status: 404 };
  });
  assert.equal(tier3FromDataJs, 'v3.2.0', 'jsDelivr 节点不可用时应最终降级到 raw.githubusercontent.com 读取 @main/src/data.js');
  assert.equal(dataJsUrls.some((u) => u.includes('raw.githubusercontent.com/yue-234/quest-assistant/main/src/data.js')), true);
  assert.equal(dataJsUrls.some((u) => u.includes('gcore.jsdelivr.net')), false, '三级 data.js 兜底必须跳过 gcore 脏缓存节点');

  // 2.6b) Tier-2 data.jsdelivr.com 返回缺省前导 v 的版本（包括 includePrerelease 下的预发布版本）必须补齐前导 v
  const jsdNoVRefs = await fetchAvailableScriptRefs(
    async (url) => {
      if (url.includes('api.github.com')) return { ok: false, status: 403 };
      if (url.includes('data.jsdelivr.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ versions: [{ version: '3.2.0' }, { version: '3.2.1-dev' }] }),
        };
      }
      return { ok: false, status: 404 };
    },
    'dev',
    { includePrerelease: true },
  );
  assert.deepEqual(jsdNoVRefs, ['dev', 'v3.2.1-dev', 'v3.2.0', 'main', 'v1.4.0'], 'Tier-2 返回无 v 前缀版本应自动补齐 v 以防直拼 @ref 404');

  // 2.7) GitHub 次级限流（429 + retry-after 且无 x-ratelimit-remaining:0）应触发冷却并在后续查询中直接跳过
  let gh429Hits = 0;
  const rateLimitFetch = async (url) => {
    if (url.includes('api.github.com')) {
      gh429Hits += 1;
      return {
        ok: false,
        status: 429,
        headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '120' : null) },
      };
    }
    if (url.includes('data.jsdelivr.com')) {
      return { ok: true, status: 200, json: async () => ({ versions: [{ version: '3.2.0' }] }) };
    }
    return { ok: false, status: 404 };
  };
  assert.equal(await fetchLatestScriptTag(rateLimitFetch), 'v3.2.0');
  assert.equal(await fetchLatestScriptTag(rateLimitFetch), 'v3.2.0');
  assert.equal(gh429Hits, 1, 'GitHub 429 + retry-after 触发冷却后，短时间内不得重复冲击 GitHub API');

  // 3) 分级红点决策：仅世界书异常或同线安全补丁亮设置红点，跨小版本需换世界书、dev 通道与离线版绝不亮红点
  assert.equal(
    evaluateSettingsUpdateNotice({
      wbCheck: { mismatch: false },
      releaseSummary: { hasCompatibleScriptUpdate: true, compatibleScriptVersion: 'v3.2.1' },
      meta: { offlineBundle: false, loadedRef: 'v3.2.0', scriptVersion: 'v3.2.0' },
    }).showSettingsDot,
    true,
  );
  assert.equal(
    evaluateSettingsUpdateNotice({
      wbCheck: { mismatch: false },
      releaseSummary: { hasCompatibleScriptUpdate: true, compatibleScriptVersion: 'v3.2.1' },
      meta: { offlineBundle: false, loadedRef: 'dev', defaultRef: 'dev', scriptVersion: 'v3.2.0-dev' },
    }).showSettingsDot,
    false,
    'dev 测试通道不得由正式线兼容补丁触发红点',
  );
  const crossMinor = evaluateSettingsUpdateNotice({
    wbCheck: { mismatch: false },
    releaseSummary: { hasCompatibleScriptUpdate: false, hasWorldbookUpdate: true, latestWorldbookVersion: 'v3.3.0' },
    meta: { offlineBundle: false, loadedRef: 'v3.2.0', scriptVersion: 'v3.2.0' },
  });
  assert.equal(crossMinor.showSettingsDot, false);
  assert.equal(crossMinor.kind, 'worldbook_update');
  assert.equal(
    evaluateSettingsUpdateNotice({
      wbCheck: { mismatch: false },
      releaseSummary: { hasCompatibleScriptUpdate: true, compatibleScriptVersion: 'v3.2.1', hasAnyScriptUpdate: true, latestScriptVersion: 'v3.2.1' },
      meta: { offlineBundle: true, scriptVersion: 'v3.2.0' },
    }).showSettingsDot,
    false,
  );

  // 4) 酒馆脚本库两阶段扫描与固定写库：跨抛错 scope 精准定位、保留 folder 结构、拒绝改写 @main 与完整离线包、超时/无变更/同名隔离
  assert.equal(parseScriptIdFromIframeName('TH-script--命定任务助手--abc-123'), 'abc-123');
  assert.equal(buildImportSnippet('v3.2.1'), "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.2.1/dist/quest-assistant.js'");
  assert.equal(rewriteImportScriptContent("import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@main/dist/quest-assistant.js'", 'v3.2.1').changed, false);
  assert.equal(
    rewriteImportScriptContent(
      "/* __QuestHelperOfflineBundle = true */\nimport 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.1.0/dist/quest-assistant.js'",
      'v3.2.1',
    ).changed,
    false,
    '含完整仓库 URL 但带离线隔离标记的正文绝不可被改写',
  );

  let storedTrees = [
    {
      type: 'folder',
      id: 'f1',
      name: '常用工具',
      enabled: true,
      icon: 'folder',
      color: '#fff',
      scripts: [
        {
          type: 'script',
          id: 'target-id',
          name: '任务助手直链',
          enabled: true,
          content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.1.0/dist/quest-assistant.js';\n// 备注",
        },
      ],
    },
  ];
  let otherScopeTrees = [
    {
      type: 'script',
      id: 'other-copy',
      name: '任务助手备份',
      enabled: true,
      content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.0.0/dist/quest-assistant.js';",
    },
  ];
  const scanRes = scanHostScriptEntry({
    getIframeNameFn: () => 'TH-script--任务助手直链--target-id',
    getScriptTreesFn: ({ type }) => {
      if (type === 'global') return otherScopeTrees;
      if (type === 'character') throw new Error('未打开角色卡');
      if (type === 'preset') return storedTrees;
      return [];
    },
  });
  assert.equal(scanRes.found, true);
  assert.equal(scanRes.scope, 'preset');
  assert.equal(scanRes.canPersist, true);
  assert.equal(scanRes.currentRef, 'v3.1.0');

  let writeCalls = 0;
  const persistRes = await persistHostScriptRef('v3.2.0', {
    getIframeNameFn: () => 'TH-script--任务助手直链--target-id',
    getScriptTreesFn: ({ type }) => {
      if (type === 'global') return otherScopeTrees;
      if (type === 'character') throw new Error('未打开角色卡');
      return type === 'preset' ? storedTrees : [];
    },
    updateScriptTreesWithFn: async (updater, { type }) => {
      writeCalls += 1;
      assert.equal(type, 'preset', '只允许改写 scriptId 精确命中的作用域，不得改动 global 中的他处副本');
      storedTrees = updater(storedTrees);
      return storedTrees;
    },
  });
  assert.equal(persistRes.ok, true);
  assert.equal(persistRes.changed, true);
  assert.equal(writeCalls, 1);
  assert.equal(storedTrees[0].type, 'folder', '回写必须完整保留 folder 节点不得拍平');
  assert.equal(
    storedTrees[0].scripts[0].content,
    "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.2.0/dist/quest-assistant.js';\n// 备注",
  );
  assert.match(otherScopeTrees[0].content, /@v3\.0\.0/, 'global 中未匹配 ID 的同名副本不得被改动');

  // 重复固定相同版本时，preCheck.changed === false，应免写库
  const noopRes = await persistHostScriptRef('v3.2.0', {
    getScriptIdFn: () => 'target-id',
    getScriptTreesFn: ({ type }) => (type === 'preset' ? storedTrees : []),
    updateScriptTreesWithFn: async () => {
      throw new Error('无变更时不应触发 updateScriptTreesWith');
    },
  });
  assert.equal(noopRes.ok, true);
  assert.equal(noopRes.changed, false);

  // 写库超时保护验证
  const timeoutRes = await persistHostScriptRef('v3.2.1', {
    getScriptIdFn: () => 'target-id',
    getScriptTreesFn: ({ type }) => (type === 'preset' ? storedTrees : []),
    updateScriptTreesWithFn: () => new Promise(() => {}),
    timeoutMs: 25,
  });
  assert.equal(timeoutRes.ok, false);
  assert.equal(timeoutRes.reason, 'write_error');
  assert.match(timeoutRes.message, /超时/);

  // 5) buildRemoteLoaderCode：+dev 归一化放行、并发互斥锁、拉取 main 拒绝低版本脏缓存
  const loaderSrc = buildRemoteLoaderCode('main');
  const loaderStorage = new Map();
  let holdSwitchResolve = null;
  let fastlyServeStaleOnMain = false;
  const loaderCtx = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => loaderStorage.get(k) ?? null,
        setItem: (k, v) => loaderStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      if (fastlyServeStaleOnMain && url.includes('@main/') && url.startsWith('https://fastly.jsdelivr.net')) {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.1.0\nwindow.QuestHelperApp = { version: "v3.1.0", stop() {} };',
        };
      }
      if (url.includes('@v3.2.0+dev/')) {
        await new Promise((r) => {
          holdSwitchResolve = r;
        });
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.0+dev\nwindow.QuestHelperApp = { version: "v3.2.0+dev", stop() {} };',
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () => '// @version v3.2.0\nwindow.QuestHelperApp = { version: "v3.2.0", stop() {} };',
      };
    },
  };
  loaderCtx.globalThis = loaderCtx;
  loaderCtx.window.parent = loaderCtx.window;
  vm.runInNewContext(loaderSrc, loaderCtx);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(loaderCtx.window.QuestHelperApp.version, 'v3.2.0');

  // 触发 +dev 切换：挂起期间并发二次切换必须被互斥拒绝，最终 loadedRef 为 v3.2.0+dev（不得回落 main）
  const firstSwitchP = loaderCtx.window.__QuestHelperRemoteLoader.switchRef('v3.2.0+dev');
  await new Promise((r) => setTimeout(r, 15));
  await assert.rejects(
    () => loaderCtx.window.__QuestHelperRemoteLoader.switchRef('v3.2.0'),
    /正在切换脚本版本/,
  );
  holdSwitchResolve();
  const plusDevDone = await firstSwitchP;
  assert.equal(plusDevDone.ref, 'v3.2.0+dev');
  assert.equal(loaderCtx.window.__QuestHelperRemoteLoader.loadedRef, 'v3.2.0+dev');

  // 当前运行 v3.2.0+dev，切回 main 时若 fastly 返回老版脏缓存 v3.1.0 必须拒绝并命中下一节点的 v3.2.0
  fastlyServeStaleOnMain = true;
  const backToMainRes = await loaderCtx.window.__QuestHelperRemoteLoader.switchRef('main');
  assert.equal(backToMainRes.ref, 'main');
  assert.equal(backToMainRes.origin, 'https://cdn.jsdelivr.net', 'fastly 返回旧版 v3.1.0 脏缓存应被拒收并命中 cdn');

  // 5b) dev 远程加载器：-dev 切 dev 不误抬高门槛，且从超前测试版 v3.3.0-dev 可顺利跨分支切回 main (v3.2.0)
  const devSwitchSrc = buildRemoteLoaderCode('dev');
  const devSwitchStorage = new Map();
  let devChannelVer = 'v3.2.1-dev';
  const devSwitchCtx = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => devSwitchStorage.get(k) ?? null,
        setItem: (k, v) => devSwitchStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      if (url.includes('@main/')) {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.0\nwindow.QuestHelperApp = { version: "v3.2.0", stop() {} };',
        };
      }
      if (url.includes('@dev/') && url.startsWith('https://fastly.jsdelivr.net') && devChannelVer === 'v3.2.1-dev') {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.1-dev\nwindow.QuestHelperApp = { version: "v3.2.1-dev", stop() {} };',
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () => `// @version ${devChannelVer}\nwindow.QuestHelperApp = { version: ${JSON.stringify(devChannelVer)}, stop() {} };`,
      };
    },
  };
  devSwitchCtx.globalThis = devSwitchCtx;
  devSwitchCtx.window.parent = devSwitchCtx.window;
  vm.runInNewContext(devSwitchSrc, devSwitchCtx);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.2.1-dev');
  // 同一 dev 线再次切换 dev：返回 v3.2.1-dev 不应因剥去 -dev 被抬高到 v3.2.1 而拒收
  const devSelfRes = await devSwitchCtx.window.__QuestHelperRemoteLoader.switchRef('dev');
  assert.equal(devSelfRes.ref, 'dev');
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.2.1-dev');
  // 模拟跑在超前 v3.3.0-dev 时切回 main (v3.2.0) 必须放行
  devChannelVer = 'v3.3.0-dev';
  await devSwitchCtx.window.__QuestHelperRemoteLoader.switchRef('v3.3.0-dev');
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.3.0-dev');
  const devToMain = await devSwitchCtx.window.__QuestHelperRemoteLoader.switchRef('main');
  assert.equal(devToMain.ref, 'main');
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.2.0');

  // 5c) buildRemoteLoaderCode 预发布数值分段比较：跑在 v3.2.0-beta.10 时，fastly 返回旧版 v3.2.0-beta.2 必须拒收
  const betaSwitchSrc = buildRemoteLoaderCode('dev');
  const betaStorage = new Map();
  let betaSeq = 0;
  const betaCtx = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => betaStorage.get(k) ?? null,
        setItem: (k, v) => betaStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      if (url.includes('@dev/') && url.startsWith('https://fastly.jsdelivr.net')) {
        const ver = betaSeq === 0 ? 'v3.2.0-beta.10' : 'v3.2.0-beta.2';
        return {
          ok: true,
          status: 200,
          text: async () => `// @version ${ver}\nwindow.QuestHelperApp = { version: "${ver}", stop() {} };`,
        };
      }
      if (url.includes('@dev/') && url.startsWith('https://cdn.jsdelivr.net')) {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.0-beta.10\nwindow.QuestHelperApp = { version: "v3.2.0-beta.10", stop() {} };',
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  };
  betaCtx.globalThis = betaCtx;
  betaCtx.window.parent = betaCtx.window;
  vm.runInNewContext(betaSwitchSrc, betaCtx);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(betaCtx.window.QuestHelperApp.version, 'v3.2.0-beta.10');
  betaSeq = 1;
  const betaRes = await betaCtx.window.__QuestHelperRemoteLoader.switchRef('dev');
  assert.equal(betaRes.origin, 'https://cdn.jsdelivr.net', 'fastly 返回 -beta.2 脏缓存相对于 -beta.10 应被数值比较拒收');

  // 6) 运行时真实集成回归：祖先链 frameElement 清理真面板、混合 404 保留锁版、全 404 清除、handoff 归属与真实 panel.js 设置页防崩溃
  const builtDistCode = fs.readFileSync(builtDistScriptPath, 'utf8');

  const createIframePanelDom = () => {
    const matchSel = (node, sel) => {
      if (!node || typeof node !== 'object' || node.nodeType === 3 || !node._classes) return false;
      const s = sel.trim();
      if (s.startsWith('#')) return node.id === s.slice(1);
      const attrMatch = s.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
      if (attrMatch) return node._attrs.get(attrMatch[1]) === attrMatch[2];
      const dotAttrMatch = s.match(/^\.([a-zA-Z0-9_-]+)\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
      if (dotAttrMatch) {
        return node._classes.has(dotAttrMatch[1]) && node._attrs.get(dotAttrMatch[2]) === dotAttrMatch[3];
      }
      if (s.startsWith('.')) return node._classes.has(s.slice(1));
      return node.tagName === s.toUpperCase();
    };
    const collectAll = (rootNode, sel, out = []) => {
      for (const c of rootNode.children || []) {
        if (matchSel(c, sel)) out.push(c);
        collectAll(c, sel, out);
      }
      return out;
    };
    const mk = (tag) => {
      const node = {
        tagName: String(tag).toUpperCase(),
        _id: '',
        _classes: new Set(),
        _attrs: new Map(),
        _listeners: new Map(),
        children: [],
        parentElement: null,
        ownerDocument: null,
        hidden: false,
        disabled: false,
        value: '',
        textContent: '',
        dataset: {},
        style: {},
        scrollTop: 0,
        offsetWidth: 100,
        get id() { return this._id; },
        set id(v) { this._id = String(v || ''); },
        get className() { return Array.from(this._classes).join(' '); },
        set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); },
        get isConnected() {
          let cur = this;
          while (cur) {
            if (cur === doc.documentElement) return true;
            cur = cur.parentElement;
          }
          return false;
        },
        set innerHTML(v) {
          if (!v) this.children = [];
          this._rawHtml = String(v || '');
        },
        get innerHTML() { return this._rawHtml || ''; },
        classList: null,
        focus() { doc.activeElement = this; },
        dispatchEvent(ev) {
          const event = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
          if (!event.target) event.target = this;
          event.currentTarget = this;
          if (typeof event.preventDefault !== 'function') event.preventDefault = () => {};
          if (typeof event.stopPropagation !== 'function') event.stopPropagation = () => {};
          for (const fn of this._listeners.get(event.type) || []) fn(event);
          return !event.defaultPrevented;
        },
        closest(sel) {
          let cur = this;
          while (cur) {
            if (matchSel(cur, sel)) return cur;
            cur = cur.parentElement;
          }
          return null;
        },
        setAttribute(k, v) {
          const val = String(v);
          if (k === 'id') this.id = val;
          else {
            this._attrs.set(k, val);
            if (k === 'hidden') this.hidden = true;
            if (k.startsWith('data-')) {
              const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
              this.dataset[camel] = val;
            }
          }
        },
        getAttribute(k) { return this._attrs.get(k) ?? null; },
        removeAttribute(k) {
          this._attrs.delete(k);
          if (k === 'hidden') this.hidden = false;
        },
        addEventListener(type, fn) {
          if (!this._listeners.has(type)) this._listeners.set(type, []);
          this._listeners.get(type).push(fn);
        },
        click() {
          if (this.disabled) return;
          let stopped = false;
          const ev = {
            currentTarget: this,
            target: this,
            defaultPrevented: false,
            preventDefault() { this.defaultPrevented = true; },
            stopPropagation() { stopped = true; },
          };
          let cur = this;
          while (cur && !stopped) {
            ev.currentTarget = cur;
            for (const fn of cur._listeners?.get('click') || []) {
              fn(ev);
            }
            cur = cur.parentElement;
          }
        },
        removeEventListener() {},
        append(...items) {
          for (const it of items) {
            if (!it || typeof it === 'string') continue;
            it.parentElement = this;
            this.children.push(it);
          }
        },
        appendChild(it) { this.append(it); return it; },
        remove() {
          if (this.parentElement) {
            this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
            this.parentElement = null;
          }
        },
        querySelector(sel) { return collectAll(this, sel)[0] || null; },
        querySelectorAll(sel) { return collectAll(this, sel); },
      };
      node.classList = {
        contains: (c) => node._classes.has(c),
        add: (...cs) => cs.forEach((c) => node._classes.add(c)),
        remove: (...cs) => cs.forEach((c) => node._classes.delete(c)),
        toggle: (c, force) => {
          const next = force === undefined ? !node._classes.has(c) : !!force;
          if (next) node._classes.add(c);
          else node._classes.delete(c);
          return next;
        },
      };
      return node;
    };
    const doc = {
      readyState: 'complete',
      activeElement: null,
      documentElement: null,
      head: null,
      body: null,
      createElement: (t) => {
        const n = mk(t);
        n.ownerDocument = doc;
        return n;
      },
      createElementNS: (_, t) => {
        const n = mk(t);
        n.ownerDocument = doc;
        return n;
      },
      createTextNode: (t) => ({ nodeType: 3, textContent: String(t ?? ''), remove() {} }),
      _listeners: new Map(),
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, []);
        this._listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const list = this._listeners.get(type);
        if (list) this._listeners.set(type, list.filter((x) => x !== fn));
      },
      dispatchEvent(ev) {
        const event = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
        if (!event.target) event.target = this.body;
        event.currentTarget = this;
        if (typeof event.preventDefault !== 'function') event.preventDefault = () => {};
        if (typeof event.stopPropagation !== 'function') event.stopPropagation = () => {};
        for (const fn of this._listeners.get(event.type) || []) fn(event);
        return !event.defaultPrevented;
      },
      querySelector(sel) { return this.body.querySelector(sel); },
      querySelectorAll(sel) { return this.body.querySelectorAll(sel); },
    };
    doc.documentElement = doc.createElement('html');
    doc.head = doc.createElement('head');
    doc.body = doc.createElement('body');
    doc.documentElement.append(doc.head, doc.body);
    return doc;
  };

  const makeRuntimeEnv = ({
    storageInit = [],
    frameConnected = true,
    fetchHandler,
    realPanel = false,
    worldbooks = null,
    remoteTagsResp = null,
    scriptId = '',
    getScriptTreesFn = null,
    updateScriptTreesWithFn = null,
    remoteLoaderMock = null,
  } = {}) => {
    const lsMap = new Map(storageInit);
    const createdNodes = new Map();
    const obsRecords = [];
    const toasts = [];
    class RuntimeMockObserver {
      constructor(cb) {
        this.cb = cb;
        this.targets = [];
        this.disconnected = false;
        obsRecords.push(this);
      }
      observe(target, opts) {
        this.targets.push({ target, opts });
      }
      disconnect() {
        this.disconnected = true;
      }
      trigger() {
        if (!this.disconnected) this.cb([]);
      }
    }
    const makeDomNode = (tag, id = '') => {
      const listeners = new Map();
      const node = {
        tagName: tag.toUpperCase(),
        id,
        style: {
          setProperty(k, v) { this[k] = v; },
          removeProperty(k) { delete this[k]; },
          display: 'none',
        },
        classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
        children: [],
        parentElement: null,
        parentNode: null,
        isConnected: true,
        contentWindow: null,
        _srcdoc: '',
        setAttribute(k, v) {
          if (k === 'id') this.id = String(v || '');
        },
        getAttribute() { return ''; },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        removeEventListener() {},
        dispatch(type) {
          for (const fn of listeners.get(type) || []) fn({});
        },
        append(...items) {
          for (const it of items) {
            if (it && typeof it === 'object') {
              it.parentElement = this;
              it.parentNode = this;
              it.isConnected = true;
              if (it.id) createdNodes.set(it.id, it);
              this.children.push(it);
            }
          }
        },
        remove() {
          if (this.id) createdNodes.delete(this.id);
          this.isConnected = false;
        },
        querySelectorAll: () => [],
      };
      if (tag.toLowerCase() === 'iframe') {
        Object.defineProperty(node, 'srcdoc', {
          get() { return node._srcdoc; },
          set(html) {
            node._srcdoc = String(html || '');
            if (realPanel) {
              const m = node._srcdoc.match(/<script>([\s\S]*?)<\/script>/);
              const iDoc = createIframePanelDom();
              const iWin = {
                document: iDoc,
                parent: hostWin,
                frameElement: node,
                localStorage: hostWin.localStorage,
                matchMedia: hostWin.matchMedia,
                addEventListener() {},
                removeEventListener() {},
                setTimeout,
                clearTimeout,
                fetch: async (url) => {
                  if (remoteTagsResp && url.includes('api.github.com/repos/')) {
                    return { ok: true, status: 200, json: async () => remoteTagsResp };
                  }
                  if (typeof fetchHandler === 'function') return fetchHandler(url);
                  return { ok: false, status: 404, text: async () => '', json: async () => [] };
                },
                console: { log() {}, warn() {}, error: (...args) => { throw args[0] instanceof Error ? args[0] : new Error(String(args[0])); } },
              };
              iWin.defaultView = iWin;
              iDoc.defaultView = iWin;
              const iCtx = { ...iWin, window: iWin, AbortController, URL };
              iCtx.globalThis = iCtx;
              node.contentWindow = iWin;
              if (m) vm.runInNewContext(m[1], iCtx);
            } else {
              node.contentWindow = {
                questHelperPanel: {
                  open() {},
                  hide() {},
                  syncTheme() {},
                  resetForChatChange() {},
                },
                focus() {},
              };
            }
            queueMicrotask(() => node.dispatch('load'));
          },
        });
      }
      if (id) createdNodes.set(id, node);
      return node;
    };
    const hostDoc = {
      readyState: 'complete',
      documentElement: makeDomNode('html'),
      head: makeDomNode('head'),
      body: makeDomNode('body'),
      createElement: (tag) => makeDomNode(tag),
      getElementById: (id) => createdNodes.get(id) || null,
      addEventListener() {},
      removeEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    hostDoc.documentElement.append(hostDoc.head, hostDoc.body);

    const selfFrame = {
      isConnected: frameConnected,
      parentNode: hostDoc.body,
      parentElement: hostDoc.body,
    };
    const hostWin = {
      document: hostDoc,
      localStorage: {
        getItem: (k) => lsMap.get(k) ?? null,
        setItem: (k, v) => lsMap.set(k, String(v)),
      },
      toastr: {
        error: (m) => toasts.push({ kind: 'error', m }),
        info: (m) => toasts.push({ kind: 'info', m }),
        success: (m) => toasts.push({ kind: 'success', m }),
      },
      TavernHelper: (worldbooks || getScriptTreesFn || updateScriptTreesWithFn)
        ? {
            ...(worldbooks
              ? {
                  getCharWorldbookNames: () => ({ primary: '测试世界书', additional: [] }),
                  getWorldbook: async () => worldbooks,
                }
              : {}),
            ...(getScriptTreesFn ? { getScriptTrees: getScriptTreesFn } : {}),
            ...(updateScriptTreesWithFn ? { updateScriptTreesWith: updateScriptTreesWithFn } : {}),
          }
        : undefined,
      __QuestHelperRemoteLoader: remoteLoaderMock || undefined,
      MutationObserver: RuntimeMockObserver,
      addEventListener() {},
      removeEventListener() {},
      innerWidth: 1280,
      innerHeight: 800,
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      fetch: fetchHandler,
    };
    hostWin.parent = hostWin;
    hostWin.defaultView = hostWin;
    hostDoc.defaultView = hostWin;

    const childWin = {
      ...hostWin,
      parent: hostWin,
      frameElement: selfFrame,
    };
    const ctx = {
      window: childWin,
      document: hostDoc,
      localStorage: hostWin.localStorage,
      MutationObserver: RuntimeMockObserver,
      AbortController,
      setTimeout,
      clearTimeout,
      console: { log() {}, warn() {}, error() {} },
      fetch: fetchHandler,
      ...(scriptId ? { getScriptId: () => scriptId } : {}),
    };
    ctx.globalThis = ctx;
    return { ctx, hostWin, hostDoc, selfFrame, lsMap, createdNodes, obsRecords, toasts };
  };

  // 6a) 宿主拔除 script iframe（未发 pagehide）时：真正通过 QuestHelperApp.open() 创建 #quest-helper-studio，再验证 stop() 全部移除且祖先监听无 subtree
  const envFrame = makeRuntimeEnv({ fetchHandler: async () => ({ ok: false, status: 500, text: async () => '' }) });
  vm.runInNewContext(builtDistCode, envFrame.ctx);
  assert.ok(envFrame.hostWin.QuestHelperApp, 'runtime 应挂载 QuestHelperApp');
  assert.ok(envFrame.createdNodes.get('quest-helper-fab'), '应已挂载外部悬浮球');
  const frameGuardObs = envFrame.obsRecords.find((o) => !o.disconnected);
  assert.ok(frameGuardObs, '应注册祖先链 frameElement 卸载监听');
  assert.ok(frameGuardObs.targets.length >= 2, '应沿 selfFrame 祖先链逐级观测');
  assert.equal(
    frameGuardObs.targets.every((t) => t.opts?.childList === true && !t.opts?.subtree),
    true,
    '祖先链监听严禁开启 subtree: true',
  );
  await envFrame.hostWin.QuestHelperApp.open();
  assert.ok(envFrame.createdNodes.get('quest-helper-studio'), 'open() 应实际创建 #quest-helper-studio 全屏面板');
  envFrame.selfFrame.isConnected = false;
  frameGuardObs.trigger();
  assert.equal(envFrame.hostWin.QuestHelperApp, undefined, 'selfFrame 断开后必须触发 stop() 删除 QuestHelperApp');
  assert.equal(envFrame.createdNodes.get('quest-helper-studio'), undefined, 'stop() 后必须真实移除 #quest-helper-studio 防死遮罩');
  assert.equal(envFrame.createdNodes.get('quest-helper-fab'), undefined, 'stop() 后必须同步移除悬浮球');
  assert.equal(frameGuardObs.disconnected, true, 'stop() 后必须断开祖先链监听防止泄漏');

  // 6b) 单行 import 后台自举：混合失败保留锁版键 + 全 404 对照分支清空锁版键
  const mixedFetchCalls = [];
  const envMixed = makeRuntimeEnv({
    storageInit: [[SCRIPT_REF_KEY, 'v3.2.1']],
    fetchHandler: async (url) => {
      mixedFetchCalls.push(url);
      if (url.startsWith('https://fastly.jsdelivr.net')) {
        return { ok: false, status: 404, text: async () => '' };
      }
      throw new Error('network timeout');
    },
  });
  vm.runInNewContext(builtDistCode, envMixed.ctx);
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(mixedFetchCalls.some((u) => u.includes('raw.githubusercontent.com')), '混合失败应尝试完 jsDelivr 与 raw 兜底');
  assert.equal(envMixed.toasts.some((t) => /暂用当前版本/.test(t.m)), true, '混合失败应提示保留设置暂用当前版');
  assert.equal(envMixed.lsMap.get(SCRIPT_REF_KEY), 'v3.2.1', '混合失败绝不可清空用户锁版键');

  const all404Calls = [];
  const envAll404 = makeRuntimeEnv({
    storageInit: [[SCRIPT_REF_KEY, 'bad-missing-tag']],
    fetchHandler: async (url) => {
      all404Calls.push(url);
      return { ok: false, status: 404, text: async () => '' };
    },
  });
  vm.runInNewContext(builtDistCode, envAll404.ctx);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(all404Calls.length, 4, '可变 ref 全 404 应跳过 gcore，核实 3 个 jsDelivr 节点与 1 次 raw');
  assert.equal(all404Calls.some((u) => u.includes('gcore.jsdelivr.net')), false);
  assert.equal(all404Calls.some((u) => u.includes('raw.githubusercontent.com')), true);
  assert.equal(envAll404.lsMap.get(SCRIPT_REF_KEY), '', '全部源均 404 时才允许清除无效锁版键');

  // 6c) switchSelfRef 中途被 stop() 取消时，仅清理自身 token 的 handoff，绝不误删新实例写下的 handoff
  let releaseSlowSwitch = null;
  const envHandoff = makeRuntimeEnv({
    fetchHandler: async () => {
      await new Promise((r) => {
        releaseSlowSwitch = r;
      });
      return { ok: true, status: 200, text: async () => '// @version v3.2.0\nwindow.QuestHelperApp={};' };
    },
  });
  vm.runInNewContext(builtDistCode, envHandoff.ctx);
  await envHandoff.hostWin.QuestHelperApp.open();
  const studioEl = envHandoff.createdNodes.get('quest-helper-studio');
  const slowSwitchP = studioEl.contentWindow.questHelperPanel.onScriptRefChange('v3.2.0');
  await new Promise((r) => setTimeout(r, 15));
  // 模拟旧实例被 stop() 停掉且新实例写入了自己的 handoff
  envHandoff.hostWin.QuestHelperApp.stop();
  envHandoff.hostWin.__QuestHelperUiHandoff = { tab: 'settings', token: 'new_instance_token', at: Date.now() };
  releaseSlowSwitch();
  await assert.rejects(() => slowSwitchP, /已取消/);
  assert.equal(
    envHandoff.hostWin.__QuestHelperUiHandoff?.token,
    'new_instance_token',
    '旧实例取消切版不得误删新实例已写入的 __QuestHelperUiHandoff',
  );

  // 6d) 真实 panel.js 设置页渲染与 syncVersionControls：双条目冲突与世界书过旧时绝不抛 ReferenceError 且按钮文案正确
  const envPanelConflict = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: 'v3.2.0' }, { name: 'v3.1.0' }, { name: 'v3.0.0' }],
    worldbooks: [
      { name: '[mvu_plot]任务助手-剧情引导v3.2.0', enabled: true, content: '// @version v3.2.0\n// @role plot\n/事件/任务情报板' },
      { name: '[mvu_plot]任务助手-变量更新v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role update\n<任务情报板变量更新协议>' },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelConflict.ctx);
  await envPanelConflict.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const conflictDoc = envPanelConflict.createdNodes.get('quest-helper-studio').contentWindow.document;
  const conflictCompatEl = conflictDoc.querySelector('.qh-setting-wb-compat');
  const conflictCompatBtn = conflictDoc.querySelector('.qh-setting-wb-compat-btn');
  assert.ok(conflictCompatEl, '真实设置页应完成渲染（不得因 wbInfo 未定义抛出 ReferenceError）');
  assert.match(conflictCompatEl.textContent, /多版本条目冲突/, '双条目冲突时应展示冲突警告');
  assert.equal(conflictCompatBtn.hidden, true, '双条目版本冲突时不得误提供切向低版的按钮');

  // 6d-2) 真实 panel.js 设置页 DOM 验证：重复存活旧脚本接管 + 加载器版本冲突时，展示「脚本冲突 · 请去重」徽章、真实版本、亮红点且隐藏切版按钮
  const envPanelDupScript = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: SCRIPT_VERSION }, { name: 'v3.2.0' }],
    remoteLoaderMock: {
      defaultRef: 'main',
      loadedRef: 'v3.6.0',
      loadedOrigin: 'https://cdn.jsdelivr.net',
      switchRef: async () => ({}),
    },
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  let dupOldStopped = false;
  envPanelDupScript.hostWin.QuestHelperApp = {
    version: 'v3.2.0',
    stop() {
      dupOldStopped = true;
      delete envPanelDupScript.hostWin.QuestHelperApp;
    },
  };
  vm.runInNewContext(builtDistCode, envPanelDupScript.ctx);
  await envPanelDupScript.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const dupPanelDoc = envPanelDupScript.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(dupOldStopped, true, '重复脚本接管时须先停用旧存活实例');
  assert.equal(dupPanelDoc.querySelector('.qh-setting-wb-badge').textContent, '脚本冲突 · 请去重');
  assert.equal(dupPanelDoc.querySelector('.qh-setting-wb-badge').classList.contains('is-warn'), true);
  assert.match(dupPanelDoc.querySelector('.qh-setting-ver-meta').textContent, new RegExp(`实际运行：${String(SCRIPT_VERSION).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}`));
  assert.match(dupPanelDoc.querySelector('.qh-setting-wb-compat').textContent, /关闭多余重复脚本/);
  assert.equal(dupPanelDoc.querySelector('.qh-setting-wb-compat-btn').hidden, true, '重复脚本冲突时不得展示切版按钮');
  assert.equal(dupPanelDoc.querySelector('[data-tab="settings"]').classList.contains('has-update'), true, '重复脚本冲突时设置页签应亮起红点');
  assert.match(dupPanelDoc.querySelector('.qh-setting-wb-sub').textContent, /先前实例 v3\.2\.0/);
  envPanelDupScript.hostWin.QuestHelperApp?.stop();

  // 6d-3) 真实 panel.js 设置页 DOM 验证：无重复旧实例、仅加载器标注版本与真实 SCRIPT_VERSION 不符（ref_version_mismatch）时，明确提示「加载器标注」并隐藏切版按钮
  const envPanelRefMismatch = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: SCRIPT_VERSION }, { name: 'v3.2.0' }],
    remoteLoaderMock: {
      defaultRef: 'main',
      loadedRef: 'v3.2.0',
      loadedOrigin: 'https://cdn.jsdelivr.net',
      switchRef: async () => ({}),
    },
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelRefMismatch.ctx);
  await envPanelRefMismatch.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const refMisDoc = envPanelRefMismatch.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(refMisDoc.querySelector('.qh-setting-wb-badge').textContent, '脚本冲突 · 请去重');
  assert.match(refMisDoc.querySelector('.qh-setting-ver-meta').textContent, /加载器标注 v3\.2\.0/);
  assert.equal(refMisDoc.querySelector('.qh-setting-wb-compat-btn').hidden, true);
  assert.equal(refMisDoc.querySelector('[data-tab="settings"]').classList.contains('has-update'), true);
  envPanelRefMismatch.hostWin.QuestHelperApp?.stop();

  const envPanelOutdated = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: 'v3.2.0' }, { name: 'v3.1.0' }],
    worldbooks: [
      { name: '[mvu_plot]任务助手-剧情引导v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role plot\n/事件/任务情报板' },
      { name: '[mvu_plot]任务助手-变量更新v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role update\n<任务情报板变量更新协议>' },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelOutdated.ctx);
  await envPanelOutdated.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const outdatedDoc = envPanelOutdated.createdNodes.get('quest-helper-studio').contentWindow.document;
  const outdatedCompatEl = outdatedDoc.querySelector('.qh-setting-wb-compat');
  const outdatedCompatBtn = outdatedDoc.querySelector('.qh-setting-wb-compat-btn');
  assert.match(outdatedCompatEl.textContent, /当前脚本版本过高/, '世界书低于脚本时应准确提示当前脚本版本过高');
  assert.equal(outdatedCompatBtn.hidden, false);
  assert.equal(outdatedCompatBtn.textContent, '切回 v3.1.0');
  // 6e) 设置页版本卡瘦身回归：完全最新时隐藏重复 compat 行、折叠手动切版/import、检查更新走 toast 不弹绿框、同线补丁仅渲染唯一按钮
  const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const scriptVerParts = String(SCRIPT_VERSION).match(/^v?(\d+)\.(\d+)\.(\d+)/);
  const nextPatchTag = scriptVerParts ? `v${scriptVerParts[1]}.${scriptVerParts[2]}.${Number(scriptVerParts[3]) + 1}` : 'v99.0.1';
  const nextMinorTag = scriptVerParts ? `v${scriptVerParts[1]}.${Number(scriptVerParts[2]) + 1}.0` : 'v99.1.0';
  const envPanelMatched = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: SCRIPT_VERSION }, { name: 'v3.1.0' }],
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelMatched.ctx);
  await envPanelMatched.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const matchedDoc = envPanelMatched.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(matchedDoc.querySelector('.qh-setting-latest'), null, '已移除底部重复的「最新前端」整行');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-quick'), null, '已移除重复的 .qh-setting-ver-quick 快捷按钮');
  assert.equal(matchedDoc.querySelector('.qh-setting-wb-compat-row').hidden, true, '完全匹配且最新时应隐藏冗余兼容行');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-actions').hidden, true, '无待固定持久化操作时动作行应隐藏');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-feedback').hidden, true, '无警告/操作反馈时内联提示框应隐藏');
  const advToggle = matchedDoc.querySelector('.qh-setting-ver-adv-toggle');
  const advBody = matchedDoc.querySelector('.qh-setting-ver-adv-body');
  assert.ok(advToggle && advBody, '应渲染手动切换与高级工具折叠容器');
  assert.equal(advBody.hidden, true, '手动输入框与复制 import 默认应折叠收起');
  assert.equal(advToggle.getAttribute('aria-expanded'), 'false');
  advToggle.click();
  assert.equal(advBody.hidden, false, '点击折叠开关后应展开手动切换与复制 import');
  assert.equal(advToggle.getAttribute('aria-expanded'), 'true');
  matchedDoc.querySelector('.qh-setting-ver-check').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-check').disabled, false, '检查更新完成后必须解除按钮禁用态');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-feedback').hidden, true, '手动检查更新成功应走 toast 而非占行绿框');
  assert.match(matchedDoc.querySelector('.qh-toast').textContent, new RegExp(`已是最新版.*${escRe(SCRIPT_VERSION)}`));
  // 验证展开高级面板后在相同渲染生命周期内保持展开（el({ hidden: false }) 不得写入 hidden="false"）
  matchedDoc.querySelector('.qh-setting-ver-adv-toggle').click();
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-adv-body').hidden, true);
  matchedDoc.querySelector('.qh-setting-ver-adv-toggle').click();
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-adv-body').hidden, false);
  matchedDoc.querySelector('.qh-setting-choice[data-motion="off"]').click();
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-adv-body').hidden, false, '重绘后高级面板仍须保持展开且不被 hidden="false" 属性误藏');

  const envPanelPatch = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: nextPatchTag }, { name: SCRIPT_VERSION }],
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelPatch.ctx);
  await envPanelPatch.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const patchDoc = envPanelPatch.createdNodes.get('quest-helper-studio').contentWindow.document;
  const patchCompatBtn = patchDoc.querySelector('.qh-setting-wb-compat-btn');
  const patchSettingsTab = patchDoc.querySelector('[data-tab="settings"]');
  assert.equal(patchCompatBtn.hidden, false, '存在同线补丁时应展示唯一一键升级按钮');
  assert.equal(patchCompatBtn.textContent, `一键更新至 ${nextPatchTag}`);
  assert.equal(patchSettingsTab.classList.contains('has-update'), true, '存在同线补丁时设置页签应亮起红点');

  // 即使所有远端标签接口完全不可达，只要世界书版本高于当前脚本（script_outdated），仍应给出本地可点击的目标切版按钮
  const envPanelOfflineOutdated = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${nextMinorTag}`, enabled: true, content: `// @version ${nextMinorTag}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${nextMinorTag}`, enabled: true, content: `// @version ${nextMinorTag}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelOfflineOutdated.ctx);
  await envPanelOfflineOutdated.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const offOutDoc = envPanelOfflineOutdated.createdNodes.get('quest-helper-studio').contentWindow.document;
  const offCompatBtn = offOutDoc.querySelector('.qh-setting-wb-compat-btn');
  assert.match(offOutDoc.querySelector('.qh-setting-wb-compat').textContent, new RegExp(`需要 ${escRe(nextMinorTag)} 配套脚本`));
  assert.equal(offCompatBtn.hidden, false, '离线或远端标签全挂时，script_outdated 仍应基于世界书版本提供切换按钮');
  assert.equal(offCompatBtn.textContent, `切至 ${nextMinorTag}`);

  // 断网检查失败弹出 transientCheck 红框后，网络恢复再次检查成功应清除残留红框并走 toast
  let recoverOnline = false;
  const envPanelRecover = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async (url) => {
      if (recoverOnline && url.includes('api.github.com/repos/')) {
        return { ok: true, status: 200, json: async () => [{ name: SCRIPT_VERSION }] };
      }
      return { ok: false, status: 503, text: async () => '' };
    },
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelRecover.ctx);
  await envPanelRecover.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const recDoc = envPanelRecover.createdNodes.get('quest-helper-studio').contentWindow.document;
  recDoc.querySelector('.qh-setting-ver-check').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(recDoc.querySelector('.qh-setting-ver-feedback').hidden, false, '断网手动检查失败应展示内联错误框');
  assert.equal(recDoc.querySelector('.qh-setting-wb-compat-row').hidden, true, '检查更新失败红框已显示时应隐藏卡内重复灰字');
  recoverOnline = true;
  recDoc.querySelector('.qh-setting-ver-check').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(recDoc.querySelector('.qh-setting-ver-check').disabled, false, '恢复检查完成后按钮必须解除禁用');
  assert.equal(recDoc.querySelector('.qh-setting-ver-feedback').hidden, true, '网络恢复重新检查成功后应自动清除过期错误框');
  assert.match(recDoc.querySelector('.qh-toast').textContent, new RegExp(`已是最新版.*${escRe(SCRIPT_VERSION)}`));

  // 6f) 断网重查不丢旧缓存按钮、dev 隔离 overrideRef、固定写库清 SCRIPT_REF_KEY 及端到端按钮联动
  let cachedCheckOnline = true;
  const envOutdatedCached = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async (url) => {
      if (cachedCheckOnline && url.includes('api.github.com/repos/')) {
        return { ok: true, status: 200, json: async () => [{ name: SCRIPT_VERSION }, { name: 'v3.1.0' }] };
      }
      return { ok: false, status: 503, text: async () => '' };
    },
    worldbooks: [
      { name: '[mvu_plot]任务助手-剧情引导v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role plot\n/事件/任务情报板' },
      { name: '[mvu_plot]任务助手-变量更新v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role update\n<任务情报板变量更新协议>' },
    ],
  });
  vm.runInNewContext(builtDistCode, envOutdatedCached.ctx);
  await envOutdatedCached.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const cacheDoc = envOutdatedCached.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(cacheDoc.querySelector('.qh-setting-wb-compat-btn').textContent, '切回 v3.1.0');
  cachedCheckOnline = false;
  cacheDoc.querySelector('.qh-setting-ver-check').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(cacheDoc.querySelector('.qh-setting-wb-compat-btn').hidden, false, '断网重查失败时不得清空既有 ui.remoteTags 导致已知切回按钮消失');
  assert.equal(cacheDoc.querySelector('.qh-setting-wb-compat-btn').textContent, '切回 v3.1.0');
  assert.match(cacheDoc.querySelector('.qh-setting-wb-ver').textContent, new RegExp(`（最新：${escRe(WORLDBOOK_VERSION)}）`), '保留缓存 tags 时世界书最新版本号提示亦不得丢失');

  // dev 测试通道加载器不得误读正式版 localStorage 中的 quest_helper_script_ref_v1
  const envDevChannel = makeRuntimeEnv({
    storageInit: [['quest_helper_script_ref_v1', 'v3.0.0']],
    remoteLoaderMock: {
      defaultRef: 'dev',
      loadedRef: 'dev',
      loadedOrigin: 'https://fastly.jsdelivr.net',
      loadedVersion: 'v3.2.1-dev',
      switchRef: async () => ({ ref: 'dev', origin: 'https://fastly.jsdelivr.net' }),
    },
    fetchHandler: async () => ({ ok: false, status: 404, text: async () => '' }),
  });
  vm.runInNewContext(builtDistCode, envDevChannel.ctx);
  assert.equal(envDevChannel.hostWin.QuestHelperApp.getScriptMeta().overrideRef, '', '非 main 测试通道不应受正式版 SCRIPT_REF_KEY 污染');

  // 端到端点击「将 v3.2.0 固定到酒馆脚本」：写库后清掉 SCRIPT_REF_KEY，且重启命中 hostScan.currentRef === overrideRef 自动清锁跳过自举
  let persistedTrees = [
    {
      type: 'script',
      id: 'import-script-1',
      name: '直链任务助手',
      enabled: true,
      content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.1.0/dist/quest-assistant.js';",
    },
  ];
  const envPersistE2E = makeRuntimeEnv({
    realPanel: true,
    storageInit: [['quest_helper_script_ref_v1', 'v3.2.0']],
    scriptId: 'import-script-1',
    getScriptTreesFn: ({ type }) => (type === 'global' ? persistedTrees : []),
    updateScriptTreesWithFn: async (updater, { type }) => {
      if (type === 'global') persistedTrees = updater(persistedTrees);
      return persistedTrees;
    },
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  vm.runInNewContext(builtDistCode, envPersistE2E.ctx);
  await envPersistE2E.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await new Promise((r) => setTimeout(r, 40));
  const persistDoc = envPersistE2E.createdNodes.get('quest-helper-studio').contentWindow.document;
  const persistBtnEl = persistDoc.querySelector('.qh-setting-ver-persist');
  assert.equal(persistBtnEl.hidden, false, '直链已切至与脚本库不同版本时应显示固定按钮');
  assert.equal(persistBtnEl.textContent, '将 v3.2.0 固定到酒馆脚本');
  persistBtnEl.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(persistedTrees[0].content, /@v3\.2\.0\/dist\/quest-assistant\.js/);
  assert.equal(envPersistE2E.lsMap.get('quest_helper_script_ref_v1'), '', '固定写回酒馆脚本后必须清空临时的 SCRIPT_REF_KEY');

  // 验证使用 { hidden: '' } 语法创建的顶栏徽章节点初始亦正确隐藏
  assert.equal(persistDoc.querySelector('.qh-tab-badge').hidden, true, 'el({ hidden: "" }) 创建的节点必须保持 hidden=true');

  // 兜底场景：写库后即便旧 iframe 未及执行回调，新脚本自带 @v3.2.0 启动时检测到 currentRef === overrideRef 亦须自动清锁且零联网自举
  const selfCleanTrees = [
    {
      type: 'script',
      id: 'import-script-1',
      name: '直链任务助手',
      enabled: true,
      content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.2.0/dist/quest-assistant.js';",
    },
  ];
  let redundantFetchCount = 0;
  const envSelfClean = makeRuntimeEnv({
    storageInit: [['quest_helper_script_ref_v1', 'v3.2.0']],
    scriptId: 'import-script-1',
    getScriptTreesFn: ({ type }) => (type === 'global' ? selfCleanTrees : []),
    fetchHandler: async () => {
      redundantFetchCount += 1;
      return { ok: false, status: 500, text: async () => '' };
    },
  });
  vm.runInNewContext(builtDistCode, envSelfClean.ctx);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(envSelfClean.lsMap.get('quest_helper_script_ref_v1'), '', 'hostScan.currentRef 与 overrideRef 一致时启动应自清锁');
  assert.equal(redundantFetchCount, 0, '自清锁后不得发起冗余 CDN 自举拉取');

  // 6g) 真实 panel.js 委托定制二/三级页流转、共享草稿、Escape 分级退出与关闭动画期防护
  const envCustE2E = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  let e2eStat = {
    主角: { 名称: '测试冒险者' },
    命运点数: 260,
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: { 任务情报板: { 区域: '艾瑟嘉德', 区域键: '艾瑟嘉德', 列表: [] } },
  };
  envCustE2E.hostWin.SillyTavern = {
    getContext: () => ({
      chatId: 'cust-e2e-chat',
      chat: [{
        swipe_id: 0,
        variables: [{ stat_data: e2eStat }],
      }],
    }),
  };
  envCustE2E.hostWin.Mvu = {
    getMvuData: () => ({ stat_data: e2eStat }),
    replaceMvuData: (next) => {
      if (next && next.stat_data) e2eStat = next.stat_data;
    },
  };
  vm.runInNewContext(builtDistCode, envCustE2E.ctx);
  await envCustE2E.hostWin.QuestHelperApp.open({ tab: 'board' });
  await new Promise((r) => setTimeout(r, 40));
  const custDoc = envCustE2E.createdNodes.get('quest-helper-studio').contentWindow.document;
  const custRoot = custDoc.querySelector('.qh');
  const openCustBtn = custDoc.querySelector('.qh-focus-toggle');
  assert.ok(openCustBtn, '任务板页应渲染「委托定制」入口按钮');
  openCustBtn.click();
  assert.ok(custDoc.querySelector('.qh-spread--customize'), '点击后应进入委托定制二级页');

  const nodeText = (n) => (n ? `${n.textContent || ''}${(n.children || []).map(nodeText).join('')}` : '');
  // 在二级页输入未提交的关注方向草稿并切换大类草稿，随后进入三级页
  const focusInputEl = custDoc.querySelector('.qh-focus-input');
  focusInputEl.value = '潜入北港黑市';
  focusInputEl.dispatchEvent({ type: 'input' });
  custDoc.querySelectorAll('.qh-focus-mode')[1].click(); // 切换为「仅本次重扫」
  custDoc.querySelector('.qh-cust-group-card').querySelectorAll('.qh-cust-mode-btn')
    .find((b) => b.classList.contains('is-prefer'))
    .click(); // 制造未保存风格草稿
  custDoc.querySelector('.qh-cust-detail-entry').click();
  assert.ok(custDoc.querySelector('.qh-spread--cust-detail'), '点击词条明细入口应进入宽幅三级页');

  // 在三级页点选关闭单个正交微词条，验证与二级页草稿共享
  const stealthChipBtn = custDoc.querySelector('.qh-page-right').querySelectorAll('.qh-cust-tag-chip')
    .find((n) => nodeText(n).includes('隐秘行动'));
  assert.ok(stealthChipBtn, '三级页右栏应渲染「隐秘行动」微词条芯片');
  stealthChipBtn.click();
  assert.equal(
    nodeText(custDoc.querySelector('.qh-page-right').querySelector('.qh-cust-count-badge')),
    '已启用 22/23',
    '停用 1 枚微词条后右栏计数徽章应同步更新为 22/23',
  );

  // 关闭动画期（.qh-closing）按下 Escape 不得触发三级页退回重建
  custRoot.classList.add('qh-closing');
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.ok(custDoc.querySelector('.qh-spread--cust-detail'), '.qh-closing 动画期按 Escape 不得重建退回二级页');
  custRoot.classList.remove('qh-closing');

  // 正常态在三级页按 Escape：先退回二级页（非直接退回委托板）、保留关注方向与风格草稿，并恢复焦点到入口按钮
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(custDoc.querySelector('.qh-spread--cust-detail'), null, 'Escape 应先退出三级页');
  assert.ok(custDoc.querySelector('.qh-spread--customize'), '退出三级页后应停留在委托定制二级页');
  assert.equal(custDoc.querySelector('.qh-focus-input').value, '潜入北港黑市', '返回二级页后关注方向输入草稿不得丢失');
  assert.equal(custDoc.querySelectorAll('.qh-focus-mode')[1].classList.contains('is-active'), true, '返回二级页后模式草稿不得丢失');
  assert.match(nodeText(custDoc.querySelector('.qh-cust-topbar-pill')), /风格有未保存调整/, '三级页的风格变更草稿应延续至二级页');
  assert.match(nodeText(custDoc.querySelector('.qh-cust-detail-entry-sub')), /22\/23 微词条（演出 11 \/ 博弈 11）/, '返回二级页后入口副标题统计应即时反映三级页修改');
  assert.equal(custDoc.activeElement, custDoc.querySelector('.qh-cust-detail-entry'), '退回二级页后焦点应恢复到词条明细入口按钮');

  // 再次进入三级页点「← 返回上一级」并继续按 Escape 退回委托板，验证逐级导航完整闭环
  custDoc.querySelector('.qh-cust-detail-entry').click();
  assert.ok(custDoc.querySelector('.qh-spread--cust-detail'));
  custDoc.querySelector('.qh-cust-detail-back-btn').click();
  assert.equal(custDoc.querySelector('.qh-spread--cust-detail'), null, '点击「← 返回上一级」应返回二级页');
  assert.equal(custDoc.activeElement, custDoc.querySelector('.qh-cust-detail-entry'));
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(custDoc.querySelector('.qh-spread--customize'), null, '在二级页按 Escape 应退出定制页回到委托板');
  assert.ok(custDoc.querySelector('.qh-focus-toggle'), '退出定制页后应恢复委托板视图');

  // 6h) 真实 panel.js 自定义命名方案持久化（模拟浏览器刷新不重置）+ 导入导出 + 改名/两步删除闭环
  custDoc.querySelector('.qh-focus-toggle').click();
  custDoc.querySelector('.qh-cust-group-card').querySelectorAll('.qh-cust-mode-btn')
    .find((b) => b.classList.contains('is-prefer'))
    .click();
  custDoc.querySelector('.qh-cust-save-named-btn').click();
  const nameInpEl = custDoc.querySelector('.qh-cust-name-input');
  assert.ok(nameInpEl, '点击 + 存当前 后应展开命名输入框');
  nameInpEl.value = '黑市潜行流';
  nameInpEl.dispatchEvent({ type: 'input' });
  custDoc.querySelector('.qh-cust-name-confirm').click();
  assert.ok(envCustE2E.lsMap.get(QUEST_CUSTOM_PRESETS_STORAGE_KEY), '命名方案应立即持久化至浏览器 localStorage');
  assert.match(nodeText(custDoc.querySelector('.qh-cust-mypresets-list')), /黑市潜行流/);

  // 触发导出并校验导出 JSON 含方案名，切换 single ↔ all 模式，以及切换预设/恢复均衡时预览不滞留旧缓存
  custDoc.querySelector('.qh-cust-export-open-btn').click();
  const exportCode = custDoc.querySelector('.qh-cust-io-textarea').value;
  assert.match(exportCode, /"format":\s*"qa-quest-prefs-v1"/);
  assert.match(exportCode, /黑市潜行流/);
  const exportModeBtns = custDoc.querySelectorAll('.qh-cust-export-mode-btn');
  assert.equal(exportModeBtns.length, 2, '存在命名方案时应提供当前方案 / 全部命名方案切换按钮');
  exportModeBtns[1].click();
  assert.match(custDoc.querySelector('.qh-cust-io-textarea').value, /"presets":\s*\[/, '切换为全部命名方案时预览应即时切换为包结构');
  custDoc.querySelectorAll('.qh-cust-export-mode-btn')[0].click();
  assert.doesNotMatch(custDoc.querySelector('.qh-cust-io-textarea').value, /"presets":/, '切回当前方案应恢复单套结构');
  // 打开导出框期间点击「恢复全部均衡」，导出预览应立刻刷新而非残留旧方案
  custDoc.querySelector('.qh-cust-reset-btn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.doesNotMatch(custDoc.querySelector('.qh-cust-io-textarea').value, /黑市潜行流/, '恢复全部均衡后导出预览必须刷新同步');
  assert.match(custDoc.querySelector('.qh-cust-io-textarea').value, /全部均衡/, '重置后单套导出应采用当前草稿摘要「全部均衡」而非旧缓存');

  // 切换到导入弹窗：文件超 512KB 拦截、非法 JSON 报错保留、Escape 优先收起弹窗
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  const fileInp = custDoc.querySelector('.qh-cust-import-file-input');
  assert.ok(fileInp, '导入框应渲染隐藏文件选择器');
  fileInp.files = [{ size: 600 * 1024, text: async () => '{}' }];
  fileInp.dispatchEvent({ type: 'change' });
  assert.match(nodeText(custDoc.querySelector('.qh-cust-io-error')), /512 KB/, '超过 512KB 的导入文件必须直接拦截提示');
  custDoc.querySelector('.qh-cust-io-textarea').value = '{"bad":1}';
  custDoc.querySelector('.qh-cust-import-submit').click();
  assert.match(nodeText(custDoc.querySelector('.qh-cust-io-error')), /未识别到有效的偏好配置字段/, '非法导入应显示清晰错误且保留弹窗');
  // 模拟导入弹窗打开时按 Escape 优先关闭弹窗而非直接退出定制页
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(custDoc.querySelector('.qh-cust-io-box'), null, 'Escape 应优先收起导入导出弹窗');
  assert.ok(custDoc.querySelector('.qh-spread--customize'), '收起小弹窗后仍应停留在定制页');

  // 测试 .json 文件异步读取导入与旧版中文键迁移，以及测试满 24 上限正序截断保留首套
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  const fileInp2 = custDoc.querySelector('.qh-cust-import-file-input');
  fileInp2.files = [{
    size: 120,
    text: async () => JSON.stringify({
      名称: '旧版迁移流',
      配置: { 大类: { 战斗讨伐: '偏好', 生产营造: '常规', 探索护防: '常规', 悬疑博弈: '关闭' }, 禁用骨架: ['护送破局'], 禁用微词条: ['弱点破袭'] },
    }),
  }];
  fileInp2.dispatchEvent({ type: 'change' });
  await new Promise((r) => setTimeout(r, 20));
  assert.match(nodeText(custDoc.querySelector('.qh-cust-mypresets-list')), /旧版迁移流/, '通过 .json 文件导入的旧版别名配置应迁移成功并存入方案库');

  // 批量导入超过 24 套上限时应优先保留靠前条目（含第 1 套），丢弃超出上限的末位条目
  let seedMany = [];
  for (let i = 1; i <= 21; i += 1) {
    seedMany = upsertCustomQuestPreset(seedMany, { name: `占位${i}`, prefs: defaultQuestGenPrefs() }).list;
  }
  writeCustomQuestPresets((k, v) => envCustE2E.lsMap.set(k, v), seedMany); // 当前列表已有 21 套（剩余 3 个空槽）
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  custDoc.querySelector('.qh-cust-io-textarea').value = JSON.stringify({
    format: 'qa-quest-prefs-v1',
    presets: [
      { name: '首套优先保留', prefs: { groups: { combat: 'prefer', craft: 'normal', explore: 'normal', mystery: 'off' } } },
      { name: '第二套保留', prefs: { groups: { combat: 'normal', craft: 'prefer', explore: 'normal', mystery: 'off' } } },
      { name: '第三套保留', prefs: { groups: { combat: 'normal', craft: 'normal', explore: 'prefer', mystery: 'off' } } },
      { name: '第四套越界丢弃', prefs: { groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'prefer' } } },
    ],
  });
  custDoc.querySelector('.qh-cust-import-submit').click();
  const afterOverflowText = nodeText(custDoc.querySelector('.qh-cust-mypresets-list'));
  assert.match(afterOverflowText, /首套优先保留/, '超限批量导入时第 1 套必须优先保留');
  assert.doesNotMatch(afterOverflowText, /第四套越界丢弃/, '超限批量导入时越界的末位条目应被截断丢弃');
  // 还原仅保留「黑市潜行流」干净进入后续刷新检查
  writeCustomQuestPresets((k, v) => envCustE2E.lsMap.set(k, v), upsertCustomQuestPreset([], {
    name: '黑市潜行流',
    prefs: { groups: { combat: 'prefer', craft: 'normal', explore: 'normal', mystery: 'normal' } },
  }).list);

  // 再次打开导入粘贴另一套方案（带旧名迁移与多套验证）并保存为当前存档默认值
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  const importedPayload = exportQuestPrefsBundle({
    name: '探索刷图流',
    prefs: {
      groups: { combat: 'normal', craft: 'prefer', explore: 'prefer', mystery: 'off' },
      disabledSkeletons: ['断后掩护'],
      disabledMicros: ['契约漏洞'],
    },
  });
  custDoc.querySelector('.qh-cust-io-textarea').value = importedPayload;
  custDoc.querySelector('.qh-cust-import-submit').click();
  assert.match(nodeText(custDoc.querySelector('.qh-cust-mypresets-list')), /探索刷图流/);
  custDoc.querySelector('.qh-cust-save-btn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(envCustE2E.lsMap.get('quest_helper_gen_prefs_v1'), '保存风格偏好后应写入全局浏览器默认缓存');

  // 6i) 定制页「行动立场」三档切换（严禁跨会话写入 localStorage）+ 便捷重扫顺手保存未应用关注方向草稿防呆
  assert.ok(custDoc.querySelector('.qh-stance-switch'), '定制页左栏应渲染三档「行动立场」切换器');
  const underStanceBtn = custDoc.querySelectorAll('.qh-stance-btn').find((b) => b.classList.contains('is-underworld'));
  assert.ok(underStanceBtn, '应渲染「地下与反派」立场按钮');
  const lsBeforeStance = Array.from(envCustE2E.lsMap.entries()).sort();
  underStanceBtn.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(e2eStat.事件.任务情报板.行动立场, 'underworld', '点击「地下与反派」应写入当前存档 stat_data');
  assert.deepEqual(
    Array.from(envCustE2E.lsMap.entries()).sort(),
    lsBeforeStance,
    '切换行动立场不得改动任何 localStorage 键值',
  );
  const custFocusInp = custDoc.querySelector('.qh-focus-input');
  const custRescanBtn0 = custDoc.querySelector('.qh-cust-rescan-btn');
  assert.ok(custFocusInp && custRescanBtn0);
  assert.match(nodeText(custRescanBtn0), /立即重扫 · 100 FP/);
  // IME 组字态下点击便捷重扫或应用方向必须被拦截，不得写入未上屏拼音
  custFocusInp.dispatchEvent({ type: 'compositionstart' });
  custFocusInp.value = 'wanglingfashi';
  custFocusInp.dispatchEvent({ type: 'input' });
  custRescanBtn0.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(e2eStat.命运点数, 260, 'IME 组字态点击便捷重扫不得扣 FP');
  assert.equal(e2eStat.事件.任务情报板.待重扫, undefined, 'IME 组字态点击便捷重扫不得写入待重扫');
  assert.equal(e2eStat.事件.任务情报板.关注方向, undefined, 'IME 组字态点击便捷重扫不得写入未上屏拼音');
  custFocusInp.value = '亡灵法师黑市盗掘';
  custFocusInp.dispatchEvent({ type: 'compositionend' });
  assert.match(nodeText(custRescanBtn0), /保存方向并重扫 · 100 FP/, '输入方向草稿后便捷重扫按钮文案应实时切换');
  custDoc.querySelectorAll('.qh-focus-mode')[1].click(); // 切换为「仅本次重扫」
  const custRescanBtnReady = custDoc.querySelector('.qh-cust-rescan-btn');
  assert.match(nodeText(custRescanBtnReady), /保存方向并重扫 · 100 FP/);
  // 故意不点「应用方向」，直接点便捷重扫 -> 一次原子提交同时保存关注方向草稿与待重扫
  custRescanBtnReady.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(e2eStat.命运点数, 160, '便捷重扫应正常扣除 100 FP');
  assert.ok(e2eStat.事件.任务情报板.待重扫, '便捷重扫应成功写入待重扫');
  assert.deepEqual(JSON.parse(JSON.stringify(e2eStat.事件.任务情报板.关注方向)), {
    文本: '亡灵法师黑市盗掘',
    模式: 'once',
    消息数: '1',
  }, '直接点击便捷重扫必须顺手保存未应用的关注方向草稿与模式');
  assert.equal(e2eStat.事件.任务情报板.行动立场, 'underworld', '便捷重扫后当前存档行动立场不得丢失');
  const custToastEl = custDoc.querySelector('.qh-toast');
  if (custToastEl) {
    assert.match(nodeText(custToastEl), /已同步保存关注方向/, '直接点便捷重扫顺手保存草稿时 toast 应明确反馈已同步保存关注方向');
  }
  const custCancelRescanBtn = custDoc.querySelector('.qh-cust-rescan-btn');
  assert.match(nodeText(custCancelRescanBtn), /取消预约重扫/);
  custCancelRescanBtn.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(e2eStat.命运点数, 260, '定制页取消预约重扫应原路退还 100 FP');
  assert.equal(e2eStat.事件.任务情报板.待重扫, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(e2eStat.事件.任务情报板.关注方向)), {
    文本: '亡灵法师黑市盗掘',
    模式: 'once',
    消息数: '1',
  }, '取消预约重扫只退还 FP 与撤回待重扫，不撤回已顺手保存的关注方向');

  // 同一存档刷新后「行动立场: underworld」必须完好留存
  const envSameChatRefresh = makeRuntimeEnv({
    realPanel: true,
    storageInit: Array.from(envCustE2E.lsMap.entries()),
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  envSameChatRefresh.hostWin.SillyTavern = {
    getContext: () => ({
      chatId: 'cust-e2e-chat',
      chat: [{ variables: [{ stat_data: JSON.parse(JSON.stringify(e2eStat)) }] }],
    }),
  };
  vm.runInNewContext(builtDistCode, envSameChatRefresh.ctx);
  await envSameChatRefresh.hostWin.QuestHelperApp.open({ tab: 'board' });
  await new Promise((r) => setTimeout(r, 30));
  const sameRefDoc = envSameChatRefresh.createdNodes.get('quest-helper-studio').contentWindow.document;
  sameRefDoc.querySelector('.qh-focus-toggle').click();
  assert.equal(
    sameRefDoc.querySelectorAll('.qh-stance-btn').find((b) => b.classList.contains('is-underworld'))?.classList.contains('is-active'),
    true,
    '同一存档刷新打开时应完整保留其已设置的「地下与反派」行动立场',
  );

  // 模拟浏览器 F5 刷新：仅共用同一份 lsMap 重新创建宿主环境运行脚本，验证全局默认偏好与自定义命名方案均完整留存，但「行动立场」绝不跨存档继承
  const refreshedLsMap = new Map(envCustE2E.lsMap);
  const envRefreshed = makeRuntimeEnv({
    realPanel: true,
    storageInit: Array.from(refreshedLsMap.entries()),
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  envRefreshed.hostWin.SillyTavern = {
    getContext: () => ({
      chatId: 'cust-e2e-fresh-chat',
      chat: [{
        variables: [{
          stat_data: {
            主角: { 名称: '测试冒险者' },
            世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
            事件: { 任务情报板: { 区域: '艾瑟嘉德', 区域键: '艾瑟嘉德', 任务列表: [] } },
          },
        }],
      }],
    }),
  };
  vm.runInNewContext(builtDistCode, envRefreshed.ctx);
  await envRefreshed.hostWin.QuestHelperApp.open({ tab: 'board' });
  await new Promise((r) => setTimeout(r, 40));
  const refDoc = envRefreshed.createdNodes.get('quest-helper-studio').contentWindow.document;
  refDoc.querySelector('.qh-focus-toggle').click();
  const refPresetListText = nodeText(refDoc.querySelector('.qh-cust-mypresets-list'));
  assert.match(refPresetListText, /黑市潜行流/, '刷新浏览器后自定义命名方案1须保留');
  assert.match(refPresetListText, /探索刷图流/, '刷新浏览器后自定义命名方案2须保留');
  const activeMyBtn = refDoc.querySelectorAll('.qh-cust-my-preset-btn').find((b) => b.classList.contains('is-active'));
  assert.equal(nodeText(activeMyBtn), '探索刷图流', '新聊天刷新打开应继承上次保存的浏览器全局默认偏好并亮起对应命名方案');
  const refStanceBtns = refDoc.querySelectorAll('.qh-stance-btn');
  assert.equal(
    refStanceBtns.find((b) => b.classList.contains('is-auto'))?.classList.contains('is-active'),
    true,
    '新存档刷新打开时行动立场必须保持默认「随人设自动」，绝不被上一个反派存档跨会话污染',
  );
  assert.equal(
    refStanceBtns.find((b) => b.classList.contains('is-underworld'))?.classList.contains('is-active'),
    false,
  );
  // 改名 + 两步删除验证
  refDoc.querySelector('.qh-cust-my-preset-rename').click();
  refDoc.querySelector('.qh-cust-name-input').value = '探索刷图改名版';
  refDoc.querySelector('.qh-cust-name-confirm').click();
  assert.match(nodeText(refDoc.querySelector('.qh-cust-mypresets-list')), /探索刷图改名版/);
  const findFirstDangerBtn = () => refDoc.querySelector('.qh-cust-mypreset-group').querySelectorAll('.qh-cust-my-preset-op')
    .find((b) => b.classList.contains('is-danger'));
  findFirstDangerBtn().click();
  assert.equal(nodeText(findFirstDangerBtn()), '删?', '第一次点删应进入确认态');
  findFirstDangerBtn().click();
  assert.doesNotMatch(nodeText(refDoc.querySelector('.qh-cust-mypresets-list')), /探索刷图改名版/, '二次点击确认删除后应移除方案并写回存储');
  envRefreshed.hostWin.QuestHelperApp?.stop();

  const panelCssRaw = fs.readFileSync(path.join(__dirname, 'src', 'panel.css'), 'utf8');
  assert.match(panelCssRaw, /\.qh-setting-ver-actions\[hidden\][\s\S]*?display:\s*none/i);
  assert.match(panelCssRaw, /\.qh-setting-ver-adv-body\[hidden\][\s\S]*?display:\s*none/i);
  assert.match(panelCssRaw, /\.qh-setting-wb-compat-row\[hidden\][\s\S]*?display:\s*none/i);

  envCustE2E.hostWin.QuestHelperApp?.stop();
  envSelfClean.hostWin.QuestHelperApp?.stop();
  envPersistE2E.hostWin.QuestHelperApp?.stop();
  envDevChannel.hostWin.QuestHelperApp?.stop();
  envOutdatedCached.hostWin.QuestHelperApp?.stop();
  envPanelRecover.hostWin.QuestHelperApp?.stop();
  envPanelOfflineOutdated.hostWin.QuestHelperApp?.stop();
  envPanelMatched.hostWin.QuestHelperApp?.stop();
  envPanelPatch.hostWin.QuestHelperApp?.stop();
  envPanelConflict.hostWin.QuestHelperApp?.stop();
  envPanelOutdated.hostWin.QuestHelperApp?.stop();
  envMixed.hostWin.QuestHelperApp?.stop();
  envAll404.hostWin.QuestHelperApp?.stop();
  envHandoff.hostWin.QuestHelperApp?.stop();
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

test('EJS 关注方向、多骨架避重轮盘、假象余震 plot 物理盲演与延迟引爆', () => {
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

  // 2) 生成期：存在 关注方向 时输出定量软倾斜规则 + 避重轮盘推荐未使用骨架 + 控制键保留 关注方向/导演状态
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
  assert.match(genOut, /关注方向（经营魔药铺）:/);
  assert.match(genOut, /作为本轮整板的主导题材与立场视角，优先于常规原创，并优先按该方向切入解读本区现有词条；新生成的剧情任务、本地主线与支线任务都可以围绕该方向展开，不必再凑无关常规本地委托（已接取与 `★已锁定` 项照常保留）/);
  assert.match(genOut, /当前保留任务已占骨架：【悬疑反转】，新生成尽量错开/);
  assert.match(genOut, /已有控制键「关注方向」未涉及本轮定向更新时保持原样（禁止覆写或误删），其余未触发控制键不预先创建空字段/);
  assert.doesNotMatch(genOut, /已有控制键[^；]*「(?:意向|已兑现|上次重扫日)」/);

  // 3) 一阶段 plot 物理盲演：活跃任务带 【假象余震】+ 余震引信 时，plot 不露标签/引信且走正面推进节奏；update/all 附带若本轮结案留种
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
  assert.match(blindPlotOut, /正面推进/);

  const blindUpdateOut = renderEjs(aftershockStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assertCleanOutput(blindUpdateOut, 'aftershock-update');
  assert.equal((blindUpdateOut.match(/\*\*[^*]+\*\*/g) || []).length, 1);
  assert.doesNotMatch(blindUpdateOut, /【假象余震】守门人风波|幕后真相：[^｜\n]*(?:假象余震|余震引信)/);
  assert.match(blindUpdateOut, /本轮结案留种：.*"op":"insert","path":"\/事件\/任务情报板\/导演状态".*正文正面推进，不提前点破引信/);

  // 4) 推进期多骨架精准匹配：场上只有 【多方竞速】 与 【护送破局】 时，只输出该两种骨架节拍且无 悬疑反转 阴谋要求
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
  assert.match(multiPlotOut, /【多方竞速】/);
  assert.match(multiPlotOut, /【护送破局】/);
  assert.doesNotMatch(multiPlotOut, /【悬疑反转】|【灾变探索】/);

  // 5) 延迟引爆：到触发消息数后 plot 输出无加粗异常细节，update 输出 因果引爆 与清理 导演状态 Patch（swipe 时屏蔽）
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
  assert.match(duePlotOut, /异常细节: 原已结案的「守门人风波」在无关日常细节、战利品或环境变化中露出物理裂痕/);
  assert.match(dueUpdateOut, /因果引爆: 原已结案的「守门人风波」露出物理裂痕.*【假象余震二段】.*remove.*"path": "\/事件\/任务情报板\/导演状态"/);
  assert.doesNotMatch(dueSwipeOut, /因果引爆:/);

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
  assert.doesNotMatch(allBlindOut, /direct|直接介入暗线|含 1 次偏差或取舍/);
  assert.doesNotMatch(allBlindOut, /幕后真相：[^｜\n]*(?:假象余震|余震引信)/);
  assert.match(allBlindOut, /已接取:守门人风波/);
  assert.doesNotMatch(allBlindOut, /【假象余震】守门人风波/);
  assert.match(allBlindOut, /幕后真相：所有证词与档案表面自洽/);
  assert.match(allBlindOut, /（仅一阶段圆满结案且没有失效栏位时写入，普通完成、彻底失败或放弃时不写；正文正面推进，不提前点破引信）/);
  assert.match(allBlindOut, /"标题":"守门人风波".*"触发后消息数":5.*"过期消息数":15.*"区域":"雾晶港-西门"/);

  // 单轮 all 模式在 重扫/迁入 同时保留活跃主线时，仍必须输出 波折节拍 与 折损与失效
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
  assert.match(allRescanActive, /生成规格/);
  assert.match(allRescanActive, /波折节拍:/);
  assert.match(allRescanActive, /折损与失效:/);
  assert.doesNotMatch(allRescanActive, /直接介入暗线|含 1 次偏差或取舍/);

  // 3) 多条带引信任务同轮 + 非余震降冷却 + 跨区 因果引爆 + relocate 推迟 + 同轮留种防 remove 冲突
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
  assert.match(multiLeadUpdateOut, /多条符合留种条件的带引信任务同轮结案时合并写入同一个 `待引爆` 数组/);
  assert.match(multiLeadUpdateOut, /只要同轮包含一阶段 `假象余震` 圆满留种，`余震冷却` 统一设为 `4`/);
  assert.match(multiLeadUpdateOut, /非余震主线正常结案计入降冷却（按上方导演状态合并规则结算）/);
  assert.match(multiLeadUpdateOut, /本轮另有待引爆因果线，按下方「因果引爆」追加追查任务并清理引信/);
  assert.doesNotMatch(multiLeadUpdateOut, /没有变动（含本轮刚跨城）时跳过写入任务情报板/);
  assert.match(multiLeadUpdateOut, /因果引爆: 原在「旧港城」结案的「旧港旧案」通过旧物、来信或跨区传闻露出物理裂痕（来信印泥发黑）/);
  assert.match(multiLeadUpdateOut, /类别按影响范围定为 `本地主线`（3 栏）或 `剧情任务`（跨区用，6 栏）/);
  assert.match(multiLeadUpdateOut, /按上方「导演状态」合并规则同步清理该条引信（不与同轮留种或降冷却产生父子路径冲突）/);

  // 同轮 relocate 不得引爆旧引信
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
  assert.doesNotMatch(relocateLeadOut, /因果引爆:/);

  // 4) 【假象余震二段】与过期 once 关注方向在 EJS 中的表现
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
  assert.match(stage2PlotOut, /【悬疑反转】/);
  assert.match(stage2PlotOut, /推进并含 1 次偏差或取舍/);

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

  // 5) 同日同区多次 rescan（不同 待重扫.消息数）不会锁死同一骨架推荐/伏笔判定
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
      .map((mc) => (makeRescanAt(mc).match(/骨架与词条: [^\n]+/) || [])[0] || '')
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
  const { commit } = await import('./src/commit.js');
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
  const panelCode = fs.readFileSync(path.join(__dirname, 'src', 'panel.js'), 'utf8');
  assert.match(panelCode, /el\('h3', 'qh-quest-title', item\.displayTitle \|\| item\.title\)/);
  assert.equal((panelCode.match(/isComposing/g) || []).length >= 2, true);

  // 7) 语体去古风与同轮去重终检（初段 主线 0~1 栏、因果后续区分、待引爆>=2禁止追加、无明牌/抢跑/断链/正直自洽/软倾斜/抓走）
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
  assert.match(seqDueOut, /显露后续异动（商队暗纹箱去向王都）/);
  assert.doesNotMatch(seqDueOut, /露出物理裂痕|假象余震/);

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
  assert.doesNotMatch(seqDueUpdate, /本轮结案留种：/);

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
  assert.match(allAllOut, /按 `预期收益` 累计已结算份额控制节奏/);
  assert.equal((allAllOut.match(/实际发放某栏收益时/g) || []).length, 1);
  assert.doesNotMatch(allAllOut, /明牌|抢跑|断链变数|正派立场|完全正直自洽|软倾斜|抓走|多方竞价|危机倒计时/);
});

test('三轮收口回归：toastr.ok映射、入队队列级swipe锁、额外键导演不死循环、空格键贯通与EJS分支同步', async () => {
  const { commit } = await import('./src/commit.js');
  const hostMod = await import('./src/host.js');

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
  assert.match(causalDueAll, /因果引爆:.*显露后续异动（水手持有南境通行牌）.*后续线索/);
  assert.doesNotMatch(causalDueAll, /露出物理裂痕/);
  assert.match(causalDueAll, /同轮多处涉及「导演状态」变更时合并写入单组不冲突 Patch/);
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

test('先词条后任务生成顺序与假象余震/悬疑反转互斥强约束', () => {
  const plotSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'plot';").replace('// @role all', '// @role plot');
  const updateSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');

  // 1) init 模式：先于任务列表写词条 + JSON 模板中 "余波" 位于 "列表" 之前 + 本轮指令先写词条再生成任务 + 避免复述摘要
  const initHitStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-1日-12:00' },
    事件: {},
  };
  const initUpdateOut = renderEjs(initHitStat, { source: updateSrc });
  assertCleanOutput(initUpdateOut, 'aftermath-first-init');
  assert.match(initUpdateOut, /在生成任务列表前，先按当前世界书设定与近期剧情为当前区域默认写入 3 条常驻词条/);
  assert.match(initUpdateOut, /不复述待生成任务摘要/);
  assert.match(initUpdateOut, /"余波": \{ "雾晶港": \[ "\[绿\/黄\/红\]【短标签】\.\.\." \] \}, "列表": \[ \.\.\. \]/);
  assert.match(initUpdateOut, /本轮先写出本区 `余波` 词条，再从中展开任务），再按当地风土与局势原创；新建任务不得复述词条内容，也不得与已有词条现状相矛盾/);
  assert.match(initUpdateOut, /首次初始化任务情报板：先为当前区域写入 3 条差异化色阶的初始常驻词条.*，并记录区域访问日；再生成 1 条剧情任务 \+ 1~2 条本地主线 \+ 2~3 条支线任务/);

  // 2) _allowAftershockSlot === true（冷却归零、无活跃引信、无在板余震）时：双向封堵非兼容骨架与鉴伪/善后/保护词条，且支持 5 个正面宿主
  assert.match(initUpdateOut, /如果对某条兼容的 `本地主线` 启用下方「稀缺伏笔槽」，改以 `【假象余震】` 开头并按下方「稀缺伏笔槽」选用兼容骨架与微词条/);
  assert.match(initUpdateOut, /稀缺伏笔槽（本轮至多 1 条本地主线可选）: 如果为 1 条新建 `本地主线` 启用一阶段伏笔，`真相` 以 `【假象余震】` 开头，仅允许搭配 【正面强攻】\/【悬赏狩猎】\/【围点打援】\/【斩首行动】\/【珍稀采集】\/【打造试制】\/【工程修筑】\/【活体驯养】\/【多方竞速】\/【灾变探索】\/【护送突围】\/【异常处置】\/【协同守防】 正面宿主骨架/);
  assert.match(initUpdateOut, /第一阶段表里自洽、动机正常，`真相` 主体只写成常规事故、自然变故或明面竞争，不预先写入蓄意破坏或暗中操纵等幕后线索，仅在 `真相` 末尾附 `｜余震引信：<不超过25字、依托一阶段普通物件或痕迹在结案后显露的物理矛盾>` 记录异常/);
  assert.match(initUpdateOut, /仅在圆满结案且没有失效栏位时留种（普通完成、失败或放弃时作废引信）/);
  assert.match(initUpdateOut, /未以 `【假象余震】` 开头的任务（含全部 `剧情任务` 与 `支线任务`），都禁止附带 `｜余震引信：`/);

  // plot 子条目严格静默，不注入变量写板模板、先词条指令与稀缺伏笔槽
  const initPlotOut = renderEjs(initHitStat, { source: plotSrc });
  assert.equal((initPlotOut.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.doesNotMatch(initPlotOut, /稀缺伏笔槽|余震引信|首次初始化任务情报板/);

  // 3) _allowAftershockSlot === false（处于余震冷却中）时：附加骨架提示与稀缺伏笔槽均 0 注入
  const initMissOut = renderEjs({
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-6月-2日-12:00' },
    事件: { 任务情报板: { 区域键: '铁炉堡', 区域: '铁炉堡', 导演状态: { 余震冷却: 2 }, 列表: [] } },
  }, { source: updateSrc });
  assertCleanOutput(initMissOut, 'aftershock-slot-off');
  assert.doesNotMatch(initMissOut, /稀缺伏笔槽|如果对某条兼容的 `本地主线` 启用下方「稀缺伏笔槽」|余震引信/);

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

test('前端手记配置与牛皮书悬浮入口：motionPref、mountFab 丝带未读态、动效开关与样式红线', () => {
  const mem = new Map();
  const read = (k) => (mem.has(k) ? mem.get(k) : null);
  const write = (k, v) => mem.set(k, String(v));

  assert.equal(MOTION_PREF_KEY, 'quest_helper_motion_v1');
  assert.equal(normalizeMotionPref('off'), MOTION_PREFS.OFF);
  assert.equal(normalizeMotionPref('false'), MOTION_PREFS.OFF);
  assert.equal(normalizeMotionPref('0'), MOTION_PREFS.OFF);
  assert.equal(normalizeMotionPref('on'), MOTION_PREFS.ON);
  assert.equal(normalizeMotionPref('invalid'), MOTION_PREFS.ON);
  assert.equal(readMotionEnabled(read), true);
  assert.equal(writeMotionEnabled(write, false), false);
  assert.equal(mem.get(MOTION_PREF_KEY), 'off');
  assert.equal(readMotionEnabled(read), false);
  assert.equal(writeMotionEnabled(write, true), true);
  assert.equal(mem.get(MOTION_PREF_KEY), 'on');

  const doc = createMiniDom();
  doc.hidden = false;
  const winListeners = new Map();
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    },
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      if (!winListeners.has(t)) return;
      winListeners.set(t, winListeners.get(t).filter((x) => x !== fn));
    },
  };
  let opened = 0;
  const fab = mountFab(doc, win, { onOpen: () => { opened += 1; } });
  const btn = doc.getElementById('quest-helper-fab');
  const styleEl = doc.getElementById('quest-helper-fab-style');
  assert.ok(btn, '应挂载 #quest-helper-fab');
  assert.ok(styleEl, '应挂载 #quest-helper-fab-style');
  assert.match(btn.innerHTML || '', /qh-fab-unread-dot/, '应渲染右上角未读红点');
  assert.doesNotMatch(btn.innerHTML || '', /qh-fab-ribbon/, '已移除常驻红色书签避免与未读红点混淆');

  fab.setUnread(true);
  assert.equal(btn.classList.contains('has-unread'), true);
  fab.setMotionEnabled(false);
  assert.equal(btn.classList.contains('is-no-motion'), true);
  fab.setTheme('dark');
  assert.equal(btn.classList.contains('is-theme-dark'), true);
  fab.setTheme('light');
  assert.equal(btn.classList.contains('is-theme-dark'), false);
  fab.setHidden(true);
  assert.equal(btn.classList.contains('is-hidden'), true);
  btn.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
  assert.equal(opened, 1);
  fab.destroy();
  assert.equal(doc.getElementById('quest-helper-fab'), null);
  assert.equal(doc.getElementById('quest-helper-fab-style'), null);

  // 前端源码红线：零外链 CSS url()、零 UNN 残留、零后台骨架泄露、真 3D 透视且无死 preserve-3d
  const panelCss = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  const panelJs = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  const panelViewsJs = fs.readFileSync(path.join(__dirname, 'src/panelViews.js'), 'utf8');
  assert.doesNotMatch(panelCss, /url\(\s*['"]?https?:/i, 'panel.css 不得依赖外部图片 URL');
  assert.doesNotMatch(panelCss, /qh-qbadge--race|transform-style:\s*preserve-3d/i);
  assert.match(panelCss, /perspective\(1200px\)/);
  assert.match(panelCss, /max-height:\s*540px.*orientation:\s*landscape/s);
  assert.doesNotMatch(panelJs, /isRace|⚡\s*多方竞速|⚡竞速/);
  assert.doesNotMatch(`${panelCss}\n${panelJs}\n${panelViewsJs}`, /UNNCore|unn-core-studio|unn-core-fab/);
});

test('暗色皮肤主题：themePref 归一化/持久化/系统解析与面板/FAB 暗色规则完整接入', () => {
  const mem = new Map();
  const read = (k) => (mem.has(k) ? mem.get(k) : null);
  const write = (k, v) => mem.set(k, String(v));

  assert.equal(THEME_PREF_KEY, 'quest_helper_theme_v1');
  assert.equal(normalizeThemePref(''), THEME_PREFS.LIGHT);
  assert.equal(normalizeThemePref('unknown'), THEME_PREFS.LIGHT);
  assert.equal(normalizeThemePref('DARK'), THEME_PREFS.DARK);
  assert.equal(normalizeThemePref('auto'), THEME_PREFS.AUTO);
  assert.equal(normalizeThemePref('system'), THEME_PREFS.AUTO);

  assert.equal(readThemePref(read), THEME_PREFS.LIGHT);
  assert.equal(writeThemePref(write, 'dark'), THEME_PREFS.DARK);
  assert.equal(mem.get(THEME_PREF_KEY), 'dark');
  assert.equal(readThemePref(read), THEME_PREFS.DARK);
  assert.equal(writeThemePref(write, 'auto'), THEME_PREFS.AUTO);
  assert.equal(readThemePref(read), THEME_PREFS.AUTO);

  assert.equal(resolveTheme('dark', () => ({ matches: false })), THEME_PREFS.DARK);
  assert.equal(resolveTheme('light', () => ({ matches: true })), THEME_PREFS.LIGHT);
  assert.equal(resolveTheme('auto', () => ({ matches: true })), THEME_PREFS.DARK);
  assert.equal(resolveTheme('auto', () => ({ matches: false })), THEME_PREFS.LIGHT);
  assert.equal(resolveTheme('auto', null), THEME_PREFS.LIGHT);

  const panelCss = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  const panelJs = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  const runtimeJs = fs.readFileSync(path.join(__dirname, 'src/runtime.js'), 'utf8');
  const fabJs = fs.readFileSync(path.join(__dirname, 'src/fab.js'), 'utf8');

  assert.match(panelCss, /\.qh\[data-theme="dark"\]/);
  assert.match(panelCss, /html\[data-qh-theme="dark"\]\s*\{\s*color-scheme:\s*dark;/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-clipping-card/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-receipts-slot/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-setting-choice/);
  assert.match(panelJs, /data-theme-pref/);
  assert.match(panelJs, /switchThemePref/);
  assert.match(runtimeJs, /onThemeChange/);
  assert.match(runtimeJs, /getThemePref/);
  assert.match(runtimeJs, /setThemePref/);
  assert.match(fabJs, /is-theme-dark/);
});

test('预期收益神秘品质盲盒：偏好持久化、后台备注清洗、八档品质识别与双端样式接入', () => {
  const mem = new Map();
  const read = (k) => (mem.has(k) ? mem.get(k) : null);
  const write = (k, v) => mem.set(k, String(v));

  assert.equal(REWARD_DISPLAY_KEY, 'quest_helper_reward_display_v1');
  assert.equal(normalizeRewardDisplayMode(''), REWARD_DISPLAY_MODES.MYSTERY);
  assert.equal(normalizeRewardDisplayMode('mystery'), REWARD_DISPLAY_MODES.MYSTERY);
  assert.equal(normalizeRewardDisplayMode('detail'), REWARD_DISPLAY_MODES.DETAIL);
  assert.equal(normalizeRewardDisplayMode('full'), REWARD_DISPLAY_MODES.DETAIL);
  assert.equal(readRewardDisplayMode(read), REWARD_DISPLAY_MODES.MYSTERY);
  assert.equal(writeRewardDisplayMode(write, 'detail'), REWARD_DISPLAY_MODES.DETAIL);
  assert.equal(mem.get(REWARD_DISPLAY_KEY), 'detail');
  assert.equal(readRewardDisplayMode(read), REWARD_DISPLAY_MODES.DETAIL);

  assert.equal(cleanRewardDisplayText('史诗级海雾凝萃核心（核心层+1档） ×1'), '史诗级海雾凝萃核心 ×1');
  assert.equal(cleanRewardDisplayText('稀有级魔导法杖 ×1'), '稀有级魔导法杖 ×1');

  assert.equal(classifyRewardSlot('唯一级星穹残片 ×1').tier, 'unique');
  assert.equal(classifyRewardSlot('唯一级星穹残片 ×1').label, '唯一');
  assert.equal(classifyRewardSlot('优良级护符（含稀有微粒与唯一编号） ×1').tier, 'uncommon');
  assert.equal(classifyRewardSlot('普通级魔药（传说中配方） ×2').tier, 'common');
  assert.equal(classifyRewardSlot('神话级圣杯 ×1').tier, 'mythic');
  assert.equal(classifyRewardSlot('传说级潮汐罗盘 ×1').tier, 'legendary');
  assert.equal(classifyRewardSlot('史诗级海雾凝萃核心（核心层+1档） ×1').tier, 'epic');
  assert.equal(classifyRewardSlot('稀有级魔导法杖 ×1').tier, 'rare');
  assert.equal(classifyRewardSlot('优良级冰抗/水抗药剂 ×4').tier, 'uncommon');
  assert.equal(classifyRewardSlot('精良船长披风 ×1').label, '精良');
  assert.equal(classifyRewardSlot('85000Z 帝冕币（或等值金狮商会票据）').tier, 'currency');
  assert.equal(classifyRewardSlot('捕雾者行会中级通行徽记 ×1').label, '凭证');
  assert.equal(classifyRewardSlot('雾晶港海上商团基础声望').label, '声望');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '剧情任务', rank: 'A' }).tier, 'legendary');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '剧情任务', rank: 'S' }).tier, 'mythic');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '本地主线', rank: 'A' }).tier, 'epic');
  assert.equal(classifyRewardSlot('神秘战利品 ×1', { slot: 1, category: '支线任务', rank: 'B' }).tier, 'rare');
  assert.equal(classifyRewardSlot('神秘战利品 ×1', { slot: 1, category: '支线任务', rank: 'S' }).tier, 'rare');
  assert.equal(classifyRewardSlot('基础补给包 ×2', { slot: 9, category: '剧情任务', rank: 'C', totalSlots: 10 }).tier, 'common');
  assert.equal(classifyRewardSlot('基础补给包 ×2', { slot: 6, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'common');

  const panelCss = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  const panelJs = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  const panelViewsJs = fs.readFileSync(path.join(__dirname, 'src/panelViews.js'), 'utf8');
  assert.match(panelCss, /\.qh-quest-reward-grid\.is-mystery/);
  assert.match(panelCss, /\.qh-mystery-slot\.is-tier-unique/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-mystery-slot\.is-tier-unique/);
  assert.match(panelCss, /--qh-tier-border:\s*#5ac5af;/);
  assert.match(panelCss, /--qh-tier-border:\s*#f2464a;/);
  assert.match(panelCss, /--qh-tier-border:\s*#f4b330;/);
  assert.match(panelCss, /--qh-tier-border:\s*#be80f4;/);
  assert.match(panelCss, /--qh-tier-border:\s*#7b95dd;/);
  assert.match(panelCss, /--qh-tier-border:\s*#64ab6d;/);
  assert.match(panelCss, /--qh-tier-border:\s*#e4d1b0;/);
  assert.doesNotMatch(panelCss, /\.qh-quest-edit-toggle/);
  assert.match(panelCss, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(panelJs, /data-reward-display/);
  assert.match(panelJs, /data-edit-mode/);
  assert.doesNotMatch(panelJs, /✎ 修改收益|✎ 修改/);
  assert.doesNotMatch(panelViewsJs, /✎ 修改模式/);
  assert.match(panelViewsJs, /qh-mystery-slot/);
  assert.match(panelViewsJs, /qh-mystery-revealed/);

  // 方案 A：世界书接取协议防止 /任务列表 奖励与 <task_info> 提前泄出具体物件名
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotIdle = renderEjs({ 世界: { 地点: '雾晶港', 时间: '488年-6月-12日' }, 事件: {} }, { source: dual.entries['0'].content });
  const updateIdle = renderEjs({ 世界: { 地点: '雾晶港', 时间: '488年-6月-12日' }, 事件: {} }, { source: dual.entries['1'].content });
  assert.match(plotIdle, /接取时的 `<task_info>` 奖励栏只写明面约定报酬与品质概括，不提前列出未兑现的具体物品/);
  assert.match(updateIdle, /`奖励` 只写明面货币或基础报酬及「另含对应品质额外收获」，不得把未兑现的具体物品逐条抄入/);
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
  assert.match(diaryUpd, /最近已记：复兴纪元488年-6月-10日·已记主篇；续写Patch：/);
  assert.match(diaryUpd, /最近已记：6月-11日·后续；续写Patch：/);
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

test('地名分层解析、复合聚落隔绝判定、JSON Patch 转义、0 收益措辞与移动端/FAB 前端修复契约', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updateSrc = dual.entries['1'].content;
  const chat2 = [{ is_user: true, mes: '继续' }, { is_user: false, mes: '周围一片安静' }];

  // 1) state.js resolveRegionText & 世界书 _subPlaceRe 保持一致：地下城/下水道/地牢归属所属城镇，2 段大陆/帝国保留独立子区
  assert.equal(resolveRegionText('阿斯塔利亚大陆-雾晶港-学院下水道-古代地牢').name, '雾晶港');
  assert.equal(resolveRegionText('铁炉堡-旧城区-地牢').name, '铁炉堡');
  assert.equal(resolveRegionText('艾尔登大陆-黑石地下城').name, '黑石地下城');
  assert.equal(resolveRegionText('霜语城-港口').name, '港口');
  assert.equal(resolveRegionText('雾晶港', { places: [{ id: 'p1', name: '雾晶港', is_geographic: true, importance: 'not_a_number', keywords: ['雾晶港'] }] }).name, '雾晶港');
  const silverGeo = {
    places: [
      { id: 'cont', name: '阿斯塔利亚大陆东南', is_geographic: true, parent: '' },
      { id: 'kingdom', name: '索伦蒂斯王国', is_geographic: true, parent: 'cont' },
      { id: 'bay', name: '银月湾核心区', is_geographic: true, parent: 'kingdom' },
      { id: 'silver_sail', name: '银帆城', is_geographic: true, parent: 'bay', keywords: ['银帆城'] },
      { id: 'monastery', name: '白石修道院', is_geographic: true, parent: 'silver_sail', keywords: ['白石', '修道院'] },
      { id: 'gold_market', name: '金狮集市', is_geographic: true, parent: 'silver_sail', keywords: ['金狮'] },
    ],
  };
  const silverLoc = '阿斯塔利亚大陆东南-索伦蒂斯王国-银月湾核心区-银帆城-金狮集市外围-白石高架街';
  assert.equal(resolveRegionText(silverLoc, silverGeo).name, '银帆城');
  assert.equal(resolveRegionText('索伦蒂斯王国-银月湾核心区', silverGeo).name, '银月湾核心区');
  assert.equal(resolveRegionText('索伦蒂斯王国-银月湾核心区').name, '银月湾核心区');
  assert.equal(resolveRegionText('银帆城-金狮集市外围').name, '银帆城');
  const silverStay = renderEjs(
    {
      世界: { 地点: silverLoc, 时间: '复兴纪元488年-3月-15日' },
      事件: { 任务情报板: { 区域键: 'silver_sail', 区域: '银帆城', 列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '城内巡逻', 预期收益: ['金币 ×10'] }] } },
    },
    { chat: chat2, lastUserMessageId: 1, geoData: silverGeo, source: updateSrc },
  );
  assert.doesNotMatch(silverStay, /跨区域迁移|白石修道院/, '白石高架街不得因 keywords 短词子串或子场所误判成白石修道院');

  // 校验 state.js 与世界书两端全部地名后缀/地标/标签正则字面严格同步
  const stateSrcForRe = fs.readFileSync(path.join(__dirname, 'src/state.js'), 'utf8');
  for (const [stName, ejsName, reBody] of [
    ['SUB_PLACE_SUFFIX', '_subPlaceRe', '(\\/\\(\\?:[^;]+\\$\\/)'],
    ['INDEPENDENT_LANDMARK_RE', '_independentLandmarkRe', '(\\/\\^[^;]+\\$\\/)'],
    ['INDEPENDENT_LANDMARK_LABEL_RE', '_independentLandmarkLabelRe', '(\\/\\^[^;]+\\$\\/)'],
    ['MACRO_REGION_SUFFIX', '_macroRegionRe', '(\\/\\(\\?:[^;]+\\$\\/)'],
    ['PROVINCE_REGION_SUFFIX', '_provinceRegionRe', '(\\/\\(\\?:[^;]+\\$\\/)'],
    ['SETTLEMENT_NAME_SUFFIX', '_settlementNameRe', '(\\/\\(\\?:[^;]+\\$\\/)'],
    ['WILD_REGION_SUFFIX', '_wildRegionRe', '(\\/\\(\\?:[^;]+\\$\\/)'],
    ['SETTLEMENT_LABEL_RE', '_settlementLabelRe', '(\\/\\^[^;]+\\$\\/)'],
    ['PROVINCE_LABEL_RE', '_provinceLabelRe', '(\\/\\^[^;]+\\/)'],
    ['WILD_GEO_LABEL_RE', '_wildGeoLabelRe', '(\\/\\^[^;]+\\$\\/)'],
    ['WILD_EXCLUDE_SETTLEMENT_RE', '_wildExcludeSettlementRe', '(\\/\\^[^;]+\\$\\/)'],
    ['DOT_COMPOUND_PLACE_RE', '_dotCompoundPlaceRe', '(\\/\\^[^;]+\\$\\/)'],
    ['ADVENTURE_WILD_REGION_RE', '_adventureWildRegionRe', '(\\/\\^[^;]+\\$\\/)'],
    ['STANDARD_SETTLEMENT_NAME_RE', '_standardSettlementNameRe', '(\\/\\^[^;]+\\$\\/)'],
    ['POPULATED_LOC_RE', '_populatedLocRe', '(\\/\\(\\?:[^;]+\\/)'],
    ['POPULATED_END_RE', '_populatedEndRe', '(\\/\\(\\?:[^;]+\\$\\/)'],
    ['WILD_INFO_HUB_SUBPLACE_RE', '_wildInfoHubSubPlaceRe', '(\\/\\(\\?:[^;]+\\$\\/)'],
    ['ISOLATED_LOC_RE', '_isolatedLocRe', '(\\/\\(\\?:[^;]+\\/)'],
  ]) {
    const m1 = stateSrcForRe.match(new RegExp(`const ${stName} =\\s*${reBody};`));
    const m2 = ejsSource.match(new RegExp(`const ${ejsName} =\\s*${reBody};`));
    assert.ok(m1 && m2, `应能提取两端 ${ejsName} / ${stName}`);
    assert.equal(m1[1], m2[1], `src/state.js(${stName}) 与任务助手-世界书.ejs(${ejsName}) 必须保持字面同步`);
  }

  for (const [loc, expectRegion] of [
    ['阿斯塔利亚大陆-雾晶港-学院下水道-古代地牢', '雾晶港'],
    ['铁炉堡-旧城区-地牢', '铁炉堡'],
    ['艾尔登大陆-黑石地下城', '黑石地下城'],
    ['艾尔登大陆-黑石矿洞', '黑石矿洞'],
    ['霜语城-港口', '港口'],
    ['风车镇·北坡一号谷仓', '风车镇'],
    ['风车镇·酒馆与镇长宅', '风车镇'],
    ['风车镇·南巷黑帆货栈', '风车镇'],
    ['风车镇·北坡麦田', '风车镇'],
    ['风车镇·北坡', '风车镇'],
    ['风车镇·冒险者公会', '风车镇'],
    ['风车镇·冒险者公会分部', '风车镇'],
    ['风车镇·老水车磨坊', '风车镇'],
    ['风车镇·市政厅', '风车镇'],
    ['风车镇-草药小院', '风车镇'],
    ['风车镇-南郊药田', '风车镇'],
    ['风车镇-广场钟楼下', '风车镇'],
    ['风车镇-圣光学院-宿舍', '风车镇'],
    ['风车镇-城南修道院-礼拜堂', '风车镇'],
    ['风车镇-北城教堂', '风车镇'],
    ['风车镇-林荫-石桥', '风车镇'],
    ['风车镇-护城河-渡口', '风车镇'],
    ['风车镇-魔法大学-屋顶', '风车镇'],
    ['风车镇-白石修道院', '白石修道院'],
    ['赛瑞利亚-苍籁剧场', '苍籁剧场'],
    ['艾尔登大陆-凛冬大学', '凛冬大学'],
    ['阿斯塔利亚大陆中东部-奥古斯提姆帝国-艾瑟尼亚省-艾瑟嘉德-商业区-金狮商会分部仓库外侧', '艾瑟嘉德'],
    ['艾瑟尼亚省-艾瑟嘉德-商业区-金狮商会分部仓库外侧', '艾瑟嘉德'],
    ['艾瑟嘉德-商业区-神秘未收录角落', '艾瑟嘉德'],
    ['暮林城-西门', '暮林城'],
    ['某世界-阿斯塔利亚大陆-奥古斯提姆帝国-红丘省-风车镇-南门外', '风车镇'],
    ['风车镇·东郊驿站', '风车镇'],
    ['黑帆货栈', '黑帆货栈'],
  ]) {
    assert.equal(resolveRegionText(loc).name, expectRegion, `resolveRegionText(${loc}) 应解析为 ${expectRegion}`);
    const upInit = renderEjs(
      { 世界: { 地点: loc, 时间: '6月-12日' }, 事件: {} },
      { chat: chat2, lastUserMessageId: 1, source: updateSrc },
    );
    assert.match(upInit, new RegExp(`本轮指令（${expectRegion}｜`));
    const upStay = renderEjs(
      {
        世界: { 地点: loc, 时间: '6月-12日' },
        事件: { 任务情报板: { 区域键: expectRegion, 区域: expectRegion, 列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '驻留测试', 预期收益: ['金币 ×10'] }] } },
      },
      { chat: chat2, lastUserMessageId: 1, source: updateSrc },
    );
    assert.doesNotMatch(upStay, /跨区域迁移|切换区域键/, `${loc} 不得被误判离开 ${expectRegion}`);
  }

  // geoData 显式注册自定义独立学院（带 labels: ['学院']）应优先保持独立；未在 geoData 注册的城内学院留在所属城镇
  const customAcademyGeo = {
    places: [
      { id: 'capital', name: '圣辉王都', labels: ['王都'], is_geographic: true, parent: '' },
      { id: 'royal_academy', name: '皇家魔法学院', labels: ['学院'], is_geographic: true, parent: 'capital' },
    ],
  };
  assert.equal(resolveRegionText('圣辉王都-皇家魔法学院', customAcademyGeo).name, '皇家魔法学院');
  assert.equal(resolveRegionText('圣辉王都-街头圣光学院', customAcademyGeo).name, '圣辉王都');

  // 左→右逐步下钻验证：同表存在同名/短关键词（如遥远“金狮镇”）、子区复合标签（城市商业区）及中间宏区过渡时，双端均精确停在艾瑟嘉德不丢失 id
  const treeWalkGeo = {
    places: [
      { id: 'augustium_empire', name: '奥古斯提姆帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'aesnia_province', name: '艾瑟尼亚省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'aesgard', name: '艾瑟嘉德', labels: ['城市'], is_geographic: true, parent: 'aesnia_province' },
      { id: 'aesgard_biz', name: '商业区', labels: ['城市商业区'], is_geographic: true, parent: 'aesgard' },
      { id: 'far_lion_town', name: '金狮镇', labels: ['城镇'], is_geographic: true, parent: 'augustium_empire', keywords: ['金狮'] },
      { id: 'short_east', name: '东', labels: ['城镇'], is_geographic: true, parent: '' },
      { id: 'redhill_province', name: '红丘省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'silver_coast', name: '银湾海岸', labels: ['港口'], is_geographic: true, parent: '' },
    ],
  };
  const screenshotLoc = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-艾瑟尼亚省-艾瑟嘉德-商业区-金狮商会分部仓库外侧';
  assert.equal(resolveRegionText(screenshotLoc, treeWalkGeo).name, '艾瑟嘉德');
  assert.equal(resolveRegionText('阿斯塔利亚大陆金狮东岸-奥古斯提姆帝国-艾瑟尼亚省-艾瑟嘉德-商业区', treeWalkGeo).name, '艾瑟嘉德');
  assert.equal(resolveRegionText('奥古斯提姆帝国-东境山林区-艾瑟尼亚省-艾瑟嘉德', treeWalkGeo).key, 'aesgard');
  assert.equal(resolveRegionText('红丘省-东境山林区-枯木林中', treeWalkGeo).name, '红丘省');
  assert.equal(resolveRegionText('奥古斯提姆帝国-艾瑟尼亚省-星月镇-商业区-仓库', treeWalkGeo).name, '星月镇');
  assert.equal(resolveRegionText('银湾海岸-星月镇', treeWalkGeo).name, '银湾海岸', 'labels 为港口的聚落不得因名称含海岸而回退成未收录镇');

  const fourDummy = [
    { id: 'q1', 类别: '剧情任务', 等级: 'C', 标题: '仓库巡检', 预期收益: ['金币 ×10'] },
    { id: 'q2', 类别: '本地主线', 等级: 'D', 标题: '街道巡防', 预期收益: ['金币 ×10'] },
    { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '清点货箱', 预期收益: ['金币 ×10'] },
    { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '整理账簿', 预期收益: ['金币 ×10'] },
  ];
  const treeStay = renderEjs(
    {
      世界: { 地点: screenshotLoc, 时间: '复兴纪元488年-3月-15日-周一-12:30' },
      事件: { 任务情报板: { 区域键: 'aesgard', 区域: '艾瑟嘉德', 列表: fourDummy } },
    },
    { chat: chat2, lastUserMessageId: 1, geoData: treeWalkGeo, source: updateSrc },
  );
  assert.match(treeStay, /本轮指令（艾瑟嘉德｜.*同区域常规停留/);
  assert.doesNotMatch(treeStay, /跨区域迁移|金狮镇|金狮商会分部仓库外侧|商业区/);

  // 世界书端对照验证：银湾海岸（港口标签）不误跳星月镇；未收录星月镇正常落定
  const coastEjs = renderEjs(
    {
      世界: { 地点: '银湾海岸-星月镇', 时间: '复兴纪元488年-3月-15日' },
      事件: { 任务情报板: { 区域键: 'silver_coast', 区域: '银湾海岸', 列表: fourDummy } },
    },
    { chat: chat2, lastUserMessageId: 1, geoData: treeWalkGeo, source: updateSrc },
  );
  assert.match(coastEjs, /本轮指令（银湾海岸｜.*同区域常规停留/);
  assert.doesNotMatch(coastEjs, /跨区域迁移|星月镇/);

  const starEjs = renderEjs(
    { 世界: { 地点: '奥古斯提姆帝国-艾瑟尼亚省-星月镇-商业区-仓库', 时间: '复兴纪元488年-3月-15日' }, 事件: {} },
    { chat: chat2, lastUserMessageId: 1, geoData: treeWalkGeo, source: updateSrc },
  );
  assert.match(starEjs, /本轮指令（星月镇｜/);

  // 2) _isIsolatedLoc 复合聚落与地下封闭空间判定
  const makeIsoStat = (loc) => ({
    世界: { 地点: loc, 时间: '复兴纪元488年-6月-12日' },
    任务列表: { 秘银争锋: { 状态: '进行中', 进展: '[6月-10日] 进行中' } },
    事件: {
      任务情报板: {
        区域键: '白港镇',
        区域: '白港镇',
        更新日: '复兴纪元488年-6月-11日',
        曾接取: ['q_iso'],
        列表: [{ id: 'q_iso', 类别: '本地主线', 等级: 'C', 标题: '秘银争锋', 真相: '【多方竞速】公开抢单', 预期收益: ['稀有器 ×1', '金币 ×200'] }],
      },
    },
  });
  for (const pubLoc of ['白港镇-北郊-森林村', '荒野商队驿站', '雪原镇', '孤岛港']) {
    const up = renderEjs(makeIsoStat(pubLoc), { chat: chat2, lastUserMessageId: 1, source: updateSrc });
    assert.match(up, /当前环境参考：常规区域/, `${pubLoc} 应判定为常规可流通聚落`);
    assert.match(up, /｜本步失效（/, `${pubLoc} 应生成公开本步失效提示`);
    assert.doesNotMatch(up, /当前环境参考：疑似与外界隔绝的区域/, `${pubLoc} 不得落入隔绝分支`);
  }
  for (const isoLoc of ['雾晶港-地下水渠', '王都-暗牢', '铁炉堡-旧城区-地牢']) {
    const up = renderEjs(makeIsoStat(isoLoc), { chat: chat2, lastUserMessageId: 1, source: updateSrc });
    assert.match(up, /当前环境参考：疑似与外界隔绝的区域/, `${isoLoc} 应判定为与外界隔绝区域`);
    assert.match(up, /｜隔绝暂存Patch：/, `${isoLoc} 应提供隔绝暂存Patch`);
  }

  // 3) 含 " / \ 与前后空白 rawKey 的 JSON Patch 可合法 JSON.parse，且 0 有效收益剧情演进不出 失效Patch 误导
  const escStat = {
    世界: { 地点: '雾晶港-广场', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '零收益线': { 状态: '进行中', 进展: '[6月-10日] 久未推进。' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-20日',
        曾接取: ['零收益线'],
        列表: {
          ' key/with"quote\\and_space ': {
            id: 'q"slash/id\\1',
            类别: '剧情任务',
            等级: 'B',
            标题: '零收益线',
            真相: '【已兑现零剩】仅剧情推进',
            预期收益: [],
          },
          q_fill1: { id: 'q_fill1', 类别: '本地主线', 等级: 'C', 标题: '填充主线A', 预期收益: ['金币 ×50'] },
          q_fill2: { id: 'q_fill2', 类别: '支线任务', 等级: 'D', 标题: '填充支线B', 预期收益: ['金币 ×10'] },
          q_fill3: { id: 'q_fill3', 类别: '支线任务', 等级: 'D', 标题: '填充支线C', 预期收益: ['金币 ×10'] },
        },
      },
    },
  };
  const escUpd = renderEjs(escStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.match(escUpd, /本轮指令.*推进/, '应准确命中 advance 剧情演进模式');
  assert.doesNotMatch(escUpd, /预抽定的 `本步失效`|｜本步失效|｜失效Patch：/, '0 有效收益剧情演进不应输出预抽定本步失效或失效Patch 要求');
  const removePatchMatch = escUpd.match(/完结移出：(\{[^\n]+\})/);
  assert.ok(removePatchMatch, '应包含带转义 rawKey 的 完结移出 JSON Patch');
  assert.doesNotThrow(() => {
    const parsed = JSON.parse(removePatchMatch[1]);
    assert.equal(parsed.op, 'remove');
    assert.equal(parsed.path, '/事件/任务情报板/列表/ key~1with"quote\\and_space ');
  });

  // 4) 前端修复源码契约（移动端顶栏 2 行隐藏副标、FAB 挂载前定位禁用首帧滑入、panel/runtime 回执重试与切聊天代次护栏）
  const panelCss = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  const fabJs = fs.readFileSync(path.join(__dirname, 'src/fab.js'), 'utf8');
  const panelJs = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  const runtimeJs = fs.readFileSync(path.join(__dirname, 'src/runtime.js'), 'utf8');
  assert.match(panelCss, /\.qh-top-sub,\s*\n\s*\.qh-top-close-text\s*\{\s*display:\s*none;/);
  assert.match(fabJs, /btn\.style\.transition\s*=\s*'none'[\s\S]*?placeFromSaved\(\)[\s\S]*?doc\.body\.append\(btn\)/);
  assert.match(panelJs, /chatEpoch/);
  assert.match(panelJs, /receiptMarkGen/);
  assert.match(panelJs, /tailMesDigest/);
  assert.match(runtimeJs, /forceResetReceiptAttempt:\s*true/);

  // 5) 跨修饰词前缀的任务日记核心词匹配与隔绝环境 竞速暂存 防泄密（隔绝留白）
  const sequelCoreStat = {
    世界: { 地点: '艾尔登大陆-黑石地下城', 时间: '复兴纪元488年-6月-11日' },
    任务列表: {
      '圣银匣·暗账追查': { 状态: '进行中', 进展: '[6月-11日] 已追至地城门口。' },
      '秘银争锋': { 状态: '进行中', 进展: '[6月-10日] 进行中。' },
    },
    事件: {
      任务情报板: {
        区域键: '黑石地下城',
        区域: '黑石地下城',
        更新日: '复兴纪元488年-6月-11日',
        竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '复兴纪元488年-6月-11日', 待失效: [1], 待揭晓风声: ['昨夜北门有人急租快船'] } },
        任务日记: [
          { id: 'd_orig', 任务id: 'q_silver_old', 标题: '失窃的圣银匣', 日期: '6月-10日', 正文: '先前的案情' },
          { id: 'd_gen', 任务id: 'q_gen_old', 标题: '港口调查事件', 日期: '6月-10日', 正文: '港口的事' },
        ],
        列表: [
          { id: 'q_s2', 类别: '本地主线', 等级: 'B', 标题: '【假象余震二段】圣银匣·暗账追查', 预期收益: ['金币 ×100'] },
          { id: 'q_race', 类别: '本地主线', 等级: 'C', 标题: '秘银争锋', 真相: '【多方竞速】公开抢单', 预期收益: ['金币 ×100'] },
          { id: 'q_nohit', 类别: '支线任务', 等级: 'D', 标题: '商队调查事件', 预期收益: ['金币 ×20'] },
        ],
      },
    },
  };
  const stCore = readState(sequelCoreStat);
  assert.equal(stCore.questBoard.items[0].diaryIndex, 0, '圣银匣·暗账追查 应通过核心词 圣银匣 命中 失窃的圣银匣 日记');
  assert.equal(stCore.questBoard.items[2].diaryIndex, -1, '纯通用词缀 调查事件 不得与 港口调查事件 误撞');
  const coreUpd = renderEjs(sequelCoreStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.match(coreUpd, /"op":"insert","path":"\/事件\/任务情报板\/任务日记\/0\/续篇"/);
  const plotSrc = dual.entries['0'].content;
  const isoPlot = renderEjs(sequelCoreStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  assert.equal((isoPlot.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.match(isoPlot, /隔绝留白:/, '存在 竞速暂存 且处于隔绝地城时 plot 应注入 隔绝留白 防透出变量内风声');
  assert.doesNotMatch(isoPlot, /昨夜北门有人急租快船/, '隔绝地城内 plot 不应回显 待揭晓风声 原文');
  assert.doesNotMatch(isoPlot, /井口传闻|暂存中暂存/, '隔绝留白语体应保持中性标准书面语');
  const isoAll = renderEjs(sequelCoreStat, { chat: chat2, lastUserMessageId: 1 });
  assert.match(isoAll, /  隔绝留白:/, '单条目 all 模式在隔绝地城且存在 竞速暂存（即使本轮未到竞速演化）也应注入 隔绝留白');
  assert.doesNotMatch(isoAll, /井口传闻|暂存中暂存/);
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

test('红丘省↔风车镇直属省镇同区延续细化 + 纯任务列表（剧情同步）移除自动补全回执', () => {
  const redhillGeo = {
    places: [
      { id: 'augustium_empire', name: '奥古斯提姆帝国', is_geographic: true, parent: '' },
      { id: 'redhill_province', name: '红丘省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'windmill_town', name: '风车镇', labels: ['城镇'], is_geographic: true, parent: 'redhill_province' },
      { id: 'evening_forest_city', name: '暮林城', labels: ['城镇'], is_geographic: true, parent: 'redhill_province' },
      { id: 'aesnia_province', name: '艾瑟尼亚省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'whitestone_town', name: '白石镇', labels: ['城镇'], is_geographic: true, parent: 'aesnia_province' },
      { id: 'whitestone_abbey', name: '白石修道院', labels: ['修道院'], is_geographic: true, parent: 'whitestone_town' },
      { id: 'nosgard', name: '诺斯加德联盟', labels: ['联盟'], is_geographic: true, parent: '' },
      { id: 'cloudrest_basin', name: '云息盆地', labels: ['地块'], is_geographic: true, parent: 'nosgard' },
      { id: 'white_sun_city', name: '白曜城', labels: ['城镇'], is_geographic: true, parent: 'cloudrest_basin' },
      { id: 'solentis', name: '索伦蒂斯王国', labels: ['王国'], is_geographic: true, parent: '' },
      { id: 'serelia', name: '赛瑞利亚', labels: ['自治区'], is_geographic: true, parent: 'solentis' },
      { id: 'celestial_theater', name: '苍籁剧场', labels: ['剧场'], is_geographic: true, parent: 'serelia' },
    ],
  };
  const locWindmill = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-风车镇-东区南侧-风车镇冒险者公会分部大厅';
  const locProvinceWild = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-南缘麦田橡木林缘';
  const locEveningForest = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-暮林城-西门';

  const rWindmill = resolveRegionText(locWindmill, redhillGeo);
  const rProvince = resolveRegionText(locProvinceWild, redhillGeo);
  const rEvening = resolveRegionText(locEveningForest, redhillGeo);
  assert.equal(rWindmill.name, '风车镇');
  assert.equal(rProvince.name, '红丘省');

  // 1) 板上为父省红丘省，进入直属下级风车镇：判定同区延续（不提示旧情报、不洗板），无 geoData 也兼容
  assert.equal(isDirectProvinceChild(rWindmill, 'redhill_province', '红丘省', redhillGeo), true);
  assert.equal(sameRegion(rWindmill, 'redhill_province', '红丘省', redhillGeo), true);
  assert.equal(sameRegion(resolveRegionText(locWindmill), '红丘省', '红丘省'), true);
  // 外国地块/自治区大区普适性：云息盆地↔白曜城、赛瑞利亚(自治区)↔苍籁剧场均同区延续，但城镇↔下级地标(白石镇↔白石修道院)仍保持换区
  assert.equal(sameRegion(resolveRegionText('诺斯加德联盟-云息盆地-白曜城', redhillGeo), 'cloudrest_basin', '云息盆地', redhillGeo), true);
  assert.equal(sameRegion(resolveRegionText('诺斯加德联盟-云息盆地-白曜城'), '云息盆地', '云息盆地'), true);
  assert.equal(sameRegion(resolveRegionText('索伦蒂斯王国-赛瑞利亚-苍籁剧场', redhillGeo), 'serelia', '赛瑞利亚', redhillGeo), true);
  assert.equal(sameRegion(resolveRegionText('奥古斯提姆帝国-艾瑟尼亚省-白石镇-白石修道院', redhillGeo), 'whitestone_town', '白石镇', redhillGeo), false);
  // 出镇到红丘省野外：不误判跨区；前往同省另一城市暮林城：正常换区
  assert.equal(sameRegion(rProvince, 'windmill_town', '风车镇', redhillGeo), true);
  assert.equal(sameRegion(rEvening, 'windmill_town', '风车镇', redhillGeo), false);

  const provinceBoardStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-12:15' },
    事件: {
      任务情报板: {
        区域键: 'redhill_province',
        区域: '红丘省',
        更新日: '复兴纪元488年-9月-2日',
        余波: { 红丘省: ['[绿]【秋酿时节】风车镇麦酒销路旺盛'] },
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'C', 标题: '清剿南缘袭羊魔狼群', 预期收益: ['金币 ×100'] }],
      },
    },
  };
  const qbView = readState(provinceBoardStat, { geoData: redhillGeo }).questBoard;
  assert.equal(qbView.regionChanged, false);
  assert.equal(qbView.aftermath.local.length, 1);

  // 世界书侧也不触发 relocate 洗板，且日记规则明确含变形/宠物同行第一人称
  const chat2 = [{ is_user: false, mes: '前文' }, { is_user: true, mes: '入镇交接' }];
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updOut = renderEjs(provinceBoardStat, { chat: chat2, lastUserMessageId: 1, geoData: redhillGeo, source: dual.entries['1'].content });
  assert.doesNotMatch(updOut, /已跨区域迁入|旧情报/);

  // 后台静默把粗粒度省名细化为具体下级镇（保留全部任务），此后前往暮林城可准确识别换区
  assert.equal(hasPendingMaintenance(provinceBoardStat, { geoData: redhillGeo }), true);
  const refined = maintainQuestBoard(provinceBoardStat, { geoData: redhillGeo });
  assert.equal(refined.stat.事件.任务情报板.区域, '风车镇');
  assert.equal(refined.stat.事件.任务情报板.区域键, 'windmill_town');
  assert.equal(refined.stat.事件.任务情报板.列表.length, 1);
  assert.equal(hasPendingMaintenance(refined.stat, { geoData: redhillGeo }), false);

  // 2) 纯原版 /任务列表（「剧情同步」未上墙）支线被 AI 直接 remove 结算后，自动补全待阅结案回执
  const prevFormalStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-11:15' },
    任务列表: {
      '采收晨露甜酒花与清路（个人）': {
        状态: '进行中',
        简介: 'D级委托，随米莉安采收两袋甜酒花送往风味酒馆后门验收领赏。',
        奖励: '650Z 帝冕币、风味陈酿麦酒',
        进展: '[9月-2日] 已采满甜酒花抵达东门外',
      },
    },
    事件: {
      任务情报板: {
        区域键: 'windmill_town',
        区域: '风车镇',
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'C', 标题: '清剿南缘袭羊魔狼群', 预期收益: ['金币 ×100'] }],
      },
    },
  };
  const curAfterRemoveStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-12:15' },
    任务列表: {},
    事件: prevFormalStat.事件,
  };
  assert.equal(hasPendingMaintenance(curAfterRemoveStat, { historyStats: [curAfterRemoveStat, prevFormalStat], geoData: redhillGeo }), true);
  const settledRes = maintainQuestBoard(curAfterRemoveStat, {
    historyStats: [curAfterRemoveStat, prevFormalStat],
    chatCount: 2,
    geoData: redhillGeo,
  });
  const settledState = readState(settledRes.stat, { geoData: redhillGeo });
  assert.equal(settledState.questBoard.receipts.length, 1);
  assert.equal(settledState.questBoard.unreadReceiptCount, 1);
  assert.equal(settledState.questBoard.receipts[0].title, '采收晨露甜酒花与清路（个人）');
  assert.equal(settledState.questBoard.receipts[0].outcome, 'done');
  assert.equal(settledState.questBoard.receipts[0].rank, 'D');
  assert.equal(settledState.questBoard.receipts[0].rewards.every((rw) => rw.claimed), true);
  assert.equal(hasPendingMaintenance(settledRes.stat, { historyStats: [curAfterRemoveStat, prevFormalStat], geoData: redhillGeo }), false);

  // 世界书日记规则包含宠物/变形同行提示
  const petDiaryStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-12:15' },
    任务列表: prevFormalStat.任务列表,
    事件: prevFormalStat.事件,
  };
  const petUpd = renderEjs(petDiaryStat, { chat: chat2, lastUserMessageId: 1, geoData: redhillGeo, source: dual.entries['1'].content });
  assert.match(petUpd, /变形、宠物或伪装身份同行或见证/);

  // 3) 静态审查加固：简介含「失败」不误判已失败、同槽位 claimed/lost 冲突时以 claimed 为准、无 key 细化不残留旧省键死循环
  const auditHardeningStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-09月-02日-星期二-13:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: 'redhill_province',
        区域: '红丘省',
        已兑现: { q_clash: [1] },
        已失效: { q_clash: [1] },
        列表: [],
      },
    },
  };
  const prevWithClash = {
    世界: auditHardeningStat.世界,
    任务列表: { '护送失败者的商队': { 状态: '已完成', 进展: '[9月-2日] 已平安护送抵达风车镇' } },
    事件: {
      任务情报板: {
        区域键: 'redhill_province',
        区域: '红丘省',
        列表: [{ id: 'q_clash', 类别: '本地主线', 等级: 'C', 标题: '护送失败者的商队', 简介: '一名失败商人委托的普通护送', 预期收益: ['护符 ×1'] }],
      },
    },
  };
  const clashRes = maintainQuestBoard(auditHardeningStat, { historyStats: [auditHardeningStat, prevWithClash], geoData: redhillGeo });
  const clashState = readState(clashRes.stat, { geoData: redhillGeo });
  assert.equal(clashState.questBoard.receipts[0].outcome, 'done');
  assert.equal(clashState.questBoard.receipts[0].rewards[0].claimed, true);
  assert.equal(clashState.questBoard.receipts[0].rewards[0].lost, false);
  // 即使无 geoData、仅靠文本路径「红丘省-风车镇」细化时 region.key 为 normGeo('风车镇')，且再无 geoData 下不循环
  assert.equal(hasPendingMaintenance(clashRes.stat, { historyStats: [auditHardeningStat, prevWithClash], geoData: redhillGeo }), false);

  const rootProvGeo = {
    places: [
      { id: 'prov_root', name: '红丘省', labels: ['行省'], is_geographic: true, parent: '' },
      { id: 'windmill_only', name: '风车镇', labels: ['城镇'], is_geographic: true, parent: 'prov_root' },
    ],
  };
  assert.equal(isDirectProvinceChild({ key: 'windmill_only', name: '风车镇', raw: '风车镇' }, 'prov_root', '红丘省', rootProvGeo), true);
});

test('移动端 / TauriTavern 兼容：多层嵌套爬升顶层窗口、iframe !important 防坍缩、祖先 zoom 与安全区兜底', () => {
  // 1) 多层嵌套同源 iframe 爬升至最顶层可访问窗口，遇到跨源 getter 抛错时安全停在当前最高层
  const crossOriginParent = {};
  Object.defineProperty(crossOriginParent, 'document', {
    get() { throw new Error('SecurityError: cross-origin'); },
  });
  Object.defineProperty(crossOriginParent, 'tavern_events', {
    get() { throw new Error('SecurityError: cross-origin'); },
  });
  const topWin = { parent: crossOriginParent, document: { nodeType: 9 } };
  const midWin = { parent: topWin, document: { nodeType: 9 } };
  const leafWin = { parent: midWin, document: { nodeType: 9 } };
  assert.equal(resolveHostWindow(leafWin), topWin);
  assert.equal(readSafeProp(crossOriginParent, 'tavern_events'), undefined);

  // 2) FRAME_STYLE 与 FRAME_HOST_CSS 带 !important 全屏定位、视口尺寸、独立变换与可见性保护
  assert.match(FRAME_STYLE, /width:100vw!important;width:100dvw!important/);
  assert.match(FRAME_STYLE, /height:100vh!important;height:100dvh!important/);
  assert.match(FRAME_STYLE, /max-width:none!important;max-height:none!important/);
  assert.match(FRAME_STYLE, /transform:none!important;scale:none!important;translate:none!important;rotate:none!important/);
  assert.match(FRAME_STYLE, /zoom:1!important;contain:none!important;visibility:visible!important;opacity:1!important/);
  assert.match(FRAME_HOST_CSS, /100dvw\s*!important/);
  assert.match(FRAME_HOST_CSS, /100dvh\s*!important/);
  assert.match(FRAME_HOST_CSS, /max-width:\s*none\s*!important/);
  assert.match(FRAME_HOST_CSS, /scale:\s*none\s*!important/);

  // 3) 模拟 300×150 坍缩 + 祖先 zoom 叠乘 + visualViewport 缩放推起
  const byId = new Map();
  const makeStyle = () => {
    const props = new Map();
    return {
      setProperty(k, v, prio = '') {
        props.set(String(k).toLowerCase(), { value: String(v), prio: String(prio || '') });
      },
      getPropertyValue(k) { return props.get(String(k).toLowerCase())?.value || ''; },
      getPropertyPriority(k) { return props.get(String(k).toLowerCase())?.prio || ''; },
    };
  };
  const makeNode = (tag) => ({
    tagName: tag,
    id: '',
    textContent: '',
    isConnected: true,
    style: makeStyle(),
    append(...nodes) {
      for (const n of nodes) {
        n.isConnected = true;
        if (n.id) byId.set(n.id, n);
      }
    },
  });
  const doc = {
    head: makeNode('HEAD'),
    documentElement: makeNode('HTML'),
    body: makeNode('BODY'),
    createElement: (tag) => makeNode(tag.toUpperCase()),
    getElementById: (id) => byId.get(id) ?? null,
  };
  const styleEl = ensureFrameHostStyle(doc);
  assert.ok(styleEl);
  assert.equal(doc.getElementById(FRAME_STYLE_ID), styleEl);

  let zoomFactor = 1;
  let offsetX = 12;
  let offsetY = 24;
  const iframe = makeNode('IFRAME');
  iframe.id = FRAME_ID;
  iframe.getBoundingClientRect = () => {
    const w = iframe.style.getPropertyValue('width');
    const h = iframe.style.getPropertyValue('height');
    const leftVal = iframe.style.getPropertyValue('left');
    const topVal = iframe.style.getPropertyValue('top');
    const baseW = w.endsWith('px') ? parseFloat(w) : 300;
    const baseH = h.endsWith('px') ? parseFloat(h) : 150;
    const cssLeft = leftVal.endsWith('px') ? parseFloat(leftVal) : 0;
    const cssTop = topVal.endsWith('px') ? parseFloat(topVal) : 0;
    return {
      width: baseW * zoomFactor,
      height: baseH * zoomFactor,
      left: (offsetX + cssLeft) * zoomFactor,
      top: (offsetY + cssTop) * zoomFactor,
    };
  };
  const win = {
    innerWidth: 378,
    innerHeight: 820,
    CSS: { supports: () => true },
    visualViewport: { width: 378, height: 820, scale: 1, offsetLeft: 0, offsetTop: 0 },
  };

  setFrameVisible(iframe, true);
  assert.equal(iframe.style.getPropertyValue('display'), 'block');
  assert.equal(iframe.style.getPropertyPriority('display'), 'important');

  // 3a) 普通 300x150 坍缩与位移自愈
  syncFrameBox(win, doc, iframe);
  assert.equal(iframe.style.getPropertyValue('width'), '378px');
  assert.equal(iframe.style.getPropertyValue('height'), '820px');
  assert.equal(iframe.style.getPropertyValue('left'), '-12px');
  assert.equal(iframe.style.getPropertyValue('top'), '-24px');

  // 3b) 祖先 html { zoom: 1.25 } 下自动反算 302x656 px，使渲染尺寸精确回归 378x820
  zoomFactor = 1.25;
  offsetX = 0;
  offsetY = 0;
  syncFrameBox(win, doc, iframe);
  assert.equal(iframe.style.getPropertyValue('width'), `${Math.round(378 / 1.25)}px`);
  assert.equal(iframe.style.getPropertyValue('height'), `${Math.round(820 / 1.25)}px`);

  // 3c) visualViewport 放大/软键盘推起产生 offsetLeft / offsetTop 时应贴齐可视化视口
  zoomFactor = 1;
  win.visualViewport = { width: 200, height: 420, scale: 1.89, offsetLeft: 80, offsetTop: 140 };
  const vvBox = readHostViewportBox(win, doc);
  assert.deepEqual(vvBox, { width: 200, height: 420, left: 80, top: 140 });
  syncFrameBox(win, doc, iframe);
  assert.equal(iframe.style.getPropertyValue('width'), '200px');
  assert.equal(iframe.style.getPropertyValue('height'), '420px');
  assert.equal(iframe.style.getPropertyValue('left'), '80px');
  assert.equal(iframe.style.getPropertyValue('top'), '140px');

  setFrameVisible(iframe, false);
  assert.equal(iframe.style.getPropertyValue('display'), 'none');

  // 4) 源码接入、安全区 CSS、远程加载壳多层爬升校验
  const runtimeJs = fs.readFileSync(path.join(__dirname, 'src/runtime.js'), 'utf8');
  const hostJs = fs.readFileSync(path.join(__dirname, 'src/host.js'), 'utf8');
  const panelCss = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  const remoteLoader = buildRemoteLoaderCode('main');
  assert.match(hostJs, /resolveHostWindow/);
  assert.match(runtimeJs, /ensureFrameHostStyle\(doc\)/);
  assert.match(runtimeJs, /readSafeProp/);
  assert.match(runtimeJs, /syncFrameBoxElement\(win,\s*doc,\s*frame\)/);
  assert.match(runtimeJs, /\(doc\.documentElement\s*\|\|\s*doc\.body\)\.append\(el\)/);
  assert.match(runtimeJs, /visualViewport\.addEventListener\('scroll'/);
  assert.match(panelCss, /safe-area-inset-top/);
  assert.match(panelCss, /safe-area-inset-left/);
  assert.match(panelCss, /safe-area-inset-right/);
  assert.match(remoteLoader, /while\s*\(true\)/);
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
  const initRaceSamples = Array.from({ length: 36 }, (_, d) => renderEjs({
    世界: { 地点: `铁炉堡_${d + 1}`, 时间: `复兴纪元488年-6月-${(d % 28) + 1}日` },
    事件: {},
  }));
  const raceHitOut = initRaceSamples.find((s) => /本轮本地主线推荐[^\n]*【多方竞速】/.test(s));
  assert.ok(raceHitOut, '轮盘采样内应可抽中【多方竞速】');
  assert.match(raceHitOut, /通常 3~10 天/);
  const initGen = initRaceSamples[0];
  for (const sample of [plotAdv, updAdv, plotRaceAdv, initGen]) {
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
  const panelJs = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  const panelCss = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  assert.match(panelJs, /cancelQuestRescan/);
  assert.match(panelJs, /取消预约重扫/);
  assert.match(panelCss, /\.qh-btn--seal\.is-pending/);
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

  // 2) rewardDisplay 经济降档与估值括号防污染：C~S 级剧情第 1 栏可+1档、本地主线不升档、中坚降 1 档、括号内 (估值: 400Z) 不漏显且不误判货币
  assert.equal(cleanRewardDisplayText('优良秘银短匕（估值: 400Z） ×1'), '优良秘银短匕 ×1');
  assert.equal(classifyRewardSlot('优良秘银短匕（估值: 400Z） ×1').tier, 'uncommon');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'rare', 'C 级剧情第 1 栏可+1档至稀有');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '本地主线', rank: 'C', totalSlots: 3 }).tier, 'uncommon', 'C 级本地主线第 1 栏不升档');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'B', totalSlots: 6 }).tier, 'epic', 'B 级剧情第 1 栏可+1档');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'A', totalSlots: 6 }).tier, 'epic', 'A 级剧情中坚按原等级为史诗');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 4, category: '剧情任务', rank: 'A', totalSlots: 6 }).tier, 'rare', 'A 级剧情基础降 1 档为稀有');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '本地主线', rank: 'B', totalSlots: 3 }).tier, 'uncommon', 'B 级主线中坚降 1 档为优良');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 3, category: '本地主线', rank: 'A', totalSlots: 3 }).tier, 'uncommon', 'A 级主线基础降 2 档为优良');

  // 3) 预计算轮盘作用域隔离：剧情推荐绝不含本地专属骨架、本地推荐绝不含剧情专属骨架，且 30 组采样绝不抽空、无互斥组合
  const storyOnlyRe = /【(?:重振产业|拼图寻踪|旧案重查)】/;
  const localOnlyRe = /【(?:断后掩护|悬赏狩猎|斩首行动|珍稀采集|活体驯养|多方竞速|骗局反制|违约追讨|协同守防)】/;
  for (let d = 1; d <= 15; d += 1) {
    const out = renderEjs({
      世界: { 地点: '雾晶港', 时间: `复兴纪元488年-7月-${d}日` },
      事件: {},
    }, { source: updateSrc });
    const line = out.split('\n').find((l) => l.includes('骨架与词条:')) || '';
    const [storyPart = '', localPart = ''] = line.split('｜本轮本地主线推荐（一半单微词条、一半纯骨架）：');
    assert.ok(storyPart.includes('本轮剧情推荐：') && localPart.length > 0);
    assert.doesNotMatch(storyPart, localOnlyRe, '剧情推荐池不得出现本地主线专属骨架');
    assert.doesNotMatch(localPart, storyOnlyRe, '本地主线推荐池不得出现剧情专属骨架');
    const localClean = localPart.split('（如果推荐组合')[0];
    const localCombos = localClean.split(/；(?=【)/);
    assert.equal(localCombos.length, 2, '本地主线应提供 2 组推荐');
    const pureCount = localCombos.filter((c) => c.includes('纯骨架，不附加微词条')).length;
    const microCount = localCombos.filter((c) => c.includes('＋[')).length;
    assert.equal(pureCount, 1, '本地主线推荐应恰好 1 组纯骨架（0 微词条）');
    assert.equal(microCount, 1, '本地主线推荐应恰好 1 组带 1 个微词条');
    assert.doesNotMatch(out, /大区声望|当地声望人情|须[留封择交写给]|虽可|平事|硬打|硬扛|硬撑|打完即走|全拿|踩罚则|罚则则|降冷(?![却])|B\+|禁成品|禁技能书|禁声望|均禁止|主患|另法|活棋|打卡|按头|暗坑|明说|摊明|摆到台面|堵死|亮明|利落|照面|活口|扣栏/);
    assert.match(out, /禁止生成「唯一」品质及声望、经验、积分等虚构数值/);
    assert.match(out, /D 级（含全部支线与本地主线）全栏最高普通，禁止放入武器、防具（含鞋靴、护具与防具部件）、饰品与图纸/);
    assert.match(out, /D~B 级任务一律禁止发放技能书/);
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
  assert.match(plotActive, /【旧案重查】/);
  assert.match(plotActive, /【协同守防】/);
  const s1PlotLine = plotActive.split('\n').find((l) => l.includes('[q_s1｜')) || '';
  const l1PlotLine = plotActive.split('\n').find((l) => l.includes('[q_l1｜')) || '';
  assert.doesNotMatch(s1PlotLine, /幕后真相：[^｜]*(?:\[活捉审问\]|\[核实真伪\])/, '幕后真相中应剥离微词条标签改由行末内联位注入');
  assert.match(s1PlotLine, /｜机制门槛（未满足按普通完成划除第 1 栏）：\[核实真伪\].*\[活捉审问\]/);
  assert.match(l1PlotLine, /｜机制门槛（未满足按普通完成划除第 1 栏）：\[控制损失\]/);
  assert.doesNotMatch(l1PlotLine, /假象余震|余震引信|空蚀/, '一阶段假象余震仍须对 plot 侧严格盲演');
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

  // 6) 已过期引信不阻塞新余震槽位（_isLeadActive 过滤过期项）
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
  assert.match(expiredLeadInitOut, /稀缺伏笔槽/, '已过期引信不应阻塞冷却归零后的稀缺伏笔槽');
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
  assert.match(activePlot, /门槛前置告知:/);
  assert.match(activePlot, /不得设为未提前告知的隐性条件/);
  assert.match(activePlot, /正在跨城赶路前往新目标地/);
  assert.match(activePlot, /跨城多方动态博弈/);
  assert.match(activePlot, /动态刷新/);
  assert.match(activeAll, /门槛前置告知:/, '单条目 all 模式同样应按需注入门槛前置告知');
  assert.match(activeUpd, /仅 `剧情任务` 跨地进入新阶段更新 `地点`，或 `剧情任务`\/`本地主线` 进入明确截止节点补写\/刷新 `时限` 时，按已有键 `replace`、缺失键 `insert` 同步更新/);
  assert.match(activeUpd, /正在跨城前往目标地/, 'update 侧剧情演进核对应同步跨城前往目标地豁免');
  assert.doesNotMatch(activePlot, /活棋|打卡|按头|暗坑|明说|摊明|摆到台面|堵死|亮明|利落|照面|活口|扣栏/);
  assert.doesNotMatch(activeUpd, /活棋|打卡|按头|暗坑|明说|摊明|摆到台面|堵死|亮明|利落|照面|活口|扣栏/);

  // 3) 前端源码契约：仅 6 栏剧情任务渲染 1+2+3 金字塔与「★ 圆满奖励」通栏横幅，亮暗主题与响应式齐全
  const panelJsSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  const panelViewsSrc = fs.readFileSync(path.join(__dirname, 'src/panelViews.js'), 'utf8');
  const panelCssSrc = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  assert.match(panelJsSrc, /renderQuestRewardsBox/);
  assert.match(panelViewsSrc, /const isStoryPyramid = item\.category === '剧情任务' && rewardItems\.length === 6 && !item\.fromFormalOnly;/);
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

test('前端代码审查全回归：1+2+3 金字塔真实 DOM/点击交互、普通完成回执/日记、余震留种边界与清洗反例', async () => {
  const { renderQuestRewardsBox, renderReceiptsStrip, renderDiaryView } = await import('./src/panelViews.js');
  const { REWARD_DISPLAY_MODES, cleanRewardDisplayText, classifyRewardSlot } = await import('./src/rewardDisplay.js');
  const { questBoardState, stripQuestBackendTags, stripTaskTitle } = await import('./src/state.js');
  const { cycleQuestRewardState, sweepClosedQuests } = await import('./src/actions.js');

  // 迷你真实 DOM stub（支持节点树、属性、事件派发与遍历查询）
  const makeFakeDom = () => {
    const createNode = (tag) => {
      const node = {
        tagName: String(tag).toUpperCase(),
        className: '',
        attrs: {},
        children: [],
        listeners: {},
        disabled: false,
        value: '',
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k]; },
        addEventListener(evt, fn) {
          (this.listeners[evt] ||= []).push(fn);
        },
        click() {
          for (const fn of (this.listeners.click || [])) fn({ target: this, currentTarget: this });
        },
        appendChild(child) {
          if (child) this.children.push(child);
          return child;
        },
        append(...nodes) {
          for (const n of nodes) if (n) this.children.push(n);
        },
        get textContent() {
          return this.children.map((c) => (typeof c === 'string' ? c : (c.nodeType === 3 ? c.data : c.textContent))).join('');
        },
      };
      return node;
    };
    const walk = (root, pred, out = []) => {
      if (!root || typeof root === 'string' || root.nodeType === 3) return out;
      if (pred(root)) out.push(root);
      for (const ch of (root.children || [])) walk(ch, pred, out);
      return out;
    };
    const hasCls = (n, cls) => String(n.className || '').split(/\s+/).includes(cls);
    const doc = {
      createElement: createNode,
      createTextNode: (s) => ({ nodeType: 3, data: String(s) }),
    };
    return { doc, walk, hasCls };
  };

  const prevDoc = globalThis.document;
  const { doc, walk, hasCls } = makeFakeDom();
  globalThis.document = doc;
  try {
    // 1) 6 栏剧情任务：盲盒模式 1+2+3 金字塔三态与 revealedList 顺序 01→06
    const storyItem = {
      id: 'q_s6',
      category: '剧情任务',
      rank: 'B',
      title: '沉锚之匣',
      accepted: true,
      fromFormalOnly: false,
      expectedSlots: 6,
      rewardItems: [
        { slot: 1, text: '史诗潮汐稳流戒 ×1', claimed: false, lost: false },
        { slot: 2, text: '优良封链铜屑 ×2', claimed: true, lost: false },
        { slot: 3, text: '优良行会许可 ×1', claimed: false, lost: true },
        { slot: 4, text: '帝国银币 ×50000Z', claimed: true, lost: false },
        { slot: 5, text: '普通航海补给包 ×1', claimed: false, lost: false },
        { slot: 6, text: '普通行会引荐信 ×1', claimed: false, lost: false },
      ],
    };
    const mystBox = renderQuestRewardsBox(storyItem, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
    assert.equal(walk(mystBox, (n) => hasCls(n, 'qh-reward-pyramid') && hasCls(n, 'is-mystery')).length, 1);
    const banners = walk(mystBox, (n) => hasCls(n, 'qh-reward-perfect-banner'));
    assert.equal(banners.length, 1);
    assert.match(banners[0].textContent, /★ 圆满奖励/);
    assert.match(banners[0].textContent, /待解锁/);
    assert.equal(walk(banners[0], (n) => hasCls(n, 'qh-perfect-medal')).length, 1, '圆满奖励横幅应包含内联金勋章 SVG');
    const envGrids = walk(mystBox, (n) => hasCls(n, 'qh-quest-reward-grid') && hasCls(n, 'is-cols-5'));
    assert.equal(envGrids.length, 1, '剧情 6 栏神秘模式下方应为固定 5 列信封网格');
    assert.equal(envGrids[0].children.length, 5, '剧情 6 栏下方应承载其余 5 个信封槽位');
    assert.equal(walk(envGrids[0], (n) => hasCls(n, 'qh-env-seal-dot')).length, 2, '2 个待得槽位应带独立正圆封口印且无问号');
    assert.equal(walk(envGrids[0], (n) => hasCls(n, 'qh-env-claimed-mark')).length, 2, '2 个已得槽位应带正圆青绿对勾');
    assert.equal(walk(envGrids[0], (n) => hasCls(n, 'qh-env-lost-stamp')).length, 1, '1 个错失槽位应带斜红章「已错失」');
    const revItems = walk(mystBox, (n) => hasCls(n, 'qh-mystery-revealed-item'));
    assert.equal(revItems.length, 2, '应揭晓 2 项已兑现战利品');
    assert.match(revItems[0].textContent, /02/);
    assert.match(revItems[1].textContent, /04/);

    // 1b) 剧情第 1 栏已兑现与已错失态 DOM 文案
    const storyClaimed = { ...storyItem, rewardItems: storyItem.rewardItems.map((r) => (r.slot === 1 ? { ...r, claimed: true } : r)) };
    const claimedMyst = renderQuestRewardsBox(storyClaimed, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
    const claimedBanner = walk(claimedMyst, (n) => hasCls(n, 'qh-reward-perfect-banner'))[0];
    assert.ok(hasCls(claimedBanner, 'is-claimed'));
    assert.match(claimedBanner.textContent, /✓ 已兑现/);
    assert.match(walk(claimedMyst, (n) => hasCls(n, 'qh-mystery-revealed-item'))[0].textContent, /01/, '揭晓顺序应 01 在最前');

    const storyLost = { ...storyItem, rewardItems: storyItem.rewardItems.map((r) => (r.slot === 1 ? { ...r, lost: true } : r)) };
    const lostMyst = renderQuestRewardsBox(storyLost, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
    const lostBanner = walk(lostMyst, (n) => hasCls(n, 'qh-reward-perfect-banner'))[0];
    assert.ok(hasCls(lostBanner, 'is-lost'));
    assert.match(lostBanner.textContent, /✕ 已错失/);

    // 1c) 修改模式下顶部圆满奖励按钮点击三态循环（open -> claimed -> lost -> open）
    let editStat = {
      事件: {
        任务情报板: {
          区域键: '海风堡',
          区域: '海风堡',
          列表: [{
            id: 'q_s6',
            类别: '剧情任务',
            等级: 'B',
            标题: '沉锚之匣',
            预期收益: storyItem.rewardItems.map((r) => r.text),
          }],
        },
      },
      任务列表: { 沉锚之匣: { 状态: '进行中' } },
    };
    const renderEditAndClickSlot1 = () => {
      const curItem = questBoardState(editStat).items[0];
      const box = renderQuestRewardsBox(curItem, {
        rewardDisplayMode: REWARD_DISPLAY_MODES.PLAIN,
        questEditRewards: true,
        onCycleSlot: (qid, slotNo, title) => {
          editStat = cycleQuestRewardState(editStat, qid, slotNo, title).stat;
        },
      });
      const btn = walk(box, (n) => n.tagName === 'BUTTON' && hasCls(n, 'qh-reward-perfect-chip') && hasCls(n, 'is-editable'))[0];
      assert.ok(btn, '修改模式下顶部圆满奖励栏应为可点击按钮');
      btn.click();
      return btn;
    };
    const b1 = renderEditAndClickSlot1();
    assert.match(b1.textContent, /达成过程要求圆满结案解锁/);
    assert.deepEqual(editStat['事件']['任务情报板']['已兑现']['q_s6'], [1]);
    const b2 = renderEditAndClickSlot1();
    assert.ok(hasCls(b2, 'is-claimed'));
    assert.match(b2.textContent, /已圆满解锁兑现/);
    assert.deepEqual(editStat['事件']['任务情报板']['已失效']['q_s6'], [1]);
    const b3 = renderEditAndClickSlot1();
    assert.ok(hasCls(b3, 'is-lost'));
    assert.match(b3.textContent, /该栏已失效/);
    assert.equal(Object.keys(editStat['事件']['任务情报板']['已失效'] || {}).length, 0);

    // 1d) 隔离回归：10 栏/5 栏/空收益/fromFormalOnly 6 栏/本地主线 3 栏/支线 2 栏均不渲染金字塔
    const nonPyramidCases = [
      { ...storyItem, rewardItems: Array.from({ length: 10 }, (_, i) => ({ slot: i + 1, text: `老栏 ${i + 1}`, claimed: false, lost: false })) },
      { ...storyItem, rewardItems: storyItem.rewardItems.slice(0, 5) },
      { ...storyItem, rewardItems: [], rewards: [] },
      { ...storyItem, fromFormalOnly: true },
      { ...storyItem, category: '本地主线', rewardItems: storyItem.rewardItems.slice(0, 3) },
      { ...storyItem, category: '支线任务', rewardItems: storyItem.rewardItems.slice(0, 2) },
    ];
    for (const c of nonPyramidCases) {
      const box = renderQuestRewardsBox(c, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
      assert.equal(walk(box, (n) => hasCls(n, 'qh-reward-pyramid')).length, 0, `${c.category}/${c.rewardItems.length}/formal=${c.fromFormalOnly} 不得渲染金字塔`);
    }

    // 2) 回执与日记「普通完成 / 有憾 / 普通放弃」渲染链路
    const receiptState = questBoardState({
      事件: {
        任务情报板: {
          区域键: '灰港',
          待阅回执: [
            { id: 'r1', 标题: '防潮堤抢修', 类别: '本地主线', 等级: 'C', 终局: '普通完成', 收益: [] },
            { id: 'r2', 标题: '旧案查证', 类别: '剧情任务', 等级: 'B', 终局: '有憾结案', 收益: [] },
          ],
          任务日记: [
            { 任务id: 'd1', 标题: '防潮堤抢修', 类别: '本地主线', 区域: '灰港', 日期: '488年-5月-20日', 结局: '普通完成', 正文: '损了两车料。' },
            { 任务id: 'd2', 标题: '中途折返', 类别: '支线任务', 区域: '灰港', 日期: '488年-5月-21日', 结局: '普通放弃', 正文: '临时撤离。' },
          ],
        },
      },
    });
    assert.equal(receiptState.receipts[0].outcome, 'degraded');
    assert.equal(receiptState.receipts[0].outcomeLabel, '普通完成');
    assert.equal(receiptState.receipts[1].outcome, 'degraded');
    const stripEl = renderReceiptsStrip(receiptState.receipts);
    assert.equal(walk(stripEl, (n) => hasCls(n, 'qh-receipt-card') && hasCls(n, 'is-degraded')).length, 2);
    const diaryEl0 = renderDiaryView(receiptState, { selectedIndex: 0 });
    assert.equal(walk(diaryEl0, (n) => hasCls(n, 'qh-wax-stamp') && hasCls(n, 'is-degraded')).length, 1);
    const diaryEl1 = renderDiaryView(receiptState, { selectedIndex: 1 });
    assert.equal(walk(diaryEl1, (n) => hasCls(n, 'qh-wax-stamp') && hasCls(n, 'is-abandoned')).length, 1, '「普通放弃」应优先判为 is-abandoned');
  } finally {
    globalThis.document = prevDoc;
  }

  // 3) blockAftershock 与 buildReceiptRecord 全边界（彻底失败退板、撤销旧失效、未领第 1 栏、支线不误划）
  const baseFailBoard = {
    区域键: '灰港',
    区域: '灰港',
    曾接取: ['旧灯塔封印'],
    列表: [{
      id: 'af_fail',
      类别: '本地主线',
      等级: 'C',
      标题: '旧灯塔封印',
      真相: '【假象余震】【收容干预】｜余震引信：底座有暗裂',
      预期收益: ['核心 ×1', '中坚 ×1', '银币 ×2000Z'],
    }],
  };
  const failSwept = sweepClosedQuests(
    { 事件: { 任务情报板: JSON.parse(JSON.stringify(baseFailBoard)) }, 任务列表: {} },
    {
      chatCount: 10,
      prevStat: {
        事件: { 任务情报板: JSON.parse(JSON.stringify(baseFailBoard)) },
        任务列表: { 旧灯塔封印: { 状态: '已失败' } },
      },
    },
  ).stat;
  assert.equal(failSwept['事件']['任务情报板']['待阅回执'][0]['终局'], '已失败');
  assert.equal(failSwept['事件']['任务情报板']['导演状态'], undefined, '彻底失败且移出任务列表的一阶段假象余震严禁留种');

  // 3b) 撤销上一楼层误标的已失效后改为全额兑现 -> 允许圆满留种
  const recoveredStat = sweepClosedQuests(
    {
      事件: {
        任务情报板: {
          ...JSON.parse(JSON.stringify(baseFailBoard)),
          已兑现: { af_fail: [1, 2, 3] },
        },
      },
      任务列表: { 旧灯塔封印: { 状态: '已完成' } },
    },
    {
      chatCount: 12,
      prevStat: {
        事件: {
          任务情报板: {
            ...JSON.parse(JSON.stringify(baseFailBoard)),
            已失效: { af_fail: [1] },
          },
        },
        任务列表: { 旧灯塔封印: { 状态: '进行中' } },
      },
    },
  ).stat;
  assert.equal(recoveredStat['事件']['任务情报板']['导演状态']?.['余震冷却'], 4, '已撤销失效并全额兑现的一阶段余震应正常留种');

  // 3c) 已兑现 [2, 3] 不含第 1 栏 -> 阻断一阶段余震留种
  const missCoreSwept = sweepClosedQuests(
    {
      事件: {
        任务情报板: {
          ...JSON.parse(JSON.stringify(baseFailBoard)),
          已兑现: { af_fail: [2, 3] },
        },
      },
      任务列表: { 旧灯塔封印: { 状态: '已完成' } },
    },
    { chatCount: 12 },
  ).stat;
  assert.equal(missCoreSwept['事件']['任务情报板']['导演状态'], undefined, '缺少第 1 栏兑现的一阶段余震不得留种');

  // 3d) 支线任务状态为「普通完成」时不误划第 1 栏失效
  const sidePartialSwept = sweepClosedQuests(
    {
      事件: {
        任务情报板: {
          区域键: '灰港',
          列表: [{ id: 'sd1', 类别: '支线任务', 等级: 'D', 标题: '送盐', 预期收益: ['铜币 ×400Z', '干粮 ×2'] }],
        },
      },
      任务列表: { 送盐: { 状态: '普通完成' } },
    },
    { chatCount: 12 },
  ).stat;
  assert.notEqual(sidePartialSwept['事件']['任务情报板']['待阅回执'][0]['收益结算'][0]['状态'], 'lost', '支线任务不应因普通完成被误划第 1 栏');

  // 4) cleanRewardDisplayText 估值正则反例与前缀估值 + inferTierFromRankAndSlot 全档位
  assert.equal(cleanRewardDisplayText('古董怀表（价值连城的王室旧物） ×1'), '古董怀表（价值连城的王室旧物） ×1');
  assert.equal(cleanRewardDisplayText('商会账本（预算清单） ×1'), '商会账本（预算清单） ×1');
  assert.equal(cleanRewardDisplayText('镇潮铜铃（优良饰品） ×1'), '镇潮铜铃（优良饰品） ×1');
  assert.equal(cleanRewardDisplayText('秘银短匕（单件估值: 400Z） ×1'), '秘银短匕 ×1');
  assert.equal(cleanRewardDisplayText('火油瓶（市场估价 120Z） ×2'), '火油瓶 ×2');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'D', totalSlots: 6 }).tier, 'common');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'S', totalSlots: 6 }).tier, 'legendary');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 5, category: '剧情任务', rank: 'S', totalSlots: 6 }).tier, 'epic');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'uncommon');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 5, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'common');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '本地主线', rank: 'C', totalSlots: 3 }).tier, 'common');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 3, category: '本地主线', rank: 'S', totalSlots: 3 }).tier, 'rare');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '本地主线', rank: 'D', totalSlots: 3 }).tier, 'common');
  assert.equal(classifyRewardSlot('老核心 ×1', { slot: 1, category: '剧情任务', rank: 'A', totalSlots: 10 }).tier, 'legendary');

  // 5) 25 词白名单全覆盖 + 全/半角混写 + 空格等级标签
  const all25 = [
    '假象余震', '假象余震二段',
    '悬疑反转', '多方竞速', '灾变探索', '护送破局', '阵营调停', '骗局反制', '契约追索', '拼图寻踪', '收容干预', '防线共建', '错案翻查',
    '精密保护', '真伪查证', '隐蔽潜入', '派系制衡', '规则禁忌', '活捉问讯', '限损代价', '善后稳控', '舆论声誉', '资源调度', '契约漏洞', '择时取舍',
  ];
  for (const tag of all25) {
    assert.equal(stripQuestBackendTags(`【${tag}】示例标题`), '示例标题');
    assert.equal(stripQuestBackendTags(`[${tag}] 示例标题`), '示例标题');
  }
  assert.equal(stripTaskTitle('[B 级] 沉锚之匣'), stripTaskTitle('沉锚之匣'));
  assert.equal(stripTaskTitle('【残卷】密信'), stripTaskTitle('[残卷] 密信'));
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
  assert.match(activeStoryPlot, /各方隐秘动机与真实意图不由单方 NPC 在初次接触时全部透露/);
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
  const panelCssSrc = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  const panelJsSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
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
  assert.match(initOut, /单选 1 项，不写斜杠组合：公开告示、车队急招等明面招募选委托或悬赏，即使暗藏隐情也不改写为周旋；非公开的私下托付、黑市悬赏、查证、探索或无雇主的主动机会与突发目击按形态选悬赏、周旋、调查、探索、危机或异象/);
  assert.match(initOut, /｜(?:公开（委托\/悬赏）|公开或非公开（委托或周旋\/调查）|非公开·(?:私下接洽|传闻线索|实地异象)（[^）]+）)/);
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
  const panelCss = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  assert.match(panelCss, /\.qh-qbadge--chain\s*\{/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--chain\s*\{[^}]*#e7ceff/i, '暗色主题应使用高明度亮紫事件链徽章');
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
  const panelCssSrc = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
  const panelJsSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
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
  assert.match(plotActive, /未准备不设道具门槛/, '剧情引导条必须包含未准备不设道具门槛');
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

  assert.match(updEmptyNotes, /未建立笔记的已接取任务可结合上一轮接取经过与本轮正文，从 `c1` 起顺延并入同一 `insert` 对象/, '刚接取空笔记轮应允许结合接取经过从 c1 起补建并沿用最多 2 条上限');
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
  assert.match(updMixed, /未建立笔记的已接取任务（可结合上一轮接取经过与本轮正文）与本轮同步写入 `\/任务列表` 的接取项，各按最多 2 条从 `c1` 起顺延并入同一 `insert` 对象（未接取项不写）/, '混合轮应同时覆盖未建笔记已接取与待接取任务并统一限最多 2 条');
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

  // 2) 仅超 maxSources（本地主线 6 组来源 / 6 条，未超 10 条）：淘汰单条来源候选并永不删已核实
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
            c6: { 来源: '源6', 标签: '可删疑点', 状态: '待核实', 内容: '第 6 组来源的单条待核实' },
          },
        },
      },
    },
  };
  const srcTrim = normalizeNotesContainer(overSrcStat).stat;
  const trimmedBucket = srcTrim['事件']['任务情报板']['笔记'].q_port;
  assert.equal(Object.keys(trimmedBucket).length, 5, '仅超 maxSources 时应将来源组数裁回上限 5');
  assert.equal(trimmedBucket.c6, undefined, '应淘汰第 6 来源的待核实条目');
  for (const k of ['c1', 'c2', 'c3', 'c4', 'c5']) {
    assert.ok(trimmedBucket[k], `核心已核实物证 ${k} 不得被删`);
  }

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

test('v3.1.0 体验打磨回归：防剧透红线、接取双向收口、在板待接索引、行动笔记便签折叠、风物志胶囊收缩与渠道精简', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const antiArchaicRe = /严禁|务必|切勿|尚无|建表|笔记桶|购物清单|内鬼|黑手身份|事实接取|不拼长串/;

  // 1) 世界书：防剧透红线 + 任务接取边界双向收口 + 变量更新条极简「在板待接」纯标题索引
  const idleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q_st', 类别: '剧情任务', 等级: 'C', 标题: '老磨坊铜轴短缺', 方式: '调查', 预期收益: ['400Z'] },
          { id: 'q_m1', 类别: '本地主线', 等级: 'C', 标题: '东郊浅林酒糟抢运', 方式: '委托', 预期收益: ['300Z'] },
          { id: 'q_s1', 类别: '支线任务', 等级: 'D', 标题: '缓丘草药采集', 方式: '委托', 预期收益: ['50Z'] },
          { id: 'q_s2', 类别: '支线任务', 等级: 'D', 标题: '南边麦田夜巡', 方式: '委托', 预期收益: ['50Z'] },
        ],
      },
    },
  };
  const plotIdle = renderEjs(idleStat, { source: plotTpl });
  const updIdle = renderEjs(idleStat, { source: updTpl });
  assert.match(plotIdle, /正文、`<task_info>` 与文末行动选项（如有）只用游戏内自然表述，禁止泄露后台 `真相`、骨架名、微词条名或机制规则原话，也不把未查实的作案定性或未出现的特定证据形态提前写进委托目标、角色对话或行动选项/);
  assert.doesNotMatch(plotIdle, /选项与选项思考只按公开目标、明面局势/, '日常闲置轮不得注入单轮步幅中的选项思考细则');
  assert.doesNotMatch(updIdle, /文末行动选项|选项与选项思考/, '变量更新条不得注入行动选项规则');
  assert.match(updIdle, /明确应承、谈妥条件或已在正文对板上目标投入实际行动/);
  assert.match(updIdle, /未追问应承时不写入/);
  assert.match(updIdle, /写入时 `详情` 与 `目标` 禁止出现后台 `真相`、骨架名、微词条名、机制原话、未查实的作案定性或未出现的特定证据形态/);
  assert.match(updIdle, /默认保持未接取；正文已写入 `\/任务列表` 的新任务保持同 `标题`/);
  assert.match(updIdle, /按体量定级（常规最高 A 级，D 级禁用成品装备与图纸，D~B 级禁用技能书，禁用声望等虚构数值），补全 `id`\/`类别`（剧情任务 6 栏 \/ 本地主线 3 栏 \/ 支线任务 2 栏）\/`等级`（D~S）\/`标题`（4~10 字、禁用「与\/和\/及\/、」并列，与摘要都不泄露真相）\/`方式`（委托\/悬赏\/调查\/周旋\/探索\/危机\/异象）\/`引导`\/`地点`\/`摘要` 与 `预期收益`（按栏数写具体品类字符串数组，不用接取 `奖励` 概括句）/);
  assert.doesNotMatch(updIdle, /（不无限拔高）/, 'update 侧剧情追加不得出现孤立的（不无限拔高）括号');
  assert.match(updIdle, /正文达「接取」条件时按原标题写入 `\/任务列表`/);
  assert.match(updIdle, /在板待接（仅作原标题对照，未达「接取」条件不写入 `\/任务列表`）: \[剧情\|C\]老磨坊铜轴短缺、\[主线\|C\]东郊浅林酒糟抢运、\[支线\|D\]缓丘草药采集、\[支线\|D\]南边麦田夜巡/);
  assert.doesNotMatch(plotIdle, antiArchaicRe);
  assert.doesNotMatch(updIdle, antiArchaicRe);
  assert.doesNotMatch(updIdle, /语体: /, '日常停留轮不得注入建板语体锚定，保持 +0 Token');

  const initUpd = renderEjs({ 世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' }, 事件: {} }, { source: updTpl });
  assert.match(initUpd, /4~10 字纯任务名，优选 6~8 字，不带 `（个人\/团队）` 后缀；只取单个可见表象、核心物件或地点\/动作短语命名，禁止用「与\/和\/及\/、」串联两个对象或多层「的」字长定语，并禁止泄露后台 `真相`、幕后主使、骨架名或结论性定性词，如内应、骗局、阴谋/);
  assert.doesNotMatch(initUpd, antiArchaicRe);

  // 1b) 单条目 all 模式不重复输出「在板待接」；未接取任务存在残留笔记桶时提示「追加」而非「新建」；换区轮仍放行被提及的跨区剧情任务
  const allIdle = renderEjs(idleStat, { source: ejsSource });
  assert.doesNotMatch(allIdle, /在板待接（/, '单条目 all 模式已有「在板可接」，不得重复输出「在板待接」');
  const staleBucketStat = {
    ...idleStat,
    事件: {
      任务情报板: {
        ...idleStat.事件.任务情报板,
        意向: ['q_m1'],
        笔记: { q_m1: {} },
      },
    },
  };
  const updStaleBucket = renderEjs(staleBucketStat, { source: updTpl });
  assert.match(updStaleBucket, /东郊浅林酒糟抢运｜笔记键:`q_m1`（仅本轮接取时追加，可用键:c1、c2）/, '未接取但残留空笔记桶时应提示追加并提供双可用键而非新建');
  assert.doesNotMatch(updStaleBucket, /首轮例外：仅当本轮同步接取/, '仅有已存在桶的待接取项时不得混入并入同一 insert 的首轮例外提示');
  const relocateStoryChat = [{ is_user: true, mes: '我去查一下老磨坊铜轴短缺。' }];
  const updRelocateStory = renderEjs(
    { ...idleStat, 世界: { 地点: '暮林城', 时间: '复兴纪元488年-4月-13日' } },
    { source: updTpl, chat: relocateStoryChat, lastUserMessageId: 0 },
  );
  assert.match(updRelocateStory, /老磨坊铜轴短缺｜笔记键:`q_st`（仅本轮接取时新建，首条用c1）/, '换区轮跨区保留的未锁定剧情任务被提及应放行接取当轮笔记');

  // 2) 行动笔记小便签默认折叠 + 点标题展开 + 点勾选不触发展开 + 全展开开关 + 粘底栏 0 选隐身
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
        const wants = String(sel || '').split(',').map((s) => s.trim().replace(/^\./, '')).filter(Boolean);
        let cur = node;
        while (cur) {
          if (wants.some((w) => cur.classList?.contains(w))) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev, extra = {}) {
        let stopped = false;
        let cur = node;
        const eventObj = { target: node, stopPropagation() { stopped = true; }, preventDefault() {}, ...extra };
        while (cur && !stopped) {
          eventObj.currentTarget = cur;
          for (const fn of cur._listeners?.get(ev) || []) fn(eventObj);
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
  const findAll = (n, pred) => { const out = []; walk(n, (x) => { if (pred(x)) out.push(x); }); return out; };
  globalThis.document = { createElement: (t) => makeNode(t), createTextNode: (s) => String(s) };
  try {
    const parsed = parseTaskNotesBucket({
      c1: { 来源: '酒馆侍者', 标签: '金谷城抢单', 状态: '待核实', 内容: '对方正高价抢订林场木料与车马。' },
      c2: { 来源: '凹道口现场', 标签: '缺车轴绳索', 状态: '待准备', 内容: '四轮货车断轴，急需备用车轴与绳索。' },
    }, 'q_m1');
    let selectCount = 0;
    const pane = renderQuestNotesPane(
      { id: 'q_m1', notesKey: 'q_m1', notes: parsed.notes, noteGroups: parsed.groups, noteCounts: parsed.counts, noteCount: 2 },
      {
        compact: false,
        editMode: false,
        onToggleSelect: () => { selectCount += 1; },
      },
    );
    const details = findAll(pane, (n) => n.classList.contains('qh-note-detail'));
    assert.equal(details.length, 2);
    assert.equal(details[0].hidden, false, '便签详情应默认常驻展示、不再折叠');
    assert.equal(details[1].hidden, false);
    assert.equal(findAll(pane, (n) => n.classList.contains('qh-note-caret')).length, 0, '移除便签抽屉后不应渲染折叠箭头');
    assert.equal(findAll(pane, (n) => n.classList.contains('qh-notes-expand-all')).length, 0, '移除便签抽屉后不应渲染全展开按钮');

    const rows = findAll(pane, (n) => n.classList.contains('qh-note-row'));
    assert.equal(rows[0].getAttribute('role'), 'checkbox', '整张便签卡应作为大面积 checkbox 勾选区');
    assert.equal(rows[0].getAttribute('tabindex'), '0', '整张便签卡应可键盘聚焦');
    assert.equal(rows[0].getAttribute('aria-checked'), 'false');

    // PC 非编辑双列模式下应按奇偶拆分到两列独立瀑布流容器，并保留 --qh-note-order 以支持窄屏还原顺序
    const cols = findAll(pane, (n) => n.classList.contains('qh-note-col'));
    assert.equal(cols.length, 2, 'PC 非编辑双列模式应渲染左右两列瀑布流容器');
    assert.equal(cols[0].children.length, 1);
    assert.equal(cols[1].children.length, 1);
    assert.equal(rows[0].getAttribute('style'), '--qh-note-order: 0;');
    assert.equal(rows[1].getAttribute('style'), '--qh-note-order: 1;');

    const threeParsed = parseTaskNotesBucket({
      c1: { 来源: '磨坊', 标签: '有限运力', 状态: '备忘', 内容: '一' },
      c2: { 来源: '磨坊', 标签: '抢运时限', 状态: '备忘', 内容: '二' },
      c3: { 来源: '磨坊', 标签: '食宿与路粮', 状态: '备忘', 内容: '三' },
      c4: { 来源: '车夫', 标签: '车行截路要价', 状态: '备忘', 内容: '四' },
      c5: { 来源: '车夫', 标签: '余马与涨价缘由', 状态: '备忘', 内容: '五' },
    }, 'q_m5');
    const fivePane = renderQuestNotesPane(
      { id: 'q_m5', notesKey: 'q_m5', notes: threeParsed.notes, noteGroups: threeParsed.groups, noteCounts: threeParsed.counts, noteCount: 5 },
      { compact: false, editMode: false },
    );
    const fiveCols = findAll(fivePane, (n) => n.classList.contains('qh-note-col'));
    assert.equal(fiveCols.length, 2);
    assert.deepEqual(
      fiveCols[0].children.map((n) => n.getAttribute('data-note-key')),
      ['c1', 'c3', 'c5'],
      '左列应依次容纳第 1、3、5 条便签，使第 5 条紧贴上方第 3 条',
    );
    assert.deepEqual(
      fiveCols[1].children.map((n) => n.getAttribute('data-note-key')),
      ['c2', 'c4'],
      '右列应依次容纳第 2、4 条便签',
    );
    // 点击便签正文或顶栏任意处均直接触发勾选
    details[0].dispatch('click');
    assert.equal(selectCount, 1, '点击便签正文区域应直接触发整卡勾选');
    rows[1].dispatch('keydown', { key: 'Enter' });
    assert.equal(selectCount, 2, '键盘 Enter 应触发便签勾选');
    rows[1].dispatch('keydown', { key: ' ' });
    assert.equal(selectCount, 3, '键盘 Space 应触发便签勾选');

    const editNotesPane = renderQuestNotesPane(
      { id: 'q_m1', notesKey: 'q_m1', notes: parsed.notes, noteGroups: parsed.groups, noteCounts: parsed.counts, noteCount: 2 },
      { compact: false, editMode: true },
    );
    const editDetails = findAll(editNotesPane, (n) => n.classList.contains('qh-note-detail'));
    assert.equal(editDetails.every((d) => d.hidden === false), true, '修改模式下所有便签详情应常驻展开');

    const emptySticky = renderNotesStickyBar({ compact: true, visible: true, selectedNotes: [] });
    assert.equal(emptySticky.hidden, true, '未勾选任何便签时粘底动作栏应隐身不占屏');
    emptySticky._sync([{ tag: '金谷城抢单', status: '待核实' }], 'verify', true);
    assert.equal(emptySticky.hidden, false, '勾选便签后粘底动作栏应弹出');
    emptySticky._sync([{ tag: '金谷城抢单', status: '待核实' }], 'verify', false);
    assert.equal(emptySticky.hidden, true, '切回委托详情页签时粘底动作栏应隐藏');
    emptySticky._sync([], 'verify', true);
    assert.equal(emptySticky.hidden, true, '清空勾选后粘底动作栏应重新隐身');

    // 3) 风物志：限时异动与地区余波默认收缩为彩色胶囊墙，按分区独立「展开全部」，点击胶囊展开单条，修改模式自动全展开
    const loreState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          余波: {
            风车镇: [
              '[绿][至复兴纪元488年-4月-20日]【春季酒品评鉴】磨坊广场正在举办春季麦酒评鉴。',
              '[黄]【东郊林道盗采】东侧浅林近期出现无照伐木痕迹。',
            ],
          },
        },
      },
    }).questBoard;
    let clickedTraitUid = '';
    const toggleAllLog = [];
    const collapsedLore = renderLoreView(loreState, {
      regionDisplay: '风车镇',
      traitsAllOpen: false,
      onToggleTraitChip: (uid) => { clickedTraitUid = uid; },
      onToggleTraitsAll: (sec, open) => { toggleAllLog.push([sec, open]); },
    });
    const chips = findAll(collapsedLore, (n) => n.classList.contains('qh-trait-chip'));
    assert.equal(chips.length, 2, '默认应将常驻与限时词条合并收缩为单条胶囊墙');
    assert.equal(findAll(collapsedLore, (n) => n.classList.contains('qh-lore-note')).length, 0, '默认未点开胶囊时不展开大卡片');
    assert.equal(chips[0].classList.contains('is-temp'), false, '常驻词条应排在前面（实线）');
    assert.equal(chips[1].classList.contains('is-temp'), true, '限时词条应排在后面（虚线）');
    chips[0].dispatch('click');
    assert.ok(clickedTraitUid.includes('东郊林道盗采'), '点击首枚常驻胶囊应回传该词条 uid');

    const sectionToggles = findAll(collapsedLore, (n) => n.classList.contains('qh-subhead-toggle'));
    assert.equal(sectionToggles.length, 1, '合并后的城邦风物词条带应提供单一「展开全部」按钮');
    sectionToggles[0].dispatch('click');
    assert.deepEqual(toggleAllLog, [['all', true]], '点击展开全部应上报 all 分区展开');

    const allOpenLore = renderLoreView(loreState, {
      regionDisplay: '风车镇',
      traitsAllOpen: true,
    });
    assert.equal(findAll(allOpenLore, (n) => n.classList.contains('qh-lore-note')).length, 2, '展开全部后应展示全部 2 条词条卡');
    assert.equal(findAll(allOpenLore, (n) => n.classList.contains('qh-trait-chip')).length, 0, '展开全部后不再渲染胶囊墙');

    // 城邦站牌红绿灯与手机二级风物切换验证
    const cityLights = findAll(collapsedLore, (n) => n.classList.contains('qh-city-lights'));
    assert.ok(cityLights.length >= 1, '城邦行记站牌应展示城邦现状红绿灯');
    const mobileOverview = renderLoreView(loreState, { regionDisplay: '风车镇', compact: true, mobileLoreView: 'overview' });
    assert.ok(mobileOverview.classList.contains('is-mobile-overview'), '手机风物志默认一级为世界剪报+城邦站牌总览');
    assert.equal(findAll(mobileOverview, (n) => n.classList.contains('qh-footprint-station')).length, 1);
    const mobileCity = renderLoreView(loreState, { regionDisplay: '风车镇', compact: true, mobileLoreView: 'city' });
    assert.ok(mobileCity.classList.contains('is-mobile-city'), '手机风物志二级应展示城邦详情与返回总览栏');
    assert.equal(findAll(mobileCity, (n) => n.classList.contains('qh-mobile-nav-bar')).length, 1, '手机风物志二级应渲染顶部返回风物总览导航栏');

    const singleOpenLore = renderLoreView(loreState, {
      regionDisplay: '风车镇',
      expandedTraitUid: clickedTraitUid,
    });
    assert.equal(findAll(singleOpenLore, (n) => n.classList.contains('qh-trait-chip-detail')).length, 1, '点开单枚胶囊应仅展开该条详情');
    assert.equal(findAll(singleOpenLore, (n) => n.classList.contains('qh-lore-note')).length, 1);

    const editLore = renderLoreView(loreState, { regionDisplay: '风车镇', editMode: true });
    assert.equal(findAll(editLore, (n) => n.classList.contains('qh-trait-chip')).length, 0, '修改模式应自动全展开词条卡');
    assert.equal(findAll(editLore, (n) => n.classList.contains('qh-lore-note')).length, 2);

    // 4) 详情渠道纸条精简、回形针笔记入口、唯一火漆印、手机端独立二级详情页 & 暗色/红绿灯 CSS 契约
    const panelJsSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
    assert.match(panelJsSrc, /item\.channelType === 'public' \? '公开' : '非公开'/, '详情渠道纸条应显式渲染 公开 / 非公开');
    assert.doesNotMatch(panelJsSrc, /渠道 · \$\{item\.channelLabel\}/, '详情渠道纸条不得残留冗长「渠道 · 公开告示/非公开线索」');
    assert.match(panelJsSrc, /qh-mobile-detail-page/, '手机端应采用独立二级详情页容器');
    assert.match(panelJsSrc, /← 返回委托列表/, '手机端二级详情页应提供返回委托列表按钮');
    assert.match(panelJsSrc, /qh-notes-stack-btn/, '委托详情应接入回形针行动笔记入口按钮');
    assert.match(panelJsSrc, /createWaxSealSvg/, '接取委托按钮应保留唯一红色火漆印');
    assert.match(panelJsSrc, /当前位置/, '驻地称谓应统一为当前位置');
    const panelCssSrc = fs.readFileSync(path.join(__dirname, 'src/panel.css'), 'utf8');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-trait-chip-ttl\.is-urgent/, '暗色主题必须显式覆写风物志胶囊紧急倒计时红色');
    assert.match(panelCssSrc, /\.qh-mobile-detail-page\s*>\s*\.qh-notes-sticky-bar/, '手机端二级详情页底栏应独立固定不随滚动');
    assert.match(panelCssSrc, /--qh-teal-solid-bg:\s*#1f5c62/, '暗色主题青底徽章应具备高对比度底色');
    assert.match(panelCssSrc, /scrollbar-gutter:\s*stable/, '书页滚屏应固定滚动条槽位防止筛选拉伸抖动');
    assert.doesNotMatch(panelCssSrc, /\.qh-notes-sticky-empty/, '已删除的粘底空提示死 CSS 应清理干净');

    // 5) 审校修复与第三部分特性回归：信封分类线稿小图标、圆满奖励按品质渐变底（普通无渐变）、无胶带、暗色优先级、笔记固定顶栏+滚区、resetForChatChange
    const storyRewardQuest = {
      id: 'q_story_env',
      title: '古堡秘匣',
      category: '剧情任务',
      rank: 'A',
      accepted: false,
      rewardItems: [
        { slot: 1, text: '传说级·星辉长剑', claimed: false, lost: false },
        { slot: 2, text: '300Z 赏金', claimed: false, lost: false },
        { slot: 3, text: '城主府通行凭证', claimed: false, lost: false },
        { slot: 4, text: '古旧密信卷轴', claimed: false, lost: false },
        { slot: 5, text: '浓缩疗伤药剂 ×2', claimed: false, lost: false },
        { slot: 6, text: '精良级·轻甲护腕', claimed: false, lost: false },
      ],
    };
    const mysteryBox = renderQuestRewardsBox(storyRewardQuest, { rewardDisplayMode: 'mystery' });
    const miniIcons = findAll(mysteryBox, (n) => n.classList.contains('qh-env-mini-icon'));
    assert.equal(miniIcons.length, 5, '5 个常规信封均应附带右下角分类线稿小图标');
    assert.ok(miniIcons[0].classList.contains('is-kind-coins'), '货币信封应匹配钱币小图标');
    assert.ok(miniIcons[1].classList.contains('is-kind-badge'), '凭证信封应匹配凭证小图标');
    assert.ok(miniIcons[2].classList.contains('is-kind-scroll'), '卷轴/密信信封应匹配卷轴小图标');
    assert.ok(miniIcons[3].classList.contains('is-kind-pouch'), '药剂/素材信封应匹配药袋小图标');
    assert.ok(miniIcons[4].classList.contains('is-kind-chest'), '装备/器物信封应匹配宝箱小图标');

    const plainBox = renderQuestRewardsBox(storyRewardQuest, { rewardDisplayMode: 'detail' });
    const plainPerfect = findAll(plainBox, (n) => n.classList.contains('qh-reward-perfect-chip'))[0];
    assert.ok(plainPerfect && plainPerfect.classList.contains('is-tier-legendary'), '明文模式圆满奖励卡应同步挂载品质类名以呈现对应品质渐变底');

    assert.doesNotMatch(panelCssSrc, /\.qh-clipping-card::before/, '世界剪报卡片不应残留半透明胶带');
    assert.match(panelCssSrc, /\.qh-mystery-slot\.qh-reward-perfect-banner\.is-tier-common\s*\{\s*background:\s*var\(--qh-paper-card\);/, '普通品质圆满奖励横幅应明确无渐变底');
    assert.match(panelCssSrc, /\.qh-index-item\.is-accepted::before,[\s\S]*?content:\s*"";/, '已接取卡片左侧 5px 粗条必须声明 content 与定位');
    assert.match(panelCssSrc, /\.qh-index-item\.is-accepted\.is-selected/, '已接取卡片在 PC 选中时应保留选中高亮描边');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-region-header\s*\{[\s\S]*?background:\s*transparent;/, '暗色驻地抬头须重置旧矩形背景与阴影');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--accepted\s*\{[\s\S]*?var\(--qh-teal-solid-bg\)/, '暗色已接取徽章须覆写为高对比青金底');
    assert.match(panelCssSrc, /\.qh-footprint-station:hover\s+\.qh-footprint-card/, '手机端风物志去蓝框须作用于 .qh-footprint-card');
    assert.match(panelCssSrc, /\.qh-page-right\.is-notes-mode\s+\.qh-dossier-pane--notes/, '行动笔记二级页应固定顶栏并由内部滚区独立滚动');
    assert.match(panelJsSrc, /if \(ev\.target && typeof ev\.target\.closest === 'function' && ev\.target\.closest\('button'\)\) return;/, '任务卡片 keydown 须放行内嵌 ☆/✕ 按钮防事件劫持');
    assert.match(panelJsSrc, /ui\.mobileLoreView\s*=\s*'overview';[\s\S]*?ui\.loreTraitsAllOpen\s*=\s*false;/, 'resetForChatChange 应同步重置 mobileLoreView 与布尔型 loreTraitsAllOpen');
    const noteBadgeIdx = panelJsSrc.indexOf('qh-qbadge--notes');
    const intentBadgeIdx = panelJsSrc.indexOf("qh-qbadge--intent', '★'");
    assert.ok(noteBadgeIdx > 0 && intentBadgeIdx > noteBadgeIdx, '卡片左上 5 徽章中「笔记 N」优先级须高于「★」防未读红点被截断');

    // 6) 全大陆重大余波默认收缩彩色胶囊墙 + 风物志小标题琥珀竖杠 + 死 CSS 清理回归
    const worldLoreState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          余波: {
            世界: [
              '[红][至复兴纪元488年-4月-25日]【商路戒严】金谷城至北境主干道临时征收通行税。',
              '[黄]【北境残冬消融】今年融雪提前，低洼河谷路段多处泥泞。',
            ],
          },
        },
      },
    }).questBoard;
    let worldClickedUid = '';
    const worldToggleLog = [];
    const collapsedWorldLore = renderLoreView(worldLoreState, {
      regionDisplay: '风车镇',
      worldTraitsAllOpen: false,
      onToggleTraitChip: (uid) => { worldClickedUid = uid; },
      onToggleTraitsAll: (sec, open) => { worldToggleLog.push([sec, open]); },
    });
    const worldChips = findAll(collapsedWorldLore, (n) => n.classList.contains('qh-trait-chip'));
    assert.equal(worldChips.length, 2, '全大陆重大余波默认应收缩为彩色胶囊墙');
    assert.equal(findAll(collapsedWorldLore, (n) => n.classList.contains('qh-clipping-card')).length, 0, '世界余波默认未展开时不渲染大剪报卡片');
    assert.equal(worldChips[0].classList.contains('is-temp'), false, '世界余波常驻胶囊应排在前面（实线）');
    assert.equal(worldChips[1].classList.contains('is-temp'), true, '世界余波限时胶囊应排在后面（虚线）');
    worldChips[0].dispatch('click');
    assert.ok(worldClickedUid.startsWith('world:') && worldClickedUid.includes('北境残冬消融'), '点击世界余波胶囊应回传 world: 前缀 uid');
    const worldToggleBtn = findAll(collapsedWorldLore, (n) => n.getAttribute('data-trait-section') === 'world')[0];
    assert.ok(worldToggleBtn, '全大陆重大余波页头应提供独立展开全部开关');
    worldToggleBtn.dispatch('click');
    assert.deepEqual(worldToggleLog, [['world', true]], '点击世界余波展开按钮应上报 world 分区');

    const singleWorldLore = renderLoreView(worldLoreState, {
      regionDisplay: '风车镇',
      expandedTraitUid: worldClickedUid,
    });
    assert.equal(findAll(singleWorldLore, (n) => n.classList.contains('qh-clipping-card')).length, 1, '点开单枚世界余波胶囊应仅展开该条剪报详情');

    const expandedWorldLore = renderLoreView(worldLoreState, {
      regionDisplay: '风车镇',
      worldTraitsAllOpen: true,
    });
    assert.equal(findAll(expandedWorldLore, (n) => n.classList.contains('qh-clipping-card')).length, 2, '展开全部后应展示全部世界剪报卡片');

    assert.match(panelCssSrc, /\.qh-subhead::before[\s\S]*?background:\s*var\(--qh-amber\)/, '风物志小标题应带琥珀色细竖杠装饰');
    assert.match(panelCssSrc, /\.qh-quest-index\s*\{[\s\S]*?gap:\s*5px;/, 'PC 委托卡片列表间距应收紧至 5px');
    assert.match(panelCssSrc, /\.qh-pocket-list\s*\{[\s\S]*?gap:\s*6px;/, '手机委托卡片列表间距应收紧至 6px');
    assert.doesNotMatch(panelCssSrc, /\.qh-dossier-tabs|\.qh-diary-mobile-nav|\.qh-region-day-chip|\.qh-pocket-chevron|\.qh-mystery-glyph|\.qh-mystery-corner|\.qh-perfect-glyph/, '已废弃的旧 UI 死 CSS 应清理干净');

    // 7) 双层审查修复回归：[hidden] 兜底、暗色信封变量、安全区、手机状态重置与离线版防劫持
    assert.match(panelCssSrc, /\.qh \[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/, '顶层 .qh [hidden] 规则必须覆盖 display:flex/inline-flex，防手机双返回栏与顶栏空圆点');
    assert.match(panelCssSrc, /\.qh-mobile-detail-scroll\s+\.qh-dossier-footer\s*\{[\s\S]*?env\(safe-area-inset-bottom,\s*0px\)/, '手机端委托二级详情页固定底栏须保留底部安全区 padding');
    assert.doesNotMatch(panelCssSrc, /--qh-gold-deep/, '不得引用未定义的 --qh-gold-deep 变量');
    const darkRedChipIdx = panelCssSrc.indexOf('.qh[data-theme="dark"] .qh-trait-chip.is-red {');
    const darkActiveChipIdx = panelCssSrc.indexOf('.qh[data-theme="dark"] .qh-trait-chip.is-active {');
    assert.ok(darkRedChipIdx > 0 && darkActiveChipIdx > darkRedChipIdx, '暗色胶囊 .is-active 必须排在 .is-red 之后确保 currentColor 边框生效');

    const panelViewsSrc = fs.readFileSync(path.join(__dirname, 'src/panelViews.js'), 'utf8');
    assert.doesNotMatch(panelViewsSrc, /fill="#fffdf6"/, '已兑现信封 SVG 不得硬编码纯白 #fffdf6 破坏暗色对比度');
    assert.match(panelViewsSrc, /fill="var\(--qh-env-letter,\s*#fffdf6\)"/, '已兑现信封内纸须接入 --qh-env-letter 主题变量');

    const runtimeJsSrc = fs.readFileSync(path.join(__dirname, 'src/runtime.js'), 'utf8');
    assert.match(runtimeJsSrc, /isOfflineBundle\s*=\s*Boolean\([^)]*__QuestHelperOfflineBundle/, 'runtime 必须识别 __QuestHelperOfflineBundle 跳过离线版联网覆盖');
    assert.match(panelJsSrc, /if \(ui\.mobileExpandedQuestKey && !filtered\.some/, '手机端 mobileExpandedQuestKey 校验必须对齐当前筛选列表 filtered');
    assert.match(panelJsSrc, /ui\.mobileExpandedQuestKey\s*=\s*'';\s*\r?\n\s*ui\.questSubTab\[mobileQKey\]\s*=\s*'detail';/, '手机端返回委托列表时应同步归位行动笔记子页状态');

    // 8) 详情底栏固定吸底 + 去高危 GPU 滤镜/常驻 perspective + PC 原地切任务仅刷新右页 + 时限占位词清洗与三档色阶
    assert.match(panelCssSrc, /\.qh-page-right\.has-dossier[\s\S]*?overflow:\s*hidden;/, 'PC 卷宗右页应采用 flex 固定底栏布局');
    assert.match(panelCssSrc, /\.qh-dossier-detail-scroll\s*\{[\s\S]*?overflow-y:\s*auto;/, '详情正文应置于独立滚区防止底栏随内容漂移');
    assert.match(panelCssSrc, /\.qh-btn--quest-accept\s*\{[\s\S]*?flex:\s*1 1 auto;/, 'PC 与手机端接取委托主按钮均应拉满弹性宽度');
    assert.doesNotMatch(panelCssSrc, /qh-parchment-grain|mix-blend-mode/, '不得在 .qh-body 上叠加实时 SVG feTurbulence 滤镜或 mix-blend-mode，避免 iframe 合成层丢绘空白');
    assert.doesNotMatch(panelViewsSrc, /qh-parchment-grain|feTurbulence/, '已移除的实时噪点 SVG filter 不得残留在外壳 defs 中');
    assert.doesNotMatch(panelCssSrc, /\.qh\s*\{[^}]*perspective:/, '根容器 .qh 不得常驻 3D perspective');
    assert.doesNotMatch(panelCssSrc, /\.qh-spread\s*\{[^}]*perspective:/, '双页容器 .qh-spread 不得常驻 3D perspective');
    const selectPcMatch = panelJsSrc.match(/const selectPcQuest = \(targetItem\) => \{([\s\S]*?)\r?\n  \};/);
    assert.ok(selectPcMatch, '应定义 PC 端原地切换函数 selectPcQuest');
    const selectPcBody = selectPcMatch[1];
    assert.match(selectPcBody, /cancelOpen\(\);/, 'selectPcQuest 内部须先取消残留开合动画');
    assert.match(selectPcBody, /entry\.row\.classList\.toggle\('is-selected',\s*active\);/, 'selectPcQuest 内部须原地更新左侧卡片高亮');
    assert.match(selectPcBody, /entry\.row\.setAttribute\('aria-current',\s*active \? 'true' : 'false'\);/, 'selectPcQuest 内部须同步 aria-current');
    assert.match(selectPcBody, /mountRightPage\(targetItem,\s*\{\s*resetScroll:\s*true\s*\}\);/, 'selectPcQuest 内部须仅重建右侧卷宗并归零滚动');
    assert.match(panelCssSrc, /\.qh-qbadge--deadline,\s*\r?\n\.qh-qbadge--deadline\.is-urgent\s*\{[^}]*color:\s*var\(--qh-crimson\);/, 'urgent 时限徽章须采用绯红警戒色');
    assert.match(panelCssSrc, /\.qh-qbadge--deadline\.is-soon\s*\{[^}]*color:\s*#854e0a;/, 'soon 时限徽章须采用暖琥珀提醒色');
    assert.match(panelCssSrc, /\.qh-qbadge--deadline\.is-calm\s*\{[^}]*color:\s*#255382;/, 'calm 时限徽章须采用钢青蓝区分普通灰棕徽章');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--deadline\.is-urgent\s*\{[^}]*color:\s*#f59c90;/, '暗色主题须覆盖 urgent 时限徽章');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--deadline\.is-soon\s*\{[^}]*color:\s*#f0c47a;/, '暗色主题须覆盖 soon 时限徽章');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--deadline\.is-calm\s*\{[^}]*color:\s*#9ac6f5;/, '暗色主题须覆盖 calm 钢青蓝时限徽章');
    assert.match(panelJsSrc, /qh-page-left',\s*\[\s*el\('div',\s*'qh-setting-stack',\s*\[entryGroup\]\)/, '设置页左页仅放外观与入口偏好以保证标准 PC 一屏展示');
    assert.match(panelJsSrc, /qh-page-right',\s*\[\s*el\('div',\s*'qh-setting-stack',\s*\[verGroup,\s*el\('div',\s*'qh-setting-divider'\),\s*editGroup\]\)/, '设置页右页应并排承接版本兼容与修改模式，消除左页溢出与右页大块留白');

    // formatQuestDeadline 六档分界真值表断言（无时限 / 逾期 / 今日 / 剩1天 / 2~3天 / >3天 / 纯文本）
    assert.equal(formatQuestDeadline({ deadline: '', deadlineDaysLeft: null }), null);
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-10日', deadlineDaysLeft: -2 }), {
      urgency: 'urgent',
      badgeText: '已逾期',
      slipText: '时限 · 488年-4月-10日（已逾期 2 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-12日', deadlineDaysLeft: 0 }), {
      urgency: 'urgent',
      badgeText: '今日截止',
      slipText: '时限 · 488年-4月-12日（今日截止）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-13日', deadlineDaysLeft: 1 }), {
      urgency: 'urgent',
      badgeText: '剩 1 天',
      slipText: '时限 · 488年-4月-13日（剩 1 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-14日', deadlineDaysLeft: 2 }), {
      urgency: 'soon',
      badgeText: '剩 2 天',
      slipText: '时限 · 488年-4月-14日（剩 2 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-15日', deadlineDaysLeft: 3 }), {
      urgency: 'soon',
      badgeText: '剩 3 天',
      slipText: '时限 · 488年-4月-15日（剩 3 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-16日', deadlineDaysLeft: 4 }), {
      urgency: 'calm',
      badgeText: '剩 4 天',
      slipText: '时限 · 488年-4月-16日（剩 4 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '发车前', deadlineDaysLeft: null }), {
      urgency: 'calm',
      badgeText: '限时',
      slipText: '时限 · 发车前',
    });

    // 时限占位词清洗、剩余天数计算与双向跨年无年份对称回退（±180 天）
    assert.deepEqual(normalizeQuestDeadline('无', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('长期有效', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('不限', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('—', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('复兴纪元488年-04月-11日', '复兴纪元488年-4月-12日'), { deadline: '复兴纪元488年-04月-11日', daysLeft: -1 });
    assert.deepEqual(normalizeQuestDeadline('复兴纪元488年-04月-12日', '复兴纪元488年-4月-12日'), { deadline: '复兴纪元488年-04月-12日', daysLeft: 0 });
    assert.deepEqual(normalizeQuestDeadline('至复兴纪元488年-4月-16日', '复兴纪元488年-4月-12日'), { deadline: '至复兴纪元488年-4月-16日', daysLeft: 4 });
    assert.deepEqual(normalizeQuestDeadline('发车前', '复兴纪元488年-4月-12日'), { deadline: '发车前', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('12月-25日', '复兴纪元489年-1月-5日'), { deadline: '12月-25日', daysLeft: -11 }, '年初遇到无年份去年底日期应回退上年判为已逾期 -11 天');
    assert.deepEqual(normalizeQuestDeadline('1月-5日', '复兴纪元488年-12月-25日'), { deadline: '1月-5日', daysLeft: 11 }, '年底遇到无年份次年初日期应前推次年判为剩 11 天');

    const dlState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      任务列表: {
        '商队护送': { 状态: '进行中', 进展: '[4月-12日] 刚出发。', 时限: '复兴纪元488年-4月-15日' },
        '紧急城防支援': { 状态: '进行中', 详情: '原版紧急防线任务', 时限: '复兴纪元488年-4月-13日' },
      },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          列表: [
            { id: 'q_herb', 类别: '支线任务', 等级: 'D', 标题: '缓丘采药', 时限: '长期', 摘要: '常驻采药委托' },
            { id: 'q_escort', 类别: '本地主线', 等级: 'C', 标题: '商队护送', 时限: '复兴纪元488年-4月-14日', 摘要: '后日启程护送' },
          ],
        },
      },
    }).questBoard;
    const herbItem = dlState.items.find((x) => x.id === 'q_herb');
    const escortItem = dlState.items.find((x) => x.id === 'q_escort');
    const formalDlItem = dlState.items.find((x) => x.title === '紧急城防支援');
    assert.equal(herbItem.deadline, '', '占位词时限应清洗为空字符串');
    assert.equal(herbItem.deadlineDaysLeft, null);
    assert.equal(escortItem.deadline, '复兴纪元488年-4月-15日', '已接取任务若在 /任务列表 刷新了时限应能同步读到最新值');
    assert.equal(escortItem.deadlineDaysLeft, 3);
    assert.equal(formalDlItem.deadline, '复兴纪元488年-4月-13日', '纯 /任务列表 同步任务带时限时前端也应正确解析');
    assert.equal(formalDlItem.deadlineDaysLeft, 1);

    // EJS 跨年无年份时限对称回退：年初遇去年底无年份时限须触发已过时限演进，不得误判剩 354 天
    const crossYearOverdueOut = renderEjs({
      世界: { 地点: '风车镇', 时间: '复兴纪元489年-1月-5日' },
      任务列表: { '跨年抢运': { 状态: '进行中', 进展: '[489年-1月-4日] 筹备人手。' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-12月-20日',
          列表: [
            {
              id: 'q_cy1',
              类别: '本地主线',
              等级: 'C',
              标题: '跨年抢运',
              时限: '12月-25日',
              真相: '【多方竞速】两家商行争夺节前运输窗口。',
              预期收益: ['优良核心 ×1', '材料 ×2', '银币 ×60'],
            },
          ],
        },
      },
    });
    assert.match(crossYearOverdueOut, /竞速已过时限/, 'EJS 年初解析去年底无年份时限须正确回退上年并触发竞速已过时限');

    // 9) 世界书任务时限分级与 EJS 预计算契约校验
    const wbSrc = fs.readFileSync(path.join(__dirname, '任务助手-世界书.ejs'), 'utf8');
    assert.match(wbSrc, /\{[^{}]*tag:\s*'多方竞速'[^{}]*deadlinePolicy:\s*'required'/, '多方竞速骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*'护送突围'[^{}]*deadlinePolicy:\s*'required'/, '护送突围骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*'协同守防'[^{}]*deadlinePolicy:\s*'required'/, '协同守防骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*'断后掩护'[^{}]*deadlinePolicy:\s*'required'/, '断后掩护骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*'旧案重查'[^{}]*deadlinePolicy:\s*'none'/, '旧案重查骨架须标为 none 默认无时限');
    assert.match(wbSrc, /const _recDeadlineHint = \(c\) => \{[\s\S]*?'｜限时'/, 'EJS 推荐组合应为必限时骨架/择时取舍内联附带「｜限时」标记');
    assert.match(wbSrc, /条件字段（`时限`）:[\s\S]*?直接省略 `时限` 键[\s\S]*?0~2 条/, '世界书须将时限移出基础字段并限定同批 0~2 条');
    assert.match(wbSrc, /按已有键 `replace`、缺失键 `insert` 同步更新/, '中途补写/刷新时限须区分缺失键 insert 与已有键 replace');
    assert.match(wbSrc, /支线任务（[^）]*默认不设时限｜/, '支线任务须默认不设时限');
    assert.doesNotMatch(wbSrc, /支线任务（[^）]*数小时~7 天/, '支线任务不得再强制要求数小时~7 天时限');

    // EJS 运行时强断言：验证推荐组合内联「｜限时」按骨架策略与择时取舍精确触发，且占位词时限不回喂
    let seenRequired = 0;
    let seenNonRequired = 0;
    for (let i = 1; i <= 20; i += 1) {
      const genOut = renderEjs({
        世界: { 地点: `测试城${i}`, 时间: `复兴纪元488年-4月-${(i % 28) + 1}日` },
        事件: {},
      });
      const recLineMatch = genOut.match(/骨架与词条:([^\n]+)/);
      assert.ok(recLineMatch, 'init 生成轮应输出骨架与词条推荐行');
      const recLine = recLineMatch[1].replace(/（如果推荐组合[\s\S]*$/, '');
      const sections = recLine.split(/｜本轮本地主线推荐[^：]*：/);
      const combos = sections.flatMap((sec) => sec.replace(/^[\s\S]*?本轮剧情推荐：/, '').split(/；(?=【)/).map((s) => s.trim()).filter(Boolean));
      for (const combo of combos) {
        const skMatch = combo.match(/^【([^】]+)】/);
        if (!skMatch) continue;
        const skTag = skMatch[1];
        const mustDl = ['多方竞速', '护送突围', '协同守防', '断后掩护'].includes(skTag) || combo.includes('[主次取舍]');
        if (mustDl) {
          seenRequired += 1;
          assert.ok(combo.includes('｜限时'), `必限时组合应内联附带「｜限时」：${combo}`);
        } else {
          seenNonRequired += 1;
          assert.ok(!combo.includes('｜限时'), `非必限时组合不应附带「｜限时」：${combo}`);
        }
      }
    }
    assert.ok(seenRequired > 0 && seenNonRequired > 0, '20 轮采样应同时覆盖必限时与非必限时推荐组合');

    const placeholderMaintainOut = renderEjs({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      任务列表: { '缓丘采药': { 状态: '进行中', 进展: '[4月-12日] 刚出发。' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-12日',
          列表: [
            { id: 'q_p1', 类别: '支线任务', 等级: 'D', 标题: '缓丘采药', 时限: '长期', 预期收益: ['银币 ×20', '药包 ×1'] },
          ],
        },
      },
    });
    assert.doesNotMatch(placeholderMaintainOut, /时限\s*长期/, 'EJS 须清洗占位词时限，不得回喂「时限 长期」');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('外部快捷悬浮导航条、线索增量气泡（去红点疲劳）与一步直达行动笔记', async () => {
  // 1) buildNotesSnapshot & diffNotesSnapshots：新增 / 更新 / 混合 / 删除不误报
  const snap0 = buildNotesSnapshot([]);
  assert.deepEqual(snap0, Object.create(null));

  const itemA1 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [{ key: 'c1', tag: '码头脚印', status: '待核实', content: '深夜有拖行痕迹' }],
  };
  const snap1 = buildNotesSnapshot([itemA1]);
  const diffAdd1 = diffNotesSnapshots(snap0, snap1);
  assert.equal(diffAdd1.hasChange, true);
  assert.equal(diffAdd1.added, 1);
  assert.equal(diffAdd1.updated, 0);
  assert.equal(diffAdd1.text, '获得 1 条线索');
  assert.equal(diffAdd1.primaryQuestKey, 'q_harbor');
  assert.equal(diffAdd1.primaryNotesKey, 'q_harbor');

  const itemA2 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [
      { key: 'c1', tag: '码头脚印', status: '已核实', content: '确认是运盐推车所留' },
      { key: 'c2', tag: '盐仓钥匙', status: '待准备', content: '需向仓管借取备用钥匙' },
    ],
  };
  const itemB1 = {
    id: 'q_tower',
    notesKey: 'q_tower',
    displayTitle: '旧灯塔传闻',
    notes: [{ key: 'c1', tag: '潮汐表', status: '待核实', content: '退潮可进暗门' }],
  };
  const snap2 = buildNotesSnapshot([itemA2, itemB1]);
  const diffMix = diffNotesSnapshots(snap1, snap2);
  assert.equal(diffMix.added, 2);
  assert.equal(diffMix.updated, 1);
  assert.equal(diffMix.text, '获得 2 条线索 · 1 条已更新');
  assert.equal(diffMix.primaryQuestKey, 'q_harbor', '变化数最多的任务应成为直达主目标');

  const itemA3 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [{ key: 'c1', tag: '码头脚印', status: '已核实', content: '确认是运盐推车所留' }],
  };
  const diffDeleteOnly = diffNotesSnapshots(snap2, buildNotesSnapshot([itemA3, itemB1]));
  assert.equal(diffDeleteOnly.hasChange, false, '删除线索不得触发新增或更新气泡');
  assert.equal(diffDeleteOnly.text, '');

  const itemA4 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [{ key: 'c1', tag: '码头脚印', status: '已推翻', content: '其实是伪造痕迹' }],
  };
  const diffUpdateOnly = diffNotesSnapshots(buildNotesSnapshot([itemA3]), buildNotesSnapshot([itemA4]));
  assert.equal(diffUpdateOnly.added, 0);
  assert.equal(diffUpdateOnly.updated, 1);
  assert.equal(diffUpdateOnly.text, '1 条线索已更新');

  // L4：等长正文替换也须精准识别为线索更新
  const itemEqualLen1 = {
    id: 'q_eq',
    notesKey: 'q_eq',
    displayTitle: '货栈暗记',
    notes: [{ key: 'c1', tag: '接头点', status: '待核实', content: '西门仓库' }],
  };
  const itemEqualLen2 = {
    id: 'q_eq',
    notesKey: 'q_eq',
    displayTitle: '货栈暗记',
    notes: [{ key: 'c1', tag: '接头点', status: '待核实', content: '东门码头' }],
  };
  const diffEqualLen = diffNotesSnapshots(buildNotesSnapshot([itemEqualLen1]), buildNotesSnapshot([itemEqualLen2]));
  assert.equal(diffEqualLen.updated, 1, '等长内容改写不应被 length 指纹漏报');
  assert.equal(diffEqualLen.text, '1 条线索已更新');

  // 2) mountFab：书本态 ↔ 抽拉线索条、远端下拉菜单切换任务、真实 Pointer 拖拽/防误吞气泡、动态可用宽度与无障碍 inert
  const mem = new Map();
  const doc = createMiniDom();
  doc.hidden = false;
  const winListeners = new Map();
  const timers = new Map();
  let nextTimerId = 1;
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    },
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      if (!winListeners.has(t)) return;
      winListeners.set(t, winListeners.get(t).filter((x) => x !== fn));
    },
    dispatchEvent(ev) {
      const list = (winListeners.get(ev.type) || []).slice();
      for (const fn of list) fn(ev);
    },
  };

  const findByClass = (node, cls) => {
    if (!node) return null;
    if (node.classList?.contains(cls)) return node;
    for (const c of node.children || []) {
      const hit = findByClass(c, cls);
      if (hit) return hit;
    }
    return null;
  };

  let openedBook = 0;
  const openedNotes = [];
  const fab = mountFab(doc, win, {
    onOpen: () => { openedBook += 1; },
    onOpenNotes: (target) => { openedNotes.push(target); },
  });
  const rootEl = doc.getElementById('quest-helper-fab');
  const bookBtn = findByClass(rootEl, 'qh-fab-book-trigger');
  const drawerWrap = findByClass(rootEl, 'qh-fab-drawer');
  const toggleBtn = findByClass(rootEl, 'qh-fab-toggle');
  const trayWrap = findByClass(rootEl, 'qh-fab-tray');
  const menuBtn = findByClass(rootEl, 'qh-fab-menu-btn');
  const menuEl = findByClass(rootEl, 'qh-fab-menu');
  const clueBtn = findByClass(rootEl, 'qh-fab-clue-btn');
  const clueTitle = findByClass(rootEl, 'qh-fab-clue-title');
  const clueSub = findByClass(rootEl, 'qh-fab-clue-sub');
  const bubbleBtn = findByClass(rootEl, 'qh-fab-bubble');
  const bubbleText = findByClass(rootEl, 'qh-fab-bubble-text');

  // 配置层：fab_min 极简模式与外部线索动态提醒开关归一化与持久化
  const prefMem = new Map();
  const prefRead = (k) => (prefMem.has(k) ? prefMem.get(k) : null);
  const prefWrite = (k, v) => prefMem.set(k, String(v));
  assert.equal(normalizeEntryMode('FAB_MIN'), ENTRY_MODES.FAB_MIN);
  assert.equal(writeEntryMode(prefWrite, 'fab_min'), ENTRY_MODES.FAB_MIN);
  assert.equal(readEntryMode(prefRead), ENTRY_MODES.FAB_MIN);
  assert.equal(CLUE_NOTIFY_KEY, 'quest_helper_clue_notify_v1');
  assert.equal(normalizeClueNotify(''), true);
  assert.equal(normalizeClueNotify('off'), false);
  assert.equal(readClueNotifyEnabled(prefRead), true);
  assert.equal(writeClueNotifyEnabled(prefWrite, false), false);
  assert.equal(readClueNotifyEnabled(prefRead), false);

  // 无线索时保持微缩书本态，抽屉隐藏不占位且内部不可 Tab 聚焦
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  assert.equal(drawerWrap.hidden, true);
  assert.equal(trayWrap.inert, true);
  assert.equal(clueBtn.tabIndex, -1);
  assert.match(toggleBtn.innerHTML || '', /qh-fab-tri/, '展开/收回按钮应使用标准三角 SVG 而非关闭叉号');
  assert.doesNotMatch(toggleBtn.textContent || '', /×|✕/, '收回按钮不得显示关闭叉号');

  // 写入 1 个任务时仅展示该任务双行状态摘要且隐藏远端下拉钮（纯素纸只报备忘条数，无待办催促词）
  fab.setClueQuests([
    {
      questKey: 'q_harbor',
      notesKey: 'n_harbor',
      title: '旧港失踪案',
      noteCount: 3,
      noteCounts: { total: 3, memo: 3, verified: 0, prepared: 0, refuted: 0 },
      accepted: true,
    },
  ]);
  assert.equal(rootEl.classList.contains('is-bar-mode'), true);
  assert.equal(menuBtn.hidden, true, '仅 1 个有线索任务时不应显示下拉钮');
  assert.equal(clueSub.textContent, '共 3 条备忘');

  // 写入 3 个有线索任务 -> 保留微缩书本本体，远端显露下拉钮 ▾
  fab.setClueQuests([
    {
      questKey: 'q_harbor',
      notesKey: 'n_harbor',
      title: '旧港失踪案',
      noteCount: 3,
      noteCounts: { total: 3, memo: 3, verified: 0, prepared: 0, refuted: 0 },
      accepted: true,
    },
    {
      questKey: 'q_tower',
      notesKey: 'n_tower',
      title: '旧灯塔传闻',
      noteCount: 2,
      noteCounts: { total: 2, memo: 0, verified: 1, prepared: 1, refuted: 0 },
      accepted: false,
    },
    {
      questKey: 'q_boar',
      notesKey: 'n_boar',
      title: '北坡铁角猪群抢收超长测试任务标题',
      noteCount: 2,
      noteCounts: { total: 2, memo: 1, verified: 1, prepared: 0, refuted: 0 },
      accepted: true,
    },
  ]);
  assert.equal(rootEl.classList.contains('is-bar-mode'), true);
  assert.ok(!bookBtn.hidden, '展开线索条时小书本本体应始终保留显示');
  assert.equal(drawerWrap.hidden, false);
  assert.equal(trayWrap.inert, false);
  assert.equal(clueBtn.tabIndex, 0);
  assert.equal(menuBtn.hidden, false, '多任务时应显示远端下拉菜单按钮');
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true');
  assert.equal(clueTitle.textContent, '旧港失踪案');
  assert.equal(clueSub.textContent, '共 3 条备忘');

  // 点击远端下拉钮展开迷你清单，选择第 2 项（全落章成果态），第二行应切换为青绿「✓ 已核实 1 · 已准备 1」
  menuBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(menuEl.hidden, false);
  assert.equal(menuEl.children.length, 3);
  assert.equal(rootEl.classList.contains('is-menu-open'), true);
  menuEl.children[1].dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(menuEl.hidden, true, '选完任务后应自动关闭下拉菜单');
  assert.equal(clueTitle.textContent, '旧灯塔传闻');
  assert.equal(clueSub.textContent, '✓ 已核实 1 · 已准备 1');
  assert.equal(clueSub.classList.contains('is-ready'), true);
  clueBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.deepEqual(openedNotes, [{ questKey: 'q_tower', notesKey: 'n_tower' }]);

  // 外部传入 preferredQuestKey（模拟关闭手记后同步玩家刚点击的有线索任务）
  fab.setClueQuests(
    [
      { questKey: 'q_harbor', notesKey: 'n_harbor', title: '旧港失踪案', noteCount: 3, noteCounts: { total: 3, memo: 3 }, accepted: true },
      { questKey: 'q_tower', notesKey: 'n_tower', title: '旧灯塔传闻', noteCount: 2, noteCounts: { total: 2, memo: 0, verified: 1, prepared: 1 }, accepted: false },
      { questKey: 'q_boar', notesKey: 'n_boar', title: '北坡铁角猪群抢收超长测试任务标题', noteCount: 2, noteCounts: { total: 2, memo: 1, verified: 1 }, accepted: true },
    ],
    { preferredQuestKey: 'q_boar', preferredNotesKey: 'n_boar' },
  );
  assert.equal(clueTitle.textContent, '北坡铁角猪群抢收超长测试任务标题');
  assert.equal(clueSub.textContent, '已核实 1 · 共 2 条');

  // 展开态下收到线索提示：直接在第二行原位暖金闪字，不叠外部对话气泡，超时后自动恢复状态摘要
  fab.showClueBubble({ text: '获得 1 条线索', questKey: 'q_boar', notesKey: 'n_boar', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, true, '展开抽屉态不应再叠加外部对话气泡');
  assert.equal(clueSub.textContent, '✦ 获得 1 条线索');
  assert.equal(clueSub.classList.contains('is-flash'), true);
  for (const [id, t] of Array.from(timers.entries())) {
    if (t.ms === 3000) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.equal(clueSub.textContent, '已核实 1 · 共 2 条', '闪字结束后应自动恢复第二行状态摘要');
  assert.equal(clueSub.classList.contains('is-flash'), false);

  // M4 + 手机端触屏拖拽专项回归：
  // 1) 触屏(pointerType:'touch') 拖过阈值不转移 setPointerCapture，且子按钮冒泡的 lostpointercapture 绝不打断拖拽，位置正常更新并落盘
  let captureCount = 0;
  rootEl.setPointerCapture = () => { captureCount += 1; };
  rootEl.releasePointerCapture = () => {};
  const beforeTouchTransform = rootEl.style.transform;
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 10, pointerType: 'touch', isPrimary: true, clientX: 1200, clientY: 360, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 10, pointerType: 'touch', clientX: 1080, clientY: 320 });
  assert.equal(captureCount, 0, '触屏拖拽不应强行向父容器转移 setPointerCapture');
  rootEl.dispatchEvent({ type: 'lostpointercapture', pointerId: 10, target: bookBtn });
  assert.equal(rootEl.classList.contains('is-dragging'), true, '子节点冒泡的 lostpointercapture 不得中止拖拽');
  win.dispatchEvent({ type: 'pointermove', pointerId: 10, pointerType: 'touch', clientX: 980, clientY: 280 });
  win.dispatchEvent({ type: 'pointerup', pointerId: 10, pointerType: 'touch', clientX: 980, clientY: 280 });
  assert.equal(rootEl.classList.contains('is-dragging'), false);
  assert.notEqual(rootEl.style.transform, beforeTouchTransform, '触屏拖拽松手后坐标应真实变化');
  assert.ok(mem.get('quest_helper_fab_pos_v1'), '触屏拖拽完成后应持久化位置');

  // 2) 桌面鼠标拖拽：未达阈值不捕获、次指被忽略、超阈值捕获指针；首次书本 click 被抑制，随后正常点击可打开手记
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: 980, clientY: 280, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 1, pointerType: 'mouse', clientX: 982, clientY: 281 });
  assert.equal(captureCount, 0, '未达拖拽阈值不得提前 setPointerCapture');
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 2, pointerType: 'touch', isPrimary: false, clientX: 100, clientY: 100, target: toggleBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 1, pointerType: 'mouse', clientX: 780, clientY: 260 });
  assert.equal(captureCount, 1, '桌面端超过拖拽阈值后应捕获指针');
  win.dispatchEvent({ type: 'pointerup', pointerId: 1, pointerType: 'mouse', clientX: 780, clientY: 260 });
  assert.ok(rootEl.style['--qh-tray-max-w'], '应按当前坐标动态写入 --qh-tray-max-w 防越界');
  assert.ok(rootEl.style['--qh-bubble-max-w'], '应按当前坐标动态写入 --qh-bubble-max-w 防裁切');
  bookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(openedBook, 0, '拖拽松手后的首次关联 click 应被抑制防止误开手记');
  bookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(openedBook, 1, '抑制窗口消费后正常点击书本应立即打开完整手记');

  // 3) 丢 pointerup 卡态自愈：失焦 blur 与新主指针到来均能恢复可拖拽
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 30, pointerType: 'touch', isPrimary: true, clientX: 780, clientY: 260, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 30, pointerType: 'touch', clientX: 720, clientY: 250 });
  assert.equal(rootEl.classList.contains('is-dragging'), true);
  win.dispatchEvent({ type: 'blur' });
  assert.equal(rootEl.classList.contains('is-dragging'), false, '窗口失焦时应自动复位拖拽态');
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: 720, clientY: 250, target: bookBtn });
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 32, pointerType: 'touch', isPrimary: true, clientX: 720, clientY: 250, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 32, pointerType: 'touch', clientX: 600, clientY: 240 });
  assert.equal(rootEl.classList.contains('is-dragging'), true, '丢失 pointerup 后新主指针应自愈接管拖拽');
  win.dispatchEvent({ type: 'pointerup', pointerId: 32, pointerType: 'touch', clientX: 600, clientY: 240 });
  assert.equal(rootEl.classList.contains('is-dragging'), false);
  bookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(openedBook, 1);

  // 原地再点同一个三角钮缩回书页并记住偏好，书本与三角耳标仍在原位，且抽屉恢复 inert
  toggleBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  assert.equal(drawerWrap.hidden, false);
  assert.equal(trayWrap.inert, true);
  assert.equal(clueBtn.tabIndex, -1);
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');
  assert.equal(mem.get('quest_helper_fab_collapsed_v1'), '1');

  // 收起书本态下收到线索提示 -> 弹出带小尖角的漫画对话气泡，点气泡直达线索并立刻收起
  fab.showClueBubble({ text: '获得 1 条线索', questKey: 'q_harbor', notesKey: 'n_harbor', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, false);
  assert.equal(bubbleBtn.classList.contains('is-visible'), true);
  assert.equal(bubbleText.textContent, '获得 1 条线索');
  bubbleBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.deepEqual(openedNotes[1], { questKey: 'q_harbor', notesKey: 'n_harbor' }, '点击对话气泡应直达目标任务行动笔记');
  assert.equal(bubbleBtn.hidden, true);

  // 收起态测试气泡超时自动淡出
  fab.showClueBubble({ text: '1 条线索已更新', questKey: 'q_tower', notesKey: 'n_tower', durationMs: 3000 });
  assert.equal(bubbleBtn.classList.contains('is-visible'), true);
  for (const [id, t] of Array.from(timers.entries())) {
    if (t.ms === 3000) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.equal(bubbleBtn.classList.contains('is-visible'), false, '超时后应进入淡出态');
  for (const [id, t] of Array.from(timers.entries())) {
    if (t.ms === 240) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.equal(bubbleBtn.hidden, true, '淡出结束后应彻底隐藏气泡');

  // 切换为极简书本开关(setQuickBarEnabled(false)) -> 隐藏整个抽屉含三角耳标，但若线索提示仍开启，仍可弹对话气泡
  toggleBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(rootEl.classList.contains('is-bar-mode'), true);
  fab.setQuickBarEnabled(false);
  assert.equal(drawerWrap.hidden, true, '关闭快捷栏开关后应彻底隐藏抽屉与三角耳标');
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  fab.showClueBubble({ text: '获得 2 条线索', questKey: 'q_harbor', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, false, '极简书本模式下开启线索提示仍应弹出漫画对话气泡');

  // 关闭线索动态提示开关(setClueNotifyEnabled(false)) -> 立即清空当前气泡且后续静默不弹
  fab.setClueNotifyEnabled(false);
  assert.equal(bubbleBtn.hidden, true, '关闭线索提示开关应立即隐藏当前气泡');
  fab.showClueBubble({ text: '获得 3 条线索', questKey: 'q_harbor', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, true, '关闭线索提示开关后不应再弹气泡');
  fab.setClueNotifyEnabled(true);
  fab.setQuickBarEnabled(true);
  assert.equal(drawerWrap.hidden, false);

  // 面板打开（setHidden(true)）时立即收起气泡与下拉菜单；清空线索后抽屉彻底隐藏回退纯书本
  menuBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  fab.setHidden(true);
  assert.equal(bubbleBtn.hidden, true);
  assert.equal(menuEl.hidden, true);
  fab.setHidden(false);
  fab.setClueQuests([]);
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  assert.equal(drawerWrap.hidden, true);
  fab.destroy();

  // 3) 源码契约：runtime 不在 onGenerationDone 抢跑吞快照 + 双开关接线；panel 设置页提供入口三选一与线索提示开关
  const runtimeSrc = fs.readFileSync(path.join(__dirname, 'src/runtime.js'), 'utf8');
  const panelSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  assert.match(runtimeSrc, /entryMode === ENTRY_MODES\.WAND && qb[\s\S]*?countAllUnreadNotes/, '魔法棒模式应保留行动笔记未读提示，悬浮条模式保持零线索红点');
  assert.match(runtimeSrc, /isUninitializedEmptyStat\s*=[\s\S]*?lastClueQuests\s*=\s*\[\];/, '切到空变量新聊天时应清空旧抽屉防跨档串显');
  assert.match(runtimeSrc, /if\s*\(allowBubble && diff\.hasChange\)/, '仅正向新回复路径才允许弹出新线索气泡');
  assert.match(runtimeSrc, /if\s*\(!panelOpened && clueNotifyEnabled\)/, 'runtime 应遵循外部线索动态提示开关');
  assert.match(runtimeSrc, /onPassiveRefresh[\s\S]*?pendingAllowBubble\s*=\s*false;[\s\S]*?onSwipeRefresh[\s\S]*?pendingAllowBubble\s*=\s*false;/, '删改楼与划卡应清除残留的 pendingAllowBubble 防误弹');
  assert.match(runtimeSrc, /lastNotesSnapshot\s*=\s*null;[\s\S]*?entryControl\?\.clearClueBubble\?\.\(\);[\s\S]*?entryControl\?\.setClueQuests\?\.\(\[\]\);/, '切聊天时应清空基线、气泡与旧抽屉');
  assert.match(runtimeSrc, /preferredQuest:\s*closeOpts\?\.lastClueQuest/, '合上手记时应将最后点击的有线索任务同步至外部快捷栏');
  const genDoneBlock = runtimeSrc.match(/const onGenerationDone = \(\) => \{([\s\S]*?)\r?\n  \};/);
  assert.ok(genDoneBlock, '应存在 onGenerationDone 处理函数');
  assert.doesNotMatch(genDoneBlock[1], /syncEntryUnread/, 'onGenerationDone 不得在 80ms 抢跑调用 syncEntryUnread 提前吞掉新线索气泡差分');
  assert.match(panelSrc, /ui\.pendingOpenTarget\s*=\s*\{/, 'panel.open 应接收外部直达目标任务参数');
  assert.match(panelSrc, /rememberViewedClueQuest\(targetItem\)/, '点击有线索任务时应记录最后查看的线索任务');
  assert.match(panelSrc, /lastClueQuest\s*\?\s*\{\s*\.\.\.closeOpts,\s*lastClueQuest\s*\}/, 'panel.close 应将最后查看的有线索任务回传给 runtime');
  assert.match(panelSrc, /ENTRY_MODES\.FAB_MIN/, '设置页应提供极简悬浮手记入口开关');
  assert.match(panelSrc, /switchClueNotify\(true\)[\s\S]*?switchClueNotify\(false\)/, '设置页应提供外部线索动态提示开关');
  assert.match(panelSrc, /qh-qbadge qh-qbadge--notes is-clickable/, '列表卡片笔记徽章应支持点击一步直达行动笔记');
  assert.match(panelSrc, /'← 列表'[\s\S]*?backDetailBtn/, '手机端行动笔记页顶栏应提供单步返回列表与切换委托详情');
  assert.match(panelSrc, /ui\.confirmIgnoreQuest\s*=\s*confirmToken/, '卡片快捷忽略须先进入二次确认态');
  assert.match(panelSrc, /ui\.confirmIgnoreQuest\s*=\s*`detail:\$\{qKey\}`/, '详情页底栏忽略须先进入二次确认态');
  assert.match(panelSrc, /hadCardConfirm[\s\S]*?render\(\{\s*resetScroll:\s*false\s*\}\)/, 'PC 切任务前若左卡处于确认态应重绘清理残留 DOM');
  assert.equal((panelSrc.match(/ignoreQuest\(/g) || []).length, 1, '全部忽略路径应统一收口至二次确认后的 executeIgnoreQuest');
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
  const panelSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  assert.match(panelSrc, /generating:\s*generating\(\)/);
  assert.match(panelSrc, /if\s*\(qb\.rescanInFlight\)[\s\S]*?重扫生成中…/);
  assert.match(panelSrc, /地区情报重扫正在随当前 AI 回复生成中/);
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
  assert.match(plotActiveBoar, /未准备不设道具门槛：备忘里记录的听闻或障碍不构成前置条件/, '剧情引导必须明确备忘不构成前置或圆满门槛');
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

  // 1) 日常闲逛（未提及任务）严格 +0 Token：plot / all / update 均不注入单轮步幅或幕后真相锚点
  const idlePlot = renderEjs(baseStat, { source: plotTpl });
  const idleAll = renderEjs(baseStat, { source: ejsSource });
  const idleUpd = renderEjs(baseStat, { source: updTpl });
  for (const out of [idlePlot, idleAll, idleUpd]) {
    assert.doesNotMatch(out, /单轮步幅:|`幕后真相` 仅作演绎/);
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
  for (const out of [sidePlot, sideAll]) {
    assert.doesNotMatch(out, /单轮步幅:|`幕后真相` 仅作演绎/);
  }

  // 3) 点名本地主线前往调查（问题5同款情形）：plot 与 all 均注入单轮步幅、轻锚点与防代演精明规则，update 不重复输出
  const mentionedChat = [{ is_user: true, mes: '艾登查看了酒馆地下室的漏水阀线索，动身前往风味酒馆后巷看看情况。' }];
  const mentionPlot = renderEjs(baseStat, { source: plotTpl, chat: mentionedChat, lastUserMessageId: 0 });
  const mentionAll = renderEjs(baseStat, { source: ejsSource, chat: mentionedChat, lastUserMessageId: 0 });
  const mentionUpd = renderEjs(baseStat, { source: updTpl, chat: mentionedChat, lastUserMessageId: 0 });

  for (const out of [mentionPlot, mentionAll]) {
    assert.match(out, /单轮步幅:/);
    assert.match(out, /没有针对性追问或实地撞见矛盾前，委托人及其他 NPC 只按 `幕后真相` 演绎立场与微弱破绽，不主动点名嫌疑人，也不主动找出、出示或点明隐藏破绽与关键物证/);
    assert.match(out, /只写动身、前往或点名目的地不构成连续推进授权，未写明的中间动作与进场后结果不代写/);
    assert.match(out, /不代写 <user> 的精细观察、心理推理或主动起疑，保持 <user> 原有的性格、粗细心程度与注意范围/);
    assert.match(out, /如果预设在正文后输出行动选项（含队友或 NPC 视角及下一场景转场选项），选项与选项思考只按公开目标、明面局势、<user> 已主动关注的事项及既有性格编写；不引用后台 `幕后真相` 与 `机制门槛`，在 <user> 主动关注、追问、委托核查或已查实前，不把正文留白的异常细节、可疑举动或隐蔽地点单独列为盘查、质问、追查或转场选项，也不通过队友或 NPC 视角聚焦这类留白，不跳过查证直接给出破局方案/);
    assert.match(out, /【骗局反制】初段先给出具体可追问的说辞出入、异常举止或切入空隙（不替 <user> 当轮查实、点破或查出核心物证）/);
    assert.match(out, /\[核实真伪\][\s\S]*不替 <user> 当场点破真假，也不由 NPC 主动找出或出示证据，由 <user> 主动查验或委托同行成员核对确认/);
  }
  assert.match(mentionPlot, /也不把未查实的作案定性或未出现的特定证据形态提前写进委托目标、角色对话或行动选项/);
  assert.doesNotMatch(mentionUpd, /选项与选项思考/, '变量更新条不得注入行动选项规则');
  assert.match(mentionUpd, /未查实的作案定性或未出现的特定证据形态/);
  assert.match(mentionPlot, /已跟踪任务（`幕后真相` 仅作演绎，不提前查出或透露）:/);
  assert.match(mentionAll, /板上任务（`幕后真相` 仅作演绎，不提前查出或透露）:/);
  assert.doesNotMatch(mentionUpd, /单轮步幅:|`幕后真相` 仅作演绎/, '变量更新条不得重复注入单轮步幅与锚点');

  // 3.5) relocate 换区轮：保留的未接取剧情任务在正文被提及时，plot 与 all 必须同步激活单轮步幅、波折节拍与委托权责
  const relocateStoryMentionStat = {
    ...baseStat,
    世界: { 地点: '暮林城', 时间: '复兴纪元488年-3月-14日-10:00' },
  };
  const storyMentionChat = [{ is_user: true, mes: '我在暮林城门口问了问焦黑的封蜡麦车那批货的去向。' }];
  const relPlot = renderEjs(relocateStoryMentionStat, { source: plotTpl, chat: storyMentionChat, lastUserMessageId: 0 });
  const relAll = renderEjs(relocateStoryMentionStat, { source: ejsSource, chat: storyMentionChat, lastUserMessageId: 0 });
  for (const out of [relPlot, relAll]) {
    assert.match(out, /单轮步幅:/, 'relocate 提及保留剧情任务时必须激活单轮步幅');
    assert.match(out, /波折节拍:/, 'relocate 提及保留剧情任务时必须激活波折节拍');
    assert.match(out, /委托权责:/, 'relocate 提及保留剧情任务时必须激活委托权责');
  }
  assert.match(relPlot, /已跟踪任务（`幕后真相` 仅作演绎，不提前查出或透露）:/);
  assert.match(relAll, /板上任务（`幕后真相` 仅作演绎，不提前查出或透露）:/);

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
  assert.match(localAcceptedInInterlude, /波折节拍:/, '间章内新接本地主线必须正常激活推进规则');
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

  // 间章过期（chat length = 17 >= 16）：恢复 refill 与顺延的因果引爆，且因同轮存在引爆而静音 refill 新委托传闻（与无引爆 refill 对照）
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
  assert.match(afterRefillNoLead, /需要铺垫新委托传闻时/, '无因果引爆的出间章 refill 应正常带出传闻提示');
  assert.doesNotMatch(afterAll, /间章静默:/);
  assert.match(afterAll, /补足空缺/, '出间章后应恢复补足空缺');
  assert.doesNotMatch(afterAll, /需要铺垫新委托传闻时/, '同轮已有因果引爆时应静音 refill 的新委托传闻');
  assert.match(afterAll, /因果引爆:[\s\S]*不安排路人或店主强行上前招揽委托[\s\S]*本条二段追查彻底完结后不再继续留种或向上串联/);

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
  assert.match(activePlot, /不强迫将 <user> 设为唯一主导者：同行伙伴、关联 NPC 与团队成员按职级与专长自主处理常规决策、分派、交涉与善后（不代演 <user> 言行）；但面对暗中伪装或未暴露破绽，同行伙伴在正文里只流露符合身份的轻度神态或泛泛直觉，在 <user> 主动追问、提醒或委托后再展开细查/);
  assert.match(activePlot, /不越级征询 <user> 意见，不把超出职权的带队指挥、核心决策或机密核对派给 <user>，也不把多线事务同时交给 <user> 一人，只按实际岗位安排具体细节分工/);
  assert.match(activePlot, /或由同行伙伴分担处理/);
  assert.match(activePlot, /不在已解决的现场反复制造新变故或新中间人拖延流程；既定目标或单次交付完成后直接结案，清算剩余有效收益，不以还有未发栏位、仍有后续或增设多重钥匙封印为由强行续段或追加同类委托/);
  assert.match(activePlot, /不以幕后仍有更大阴谋为由把局部委托一路拔高成跨国大案；<user> 停止追查或转入休整时立即收束，不无限向上串联/);
  assert.doesNotMatch(activePlot, antiArchaicRe);
  assert.doesNotMatch(activePlot, /集邮|集邮闯关|接茬|套出|返工|第二趟|差事|假借|借口/);
  assert.doesNotMatch(activePlot, /预期收益.*主要部分仍为/);

  // 4b) 仅支线活跃轮 & 变量更新条（防单点交付后顺延加派 + 护住因果引爆）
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
  assert.match(sideDueUpd, /除「因果引爆」按到期引信写入外[\s\S]*按对应栏数写字符串数组，不用接取 `奖励` 概括句/);

  // 5) 挂载 [择时取舍] 微词条时验证团队分工与具体细节降维提示，且 0 接取态不额外增加字符
  const microChoiceStat = JSON.parse(JSON.stringify(activeStoryStat));
  microChoiceStat.事件.任务情报板.列表[0].真相 = '【护送破局】[择时取舍] 两路时间窗存在冲突。';
  const microChoicePlot = renderEjs(microChoiceStat, { source: plotTpl });
  assert.match(microChoicePlot, /常规与明面门槛可由同行伙伴、领队或对应成员按职责分工处理（隐藏破绽在 <user> 主动追问或委托后再核查），不要求全由 <user> 亲自承担/);
  assert.match(microChoicePlot, /只按 <user> 实际身份与岗位安排具体细节或局部配合，不跨权派任也不把两路事务同时交给 <user> 一人/);
  assert.doesNotMatch(microChoicePlot, antiArchaicRe);
});

test('委托定制：21 骨架 × 23 微词条双端一致、解耦分开校验、旧名自动兼容与本地播种', () => {
  // 1) 校验 worldbook/20-skeletons-micros.js 与 src/questPrefs.js 的 21 骨架 & 23 微词条元数据 100% 对齐
  const wbSkSrc = fs.readFileSync(path.join(__dirname, 'worldbook/20-skeletons-micros.js'), 'utf8');
  const wbCatalog = JSON.parse(new vm.Script(`${wbSkSrc}; JSON.stringify({ skeletons: _skeletonDefs, micros: _microDefs })`).runInNewContext({}));
  assert.equal(wbCatalog.skeletons.length, 21, '世界书骨架总数应为 21');
  assert.equal(wbCatalog.micros.length, 23, '世界书微词条总数应为 23');
  assert.equal(SKELETON_CATALOG.length, 21);
  assert.equal(MICRO_CATALOG.length, 23);

  const byTag = (a, b) => a.tag.localeCompare(b.tag, 'zh-CN');
  assert.deepEqual(
    SKELETON_CATALOG.map((s) => ({
      tag: s.tag,
      group: s.group,
      scope: s.scope,
      aftershockHost: s.aftershockHost,
      incompatMicros: [...(s.incompatMicros || [])].sort(),
    })).sort(byTag),
    wbCatalog.skeletons.map((s) => ({
      tag: s.tag,
      group: s.group,
      scope: s.scope,
      aftershockHost: s.aftershockHost,
      incompatMicros: [...(s.incompatMicros || [])].sort(),
    })).sort(byTag),
    '前端骨架目录（含 incompatMicros）须与世界书保持完全同步',
  );
  assert.deepEqual(
    MICRO_CATALOG.map((m) => ({ tag: m.tag, group: m.group, role: m.role, phase: m.phase, mutex: [...(m.mutex || [])].sort() })).sort(byTag),
    wbCatalog.micros.map((m) => ({ tag: m.tag, group: m.group, role: m.role, phase: m.phase, mutex: [...(m.mutex || [])].sort() })).sort(byTag),
    '前端微词条目录（含 role）须与世界书保持完全同步',
  );
  assert.equal(MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.PERFORMANCE).length, 11, '演出型微词条应为 11 个');
  assert.equal(MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.TACTICAL).length, 12, '博弈型微词条应为 12 个');

  // 验证全部骨架 incompatMicros 与微词条 mutex 引用均存在，且微词条 mutex 双向对称
  const wbSkTags = new Set(wbCatalog.skeletons.map((s) => s.tag));
  const wbMcMap = new Map(wbCatalog.micros.map((m) => [m.tag, m]));
  for (const s of wbCatalog.skeletons) {
    assert.ok(wbSkTags.has(s.tag));
    for (const badM of s.incompatMicros || []) {
      assert.ok(wbMcMap.has(badM), `骨架 [${s.tag}] 引用了不存在的微词条 [${badM}]`);
    }
  }
  for (const m of wbCatalog.micros) {
    for (const peerTag of m.mutex || []) {
      const peer = wbMcMap.get(peerTag);
      assert.ok(peer, `微词条 [${m.tag}] 的 mutex 引用了不存在的条目 [${peerTag}]`);
      assert.ok((peer.mutex || []).includes(m.tag), `微词条 [${m.tag}] <-> [${peerTag}] 的 mutex 必须双向对称`);
    }
  }

  // 确认战斗/生产骨架与微词条不含反回潮禁用词，且新增微词条 plotDesc 不内含中文分号
  for (const s of wbCatalog.skeletons) {
    if (s.group === 'combat' || s.group === 'craft') {
      assert.doesNotMatch(`${s.genDesc} ${s.beatDesc}`, /玩家|须|则|加戏|暴走|秒杀|攻关|试运行|前摇|重打|严禁/, `骨架 [${s.tag}] 不应含反回潮/口语词`);
    }
  }
  for (const m of wbCatalog.micros) {
    assert.doesNotMatch(`${m.genDesc} ${m.plotDesc} ${m.updDesc}`, /玩家|须|加戏|暴走|秒杀|攻关|试运行|前摇|重打|严禁|活口|散灵|灵植/, `微词条 [${m.tag}] 不应含禁用词`);
    assert.doesNotMatch(m.plotDesc, /；/, `微词条 [${m.tag}] 的 plotDesc 不应内含中文分号`);
  }

  // 2) 分开合法性校验 + 解耦独立性：骨架大类>=2、跨城/本地各>=2；微词条独立于主类off，且最少6个、跨2阶段、防死锁
  const onlyOneGroup = { groups: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } };
  const res1 = validateQuestGenPrefs(onlyOneGroup);
  assert.equal(res1.ok, false);
  assert.match(res1.error, /主轴骨架校验未通过/);
  assert.doesNotMatch(res1.error, /余震/);

  const onlyMysteryAndCraft = {
    groups: { combat: 'off', craft: 'normal', explore: 'off', mystery: 'normal' },
    disabledSkeletons: ['打造试制', '工程修筑', '重振产业', '悬疑反转', '阵营调停'], // story 仅剩 拼图寻踪+旧案重查 (2)，local 仅剩 珍稀采集+活体驯养+骗局反制+违约追讨 (4) -> ok
  };
  assert.equal(validateQuestGenPrefs(onlyMysteryAndCraft).ok, true);
  const lowStory = {
    ...onlyMysteryAndCraft,
    disabledSkeletons: [...onlyMysteryAndCraft.disabledSkeletons, '拼图寻踪'],
  };
  const resLowStory = validateQuestGenPrefs(lowStory);
  assert.equal(resLowStory.ok, false);
  assert.match(resLowStory.error, /主轴骨架校验未通过：跨城剧情可用骨架不足/);

  // 微词条仅剩 2 个或 5 个时应被单独拦截（底线升级为总数 ≥ 10 且演/博各 ≥ 5）
  const onlyTwoMicros = {
    groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' },
    disabledMicros: MICRO_CATALOG.filter((m) => m.tag !== '攻打弱点' && m.tag !== '资源调度').map((m) => m.tag),
  };
  const resTwoMicros = validateQuestGenPrefs(onlyTwoMicros);
  assert.equal(resTwoMicros.ok, false);
  assert.match(resTwoMicros.error, /微词条校验未通过：正交微词条至少保留 10 个（当前 2 个，演出 1 \/ 博弈 1）/);

  const onlyFiveMicros = {
    groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' },
    disabledMicros: MICRO_CATALOG.slice(5).map((m) => m.tag),
  };
  const resFiveMicros = validateQuestGenPrefs(onlyFiveMicros);
  assert.equal(resFiveMicros.ok, false);
  assert.match(resFiveMicros.error, /微词条校验未通过：正交微词条至少保留 10 个（当前 5 个/);

  // 即使关闭生产与悬疑大类，只要独立勾选满 5 演出 + 5 博弈（跨阶段且跨城兼容），同样允许通过（彻底解耦）
  const decoupledTenMicros = {
    groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' },
    disabledMicros: MICRO_CATALOG
      .filter((m) => ![
        '成品验收', '现场调试', '严防破损', '遵守禁忌', '收尾清理',
        '现场加工', '严守工序', '隐秘行动', '活捉审问', '核实真伪',
      ].includes(m.tag))
      .map((m) => m.tag),
  };
  assert.equal(validateQuestGenPrefs(decoupledTenMicros).ok, true, '关闭生产与悬疑大类后，独立勾选满 5 演 + 5 博跨阶段兼容微词条应可通过');

  // 仅保留 1 阶段词条（当前 23 词条单阶段最多 8 条，已被新底线 ≥10 提前拦截；enabledPhases < 2 分支保留作未来扩池防御兜底）
  const noPhaseSplit = {
    groups: { combat: 'normal', craft: 'normal', explore: 'off', mystery: 'off' },
    disabledMicros: MICRO_CATALOG.filter((m) => m.phase !== 'span').map((m) => m.tag),
  };
  const resPhase = validateQuestGenPrefs(noPhaseSplit);
  assert.equal(resPhase.ok, false);
  assert.match(resPhase.error, /微词条校验未通过/);

  // 2.5) 旧版标签名自动映射与隐藏剥离兼容（含原料保真/原料完好合并至严防破损）
  const legacyPrefNorm = normalizeQuestGenPrefs({
    大类: { 战斗讨伐: 'prefer', 生产营造: 'off', 探索护防: 'normal', 悬疑交涉: 'off' },
    禁用骨架: ['正面讨伐', '稀材采猎'],
    禁用微词条: ['弱点破袭', '善后稳控', '舆论声誉', '原料保真', '原料完好', '隐蔽潜入'],
  });
  assert.equal(legacyPrefNorm.groups.combat, 'prefer');
  assert.deepEqual(legacyPrefNorm.disabledSkeletons, ['正面强攻', '珍稀采集']);
  assert.deepEqual(legacyPrefNorm.disabledMicros, ['攻打弱点', '收尾清理', '舆论掌控', '严防破损', '隐秘行动']);
  assert.equal(stripQuestBackendTags('【正面讨伐】[弱点破袭][原料保真] 清理矿洞'), '清理矿洞');
  assert.equal(stripQuestBackendTags('【围点打援】[坚守阵地][舆论掌控][隐蔽潜入] 截击商道'), '截击商道');

  // 3) setQuestGenPrefs 写入与默认清理 + readState 解析
  const baseStat = { 世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-1日' }, 事件: {} };
  const actionCraft = PREF_PRESETS.find((p) => p.key === 'action_craft').prefs;
  const saved = setQuestGenPrefs(baseStat, actionCraft);
  assert.ok(!saved.error, '战斗+生产爽刷预设应通过校验');
  assert.deepEqual(saved.stat['事件']['任务情报板']['生成偏好'], {
    版本: QUEST_PREF_VERSION,
    大类: { combat: 'prefer', craft: 'prefer', explore: 'off', mystery: 'off' },
    禁用骨架: ['断后掩护', '重振产业'],
    禁用微词条: ['严守工序', '资源调度', '主次取舍', '核实真伪', '平衡势力', '舆论掌控', '契约漏洞'],
  });
  for (const preset of PREF_PRESETS) {
    assert.equal(validateQuestGenPrefs(preset.prefs).ok, true, `预设 [${preset.label}] 必须通过合法性校验`);
  }
  const reorderedAc = {
    ...actionCraft,
    disabledSkeletons: [...actionCraft.disabledSkeletons].reverse(),
    disabledMicros: [...actionCraft.disabledMicros].reverse(),
  };
  assert.equal(isMatchingPreset(reorderedAc, 'action_craft'), true, '先启后停重排顺序时，isMatchingPreset 仍应按集合相等匹配高亮');
  const stWithPrefs = readState(saved.stat);
  assert.equal(stWithPrefs.questBoard.hasCustomPrefs, true);
  assert.match(stWithPrefs.questBoard.genPrefsSummary, /偏好战斗对抗/);
  assert.match(stWithPrefs.questBoard.genPrefsSummary, /关悬疑交涉/);

  const reset = setQuestGenPrefs(saved.stat, defaultQuestGenPrefs());
  assert.equal(Object.prototype.hasOwnProperty.call(reset.stat['事件']['任务情报板'], '生成偏好'), false, '恢复全部均衡应删掉生成偏好键');
  assert.equal(readState(reset.stat).questBoard.hasCustomPrefs, false);

  const badSet = setQuestGenPrefs(baseStat, onlyOneGroup);
  assert.ok(badSet.error);

  // 4) localStorage 读写 + 非法拦截 + 空对象容错 + maintainQuestBoard 单次播种（不覆盖显式恢复默认）
  const store = new Map();
  const readSt = (k) => store.get(k) || '';
  const writeSt = (k, v) => { if (!v) store.delete(k); else store.set(k, String(v)); };
  assert.equal(writeStoredQuestPrefs(writeSt, onlyOneGroup), false, '非法偏好不应写入 localStorage');
  assert.equal(writeStoredQuestPrefs(writeSt, actionCraft), true);
  assert.equal(readStoredQuestPrefs(readSt).groups.combat, 'prefer');
  assert.equal(hasChatPrefsSeeded(readSt, 'chat_1'), false);

  const seedTarget = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-1日' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '送盐', 预期收益: ['金币 ×10'] }] } },
  };
  assert.equal(hasPendingMaintenance(seedTarget, { defaultGenPrefs: actionCraft, seedGenPrefs: true }), true);
  const emptyObjTarget = JSON.parse(JSON.stringify(seedTarget));
  emptyObjTarget['事件']['任务情报板']['生成偏好'] = {};
  assert.equal(hasPendingMaintenance(emptyObjTarget, { defaultGenPrefs: actionCraft, seedGenPrefs: true }), true, '空 {} 不应阻塞首次播种');
  const seededMaint = maintainQuestBoard(seedTarget, { defaultGenPrefs: actionCraft, seedGenPrefs: true });
  assert.equal(seededMaint.stat['事件']['任务情报板']['生成偏好']['大类'].mystery, 'off');
  markChatPrefsSeeded(writeSt, 'chat_1');
  assert.equal(hasChatPrefsSeeded(readSt, 'chat_1'), true);
  // 显式恢复默认且 seedGenPrefs=false 时，不会被默认模板重新覆写回来
  const explicitReset = setQuestGenPrefs(seededMaint.stat, defaultQuestGenPrefs()).stat;
  assert.equal(hasPendingMaintenance(explicitReset, { defaultGenPrefs: actionCraft, seedGenPrefs: false }), false);

  // 5) requestQuestRescan 可选附带 genPrefs 写入（覆盖旧有偏好），且不传 genPrefs 时保留既有偏好
  const hardcoreMystery = PREF_PRESETS.find((p) => p.key === 'hardcore_mystery').prefs;
  const rescanBase = { ...seededMaint.stat, 命运点数: 300 };
  const keepRescanRes = requestQuestRescan(rescanBase, 1, 2);
  assert.ok(!keepRescanRes.error, keepRescanRes.error);
  assert.equal(keepRescanRes.stat['事件']['任务情报板']['生成偏好']['大类'].mystery, 'off');
  const rescanRes = requestQuestRescan(
    rescanBase,
    1,
    2,
    { genPrefs: hardcoreMystery },
  );
  assert.ok(!rescanRes.error);
  assert.equal(rescanRes.stat['事件']['任务情报板']['生成偏好']['大类'].mystery, 'prefer');
  assert.equal(rescanRes.stat['事件']['任务情报板']['生成偏好']['大类'].combat, 'normal');
});

test('EJS 风格偏好轮盘：战斗生产加权、禁用悬疑防阴谋锚点、隐藏余震豁免与无定制零增量', () => {
  const updateSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');
  const plotSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'plot';").replace('// @role all', '// @role plot');

  // 1) 常规停留轮次：即使配置了 生成偏好，非 _qbNeedGen 回合也 +0 额外字符
  const idleDefault = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-12日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        余波: { 风车镇: ['[绿]【海港繁忙】贸易畅通。'] },
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '常规剧情', 方式: '委托', 预期收益: ['a', 'b', 'c', 'd', 'e', 'f'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '常规主线', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '常规支线一', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '常规支线二', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
      },
    },
  };
  const idleCustom = JSON.parse(JSON.stringify(idleDefault));
  idleCustom.事件.任务情报板.生成偏好 = { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } };
  assert.equal(renderEjs(idleCustom, { source: updateSrc }), renderEjs(idleDefault, { source: updateSrc }));
  assert.equal(renderEjs(idleCustom, { source: plotSrc }), renderEjs(idleDefault, { source: plotSrc }));

  // 2) 生成期（init）关闭悬疑交涉 + 偏好战斗/生产：绝不抽取悬疑类骨架；且允许用户单独启用的战术微词条参与抽取并触发反阴谋锚定
  const customInit = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' },
        },
      },
    },
  };
  const outCustom = renderEjs(customInit, { source: updateSrc });
  assertCleanOutput(outCustom, 'custom-gen-init');
  const recLine = outCustom.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
  assert.ok(recLine, '应输出骨架与词条推荐行');
  for (const mystTag of ['悬疑反转', '骗局反制', '违约追讨', '拼图寻踪', '旧案重查', '阵营调停']) {
    assert.equal(recLine.includes(`【${mystTag}】`), false, `关闭悬疑交涉后不应推荐【${mystTag}】`);
  }
  assert.match(outCustom, /委托风格偏好: 偏好「战斗对抗、生产建造」（剧情与本地主线已优先推荐；支线任务优先安排 1~2 条贴合该风格的直接委托）；当前已关闭悬疑交涉，本轮新建的本地委托与支线按明面目标直截了当推进，没有实证时按寻常事故、利益或冲突处理，禁止擅自改写为雇主骗局、幕后黑手或连环查案/);
  assert.doesNotMatch(outCustom, /玩家|加戏|暴走|秒杀|攻关|试运行|前摇|重打|严禁|活口/);

  // 2.2) 旧名在板任务走 EJS 运行时兼容（_activeSkeletonSet/_extractMicroTags/_usedSkeletonTags），与 prefer+全禁同组骨架不自相矛盾、宿主白名单过滤校验
  const legacyRuntimeStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: { 古道押运: { 状态: '进行中', 进展: '[6月-12日] 已出发' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'prefer' },
          禁用骨架: ['悬疑反转', '骗局反制', '违约追讨', '拼图寻踪', '旧案重查', '阵营调停'],
        },
        列表: [
          { id: 'q_old1', 类别: '本地主线', 等级: 'C', 标题: '古道押运', 方式: '委托', 真相: '【护送破局】[弱点破袭][原料保真] 运送娇贵晶体。', 预期收益: ['a', 'b', 'c'] },
        ],
      },
    },
  };
  const legacyPlotOut = renderEjs(legacyRuntimeStat, { source: plotSrc });
  const legacyUpdOut = renderEjs(legacyRuntimeStat, { source: updateSrc });
  assert.match(legacyPlotOut, /【护送突围】/, '旧名【护送破局】应被世界书自动映射为【护送突围】节拍');
  assert.match(legacyPlotOut, /\[攻打弱点\][\s\S]*\[严防破损\]/, '旧微词条 [弱点破袭][原料保真] 应映射到 [攻打弱点] 与 [严防破损]');
  assert.match(legacyUpdOut, /当前保留任务已占骨架：【护送突围】/, 'refill 时旧骨架名应正确归并记入已占骨架避免重复抽签');
  assert.doesNotMatch(legacyUpdOut, /偏好「悬疑交涉」/, '虽设 mystery=prefer 但全禁悬疑骨架时，不应再自相矛盾输出「偏好悬疑交涉」');
  assert.match(legacyUpdOut, /当前已关闭悬疑交涉，本轮新建的本地委托与支线/);
  assert.doesNotMatch(legacyUpdOut, /查访交涉/, '全禁悬疑骨架时支线引导也不应自相矛盾出现「查访交涉」');
  const dirtyCraftOffStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' },
          禁用骨架: ['珍稀采集', '打造试制', '工程修筑', '活体驯养', '重振产业', '灾变探索', '护送突围', '异常处置', '多方竞速', '协同守防'],
        },
      },
    },
  };
  const dirtyCraftOffOut = renderEjs(dirtyCraftOffStat, { source: updateSrc });
  assert.doesNotMatch(dirtyCraftOffOut, /素材采集|工坊打造|短途探索/, '组模式未标 off 但组内骨架全被停用时，支线引导应同步省略对应类别');
  // 关闭 craft 大类时，稀缺伏笔槽宿主名单只保留启用大类宿主（不含 打造试制 等）
  const noCraftStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: { 任务情报板: { 生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' } } } },
  };
  const noCraftUpd = renderEjs(noCraftStat, { source: updateSrc });
  const fuseLine = noCraftUpd.split(/\r?\n/).find((l) => l.includes('稀缺伏笔槽（')) || '';
  assert.ok(fuseLine.includes('【正面强攻】'));
  assert.equal(fuseLine.includes('【打造试制】'), false, '关闭生产建造大类后，稀缺伏笔槽可用宿主列表不应列出停用大类的骨架');

  // 2.5) 解耦测试：关闭悬疑大类同时单独启用「隐秘行动」等少量微词条，验证确实可以混搭抽出并输出语义锚定
  const decoupledMicroStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-14日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'prefer', craft: 'off', explore: 'normal', mystery: 'off' },
          禁用微词条: MICRO_CATALOG.filter((m) => !['隐秘行动', '攻打弱点', '坚守阵地', '利用地形', '连续作战', '活捉审问'].includes(m.tag)).map((m) => m.tag),
        },
      },
    },
  };
  let seenTacticMicroWhenMysteryOff = false;
  let seenAnchorClause = false;
  for (let d = 1; d <= 10; d += 1) {
    decoupledMicroStat.世界.时间 = `复兴纪元488年-6月-${d}日-12:00`;
    const outDecoupled = renderEjs(decoupledMicroStat, { source: updateSrc });
    const dRec = outDecoupled.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    if (/\[(隐秘行动|活捉审问)\]/.test(dRec)) {
      seenTacticMicroWhenMysteryOff = true;
      if (outDecoupled.includes('其中的侦察或交涉微词条仅作为明面行动手法') || outDecoupled.includes('其中保留的侦察或交涉微词条仅作为明面行动手法')) {
        seenAnchorClause = true;
      }
    }
  }
  assert.equal(seenTacticMicroWhenMysteryOff, true, '关闭悬疑交涉大类时，未禁用的战术微词条仍应能被正常抽入其他骨架');
  assert.equal(seenAnchorClause, true, '抽入侦察或交涉微词条时，关闭悬疑提示词须同步附上语义锚定句');

  // 3) 多区域/多日抽签验证：开启战斗+生产偏好时，战斗/生产骨架确实高频入选
  const hitCombatOrCraft = [];
  for (let d = 1; d <= 12; d += 1) {
    const st = {
      世界: { 地点: '铁炉堡', 时间: `复兴纪元488年-6月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } } } },
    };
    const line = renderEjs(st, { source: updateSrc }).split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    if (/【正面强攻】|【悬赏狩猎】|【围点打援】|【断后掩护】|【斩首行动】|【珍稀采集】|【打造试制】|【工程修筑】|【活体驯养】|【重振产业】/.test(line)) {
      hitCombatOrCraft.push(d);
    }
  }
  assert.ok(hitCombatOrCraft.length >= 10, `12 轮内偏好战斗/生产至少应有 10 轮命中，实际 ${hitCombatOrCraft.length}`);

  // 4) 隐藏余震不可取消与极端兜底：即使关闭悬疑反转，已在板【假象余震二段】照常渲染悬疑反转节拍；极端仅剩悬疑组时余震宿主照常兜底
  const aftershockStage2Stat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: { 残缺魔核的来历: { 状态: '进行中', 进展: '[6月-12日] 正在追查矿洞旧账' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } },
        列表: [
          { id: 'q_as2', 类别: '本地主线', 等级: 'B', 标题: '残缺魔核的来历', 方式: '调查', 真相: '【假象余震二段】矿脉封蜡被暗中替换。', 预期收益: ['a', 'b', 'c'] },
        ],
      },
    },
  };
  const as2Plot = renderEjs(aftershockStage2Stat, { source: plotSrc });
  assert.match(as2Plot, /【悬疑反转】/, '已触发的隐藏余震二段不受玩家关闭悬疑交涉影响');

  const extremeMysteryOnly = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'off', craft: 'off', explore: 'off', mystery: 'normal' } },
      },
    },
  };
  const extremeOut = renderEjs(extremeMysteryOnly, { source: updateSrc });
  assert.match(extremeOut, /稀缺伏笔槽[^\n]*本轮优先宿主参考：【/, '极端情况下隐藏余震槽仍能兜底选出具体宿主而不崩溃');
  assert.match(extremeOut, /稀缺伏笔槽推荐宿主除外/, '极端停用大类被隐藏宿主兜底选中时不应与停用声明冲突');

  // 5) 禁止越界回退微词条 + mystery:off 时【假象余震二段】在生成期亦得显式豁免
  const disabledAllMicrosInit = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' },
          禁用微词条: MICRO_CATALOG.map((m) => m.tag),
        },
      },
    },
  };
  const noMicroOut = renderEjs(disabledAllMicrosInit, { source: updateSrc });
  const noMicroRecLine = noMicroOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
  assert.ok(noMicroRecLine, '全禁微词条时仍应产出骨架推荐行');
  for (const m of MICRO_CATALOG) {
    assert.equal(noMicroRecLine.includes(`[${m.tag}]`), false, `全部禁用微词条时不应越界回退抽回 [${m.tag}]`);
  }

  const refillWithAs2 = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: { 残缺魔核的来历: { 状态: '进行中', 进展: '[6月-12日] 正在追查矿洞旧账' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } },
        列表: [
          { id: 'q_as2', 类别: '本地主线', 等级: 'B', 标题: '残缺魔核的来历', 方式: '调查', 真相: '【假象余震二段】矿脉封蜡被暗中替换。', 预期收益: ['a', 'b', 'c'] },
        ],
      },
    },
  };
  const refillAs2Out = renderEjs(refillWithAs2, { source: updateSrc });
  assert.match(refillAs2Out, /正在推进的【假象余震二段】与因果引爆追查除外/, '补空生成遇到在板二段时应在禁悬疑句末豁免二段追查');

  // 6) 同时停用悬疑与其他大类时两句都要输出；tier1 仅 1 个跨城骨架时应从 tier2 补足第 2 个
  const offCraftAndMystery = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' } },
      },
    },
  };
  const bothOffOut = renderEjs(offCraftAndMystery, { source: updateSrc });
  assert.match(bothOffOut, /当前已关闭悬疑交涉/, '应输出关闭悬疑防阴谋句');
  assert.match(bothOffOut, /当前已停用「生产建造」主轴风格/, '同时关闭其他大类时也应明确声明已停用该风格');
  assert.doesNotMatch(bothOffOut, /素材采集|工坊打造/, '停用生产建造时支线说明不应再引导素材采集与工坊打造');
  assert.match(bothOffOut, /均衡涵盖正面强攻与日常跑腿/);

  const tier1SinglePlusTier2 = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'off', explore: 'off', mystery: 'normal' },
          禁用骨架: ['围点打援', '断后掩护', '阵营调停', '拼图寻踪', '旧案重查'],
          禁用微词条: MICRO_CATALOG.filter((m) => m.tag !== '资源调度' && m.tag !== '主次取舍').map((m) => m.tag),
        },
      },
    },
  };
  const tier2Out = renderEjs(tier1SinglePlusTier2, { source: updateSrc });
  const tier2RecLine = tier2Out.split(/\r?\n/).find((l) => l.includes('本轮剧情推荐：')) || '';
  assert.match(tier2RecLine, /【正面强攻】/);
  assert.match(tier2RecLine, /【悬疑反转】/, 'tier1 仅有 1 个带合法微词条骨架时应从 tier2 补足 2 个合法跨城骨架');

  // 7) 预设配方深度迎合推荐组合：爽刷双 prefer 轮转（1战+1产）、off 组微词条自动降权、硬核推理支线查访与高亲和配对
  const acPreset = PREF_PRESETS.find((p) => p.key === 'action_craft').prefs;
  const paPreset = PREF_PRESETS.find((p) => p.key === 'pure_adventure').prefs;
  const hmPreset = PREF_PRESETS.find((p) => p.key === 'hardcore_mystery').prefs;

  let bothCombatAndCraftStoryHits = 0;
  for (let d = 1; d <= 12; d += 1) {
    const out = renderEjs({
      世界: { 地点: '铁炉堡', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: serializeQuestGenPrefs(acPreset) } },
    }, { source: updateSrc });
    const rec = out.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    const storyPart = rec.split('｜本轮本地主线推荐')[0] || '';
    const hasCombatSk = /【(正面强攻|悬赏狩猎|围点打援|斩首行动)】/.test(storyPart);
    const hasCraftSk = /【(珍稀采集|打造试制|工程修筑|活体驯养)】/.test(storyPart);
    if (hasCombatSk && hasCraftSk) bothCombatAndCraftStoryHits += 1;
    for (const banSk of ['断后掩护', '重振产业', '灾变探索', '护送突围', '异常处置', '多方竞速', '协同守防', '悬疑反转']) {
      assert.equal(rec.includes(`【${banSk}】`), false, `爽刷预设不应抽到【${banSk}】`);
    }
    for (const banMc of acPreset.disabledMicros) {
      assert.equal(rec.includes(`[${banMc}]`), false, `爽刷预设不应抽到 [${banMc}]`);
    }
    assert.match(out, /不生硬美化或改写成误会/);
  }
  assert.ok(bothCombatAndCraftStoryHits >= 6, `战斗+生产爽刷下多 prefer 轮转应频繁同轮出 1 战斗 + 1 生产（当前 ${bothCombatAndCraftStoryHits}/12）`);

  let paDisallowedMicrosHits = 0;
  let unprunedOffMysteryMicros = 0;
  let unprunedTotalMicros = 0;
  for (let d = 1; d <= 12; d += 1) {
    const paOut = renderEjs({
      世界: { 地点: '风车镇', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: serializeQuestGenPrefs(paPreset) } },
    }, { source: updateSrc });
    const paRec = paOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    if (/\[(核实真伪|平衡势力|舆论掌控|契约漏洞)\]/.test(paRec)) paDisallowedMicrosHits += 1;
    assert.equal(paRec.includes('【重振产业】'), false, '纯正冒险预设不应抽到【重振产业】');

    // 即便手动全开 23 微词条且 mystery=off，推荐引擎自动压低 off 组权重（不乱入大量交涉权谋词条）
    const unprunedOut = renderEjs({
      世界: { 地点: '风车镇', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' } } } },
    }, { source: updateSrc });
    const uRec = unprunedOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    const allM = uRec.match(/\[[^\]]+\]/g) || [];
    unprunedTotalMicros += allM.length;
    unprunedOffMysteryMicros += allM.filter((t) => /\[(核实真伪|隐秘行动|平衡势力|活捉审问|舆论掌控|契约漏洞)\]/.test(t)).length;
  }
  assert.equal(paDisallowedMicrosHits, 0, '纯正冒险预设绝不应推荐已停用的权谋文书词条');
  assert.ok(
    unprunedOffMysteryMicros <= Math.max(4, Math.floor(unprunedTotalMicros * 0.12)),
    `mystery=off 且全开微词条时，off 组自动降权后占比应极低（当前 ${unprunedOffMysteryMicros}/${unprunedTotalMicros}）`,
  );

  let hmMysterySkCount = 0;
  let hmMysteryMicroCount = 0;
  let hmTotalMicroCount = 0;
  for (let d = 1; d <= 12; d += 1) {
    const hmOut = renderEjs({
      世界: { 地点: '白霜城', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: serializeQuestGenPrefs(hmPreset) } },
    }, { source: updateSrc });
    assert.match(hmOut, /查访交涉/, '硬核推理交涉预设开启时，支线引导应包含「查访交涉」');
    const hmRec = hmOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    for (const banSk of hmPreset.disabledSkeletons) {
      assert.equal(hmRec.includes(`【${banSk}】`), false, `硬核推理预设不应抽到【${banSk}】`);
    }
    const skMatches = hmRec.match(/【[^】]+】/g) || [];
    hmMysterySkCount += skMatches.filter((t) => /【(悬疑反转|骗局反制|违约追讨|拼图寻踪|旧案重查|阵营调停)】/.test(t)).length;
    const mcMatches = hmRec.match(/\[[^\]]+\]/g) || [];
    hmTotalMicroCount += mcMatches.length;
    hmMysteryMicroCount += mcMatches.filter((t) => /\[(核实真伪|隐秘行动|平衡势力|活捉审问|舆论掌控|契约漏洞)\]/.test(t)).length;
  }
  assert.ok(hmMysterySkCount >= 20, `硬核推理交涉 12 轮共 48 槽内推理骨架应占明显优势（当前 ${hmMysterySkCount}）`);
  // 剧情任务实行 1 演出 + 1 博弈后，6 个 mystery 博弈词条每条剧情最多占 1 槽，总占比应保持领先（≥ 38%）
  assert.ok(hmMysteryMicroCount >= Math.floor(hmTotalMicroCount * 0.38), `硬核推理交涉抽出的侦察交涉词条应占比领先（当前 ${hmMysteryMicroCount}/${hmTotalMicroCount}）`);
});

test('委托定制二级页与宽幅三级页 DOM 交互：PC双栏与手机单页、预设切换、计数角标与底部校验拦截', () => {
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const clsSet = new Set();
    const syncClass = (n) => {
      n.className = Array.from(clsSet).join(' ');
    };
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      dataset: {},
      style: {},
      className: '',
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      classList: {
        add: (...xs) => { xs.forEach((x) => clsSet.add(x)); syncClass(node); },
        remove: (...xs) => { xs.forEach((x) => clsSet.delete(x)); syncClass(node); },
        toggle: (x, f) => {
          const on = typeof f === 'boolean' ? f : !clsSet.has(x);
          if (on) clsSet.add(x); else clsSet.delete(x);
          syncClass(node);
          return on;
        },
        contains: (x) => clsSet.has(x),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') {
          clsSet.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
          node.className = Array.from(clsSet).join(' ');
        } else if (k === 'disabled') {
          node.disabled = true;
        } else if (k === 'hidden') {
          node.hidden = true;
        } else if (k === 'value') {
          node.value = String(v);
        }
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      append(...xs) {
        for (const x of xs) {
          if (x === null || x === undefined || x === false) continue;
          if (typeof x === 'string') node.children.push({ tagName: '#TEXT', textContent: x, children: [], classList: { contains: () => false } });
          else node.children.push(x);
        }
      },
      appendChild(c) {
        node.append(c);
        return c;
      },
      addEventListener(type, fn) {
        const arr = listeners.get(type) || [];
        arr.push(fn);
        listeners.set(type, arr);
      },
      click() {
        if (node.disabled) return;
        for (const fn of listeners.get('click') || []) fn({ target: node, currentTarget: node, preventDefault() {} });
      },
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => {
        clsSet.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
      },
      enumerable: true,
    });
    return node;
  };
  const walk = (n, fn) => { fn(n); for (const c of n.children || []) walk(c, fn); };
  const findAll = (n, pred) => { const out = []; walk(n, (x) => { if (pred(x)) out.push(x); }); return out; };
  const collectText = (n) => `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`;
  globalThis.document = {
    createElement: (t) => makeNode(t),
    createTextNode: (s) => ({ tagName: '#TEXT', textContent: String(s), children: [], classList: { contains: () => false } }),
  };
  try {
    let draft = defaultQuestGenPrefs();
    let detailOpen = false;
    let savedResult = null;
    let backed = false;
    let backedDetail = false;
    let focusSaved = null;

    // 1) 二级页渲染：关注方向 + 4 大风格分组卡 + 词条明细入口（不含内嵌 44 枚芯片）
    const pcLevel2Tree = renderQuestCustomizeView({
      focus: { text: '魔物巢穴', mode: 'long', active: true },
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: draft,
      prefsDetailOpen: false,
      hasUnsavedPrefs: false,
      compact: false,
      onBack: () => { backed = true; },
      onFocusSave: (t, m) => { focusSaved = { t, m }; },
      onApplyPreset: (p) => { draft = normalizeQuestGenPrefs(p); },
      onToggleDetail: () => { detailOpen = !detailOpen; },
    });

    const level2Text = collectText(pcLevel2Tree);
    assert.doesNotMatch(level2Text, /余震/, '前端定制二级页绝不能出现任何「余震」字样');
    assert.equal(findAll(pcLevel2Tree, (n) => n.classList.contains('qh-spread--customize')).length, 1, 'PC 二级页应渲染双页布局');
    assert.equal(findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-group-card')).length, 4, '二级页应展示 4 大风格分组卡');
    assert.equal(findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-tag-chip')).length, 0, '二级页不再内嵌折叠词条芯片，改由入口跳转三级页');
    assert.match(level2Text, /当前启用 21\/21 主轴骨架 · 23\/23 微词条（演出 11 \/ 博弈 12）/);
    findAll(pcLevel2Tree, (n) => n.classList.contains('qh-focus-save'))[0].click();
    assert.deepEqual(focusSaved, { t: '魔物巢穴', m: 'long' });
    findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-detail-entry'))[0].click();
    assert.equal(detailOpen, true, '点击词条明细入口应切换到三级页');
    findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-back-btn'))[0].click();
    assert.equal(backed, true, '二级页返回按钮应触发返回委托板');

    // 2) PC 宽幅三级页渲染：左栏 21 骨架、右栏 23 微词条、顶部内置 4 套一键预设与保存栏、返回上一级入口
    const pcDetailTree = renderQuestCustomizeView({
      focus: { text: '魔物巢穴', mode: 'long', active: true },
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: draft,
      prefsDetailOpen: true,
      hasUnsavedPrefs: true,
      compact: false,
      onBackDetail: () => { backedDetail = true; },
      onUpdateDraftPrefs: (p) => { draft = p; },
      onApplyPreset: (p) => { draft = normalizeQuestGenPrefs(p); },
      onSavePrefs: (p) => { savedResult = p; },
    });

    const fullText = collectText(pcDetailTree);
    assert.doesNotMatch(fullText, /余震/, '前端定制三级页绝不能出现任何「余震」字样');
    assert.equal(findAll(pcDetailTree, (n) => n.classList.contains('qh-spread--cust-detail')).length, 1, 'PC 三级页应渲染宽幅左右双栏');
    assert.equal(findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-detail-toolbar')).length, 1, '三级页顶部应有预设与操作工具栏');
    assert.equal(findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-preset-btn')).length, 4, '三级页顶部应内置 4 套一键预设');
    assert.match(fullText, /← 返回上一级/);
    const leftCol = findAll(pcDetailTree, (n) => n.classList.contains('qh-page-left'))[0];
    const rightCol = findAll(pcDetailTree, (n) => n.classList.contains('qh-page-right'))[0];
    const leftBadge = findAll(leftCol, (n) => n.classList.contains('qh-cust-count-badge'))[0];
    const rightBadge = findAll(rightCol, (n) => n.classList.contains('qh-cust-count-badge'))[0];
    assert.equal(collectText(leftBadge), '已启用 21/21');
    assert.equal(leftBadge.classList.contains('is-warn'), false);
    assert.equal(collectText(rightBadge), '已启用 23/23');
    assert.equal(rightBadge.classList.contains('is-warn'), false);
    const resetBtnDirty = findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-reset-btn'))[0];
    assert.equal(resetBtnDirty.disabled, false, '有未保存调整时「恢复全部均衡」按钮不应禁用');
    const pcCleanLevel2ResetBtn = findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-reset-btn'))[0];
    assert.equal(pcCleanLevel2ResetBtn.disabled, true, '默认均衡且无未保存调整时「恢复全部均衡」按钮应禁用');
    const leftChips = findAll(leftCol, (n) => n.classList.contains('qh-cust-tag-chip'));
    const rightChips = findAll(rightCol, (n) => n.classList.contains('qh-cust-tag-chip'));
    assert.equal(leftChips.length, 21, '三级页左栏应展示全部 21 个主轴骨架');
    assert.equal(rightChips.length, 23, '三级页右栏应展示全部 23 个正交微词条');
    const chipNodes = findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-tag-chip'));
    assert.equal(chipNodes.length, 44, '三级页共应展示 21 骨架 + 23 微词条 = 44 枚词条芯片');
    const renderedChipNames = new Set(
      chipNodes.map((n) => collectText(findAll(n, (c) => c.classList.contains('qh-cust-tag-name'))[0])),
    );
    const expectedChipNames = new Set([...SKELETON_CATALOG.map((s) => s.tag), ...MICRO_CATALOG.map((m) => m.tag)]);
    assert.deepEqual(Array.from(renderedChipNames).sort(), Array.from(expectedChipNames).sort(), '全部 44 枚芯片名须与 21 骨架 + 23 微词条精确一对一匹配');
    assert.match(fullText, /战斗对抗.*生产建造.*探索守防.*悬疑交涉/);
    assert.match(fullText, /侦察与交涉词条/);

    // 禁用 1 骨架 + 2 微词条时，二级页大类卡片角标只统计骨架（「已停 1 骨架」），入口副标题精准统计启用数
    const badgeTestTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: {
        groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
        disabledSkeletons: ['正面强攻'],
        disabledMicros: ['攻打弱点', '连续作战'],
      },
      prefsDetailOpen: false,
    });
    const badgeText = collectText(badgeTestTree);
    assert.match(badgeText, /已停 1 骨架/);
    assert.doesNotMatch(badgeText, /已停 [23]/);
    assert.match(badgeText, /当前启用 20\/21 主轴骨架 · 21\/23 微词条（演出 9 \/ 博弈 12）/);

    // 在三级页内点击「← 返回上一级」、切换预设、点击保存
    findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-detail-back-btn'))[0].click();
    assert.equal(backedDetail, true, '三级页「← 返回上一级」应触发返回二级页回调');
    findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-preset-btn'))[1].click();
    assert.equal(draft.groups.combat, 'prefer');
    assert.equal(draft.groups.mystery, 'off');
    findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-save-btn'))[0].click();
    assert.ok(savedResult, '三级页应支持直接点击保存风格偏好');

    // 触发大类 off 时：1) 对应分组的微词条仍保持独立可单选且不被 disabled；2) 单点明细骨架芯片只点亮被点击骨架
    let toggleDraft = {
      groups: { combat: 'off', craft: 'normal', explore: 'normal', mystery: 'off' },
      disabledSkeletons: [],
      disabledMicros: [],
    };
    const offGroupTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: toggleDraft,
      prefsDetailOpen: true,
      compact: false,
      onUpdateDraftPrefs: (p) => { toggleDraft = p; },
    });
    const stealthChip = findAll(offGroupTree, (n) => n.classList.contains('qh-cust-tag-chip'))
      .find((n) => collectText(n).includes('隐秘行动'));
    assert.ok(stealthChip);
    assert.equal(stealthChip.disabled, false, '关闭悬疑交涉大类时，「隐秘行动」微词条芯片不应被禁用');
    stealthChip.click();
    assert.equal(toggleDraft.disabledMicros.includes('隐秘行动'), true, '点击「隐秘行动」应独立切换其启用状态');

    const combatChip = findAll(offGroupTree, (n) => n.classList.contains('qh-cust-tag-chip'))
      .find((n) => collectText(n).includes('正面强攻'));
    assert.ok(combatChip);
    combatChip.click();
    assert.equal(toggleDraft.groups.combat, 'normal', '点击 off 组内单骨架应将该组设为 normal');
    assert.equal(toggleDraft.disabledSkeletons.includes('正面强攻'), false, '被点击的骨架应处于启用态');
    assert.equal(toggleDraft.disabledSkeletons.includes('悬赏狩猎'), true, '同组未被点击的骨架应保持停用');

    // 移动端二级页 + 移动端独立三级页（顶栏「← 返回上一级」与底线拦截）
    const mobileLevel2Tree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: defaultQuestGenPrefs(),
      prefsDetailOpen: false,
      compact: true,
    });
    assert.equal(findAll(mobileLevel2Tree, (n) => n.classList.contains('qh-pocket-customize')).length, 1, '手机端二级页应渲染单页竖排布局');

    let mobileBackDetail = false;
    const invalidMobileDetailTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: { groups: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } },
      prefsDetailOpen: true,
      compact: true,
      onToggleDetail: () => { mobileBackDetail = true; },
    });
    assert.equal(findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-pocket-cust-detail')).length, 1, '手机端三级页应渲染独立竖排视图');
    assert.match(collectText(invalidMobileDetailTree), /← 返回上一级/);
    findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-cust-detail-back-btn'))[0].click();
    assert.equal(mobileBackDetail, true, '未单独传 onBackDetail 时「← 返回上一级」应兜底触发 onToggleDetail');
    const saveBtn = findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-cust-save-btn'))[0];
    assert.equal(saveBtn.disabled, true, '违反底线时三级页保存按钮必须禁用');
    assert.match(collectText(invalidMobileDetailTree), /至少保留 2 个启用中的风格大类/);
    const invalidBadges = findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-cust-count-badge'));
    assert.equal(invalidBadges[0].classList.contains('is-warn'), true, '主轴骨架不足 2 组时左栏计数徽章应高亮 .is-warn');

    // 微词条少于 6 个时右栏计数徽章高亮 .is-warn 且禁保存
    const microInvalidTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: {
        groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
        disabledSkeletons: [],
        disabledMicros: MICRO_CATALOG.slice(5).map((m) => m.tag),
      },
      prefsDetailOpen: true,
      compact: false,
    });
    const microBadRightBadge = findAll(
      findAll(microInvalidTree, (n) => n.classList.contains('qh-page-right'))[0],
      (n) => n.classList.contains('qh-cust-count-badge'),
    )[0];
    assert.equal(collectText(microBadRightBadge), '已启用 5/23');
    assert.equal(microBadRightBadge.classList.contains('is-warn'), true, '微词条不足 6 个时右栏计数徽章应高亮 .is-warn');
    assert.equal(findAll(microInvalidTree, (n) => n.classList.contains('qh-cust-save-btn'))[0].disabled, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('自定义命名方案与导入导出：持久化往返、同名覆盖、上限拦截、底线拒绝与多套导入去重', () => {
  const store = new Map();
  const readFn = (k) => store.get(k) ?? null;
  const writeFn = (k, v) => {
    if (!v) store.delete(k);
    else store.set(k, String(v));
  };

  // 1) 新建、同名覆盖、改名防撞与刷新往返读取
  let list = [];
  const samplePrefsA = {
    groups: { combat: 'prefer', craft: 'normal', explore: 'normal', mystery: 'off' },
    disabledSkeletons: ['正面强攻'],
    disabledMicros: ['契约漏洞'],
  };
  const r1 = upsertCustomQuestPreset(list, { name: '  种田  养猫流 \n ', prefs: samplePrefsA });
  assert.equal(r1.ok, true);
  assert.equal(r1.mode, 'created');
  assert.equal(r1.preset.name, '种田 养猫流');
  list = r1.list;

  const rDup = upsertCustomQuestPreset(list, { name: '种田 养猫流', prefs: defaultQuestGenPrefs() });
  assert.equal(rDup.ok, true);
  assert.equal(rDup.mode, 'updated', '同名称新建应覆盖更新原方案');
  assert.equal(rDup.list.length, 1);
  assert.equal(isMatchingQuestPrefs(rDup.list[0].prefs, defaultQuestGenPrefs()), true);
  list = rDup.list;

  const r2 = upsertCustomQuestPreset(list, { name: '硬核战法', prefs: samplePrefsA });
  list = r2.list;
  const rRenameClash = upsertCustomQuestPreset(list, { id: r2.preset.id, name: '种田 养猫流', prefs: samplePrefsA });
  assert.equal(rRenameClash.ok, false);
  assert.match(rRenameClash.error, /已有同名方案/);

  // 写入 localStorage 并在读回时过滤脏数据、验证持久化（含全部均衡方案往返）
  writeCustomQuestPresets(writeFn, list);
  const reloaded = readCustomQuestPresets(readFn);
  assert.equal(reloaded.length, 2);
  assert.equal(reloaded[0].name, '硬核战法');
  assert.equal(isMatchingQuestPrefs(reloaded[0].prefs, samplePrefsA), true);
  assert.equal(reloaded[1].name, '种田 养猫流');
  assert.equal(isMatchingQuestPrefs(reloaded[1].prefs, defaultQuestGenPrefs()), true, '覆盖为全均衡的自定义方案读回后仍应完整保留');

  // 2) 底线不合法与超过上限拦截
  const badRes = upsertCustomQuestPreset(list, {
    name: '全关坏档',
    prefs: { groups: { combat: 'off', craft: 'off', explore: 'off', mystery: 'off' } },
  });
  assert.equal(badRes.ok, false);
  assert.match(badRes.error, /至少保留 2 个/);

  let fullList = [];
  for (let i = 0; i < QUEST_CUSTOM_PRESETS_LIMIT; i += 1) {
    fullList = upsertCustomQuestPreset(fullList, { name: `方案${i + 1}`, prefs: samplePrefsA }).list;
  }
  const overflowRes = upsertCustomQuestPreset(fullList, { name: '第25套', prefs: samplePrefsA });
  assert.equal(overflowRes.ok, false);
  assert.match(overflowRes.error, new RegExp(`最多保存 ${QUEST_CUSTOM_PRESETS_LIMIT} 套`));

  // 3) 导出 & 导入协议（单套、多套去重、老版本中文别名及错误输入拒绝）
  const singleJson = exportQuestPrefsBundle({ mode: 'single', name: '导出测试', prefs: samplePrefsA });
  const parsedSingle = parseImportedQuestPrefs(singleJson);
  assert.equal(parsedSingle.ok, true);
  assert.equal(parsedSingle.kind, 'single');
  assert.equal(parsedSingle.name, '导出测试');
  assert.equal(isMatchingQuestPrefs(parsedSingle.prefs, samplePrefsA), true);

  const bundleJson = exportQuestPrefsBundle({ mode: 'all', presets: reloaded });
  const parsedBundle = parseImportedQuestPrefs(bundleJson);
  assert.equal(parsedBundle.ok, true);
  assert.equal(parsedBundle.kind, 'bundle');
  assert.equal(parsedBundle.presets.length, 2);

  // 老版本中文别名迁移 + 多套导入重名自动去重加 (2)
  const legacyAndDupBundle = parseImportedQuestPrefs(JSON.stringify([
    { 名称: '同心协力', 配置: { 大类: { 战斗讨伐: '偏好' }, 禁用骨架: ['护送破局'], 禁用微词条: ['弱点破袭'] } },
    { 名称: '同心协力', 配置: { 大类: { combat: 'normal' } } },
  ]));
  assert.equal(legacyAndDupBundle.ok, true);
  assert.equal(legacyAndDupBundle.presets[0].prefs.groups.combat, 'prefer');
  assert.deepEqual(legacyAndDupBundle.presets[0].prefs.disabledSkeletons, ['护送突围']);
  assert.deepEqual(legacyAndDupBundle.presets[0].prefs.disabledMicros, ['攻打弱点']);
  assert.equal(legacyAndDupBundle.presets[1].name, '同心协力 (2)');

  // 拒绝无偏好字段对象（含空 groups / 空数组）及违规配置
  assert.equal(parseImportedQuestPrefs('not json').ok, false);
  assert.equal(parseImportedQuestPrefs('{"foo": 123}').ok, false);
  assert.equal(parseImportedQuestPrefs('{"name": "空壳", "prefs": {"groups": {}}}').ok, false);
  assert.equal(parseImportedQuestPrefs('[]').ok, false);
  assert.equal(parseImportedQuestPrefs('{"presets": []}').ok, false);
  assert.equal(parseImportedQuestPrefs(JSON.stringify({
    name: '违规导入',
    prefs: { groups: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } },
  })).ok, false);

  // 删除
  const afterDel = deleteCustomQuestPreset(reloaded, r2.preset.id);
  assert.equal(afterDel.length, 1);
});

test('建板防错增强回归：动态保留控制键、断后掩护本地化、灾变探索互斥击倒头目、奖励防具与基础品质及防矛盾规则', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updSrc = dual.entries['1'].content;

  // 1) 空壳板仅含 待重扫 时，进入仅含控制字段分支、不列出未触发控制键且末尾移除待重扫
  const emptyShellOut = renderEjs({
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: { 任务情报板: { 待重扫: { 楼层: '1', 消息数: '2' } } },
  }, { chat: new Array(3).fill({}), lastUserMessageId: 2, source: updSrc });
  assert.match(emptyShellOut, /仅含控制字段，分别用 `insert` 写入 `\/事件\/任务情报板` 下的 `区域键`/);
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

  // 3) 全新 init 同样提醒不预先创建空控制字段，且包含基础栏品质上限、禁系统层级术语、禁跨镇与防词条矛盾约束
  const freshInitOut = renderEjs({
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: {},
  }, { source: updSrc });
  assert.match(freshInitOut, /未触发的控制键不预先创建空字段/);
  assert.match(freshInitOut, /第 2~3 栏中坚按原等级/);
  assert.match(freshInitOut, /第 4~6 栏基础比任务等级降 1 档，最低普通/);
  assert.match(freshInitOut, /仅限时骨架\/词条或急件设时限（3~15 天）/);
  assert.match(freshInitOut, /第 2 栏比任务等级降 1 档，最低普通/);
  // 支线任务 1/2 栏品质推断与世界书一致（第 1 栏原等级、第 2 栏降 1 档最低普通）
  assert.equal(classifyRewardSlot('未知素材×1', { rank: 'B', category: '支线任务', slot: 1, totalSlots: 2 }).tier, 'rare');
  assert.equal(classifyRewardSlot('药剂补给×2', { rank: 'B', category: '支线任务', slot: 2, totalSlots: 2 }).tier, 'uncommon');
  assert.equal(classifyRewardSlot('未知素材×1', { rank: 'C', category: '支线任务', slot: 1, totalSlots: 2 }).tier, 'uncommon');
  assert.equal(classifyRewardSlot('药剂补给×2', { rank: 'C', category: '支线任务', slot: 2, totalSlots: 2 }).tier, 'common');
  assert.equal(classifyRewardSlot('药剂补给×2', { rank: 'D', category: '支线任务', slot: 2, totalSlots: 2 }).tier, 'common');
  assert.match(freshInitOut, /第 3 栏基础比任务等级降 2 档，最低普通/);
  assert.match(freshInitOut, /及「一层\/二层\/C级」等系统等级或生命层级术语/);
  assert.match(freshInitOut, /新建任务不得复述词条内容，也不得与已有词条现状相矛盾/);
  assert.match(freshInitOut, /剧情与本地主线优先占用，满 2 条后其余任务省略该键/);
  assert.match(freshInitOut, /活动范围限当前驻地及近郊，不跨往其他城镇/);

  // 4) 骨架/微词条同步与按 combo 切分强断言：断后掩护入 local、灾变探索与击倒头目互斥（含采样命中计数与 qa_event_hooks 确定性过滤）
  const rearSk = SKELETON_CATALOG.find((s) => s.tag === '断后掩护');
  const disasterSk = SKELETON_CATALOG.find((s) => s.tag === '灾变探索');
  assert.equal(rearSk?.scope, 'local');
  assert.equal(disasterSk?.incompatMicros.includes('击倒头目'), true);
  let sawDisaster = false;
  let sawRearLocal = false;
  for (let d = 1; d <= 30; d += 1) {
    const out = renderEjs({
      世界: { 地点: `采样城${d}`, 时间: `复兴纪元488年-5月-${((d - 1) % 28) + 1}日` },
      事件: {},
    }, { source: updSrc });
    const recLine = out.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    assert.ok(recLine, '建板输出必须包含骨架与词条推荐行');
    const [storyPart = '', localRaw = ''] = recLine.split('｜本轮本地主线推荐（一半单微词条、一半纯骨架）：');
    const localPart = localRaw.split('（如果推荐组合')[0] || '';
    assert.doesNotMatch(storyPart, /【断后掩护】/, '断后掩护改为本地主线后不得进入剧情推荐池');
    if (localPart.includes('【断后掩护】')) sawRearLocal = true;
    const combos = [
      ...(storyPart.split('本轮剧情推荐：')[1] || '').split(/；(?=【)/),
      ...localPart.split(/；(?=【)/),
    ].filter(Boolean);
    for (const c of combos) {
      if (c.includes('【灾变探索】')) {
        sawDisaster = true;
        assert.ok(!c.includes('[击倒头目]'), `灾变探索与击倒头目互斥，不得同组出现：${c}`);
      }
    }
  }
  assert.ok(sawDisaster, '30 轮采样应至少命中 1 次灾变探索以验证互斥生效');
  assert.ok(sawRearLocal, '断后掩护改为 local 后应能进入本地主线推荐池');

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
  // 非建板 0 活跃轮 剧情追加 走轻收缩（保留短标题与数组收益红线），活跃轮保留三档栏数口径
  assert.match(hookMutexOut, /按体量定级（常规最高 A 级，D 级禁用成品装备与图纸，D~B 级禁用技能书，禁用声望等虚构数值），补全 `id`\/`类别`（剧情任务 6 栏 \/ 本地主线 3 栏 \/ 支线任务 2 栏）\/`等级`（D~S）\/`标题`（4~10 字、禁用「与\/和\/及\/、」并列，与摘要都不泄露真相）\/`方式`（委托\/悬赏\/调查\/周旋\/探索\/危机\/异象）\/`引导`\/`地点`\/`摘要` 与 `预期收益`（按栏数写具体品类字符串数组，不用接取 `奖励` 概括句）/);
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
  assert.match(activeHookOut, /本地主线（D~S 级｜3 栏｜原等级封顶）、支线任务（D~B 级｜2 栏｜原等级封顶）/);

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

test('角色羁绊双层 50 单向硬锁：原地封顶防闪跳、放行下降/契约/外力/Hook豁免/破冰同轮与无锁模式', () => {
  // 1) 全局开关持久化
  const memStore = new Map();
  const readSt = (k) => memStore.get(k) || '';
  const writeSt = (k, v) => memStore.set(k, String(v));
  assert.equal(readBondLockEnabled(readSt), true, '默认开启全局 50 硬锁');
  writeBondLockEnabled(writeSt, false);
  assert.equal(readBondLockEnabled(readSt), false);
  assert.equal(memStore.get(BOND_LOCK_KEY), 'off');
  writeBondLockEnabled(writeSt, true);
  assert.equal(readBondLockEnabled(readSt), true);

  const baseVars = {
    stat_data: {
      关系列表: {
        艾拉: { 好感度: 47, 在场: true },
        莉亚: { 好感度: 50, 在场: true },
        米娜: { 好感度: 48, 在场: true },
        诺拉: { 好感度: 45, 在场: true },
        老友: { 好感度: 62, 在场: true },
        外链角色: { 好感度: 50, 在场: true },
      },
      事件: { 任务情报板: {} },
    },
  };

  // 2) 第一层 COMMAND_PARSED：47+6 封顶至 50（改为 +3），50+5 直接丢弃，50 下降 -8 放行，老存档 >50 放行，Hook bypass 放行
  const cmds = [
    { type: 'add', args: ['["关系列表"]["艾拉"]["好感度"]', '6'] },
    { type: 'add', args: ['["关系列表"]["莉亚"]["好感度"]', '5'] },
    { type: 'add', args: ['["关系列表"]["米娜"]["好感度"]', '-8'] },
    { type: 'set', args: ['["关系列表"]["老友"]["好感度"]', '68'] },
    { type: 'set', args: ['["关系列表"]["外链角色"]["好感度"]', '58'] },
  ];
  const hooks = {
    ext_arc: { active: true, title: '外链个人线', bond: { character: '外链角色', tier: 50, bypass50Lock: true } },
  };
  const res1 = filterBondAffectionCommands(baseVars, cmds, { bondLockEnabled: true, eventHooks: hooks });
  assert.equal(res1.modified, true);
  assert.deepEqual(res1.blockedChars.sort(), ['艾拉', '莉亚'].sort());
  // 艾拉 47 + 6 -> 改为 +3；莉亚 50 + 5 直接移除；米娜 -8 放行；老友与外链角色放行
  assert.equal(cmds.length, 4);
  assert.equal(cmds[0].args[1], '3', '47 + 6 应原地改写为 +3 刚好封顶 50');
  assert.equal(cmds[1].args[1], '-8', '好感下降 -8 必须放行，且前面 50+5 已被移除');
  assert.equal(cmds[2].args[1], '68', '原本 > 50 的老存档应放行');
  assert.equal(cmds[3].args[1], '58', 'bypass50Lock: true 角色应放行');

  // 3) 莉莉丝契约直冲 70、单轮外力暴涨 >= 65 与直冲 100、单引号/数组追加同轮破冰写入 解锁50、以及同批先加后减净值 <=50 均放行
  const specialCmds = [
    { type: 'set', args: ['["关系列表"]["米娜"]["命定契约"]', 'true'] },
    { type: 'set', args: ['["关系列表"]["米娜"]["好感度"]', '70'] },
    { type: 'set', args: ['["关系列表"]["诺拉"]["好感度"]', '65'] },
    { type: 'set', args: ['["关系列表"]["外链角色"]["好感度"]', '100'] },
    { type: 'insert', args: ['["事件"]["任务情报板"]["羁绊"]["解锁50"]', "'莉亚'"] },
    { type: 'add', args: ['["关系列表"]["莉亚"]["好感度"]', '4'] },
    { type: 'add', args: ['["关系列表"]["艾拉"]["好感度"]', '5'] },
    { type: 'add', args: ['["关系列表"]["艾拉"]["好感度"]', '-3'] },
  ];
  const res2 = filterBondAffectionCommands(baseVars, specialCmds, { bondLockEnabled: true });
  assert.equal(res2.modified, false, '契约直冲 70、外力 >=65、直冲 100、单引号解锁同轮升温与净值<=50先加后减都应放行');
  assert.equal(specialCmds.length, 8);
  assert.equal(specialCmds[3].args[1], '100');

  // 4) JSON Pointer 路径、三参 _.set(path, oldVal, newVal)、replace、以及整对象 set/insert_key/合并写入 均受 50 硬锁拦截
  const extraFormCmds = [
    { type: 'set', args: ['"/关系列表/艾拉/好感度"', '56'] },
    { type: 'set', args: ['["关系列表"]["莉亚"]["好感度"]', '50', '58'] },
    { type: 'replace', args: ['/关系列表/米娜/好感度', '55'] },
    { type: 'set', args: ['["关系列表"]["诺拉"]', JSON.stringify({ 好感度: 57, 在场: true })] },
    { type: 'insert', args: ['["关系列表"]', '"艾拉"', JSON.stringify({ 好感度: 55, 在场: true })] },
  ];
  const resExtra = filterBondAffectionCommands(baseVars, extraFormCmds, { bondLockEnabled: true });
  assert.equal(resExtra.modified, true);
  assert.equal(extraFormCmds[0].args[1], '50', 'JSON Pointer /关系列表/艾拉/好感度 必须封顶 50');
  assert.equal(extraFormCmds.some((c) => c.args[0].includes('莉亚')), false, '莉亚已 50 时三参 _.set(path, 50, 58) 应被丢弃');
  assert.equal(extraFormCmds.find((c) => c.args[0].includes('米娜')).args[1], '50', 'replace 命令同样封顶 50');
  assert.equal(JSON.parse(extraFormCmds.find((c) => c.args[0].includes('诺拉')).args[1])['好感度'], 50, '整对象 set 携带好感度必须封顶 50');
  assert.equal(JSON.parse(extraFormCmds.find((c) => c.type === 'insert').args[2])['好感度'], 50, '整对象 insert_key 携带好感度必须封顶 50');

  // 4b) 二参对象合并写入 好感度 同样受 50 硬锁拦截
  const mergeCmds = [
    { type: 'insert', args: ['["关系列表"]["艾拉"]', JSON.stringify({ 好感度: 55, 在场: true })] },
  ];
  const resMerge = filterBondAffectionCommands(baseVars, mergeCmds, { bondLockEnabled: true });
  assert.equal(resMerge.modified, true);
  assert.equal(JSON.parse(mergeCmds[0].args[1])['好感度'], 50);

  // 5) 关闭全局硬锁时完全不拦截
  const unlockedCmds = [{ type: 'set', args: ['["关系列表"]["莉亚"]["好感度"]', '56'] }];
  const resOff = filterBondAffectionCommands(baseVars, unlockedCmds, { bondLockEnabled: false });
  assert.equal(resOff.modified, false);
  assert.equal(unlockedCmds[0].args[1], '56');

  // 6) 第二层 VARIABLE_UPDATE_ENDED 兜底：拦截绕过 COMMAND_PARSED 的 51~64 常规溢出，放行老存档/外力 >=65/直冲 100/契约 >=70
  const beforeSd = {
    关系列表: {
      艾拉: { 好感度: 50 },
      魅惑对象: { 好感度: 40 },
      直冲百: { 好感度: 45 },
      契约对象: { 好感度: 45, 命定契约: false },
      老存档: { 好感度: 60 },
    },
    事件: { 任务情报板: {} },
  };
  const afterSd = {
    关系列表: {
      艾拉: { 好感度: 54 },
      魅惑对象: { 好感度: 68 },
      直冲百: { 好感度: 100 },
      契约对象: { 好感度: 70, 命定契约: true },
      老存档: { 好感度: 64 },
    },
    事件: { 任务情报板: {} },
  };
  const clampRes = enforceBond50OnMvuEnded(afterSd, beforeSd, { bondLockEnabled: true });
  assert.equal(clampRes.clamped, true);
  assert.deepEqual(clampRes.clampedChars, ['艾拉']);
  assert.equal(afterSd['关系列表']['艾拉']['好感度'], 50);
  assert.equal(afterSd['关系列表']['魅惑对象']['好感度'], 68);
  assert.equal(afterSd['关系列表']['直冲百']['好感度'], 100, '直冲 100 必须原值保留');
  assert.equal(afterSd['关系列表']['契约对象']['好感度'], 70);
  assert.equal(afterSd['关系列表']['老存档']['好感度'], 64);

  // 7) 第二层落盘兜底 clampPendingBond50Stat：未落盘副本（仍 54）时写回 50，已落盘（已是 50）时零写盘跳过
  const unpersisted = { 关系列表: { 艾拉: { 好感度: 54 }, 外力: { 好感度: 68 } }, 事件: { 任务情报板: {} } };
  const clampedCommit = clampPendingBond50Stat(unpersisted, ['艾拉', '外力'], { bondLockEnabled: true });
  assert.equal(clampedCommit.stat['关系列表']['艾拉']['好感度'], 50, '未落盘的 54 必须经 commit 钳回 50');
  assert.equal(clampedCommit.stat['关系列表']['外力']['好感度'], 68, '外力 >=65 不被钳回');
  assert.equal(clampPendingBond50Stat(clampedCommit.stat, ['艾拉'], { bondLockEnabled: true }).skip, true, '已落盘为 50 时必须跳过避免多余写盘');
});

test('角色羁绊状态机：跳级50、直冲100自动衔接与收束、Hook unlock50OnDone、间章动态延展与防误触关闭恢复', () => {
  const makeStat = (rel, bond = undefined, director = undefined) => {
    const board = { 区域: '风车镇', 区域键: '风车镇', 列表: [] };
    if (bond) board['羁绊'] = bond;
    if (director) board['导演状态'] = director;
    return {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-16日' },
      关系列表: rel,
      事件: { 任务情报板: board },
    };
  };

  // 1) 老存档 / 外力直冲 70 自动记入 跳级50，直冲 100 优先 100 终章且保留可选 50 溯心入口
  const statJump = makeStat({
    莉亚: { 好感度: 72, 在场: true, 命定契约: true },
    硬控角色: { 好感度: 100, 在场: true },
  });
  assert.equal(hasPendingMaintenance(statJump, { chatCount: 10, bondLockEnabled: true }), true);
  const maintJump = maintainQuestBoard(statJump, { chatCount: 10, bondLockEnabled: true });
  assert.deepEqual(maintJump.stat['事件']['任务情报板']['羁绊']['跳级50'].sort(), ['硬控角色', '莉亚'].sort());

  const bondView1 = readBondState(maintJump.stat, { bondLockEnabled: true });
  const charLiya = bondView1.characters.find((c) => c.name === '莉亚');
  const char100 = bondView1.characters.find((c) => c.name === '硬控角色');
  assert.equal(charLiya.stage, 'skipped_50');
  assert.equal(charLiya.primaryAction.type, '溯心');
  assert.equal(char100.stage, 'ready_100', '直冲 100 应直接开放 100 终章篇而非倒车卡 50');
  assert.equal(char100.primaryAction.tier, 100);
  assert.equal(char100.secondaryAction.tier, 50, '尚未开 100 线前角落仍保留可选 50 溯心补完篇');

  // 一旦开启 100 终章线预约，自动收束 50 档（移入 解锁50、清出 跳级50），不再倒车
  const started100 = startBondQuestRequest(maintJump.stat, '硬控角色', 100, { chatCount: 10 });
  assert.equal(started100.stat['事件']['任务情报板']['羁绊']['解锁50'].includes('硬控角色'), true);
  assert.equal((started100.stat['事件']['任务情报板']['羁绊']['跳级50'] || []).includes('硬控角色'), false);
  assert.equal(started100.stat['事件']['任务情报板']['羁绊']['待开启']['档位'], 100);

  // 2) qa_event_hooks.bond.unlock50OnDone 生命周期：未开始 active=false 不误解锁；active=true 追踪，转 false 后自动解锁 50
  const statHook = makeStat({ 艾拉: { 好感度: 50, 在场: true } });
  const neverActiveHooks = {
    arc1: { active: false, title: '艾拉个人线', bond: { character: '艾拉', tier: 50, unlock50OnDone: true } },
  };
  assert.equal(computeBondMaintenance(statHook, { eventHooks: neverActiveHooks }).changed, false, '从未激活的 active:false 不得误解锁 50');

  const activeHooks = {
    arc1: { active: true, title: '艾拉个人线', bond: { character: '艾拉', tier: 50, unlock50OnDone: true } },
  };
  const trackedRes = maintainQuestBoard(statHook, { chatCount: 12, eventHooks: activeHooks });
  assert.equal(trackedRes.stat['事件']['任务情报板']['羁绊']['待完结Hook']['arc1'], '艾拉');

  // 2b) eventHooks 为 null（宿主变量未就绪或未传入）时绝不得把追踪中 Hook 误判为已完结并提前解锁 50
  assert.equal(hasPendingMaintenance(trackedRes.stat, { chatCount: 13, eventHooks: null }), false, 'eventHooks 为 null 时必须保持 待完结Hook 不误解锁');

  const doneHooks = {
    arc1: { active: false, title: '艾拉个人线', bond: { character: '艾拉', tier: 50, unlock50OnDone: true } },
  };
  const unlockedRes = maintainQuestBoard(trackedRes.stat, { chatCount: 14, eventHooks: doneHooks });
  assert.equal(unlockedRes.stat['事件']['任务情报板']['羁绊']['解锁50'].includes('艾拉'), true, 'Hook active 转为 false 完结时自动写入 解锁50');
  assert.equal(unlockedRes.stat['事件']['任务情报板']['羁绊']['待完结Hook'], undefined);

  // 2c) 50 溯心篇残留与结案 100 防倒车校验
  const leftover50 = makeStat(
    { 艾拉: { 好感度: 75, 在场: true } },
    { 解锁50: ['艾拉'], 进行中: { 角色: '艾拉', 档位: 50, 类型: '溯心', 标题: '残留溯心', 阶段: '收尾' } },
  );
  const cleanedLeftover = maintainQuestBoard(leftover50, { chatCount: 15 });
  assert.equal(cleanedLeftover.stat['事件']['任务情报板']['羁绊']['进行中'], undefined, '已入 解锁50 后残留的 50 溯心 进行中 必须自动清理');
  const blockedAfter100 = startBondQuestRequest(makeStat({ 艾拉: { 好感度: 100 } }, { 结案100: ['艾拉'] }), '艾拉', 50, { type: '溯心' });
  assert.ok(blockedAfter100.error, '已结案 100 的角色禁止倒车再开 50 溯心篇');

  // 3) 间章动态延展：50 线开启延至 +8 并顺延待引爆；50 线结案收束为 +2；100 线结案新开 +6 终章间章
  const lead = { 标题: '旧案', 类型: '假象余震', 引信: '徽章裂纹', 触发后消息数: '22', 过期消息数: '30' };
  const stat50Start = makeStat(
    { 艾拉: { 好感度: 50, 在场: true } },
    { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '启幕' } },
    { 间章至消息数: 24, 待引爆: [lead] },
  );
  const ext50 = maintainQuestBoard(stat50Start, { chatCount: 20 });
  assert.equal(ext50.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 28, '开启 50 线应动态延展间章至 20 + 8 = 28');
  assert.equal(ext50.stat['事件']['任务情报板']['导演状态']['待引爆'][0]['触发后消息数'], '28', '待引爆引信应顺延到新间章之后');
  assert.equal(ext50.stat['事件']['任务情报板']['羁绊']['进行中']['开启消息数'], 20);

  // 3b) AI 整块覆写 进行中 丢失 开启消息数 时，应继承旧锚点而不反复把间章无限续到 cur+8
  const rewritten50 = makeStat(
    { 艾拉: { 好感度: 50, 在场: true } },
    { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '共历' } },
    { 间章至消息数: 28 },
  );
  const keepAnchor = maintainQuestBoard(rewritten50, { chatCount: 25, historyStats: [rewritten50, ext50.stat] });
  assert.equal(keepAnchor.stat['事件']['任务情报板']['羁绊']['进行中']['开启消息数'], 20, '应继承上一层开启消息数锚点');
  assert.equal(keepAnchor.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 28, '不得重复将间章续延到 25+8=33');

  // 3c) 同轮剧情任务结案开启 +6 间章 + 50 线结案时，不得误把刚开的剧情间章收束为 +2
  const prevBoth = makeStat(
    { 艾拉: { 好感度: 50, 在场: true } },
    { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '收尾', 开启消息数: 20 } },
    { 间章至消息数: 28 },
  );
  prevBoth['事件']['任务情报板']['列表'] = [
    { id: 'st1', 类别: '剧情任务', 等级: 'B', 标题: '古城迷雾', 方式: '委托', 预期收益: ['100Z'] },
  ];
  prevBoth['任务列表'] = { 古城迷雾: { 状态: '进行中' } };
  const curBoth = makeStat(
    { 艾拉: { 好感度: 54, 在场: true } },
    { 解锁50: ['艾拉'] },
    { 间章至消息数: 28 },
  );
  curBoth['事件']['任务情报板']['列表'] = [
    { id: 'st1', 类别: '剧情任务', 等级: 'B', 标题: '古城迷雾', 方式: '委托', 预期收益: ['100Z'] },
  ];
  curBoth['任务列表'] = { 古城迷雾: { 状态: '已完成' } };
  const bothMaint = maintainQuestBoard(curBoth, { chatCount: 26, historyStats: [curBoth, prevBoth] });
  assert.equal(bothMaint.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 32, '同轮剧情结案刚开 26+6=32 间章，不得被 50 线结案误收束成 28');
  // 同楼重入及随后未改板普通回合（chatCount=28）均不得反复触发 50 wrap 砍短刚保护的剧情间章
  assert.equal(
    hasPendingMaintenance(bothMaint.stat, { chatCount: 26, historyStats: [bothMaint.stat, prevBoth] }),
    false,
    '同楼二次维护不得再触发 50 收束',
  );
  assert.equal(
    hasPendingMaintenance(bothMaint.stat, { chatCount: 28, historyStats: [bothMaint.stat, bothMaint.stat, prevBoth] }),
    false,
    '后续未改板普通回合不得跨楼回溯误砍剧情间章',
  );

  // 50 线结案收束间章至 curCount + 2（22 + 2 = 24 < 28）
  const stat50Done = makeStat(
    { 艾拉: { 好感度: 54, 在场: true } },
    { 解锁50: ['艾拉'] },
    { 间章至消息数: 28 },
  );
  const wrap50 = maintainQuestBoard(stat50Done, { chatCount: 22, historyStats: [stat50Done, ext50.stat] });
  assert.equal(wrap50.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 24, '50 线结案应将过长间章收束为 22 + 2 = 24');
  assert.equal(hasPendingMaintenance(wrap50.stat, { chatCount: 22, historyStats: [wrap50.stat, ext50.stat] }), false, '50 结案同楼重入幂等');
  // 50 线结案间章到期（chatCount=24）即使期间未改板仍回溯到 ext50.stat，也只清理过期水印与间章，绝不续写假水印
  const expire50 = maintainQuestBoard(wrap50.stat, { chatCount: 24, historyStats: [wrap50.stat, ext50.stat] });
  assert.equal(expire50.stat['事件']['任务情报板']['导演状态'], undefined, '50 结案间章到期后应清理导演状态');
  assert.equal(expire50.stat['事件']['任务情报板']['羁绊']['已结算间章'], undefined, '50 结案到期后必须清掉 已结算间章 水印且不续写');

  // 100 线结案新开 +6 终章余韵间章，且后续未改板普通回合（chatCount=42）与到期楼层（chatCount=46）均绝不重开 +6 间章
  const stat100Prev = makeStat(
    { 艾拉: { 好感度: 100, 在场: true } },
    { 解锁50: ['艾拉'], 进行中: { 角色: '艾拉', 档位: 100, 类型: '终章', 标题: '晨光誓言', 阶段: '落定', 开启消息数: 30 } },
  );
  const stat100Done = makeStat(
    { 艾拉: { 好感度: 100, 在场: true } },
    { 解锁50: ['艾拉'], 结案100: ['艾拉'] },
  );
  const open100 = maintainQuestBoard(stat100Done, { chatCount: 40, historyStats: [stat100Done, stat100Prev] });
  assert.equal(open100.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 46, '100 终章结案应新开 6 条消息终章余韵间章');
  assert.equal(
    hasPendingMaintenance(open100.stat, { chatCount: 42, historyStats: [open100.stat, open100.stat, stat100Prev] }),
    false,
    '100 结案后普通回合不得跨楼重触发 open 将间章顺延到 48',
  );
  const expire100 = maintainQuestBoard(open100.stat, { chatCount: 46, historyStats: [open100.stat, open100.stat, stat100Prev] });
  assert.equal(expire100.stat['事件']['任务情报板']['导演状态'], undefined, '100 终章间章到期后应自然结束，绝不再续 +6 到 52');
  assert.equal(expire100.stat['事件']['任务情报板']['羁绊']['已结算间章'], undefined, '100 终章间章到期后必须清掉 已结算间章 水印');

  // 4) 单角色 × 关闭（同步清进行中 + 收束 50 间章）与恢复 + 修改模式手动解 50 锁
  const disabledRes = disableCharacterBond(ext50.stat, '艾拉', { chatCount: 21 });
  assert.equal(disabledRes.stat['事件']['任务情报板']['羁绊']['已关闭'].includes('艾拉'), true);
  assert.equal(disabledRes.stat['事件']['任务情报板']['羁绊']['进行中'], undefined);
  assert.equal(disabledRes.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 23);

  const restoredRes = restoreCharacterBond(disabledRes.stat, '艾拉');
  assert.equal(restoredRes.stat['事件']['任务情报板']['羁绊'], undefined, '全部为空时应自动移除 羁绊 节点保持零冗余');

  const unlockedMan = manualUnlockBond50(makeStat({ 艾拉: { 好感度: 50 } }), '艾拉');
  assert.equal(unlockedMan.stat['事件']['任务情报板']['羁绊']['解锁50'].includes('艾拉'), true);
  const cancelPend = cancelBondQuestRequest(started100.stat);
  assert.equal(cancelPend.stat['事件']['任务情报板']['羁绊']['待开启'], undefined);
  const abRes = abandonActiveBondQuest(ext50.stat, { chatCount: 21 });
  assert.equal(abRes.stat['事件']['任务情报板']['羁绊'], undefined);
});

test('冒险日记「角色附记」与羁绊页真实 DOM 渲染交互（PC双页 / 手机切换 / 二次确认关闭 / 折叠恢复）', () => {
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const clsSet = new Set();
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => clsSet.add(x)),
        remove: (...xs) => xs.forEach((x) => clsSet.delete(x)),
        contains: (x) => clsSet.has(x),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') {
          clsSet.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
        } else if (k === 'disabled') {
          node.disabled = true;
        } else if (k === 'hidden') {
          node.hidden = true;
        }
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      append(...xs) {
        for (const x of xs) {
          if (x === null || x === undefined || x === false) continue;
          if (typeof x === 'string') node.children.push({ tagName: '#TEXT', textContent: x, children: [], classList: { contains: () => false } });
          else node.children.push(x);
        }
      },
      appendChild(c) { node.append(c); return c; },
      addEventListener(t, fn) {
        const arr = listeners.get(t) || [];
        arr.push(fn);
        listeners.set(t, arr);
      },
      click() {
        if (node.disabled) return;
        for (const fn of listeners.get('click') || []) fn({ target: node, currentTarget: node, preventDefault() {} });
      },
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
      enumerable: true,
    });
    return node;
  };
  const walk = (n, fn) => { fn(n); for (const c of n.children || []) walk(c, fn); };
  const findAll = (n, pred) => { const out = []; walk(n, (x) => { if (pred(x)) out.push(x); }); return out; };
  const collectText = (n) => `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`;
  globalThis.document = {
    createElement: (t) => makeNode(t),
    createTextNode: (s) => ({ tagName: '#TEXT', textContent: String(s), children: [], classList: { contains: () => false } }),
  };

  try {
    const stat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-16日' },
      关系列表: {
        艾拉: { 好感度: 50, 在场: true, 关系: '同行伙伴', 职业: '药剂学徒', 生命层级: '二层' },
        塞琳: { 好感度: 100, 在场: false, 关系: '挚友', 命定契约: true, 生命层级: '四层' },
        已关角色: { 好感度: 50, 在场: false },
      },
      事件: {
        任务情报板: {
          区域: '风车镇',
          列表: [],
          羁绊: { 已关闭: ['已关角色'] },
          任务日记: [
            {
              标题: '雨夜的药箱',
              类别: '角色羁绊',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-15日',
              结局: '完成',
              心情: '踏实',
              正文: '陪艾拉找回了师父留下的旧手札，她没有再把担忧藏在心里。',
              角色附记: {
                角色: '艾拉',
                档位: 50,
                想法: '没想到他真的愿意听我把这些小事说完，没有催我也没有笑我。',
                态度: '愿意多信他几分，但各自的分寸还得慢慢处。',
              },
            },
          ],
        },
      },
    };
    const st = readState(stat, { bondLockEnabled: true });
    assert.equal(st.questBoard.diaryEntries[0].bondNote.character, '艾拉');
    assert.equal(st.questBoard.diaryEntries[0].bondNote.tier, 50);

    // 1) 冒险日记 DOM 渲染角色第一视角标识与内心评价便签
    const diaryTree = renderDiaryView(st.questBoard, { selectedIndex: 0, compact: false });
    const diaryText = collectText(diaryTree);
    assert.match(diaryText, /羁绊 · 艾拉视角/);
    assert.match(diaryText, /艾拉第一视角/);
    assert.match(diaryText, /50 破冰/);
    assert.match(diaryText, /艾拉 · 内心评价/);
    assert.match(diaryText, /复兴纪元488年-4月-15日/);
    assert.match(diaryText, /没想到他真的愿意听我把这些小事说完/);
    assert.match(diaryText, /关系定义/);
    assert.match(diaryText, /愿意多信他几分/);

    // 2) 羁绊页 PC 双页渲染：选中塞琳（直冲100），校验主/次按钮、二次确认关闭框、折叠恢复区
    let startedArgs = null;
    let confirmedDisable = '';
    let restoredName = '';
    const bondTree = renderBondView(st.questBoard, {
      selectedChar: '塞琳',
      compact: false,
      disabledOpen: true,
      confirmDisableChar: '塞琳',
      editMode: true,
      onStartBond: (name, tier, type, opts) => { startedArgs = { name, tier, type, opts }; },
      onConfirmDisable: (name) => { confirmedDisable = name; },
      onRestoreChar: (name) => { restoredName = name; },
    });
    const bondText = collectText(bondTree);
    assert.match(bondText, /开启专属任务/);
    assert.match(bondText, /仅预约（自行对话）/);
    assert.match(bondText, /先补演 50 溯心篇/);
    assert.match(bondText, /关闭后将不再触发「塞琳」的专属任务线，同时解除其 50 好感上限锁定，确定吗/);
    assert.match(bondText, /已关闭的角色线（1）/);

    const startBtn = findAll(bondTree, (n) => n.getAttribute?.('data-bond-start') === '塞琳:100:draft')[0];
    assert.ok(startBtn);
    startBtn.click();
    assert.equal(startedArgs.name, '塞琳');
    assert.equal(startedArgs.tier, 100);
    assert.equal(startedArgs.opts.appendDraft, true);

    const confirmBtn = findAll(bondTree, (n) => n.getAttribute?.('data-bond-confirm-disable') === '塞琳')[0];
    assert.ok(confirmBtn);
    confirmBtn.click();
    assert.equal(confirmedDisable, '塞琳');

    const restoreBtn = findAll(bondTree, (n) => n.getAttribute?.('data-bond-restore') === '已关角色')[0];
    assert.ok(restoreBtn);
    restoreBtn.click();
    assert.equal(restoredName, '已关角色');

    // 3) PC 端选中进行中角色且触发关闭确认时，左右两页只渲染 1 份确认框（绝不双弹）
    const activeStat = JSON.parse(JSON.stringify(stat));
    activeStat['事件']['任务情报板']['羁绊'] = {
      进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '共历' },
    };
    const stAct = readState(activeStat, { bondLockEnabled: true });
    let reqDisable = '';
    let canceledDisable = false;
    const pcActTree = renderBondView(stAct.questBoard, {
      selectedChar: '艾拉',
      compact: false,
      confirmDisableChar: '艾拉',
      onRequestDisable: (n) => { reqDisable = n; },
      onCancelDisable: () => { canceledDisable = true; },
    });
    assert.equal(findAll(pcActTree, (n) => n.classList.contains('qh-bond-confirm')).length, 1, 'PC 双页选中同一进行中角色时只应出现 1 个二次确认框');
    const closeXBtn = findAll(pcActTree, (n) => n.classList.contains('qh-bond-close-x'))[0];
    closeXBtn.click();
    assert.equal(reqDisable, '艾拉');
    const cancelBtn = findAll(pcActTree, (n) => n.tagName === 'BUTTON' && collectText(n) === '取消')[0];
    cancelBtn.click();
    assert.equal(canceledDisable, true);

    // 4) 手机端 compact: true 列表 ↔ 详情切换（含返回列表回调）与 CSS 5 页签网格契约
    let mobileBacked = false;
    const mobileList = renderBondView(st.questBoard, { selectedChar: '塞琳', compact: true, mobileDetailOpen: false });
    assert.equal(findAll(mobileList, (n) => n.classList.contains('qh-bond-row')).length, 2, '手机列表页应渲染角色行');
    assert.equal(findAll(mobileList, (n) => n.classList.contains('qh-bond-detail')).length, 0, '手机列表页不渲染右页详情');
    const mobileDetail = renderBondView(st.questBoard, {
      selectedChar: '塞琳',
      compact: true,
      mobileDetailOpen: true,
      onBackMobileList: () => { mobileBacked = true; },
    });
    assert.equal(findAll(mobileDetail, (n) => n.classList.contains('qh-bond-detail')).length, 1, '手机详情页应渲染角色档案');
    const backBtn = findAll(mobileDetail, (n) => n.tagName === 'BUTTON' && collectText(n).includes('返回角色列表'))[0];
    assert.ok(backBtn);
    backBtn.click();
    assert.equal(mobileBacked, true);

    const panelCss = fs.readFileSync(path.join(__dirname, 'src', 'panel.css'), 'utf8');
    assert.match(panelCss, /grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/, '手机端 5 页签必须采用 5 列等宽网格避免设置页签被裁切');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('世界书 EJS 角色羁绊全链路：零闲置 +0 Token、间章轻引子直冲100优先、50/100 规则与在场角色附记防 OOC 回喂校准', () => {
  const wbJson = buildWorldbookJson(assembleWorldbookSource(), WORLDBOOK_VERSION);
  const plotSrc = wbJson.entries['0'].content;
  const updateSrc = wbJson.entries['1'].content;

  // 1) 零闲置严格 +0 Token：无进行中/无预约/非间章/无在场日记附记
  const idleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-16日' },
    关系列表: {
      艾拉: { 好感度: 50, 在场: true, 生命层级: '二层' },
      离场同伴: { 好感度: 80, 在场: false },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-16日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'C', 标题: '风车失窃', 方式: '委托', 预期收益: ['200Z'] },
          { id: 'q2', 类别: '本地主线', 等级: 'D', 标题: '磨坊修缮', 方式: '委托', 预期收益: ['100Z'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '送药', 方式: '委托', 预期收益: ['50Z'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '寻猫', 方式: '委托', 预期收益: ['50Z'] },
        ],
        任务日记: [
          {
            标题: '旧日并肩',
            日期: '复兴纪元488年-4月-10日',
            正文: '与离场同伴共渡难关。',
            角色附记: { 角色: '离场同伴', 档位: 50, 想法: '值得托付后背。', 态度: '稳重的战友。' },
          },
        ],
      },
    },
  };
  const chat10 = Array.from({ length: 10 }, (_, i) => ({ is_user: i % 2 === 0, mes: '普通对话' }));
  const idlePlot = renderEjs(idleStat, { chat: chat10, source: plotSrc });
  const idleUpd = renderEjs(idleStat, { chat: chat10, source: updateSrc });
  assert.doesNotMatch(idlePlot, /角色羁绊|间章羁绊引子|同伴羁绊记忆/, '非间章无进行中且无在场附记时，剧情引导条不得注入任何羁绊内容');
  assert.doesNotMatch(idleUpd, /角色羁绊更新|角色附记/, '非间章无进行中时，变量更新条不得注入任何羁绊内容');

  // 2) 间章期多人达标：直冲 100 优先于 50 破冰，仅挑 1 位在场角色，且自动跳过已关闭与外部 Hook 接管角色
  const interludeStat = JSON.parse(JSON.stringify(idleStat));
  interludeStat['事件']['任务情报板']['导演状态'] = { 间章至消息数: 16 };
  interludeStat['关系列表']['塞琳'] = { 好感度: 100, 在场: true, 生命层级: '四层' };
  interludeStat['关系列表']['外链女'] = { 好感度: 100, 在场: true, 生命层级: '五层' };
  const cueHooks = {
    ext100: { active: true, title: '外链终章', bond: { character: '外链女', tier: 100 } },
  };
  const cuePlot = renderEjs(interludeStat, { chat: chat10, eventHooks: cueHooks, source: plotSrc });
  assert.match(cuePlot, /间章羁绊引子（塞琳｜100 终章前兆）/, '直冲 100 应跳过 50 直接给出 100 终章引子，且跳过外部 Hook 接管角色');
  assert.doesNotMatch(cuePlot, /间章羁绊引子（艾拉/, '同轮仅挑选最贴合的 1 位在场角色');

  // 3) 50 破冰进行中 + 在场角色日记附记防 OOC 双向校准（含 100 覆盖 50、好感跌破 30 回落校准、50 档升到 >=75 升温校准及 60 境界不误触）
  const active50Stat = JSON.parse(JSON.stringify(idleStat));
  active50Stat['关系列表']['艾拉'] = { 好感度: 50, 在场: true, 生命层级: '二层', 背景故事: '原背景。' };
  active50Stat['关系列表']['旧友'] = { 好感度: 20, 在场: true };
  active50Stat['关系列表']['挚友'] = { 好感度: 100, 在场: true };
  active50Stat['关系列表']['升温同伴'] = { 好感度: 82, 在场: true };
  active50Stat['关系列表']['常态同伴'] = { 好感度: 60, 在场: true };
  active50Stat['事件']['任务情报板']['羁绊'] = {
    进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '共历', 摘要: '一起查清旧手札下落' },
  };
  active50Stat['事件']['任务情报板']['任务日记'] = [
    {
      标题: '旧友破冰',
      日期: '复兴纪元488年-4月-1日',
      正文: '曾经并肩。',
      角色附记: { 角色: '旧友', 档位: 50, 想法: '他其实挺讲义气的。', 态度: '初步信赖的朋友。' },
    },
    {
      标题: '挚友50篇',
      日期: '复兴纪元488年-4月-2日',
      正文: '初识破冰。',
      角色附记: { 角色: '挚友', 档位: 50, 想法: '旧的50想法。', 态度: '旧的50态度。' },
    },
    {
      标题: '挚友100终章',
      日期: '复兴纪元488年-4月-12日',
      正文: '终章定格。',
      角色附记: { 角色: '挚友', 档位: 100, 想法: '新的100终章想法。', 态度: '彼此托付终身的搭档。' },
    },
    {
      标题: '升温同伴50篇',
      日期: '复兴纪元488年-4月-3日',
      正文: '一起度过暴雨夜。',
      角色附记: { 角色: '升温同伴', 档位: 50, 想法: '有他在身边轻松了不少。', 态度: '默契不错的同伴。' },
    },
    {
      标题: '常态同伴50篇',
      日期: '复兴纪元488年-4月-4日',
      正文: '同路护送商队。',
      角色附记: { 角色: '常态同伴', 档位: 50, 想法: '办事可靠。', 态度: '能放心合作的熟人。' },
    },
    {
      标题: '离场角色日记',
      日期: '复兴纪元488年-4月-12日',
      正文: '离场同伴。',
      角色附记: { 角色: '离场同伴', 档位: 50, 想法: '不该被回喂的离场想法。', 态度: '离场态度。' },
    },
  ];
  const act50Plot = renderEjs(active50Stat, { chat: chat10, source: plotSrc });
  const act50Upd = renderEjs(active50Stat, { chat: chat10, source: updateSrc });
  assert.match(act50Plot, /角色羁绊线（艾拉｜50 破冰篇｜进行中）/);
  assert.match(act50Plot, /不得为了贴合「50 破冰」标签而回退态度或重新疏远/, '50 档引导必须明确保留既有关系温度不倒退');
  assert.match(act50Plot, /不套用常规委托骨架、微词条与 6 栏收益表/);
  assert.match(act50Plot, /2层→上限优良/, '应按角色实际生命层级算出精确品质上限');
  assert.match(act50Plot, /同伴羁绊记忆.*不用旧记录压低态度/);
  assert.match(act50Plot, /挚友（100终章｜复兴纪元488年-4月-12日）：内心评价「新的100终章想法。」｜对 <user> 关系定义「彼此托付终身的搭档。」/);
  assert.doesNotMatch(act50Plot, /旧的50想法/, '完成 100 后应仅回喂最新 1 条，不叠加旧 50 附记');
  assert.doesNotMatch(act50Plot, /不该被回喂的离场想法/, '离场角色附记严禁注入');
  assert.match(act50Plot, /旧友（50破冰｜复兴纪元488年-4月-1日）.*记录校准：当前好感度为 20/, '好感跌破 30 时必须附带回落校准');
  assert.match(act50Plot, /升温同伴（50破冰｜复兴纪元488年-4月-3日）.*记录校准：当前好感度已升到 82，本条仅作早期记忆参考，以当前亲密程度为准/, '50 档旧附记在好感升到 >=75 时必须附带升温校准防止拉冷');
  assert.doesNotMatch(act50Plot, /常态同伴（50破冰｜复兴纪元488年-4月-4日）.*记录校准/, '好感 60 在正常区间不应误触发校准');
  assert.match(act50Upd, /角色羁绊更新（艾拉｜50档）/);
  assert.match(act50Upd, /有角色羁绊启幕、推进或结案时按上方「角色羁绊更新」写入/, '同区域常规停留总指令必须放行羁绊更新');
  assert.match(act50Upd, /任务日记: 仅在角色「艾拉」的 50 档羁绊专属线正式结案时写入.*以「艾拉」本人第一人称静默写入 `\/事件\/任务情报板\/任务日记` 1 篇日记.*`类别`（写 `角色羁绊`）/);
  assert.doesNotMatch(act50Upd, /常规任务以 <user> 第一人称/, '纯羁绊轮必须命中 bond_only 而不是退化回 full 日记');
  assert.match(act50Upd, /不得保留 `<user>` 字面量/);
  assert.match(act50Upd, /角色附记:.*50 档关系定义按结案时的实际关系与角色原性格如实书写.*不得为了贴合 50 档数值而把已经亲近的角色写回疏离/);
  assert.doesNotMatch(act50Upd, /上限为初步信赖/, '不得写死 50 档态度天花板导致高亲密度角色降温');
  assert.match(act50Upd, /\/关系列表\/艾拉\/背景故事/);

  // 4) 100 终章进行中：屏蔽导演待引爆，不硬冻常规公告板，输出终章静默、命定契约解耦与行动笔记支持
  const active100Stat = JSON.parse(JSON.stringify(idleStat));
  active100Stat['事件']['任务情报板']['列表'] = []; // 空列表触发 init/refill 测试不硬冻
  active100Stat['事件']['任务情报板']['导演状态'] = {
    待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '裂纹', 触发后消息数: '5', 过期消息数: '20' }],
  };
  active100Stat['事件']['任务情报板']['羁绊'] = {
    解锁50: ['艾拉'],
    进行中: { 角色: '艾拉', 档位: 100, 类型: '终章', 标题: '晨光誓言', 阶段: '代价与抉择' },
  };
  const act100Plot = renderEjs(active100Stat, { chat: chat10, source: plotSrc });
  const act100Upd = renderEjs(active100Stat, { chat: chat10, source: updateSrc });
  assert.match(act100Plot, /终章静默/);
  assert.match(act100Plot, /与原版「命定契约」解耦/);
  assert.match(act100Plot, /恋人、挚友、战友、死党、同盟或共担秘密的同道都可以.*不强求表白式誓言/);
  assert.doesNotMatch(act100Plot, /异常细节/, '100 终章进行中必须屏蔽导演伏笔引爆');
  assert.doesNotMatch(act100Upd, /除「因果引爆」按到期引信写入外/, '100 终章进行中时剧情追加不应保留因果引爆豁免前缀');
  assert.match(act100Upd, /战友、死党、同盟或恋人都可以/);
  assert.match(act100Upd, /行动笔记对象[\s\S]*bond_艾拉/, '100 终章应复用行动笔记设施');
  assert.match(act100Upd, /结案100/);

  // 5) 语体反回潮断言：覆盖间章轻引子、50 破冰、100 终章及待开启预约态
  const pendStat = JSON.parse(JSON.stringify(idleStat));
  pendStat['事件']['任务情报板']['羁绊'] = { 待开启: { 角色: '艾拉', 档位: 50, 类型: '破冰', 消息数: 10 } };
  const pendPlot = renderEjs(pendStat, { chat: chat10, source: plotSrc });
  const pendUpd = renderEjs(pendStat, { chat: chat10, source: updateSrc });
  const bondBanRe = /玩家|掉宝表|灭门旧仇|天降血缘|空降反派|秒解|防死锁|甜宠|贴贴|死心塌地|未接茬|满配|情由|确已|落定|绝不擅自|须满足|须具体|当刻|往回写冷|强行降温|热络|升至|流水账|真切|凝练|自然定格|不要遗漏/;
  for (const [label, out] of [
    ['cuePlot', cuePlot],
    ['pendPlot', pendPlot],
    ['pendUpd', pendUpd],
    ['act50Plot', act50Plot],
    ['act50Upd', act50Upd],
    ['act100Plot', act100Plot],
    ['act100Upd', act100Upd],
  ]) {
    assert.doesNotMatch(out, bondBanRe, `${label} 不得出现古风、口语黑话或「玩家」指代回潮`);
  }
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
  assert.match(idleUpd, /支线任务与日常琐事不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);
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
  assert.match(sideUpd, /支线任务与日常琐事不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);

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

  // 3) 纯本地主线推进（无历史笔记、无历史日记）：跳过剧情跨城/5天/10天/+1档，笔记走首轮无改判/单支新建路径，日记省略续写Patch，完整档词条
  const localStat = makeStat({ 任务列表: { 旧磨坊的夜半钟声: { 状态: '进行中' } } });
  localStat.事件.任务情报板.笔记 = { other_old: { c1: { 来源: '旧人', 标签: '旧线索', 状态: '备忘', 内容: '旧记录' } } };
  const localPlot = renderEjs(localStat, { source: plotSrc });
  const localUpd = renderEjs(localStat, { source: updSrc });
  assert.equal(countBold(localPlot), 0);
  assert.equal(countBold(localUpd), 1);
  assert.match(localPlot, /节奏: 本地主线限本区/);
  assert.doesNotMatch(localPlot, /已接取的剧情任务跨城多线推进|放宽到 10 天|动态刷新该条 `时限` 与 `地点`|第 1 栏核心品质可\+1 档/);
  assert.match(localUpd, /仅 `本地主线` 进入明确截止节点补写或刷新 `时限` 时/);
  assert.doesNotMatch(localUpd, /跨地进入新阶段更新 `地点`/);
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
  assert.match(bondUpdNoC, /支线任务与日常琐事不改写词条；传闻、前兆与单城局部波动不写入 `世界` 词条/);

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

  // 7) 第 10 项：refill 且板上已有 >= 2 条本地主线时关闭稀缺伏笔槽；< 2 条本地主线时照常开启
  const refill2LocalStat = makeStat();
  refill2LocalStat.事件.任务情报板.列表 = [
    JSON.parse(JSON.stringify(baseItems[1])),
    JSON.parse(JSON.stringify(baseItems[2])),
  ];
  const refill2LocalUpd = renderEjs(refill2LocalStat, { source: updSrc });
  assert.match(refill2LocalUpd, /补足空缺/);
  assert.doesNotMatch(refill2LocalUpd, /稀缺伏笔槽/, 'refill 已有 2 条本地主线时应关闭稀缺伏笔槽');

  const refill1LocalStat = makeStat();
  refill1LocalStat.事件.任务情报板.列表 = [
    JSON.parse(JSON.stringify(baseItems[1])),
    JSON.parse(JSON.stringify(baseItems[3])),
  ];
  const refill1LocalUpd = renderEjs(refill1LocalStat, { source: updSrc });
  assert.match(refill1LocalUpd, /补足空缺/);
  assert.match(refill1LocalUpd, /稀缺伏笔槽/, 'refill 仅 1 条本地主线时应照常开放稀缺伏笔槽');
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

test('事件链隐藏与普通委托放弃真实 DOM 交互：PC双页选态落位、二次确认不串位、事件链绝不渲染放弃按钮、折叠拉回与外部悬浮导航同步过滤', async () => {
  const builtDistCode = fs.readFileSync(path.join(__dirname, 'dist', 'quest-assistant.js'), 'utf8');
  const storage = new Map();
  let latestStat = {
    主角: { 等级: 5 },
    命运点数: 200,
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {
      '【主线】港口查账': { 状态: '进行中', 进展: '已核查货栈。' },
      巡逻护送: { 状态: '进行中', 详情: '日常巡逻', 奖励: '120Z' },
    },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        更新日: '复兴纪元488年-4月-14日',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '港口查账', 方式: '调查', 摘要: '核对旧账。', 预期收益: ['账簿 ×1', '200Z', '印信 ×1'] },
        ],
        笔记: {
          lunar_choice: {
            c1: { 来源: '线人', 标签: '月影密信', 状态: '备忘', 内容: '裂月祭坛线索。' },
          },
          q1: {
            c1: { 来源: '账房', 标签: '缺页', 状态: '备忘', 内容: '运费账少了两页。' },
          },
        },
        曾接取: ['港口查账'],
      },
    },
  };
  const liveEventHooks = {
    lunar_choice: {
      active: true,
      title: '裂月的选择',
      stage: '千里传闻',
      summary: '独立事件链测试。',
      rewards: ['星纹信物 ×1'],
      notes: { enabled: true },
    },
  };

  const createIframePanelDom = () => {
    const matchSel = (node, sel) => {
      if (!node || typeof node !== 'object' || node.nodeType === 3 || !node._classes) return false;
      const s = sel.trim();
      if (s.startsWith('#')) return node.id === s.slice(1);
      if (s.startsWith('.')) return node._classes.has(s.slice(1));
      return node.tagName === s.toUpperCase();
    };
    const collectAll = (rootNode, sel, out = []) => {
      for (const c of rootNode.children || []) {
        if (matchSel(c, sel)) out.push(c);
        collectAll(c, sel, out);
      }
      return out;
    };
    const mk = (tag) => {
      const node = {
        tagName: String(tag).toUpperCase(),
        _id: '',
        _classes: new Set(),
        _attrs: new Map(),
        _listeners: new Map(),
        children: [],
        parentElement: null,
        ownerDocument: null,
        hidden: false,
        disabled: false,
        value: '',
        textContent: '',
        dataset: {},
        style: {},
        scrollTop: 0,
        offsetWidth: 100,
        get id() { return this._id; },
        set id(v) { this._id = String(v || ''); },
        get className() { return Array.from(this._classes).join(' '); },
        set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); },
        get isConnected() {
          let cur = this;
          while (cur) {
            if (cur === doc.documentElement) return true;
            cur = cur.parentElement;
          }
          return false;
        },
        set innerHTML(v) {
          if (!v) this.children = [];
          this._rawHtml = String(v || '');
        },
        get innerHTML() { return this._rawHtml || ''; },
        classList: null,
        focus() { doc.activeElement = this; },
        dispatchEvent(ev) {
          const event = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
          if (!event.target) event.target = this;
          event.currentTarget = this;
          if (typeof event.preventDefault !== 'function') event.preventDefault = () => {};
          if (typeof event.stopPropagation !== 'function') event.stopPropagation = () => {};
          for (const fn of this._listeners.get(event.type) || []) fn(event);
          return !event.defaultPrevented;
        },
        closest(sel) {
          let cur = this;
          while (cur) {
            if (matchSel(cur, sel)) return cur;
            cur = cur.parentElement;
          }
          return null;
        },
        setAttribute(k, v) {
          const val = String(v);
          if (k === 'id') this.id = val;
          else {
            this._attrs.set(k, val);
            if (k === 'hidden') this.hidden = true;
          }
        },
        getAttribute(k) {
          if (k === 'id') return this.id || null;
          return this._attrs.has(k) ? this._attrs.get(k) : null;
        },
        removeAttribute(k) {
          if (k === 'id') this.id = '';
          else this._attrs.delete(k);
          if (k === 'hidden') this.hidden = false;
        },
        append(...items) {
          for (const it of items) {
            if (it == null || it === false) continue;
            if (typeof it === 'string' || typeof it === 'number') {
              this.children.push({ nodeType: 3, textContent: String(it), parentElement: this });
            } else {
              it.parentElement = this;
              it.ownerDocument = doc;
              this.children.push(it);
            }
          }
        },
        appendChild(child) { this.append(child); return child; },
        remove() {
          if (this.parentElement) {
            this.parentElement.children = this.parentElement.children.filter((x) => x !== this);
            this.parentElement = null;
          }
        },
        addEventListener(type, fn) {
          if (!this._listeners.has(type)) this._listeners.set(type, new Set());
          this._listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); },
        click() { this.dispatchEvent({ type: 'click' }); },
        querySelector(sel) { return collectAll(this, sel)[0] || null; },
        querySelectorAll(sel) { return collectAll(this, sel); },
        getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 }; },
      };
      Object.defineProperty(node, 'textContent', {
        get() {
          if (this.children.length) return this.children.map((c) => c.textContent || '').join('');
          return this._text || '';
        },
        set(v) {
          this.children = [];
          this._text = String(v ?? '');
        },
      });
      node.classList = {
        add: (...cs) => cs.forEach((c) => c && node._classes.add(c)),
        remove: (...cs) => cs.forEach((c) => node._classes.delete(c)),
        toggle: (c, force) => {
          const on = force === undefined ? !node._classes.has(c) : Boolean(force);
          if (on) node._classes.add(c); else node._classes.delete(c);
          return on;
        },
        contains: (c) => node._classes.has(c),
      };
      return node;
    };
    const doc = {
      readyState: 'complete',
      activeElement: null,
      _listeners: new Map(),
      head: null,
      body: null,
      documentElement: null,
      createElement: (t) => mk(t),
      createElementNS: (_ns, t) => mk(t),
      createTextNode: (t) => ({ nodeType: 3, textContent: String(t ?? ''), parentElement: null }),
      getElementById(id) { return collectAll(doc.documentElement, `#${id}`)[0] || null; },
      querySelector(sel) { return collectAll(doc.documentElement, sel)[0] || null; },
      querySelectorAll(sel) { return collectAll(doc.documentElement, sel); },
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, new Set());
        this._listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); },
    };
    doc.documentElement = mk('html');
    doc.head = mk('head');
    doc.body = mk('body');
    doc.documentElement.append(doc.head, doc.body);
    return doc;
  };

  const createdNodes = new Map();
  const hostDocListeners = new Map();
  const stEventListeners = new Map();
  const matchHostSel = (node, sel) => {
    if (!node || typeof node !== 'object' || node.nodeType === 3 || !node._classes) return false;
    const s = sel.trim();
    if (s.startsWith('#')) return node.id === s.slice(1);
    if (s.startsWith('.')) return node._classes.has(s.slice(1));
    return node.tagName === s.toUpperCase();
  };
  const collectHostAll = (rootNode, sel, out = []) => {
    for (const c of rootNode.children || []) {
      if (matchHostSel(c, sel)) out.push(c);
      collectHostAll(c, sel, out);
    }
    return out;
  };
  const makeHostEl = (tag) => {
    const el = {
      tagName: String(tag).toUpperCase(),
      id: '',
      isConnected: true,
      _classes: new Set(),
      _text: '',
      _rawHtml: '',
      hidden: false,
      style: {
        setProperty(k, v) { this[k] = v; },
        removeProperty(k) { delete this[k]; },
      },
      children: [],
      _attrs: new Map(),
      _listeners: new Map(),
      contentWindow: null,
      get className() { return Array.from(this._classes).join(' '); },
      set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); },
      get innerHTML() { return this._rawHtml; },
      set innerHTML(v) {
        if (!v) this.children = [];
        this._rawHtml = String(v || '');
      },
      get textContent() {
        if (this.children.length) return this.children.map((c) => c.textContent || '').join('');
        return this._text || '';
      },
      set textContent(v) {
        this.children = [];
        this._text = String(v ?? '');
      },
      setAttribute(k, v) {
        const val = String(v);
        if (k === 'id') this.id = val;
        else {
          this._attrs.set(k, val);
          if (k === 'hidden') this.hidden = true;
        }
      },
      getAttribute(k) { return k === 'id' ? (this.id || null) : (this._attrs.get(k) || null); },
      removeAttribute(k) {
        if (k === 'id') this.id = '';
        else this._attrs.delete(k);
        if (k === 'hidden') this.hidden = false;
      },
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, new Set());
        this._listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); },
      append(...xs) {
        for (const x of xs) {
          if (x == null || x === false) continue;
          if (typeof x === 'string' || typeof x === 'number') {
            this.children.push({ nodeType: 3, textContent: String(x), parentElement: this });
          } else if (typeof x === 'object') {
            x.parentElement = this;
            this.children.push(x);
            if (x.id) createdNodes.set(x.id, x);
          }
        }
      },
      appendChild(x) { this.append(x); return x; },
      remove() { if (this.id) createdNodes.delete(this.id); },
      querySelector(sel) { return collectHostAll(this, sel)[0] || null; },
      querySelectorAll(sel) { return collectHostAll(this, sel); },
      getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 }; },
      classList: null,
    };
    el.classList = {
      add: (...cs) => cs.forEach((c) => c && el._classes.add(c)),
      remove: (...cs) => cs.forEach((c) => el._classes.delete(c)),
      toggle: (c, force) => {
        const on = force === undefined ? !el._classes.has(c) : Boolean(force);
        if (on) el._classes.add(c); else el._classes.delete(c);
        return on;
      },
      contains: (c) => el._classes.has(c),
    };
    return el;
  };
  const hostDoc = {
    readyState: 'complete',
    documentElement: Object.assign(makeHostEl('html'), { clientWidth: 1200, clientHeight: 800 }),
    head: makeHostEl('head'),
    body: makeHostEl('body'),
    createElement(tag) {
      const node = makeHostEl(tag);
      if (String(tag).toLowerCase() === 'iframe') {
        Object.defineProperty(node, 'srcdoc', {
          set(html) {
            this._srcdoc = String(html || '');
            const iDoc = createIframePanelDom();
            const iWin = {
              document: iDoc,
              parent: hostWin,
              top: hostWin,
              innerWidth: 1200,
              innerHeight: 800,
              localStorage: hostWin.localStorage,
              addEventListener: () => {},
              removeEventListener: () => {},
              matchMedia: (q) => ({
                matches: String(q).includes('max-width: 768px') ? iWin.innerWidth <= 768 : false,
                addEventListener() {},
                removeEventListener() {},
              }),
              requestAnimationFrame: (cb) => setTimeout(cb, 0),
              cancelAnimationFrame: (id) => clearTimeout(id),
              setTimeout,
              clearTimeout,
              Promise,
              URL,
              Blob,
            };
            iWin.window = iWin;
            iWin.self = iWin;
            node.contentWindow = iWin;
            const scriptMatch = this._srcdoc.match(/<script>([\s\S]*)<\/script>/i);
            if (scriptMatch) {
              const iCtx = vm.createContext(iWin);
              vm.runInContext(scriptMatch[1], iCtx);
            }
            setTimeout(() => {
              for (const fn of node._listeners.get('load') || []) fn({ target: node });
            }, 0);
          },
          get() { return this._srcdoc || ''; },
        });
      }
      return node;
    },
    getElementById(id) { return createdNodes.get(id) || null; },
    querySelector() { return null; },
    addEventListener(t, fn) {
      if (!hostDocListeners.has(t)) hostDocListeners.set(t, new Set());
      hostDocListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { hostDocListeners.get(t)?.delete(fn); },
  };
  const origBodyAppend = hostDoc.body.append.bind(hostDoc.body);
  hostDoc.body.append = (...xs) => {
    for (const x of xs) if (x && x.id) createdNodes.set(x.id, x);
    return origBodyAppend(...xs);
  };
  hostDoc.body.appendChild = (x) => { hostDoc.body.append(x); return x; };

  const chatMessages = [
    { is_user: false, swipe_id: 0, variables: [{ stat_data: latestStat }] },
  ];
  let replaceMvuDataCalls = 0;
  const hostWin = {
    document: hostDoc,
    innerWidth: 1200,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    SillyTavern: {
      getContext: () => ({
        chatId: 'dom-chat-1',
        chat: chatMessages,
        eventSource: {
          on(ev, fn) {
            if (!stEventListeners.has(ev)) stEventListeners.set(ev, new Set());
            stEventListeners.get(ev).add(fn);
          },
          removeListener(ev, fn) { stEventListeners.get(ev)?.delete(fn); },
        },
        eventTypes: { MESSAGE_RECEIVED: 'message_received' },
      }),
    },
    Mvu: {
      getMvuData: () => ({ stat_data: JSON.parse(JSON.stringify(latestStat)) }),
      replaceMvuData: async (data) => {
        replaceMvuDataCalls += 1;
        if (data && data.stat_data) {
          latestStat = JSON.parse(JSON.stringify(data.stat_data));
          chatMessages[0].variables[0].stat_data = latestStat;
        }
      },
    },
    TavernHelper: {
      getVariables: (opts = {}) => {
        if (opts && opts.type === 'chat') return { qa_event_hooks: JSON.parse(JSON.stringify(liveEventHooks)) };
        return { stat_data: JSON.parse(JSON.stringify(latestStat)) };
      },
      updateVariablesWith: async (updater) => {
        const cloned = { stat_data: JSON.parse(JSON.stringify(latestStat)) };
        const updated = await updater(cloned);
        if (updated && updated.stat_data) {
          latestStat = updated.stat_data;
          chatMessages[0].variables[0].stat_data = latestStat;
        }
        return updated;
      },
      getLastMessageId: () => 0,
      getChatMessages: () => chatMessages,
    },
    toastr: { success() {}, info() {}, warning() {}, error() {} },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Promise,
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;
  const ctx = vm.createContext({
    ...hostWin,
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Set,
    Map,
    RegExp,
    Error,
    TypeError,
    Number,
    String,
    Boolean,
    Symbol,
    URL,
    Blob,
  });

  vm.runInContext(builtDistCode, ctx);
  await hostWin.QuestHelperApp.open({ tab: 'board' });
  await new Promise((r) => setTimeout(r, 40));

  const pDoc = createdNodes.get('quest-helper-studio').contentWindow.document;
  const fabEl = createdNodes.get('quest-helper-fab');
  assert.ok(fabEl, '应挂载外部悬浮导航入口');
  assert.match(fabEl.querySelector('.qh-fab-drawer')?.textContent || '', /裂月的选择/, '隐藏前外部悬浮抽屉应包含带笔记的事件链');

  // 1) 首条默认选中事件链「裂月的选择」：只渲染「隐藏」按钮，绝不渲染「放弃委托」
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '裂月的选择');
  assert.ok(pDoc.querySelector('.qh-btn--chain-hide'), '事件链详情底栏应渲染「隐藏」按钮');
  assert.equal(pDoc.querySelector('.qh-btn--quest-abandon'), null, '事件链绝不能渲染「放弃委托」按钮');
  assert.equal(pDoc.querySelector('.qh-hidden-chains'), null, '无隐藏项时不显示底部折叠条');

  // 点击隐藏 -> 进入二次确认 -> 点确认隐藏
  pDoc.querySelector('.qh-btn--chain-hide').click();
  assert.ok(pDoc.querySelector('.qh-btn--chain-hide-confirm'), '点击隐藏后应进入二次确认态');
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();

  // 外部悬浮导航抽屉应实时滤掉已隐藏的事件链，仅保留普通任务「港口查账」
  const fabDrawerAfterHide = fabEl.querySelector('.qh-fab-drawer')?.textContent || '';
  assert.doesNotMatch(fabDrawerAfterHide, /裂月的选择/, '隐藏后外部悬浮导航抽屉必须实时排除该事件链');
  assert.match(fabDrawerAfterHide, /港口查账/, '隐藏事件链不应影响其他正常任务的外部抽屉入口');

  // 选态自动落位到下一条可见任务「港口查账」，确认态已彻底清空不串位，底部出现「已隐藏事件链 (1)」
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '港口查账', '隐藏后右页应自动落位到下一条可见任务');
  assert.equal(pDoc.querySelector('.qh-btn--chain-hide-confirm'), null, '确认态必须清空');
  assert.equal(pDoc.querySelector('.qh-btn--quest-abandon-confirm'), null, '确认框绝不可串到下一条任务上');
  assert.ok(pDoc.querySelector('.qh-btn--quest-abandon'), '落位到普通已接取任务后应显示「放弃委托」按钮');
  const drawerToggle = pDoc.querySelector('.qh-hidden-chains-toggle');
  assert.ok(drawerToggle, '存在已隐藏事件链时底部应出现折叠入口');
  assert.match(drawerToggle.textContent, /已隐藏事件链 \(1\)/);
  assert.equal(liveEventHooks.lunar_choice.active, true, '前端隐藏绝不修改原事件链变量');

  // 2) 在普通已接取任务「港口查账」点「放弃委托」-> 二次确认 -> 同步删带前缀的 /任务列表 与板上条目并落位「巡逻护送」
  pDoc.querySelector('.qh-btn--quest-abandon').click();
  assert.ok(pDoc.querySelector('.qh-btn--quest-abandon-confirm'), '点击放弃委托应进入二次确认态');
  pDoc.querySelector('.qh-btn--quest-abandon-confirm').click();
  await new Promise((r) => setTimeout(r, 40));

  assert.equal(replaceMvuDataCalls, 1, '放弃委托必须真实通过 replaceMvuData 持久化写回');
  assert.equal(latestStat.事件.任务情报板['待阅回执'], undefined, '玩家主动放弃不得弹出多余结案回执');
  assert.equal(latestStat.任务列表['【主线】港口查账'], undefined, '带前缀真实键必须被删除');
  assert.equal(latestStat.事件.任务情报板.列表.length, 0, '情报板列表应同步移出');
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '巡逻护送', '放弃后右页应自动落位到剩余剧情同步任务');
  assert.equal(pDoc.querySelector('.qh-btn--quest-abandon-confirm'), null, '放弃后确认态应清空不串位');
  assert.ok(pDoc.querySelector('.qh-btn--quest-abandon'), '剧情同步普通任务也应支持放弃委托');

  // 继续放弃「巡逻护送」-> /任务列表 变空但保留 {} 空对象，右页落入空态，底部「已隐藏事件链 (1)」仍可展开恢复
  pDoc.querySelector('.qh-btn--quest-abandon').click();
  pDoc.querySelector('.qh-btn--quest-abandon-confirm').click();
  await new Promise((r) => setTimeout(r, 40));

  assert.equal(replaceMvuDataCalls, 2, '放弃剧情同步普通任务也必须真实持久化写回');
  assert.ok(Object.prototype.hasOwnProperty.call(latestStat, '任务列表'));
  assert.deepEqual(JSON.parse(JSON.stringify(latestStat.任务列表)), {}, '删完最后一条普通任务后必须保留 {} 空对象');
  assert.ok(pDoc.querySelector('.qh-dossier-empty'), '全部清空后右页应落回空态不留残影');

  // 3) 切到「支线任务」空分类下展开折叠条并点击「恢复显示」，自动切回「全部」且选中展示
  const sidePill = pDoc.querySelectorAll('.qh-quest-pill').find((b) => b.textContent.includes('支线'));
  assert.ok(sidePill, '分类筛选栏应渲染「支线」按钮');
  sidePill.click();
  pDoc.querySelector('.qh-hidden-chains-toggle').click();
  const restoreBtn = pDoc.querySelector('.qh-hidden-chains-restore-btn');
  assert.ok(restoreBtn, '展开后应看到恢复显示按钮');
  restoreBtn.click();
  assert.equal(pDoc.querySelector('.qh-hidden-chains'), null, '恢复完毕后底部折叠条应自动消失');
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '裂月的选择', '恢复显示后应自动切回全部并选中展示');

  // 3b) 外部气泡/闪字基线联动：关闭面板后隐藏事件链 -> 隐藏期间新增笔记 c2 不提示且纳入 fullSnapshot -> 恢复后不把旧 c2 误报为新线索 -> 恢复后再新增 c3 正常触发提示
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  hostWin.QuestHelperApp.close();
  latestStat.事件.任务情报板.笔记.lunar_choice.c2 = { 来源: '密探', 标签: '隐藏期密信', 状态: '备忘', 内容: '隐藏期间产生的新笔记。' };
  const fireMessageReceived = async (waitMs = 500) => {
    for (const fn of stEventListeners.get('message_received') || []) fn();
    await new Promise((r) => setTimeout(r, waitMs));
  };
  const bubbleEl = fabEl.querySelector('.qh-fab-bubble');
  const hasCluePrompt = () => Boolean(
    bubbleEl?.classList?.contains('is-visible')
    || /获得 \d+ 条线索/.test(fabEl.textContent || ''),
  );
  await fireMessageReceived(500);
  assert.equal(hasCluePrompt(), false, '隐藏期间事件链新增笔记严禁触发外部线索提示');
  // 即使不经过 onUnreadSync 直接在本地恢复（模拟跨窗口/并发），fullSnapshot 仍已记录 c2，恢复后下一轮也不误报旧 c2
  storage.delete(`${HIDDEN_CHAINS_KEY}:dom-chat-1`);
  await fireMessageReceived(500);
  assert.equal(hasCluePrompt(), false, '恢复显示后 fullSnapshot 基线应拦截旧笔记 c2 防止误报新线索');
  // 恢复之后再产生真正的新笔记 c3 -> 正常触发外部线索提示（展开态原位闪字或收起态气泡）
  latestStat.事件.任务情报板.笔记.lunar_choice.c3 = { 来源: '密探', 标签: '恢复后新情报', 状态: '备忘', 内容: '恢复显示后新增的线索。' };
  await fireMessageReceived(500);
  assert.equal(hasCluePrompt(), true, '恢复显示后产生的新笔记应正常触发外部线索提示');
  assert.match(fabEl.textContent || '', /获得 1 条线索/);
  await hostWin.QuestHelperApp.open({ tab: 'board' });
  await new Promise((r) => setTimeout(r, 40));

  // 4) 同时隐藏 2 条事件链后在「支线任务」分类下点「全部恢复」，验证自动切回「全部」不落空
  latestStat.事件.开启 = true;
  latestStat.事件.结束 = false;
  latestStat.事件.标题 = '血姬之夜';
  latestStat.事件.阶段 = '序幕';
  createdNodes.get('quest-helper-studio').contentWindow.questHelperPanel.refresh();
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  assert.match(pDoc.querySelector('.qh-hidden-chains-toggle')?.textContent || '', /已隐藏事件链 \(2\)/);
  const sidePill2 = pDoc.querySelectorAll('.qh-quest-pill').find((b) => b.textContent.includes('支线'));
  assert.ok(sidePill2, '分类筛选栏应渲染「支线」按钮');
  sidePill2.click();
  pDoc.querySelector('.qh-hidden-chains-toggle').click();
  const restoreAllBtn = pDoc.querySelector('.qh-hidden-chains-restore-all');
  assert.ok(restoreAllBtn, '存在 >= 2 条隐藏事件链时应显示全部恢复按钮');
  restoreAllBtn.click();
  assert.equal(pDoc.querySelector('.qh-hidden-chains'), null);
  assert.ok(pDoc.querySelector('.qh-quest-title'), '在空分类下全部恢复后应自动切回全部并显示右页，不得落空');

  // 5) 手机端 compact 模式（窄屏 390px）：进入事件链二级详情点隐藏后自动退回列表并显示折叠条
  const iframeWin = createdNodes.get('quest-helper-studio').contentWindow;
  iframeWin.innerWidth = 390;
  hostWin.innerWidth = 390;
  iframeWin.questHelperPanel.refresh();
  const mobileCardHead = pDoc.querySelector('.qh-pocket-card-head');
  assert.ok(mobileCardHead, '窄屏应切入移动端卡片列表');
  mobileCardHead.click();
  assert.ok(pDoc.querySelector('.qh-mobile-detail-bar'), '点击卡片应进入移动端二级详情页');
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  assert.equal(pDoc.querySelector('.qh-mobile-detail-bar'), null, '手机端确认隐藏事件链后应自动退回一级列表');
  assert.match(pDoc.querySelector('.qh-hidden-chains-toggle')?.textContent || '', /已隐藏事件链 \(1\)/);

  hostWin.QuestHelperApp.stop();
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
  assert.match(initOrderUpd, /常规生成优先从当前驻地现有 `\[黄\]\/\[红\]` 词条矛盾中衍生委托或线索/);
  assert.doesNotMatch(initOrderUpd, /｜黑市\/地下或主动机会/);
  assert.doesNotMatch(initOrderPlot, /刷新情报板，正文氛围自然呼应/);

  const initAutoUpd = renderEjs({
    世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-14日' },
    事件: {},
  }, { source: updSrc });
  assertCleanOutput(initAutoUpd, 'stance-auto-upd');
  assert.match(initAutoUpd, /立场视角（随人设自动）:/);
  assert.match(initAutoUpd, /地下、反派或掠夺视角可以把 `\[绿\]` 词条作为掠夺或渗透目标/);
  assert.match(initAutoUpd, /如果 <user> 偏地下、反派或特定专长，按上方立场视角取材，不必凑齐全部品类/);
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
  assert.match(initUnderUpd, /｜黑市\/地下或主动机会（悬赏\/周旋\/探索\/危机）|｜黑市接洽或主动机会（周旋\/悬赏\/探索\/危机）/);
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

  // 3) 21 骨架原权保留验证：underworld 档下多轮抽签仍能正常抽到协同守防/护送突围/活体驯养，无隐式黑名单
  const seenTags = new Set();
  for (let d = 1; d <= 28; d += 1) {
    const out = renderEjs({
      世界: { 地点: `测试城${d}`, 时间: `复兴纪元488年-4月-${d}日` },
      事件: { 任务情报板: { 行动立场: 'underworld' } },
    }, { source: updSrc });
    for (const tag of ['协同守防', '护送突围', '活体驯养']) {
      if (out.includes(`【${tag}】`)) seenTags.add(tag);
    }
  }
  assert.ok(seenTags.has('协同守防'), 'underworld 档应保留【协同守防】原权重不被硬禁用');
  assert.ok(seenTags.has('护送突围'), 'underworld 档应保留【护送突围】原权重不被硬禁用');
  assert.ok(seenTags.has('活体驯养'), 'underworld 档应保留【活体驯养】原权重不被硬禁用');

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
  assert.doesNotMatch(rescanKeepLockedOut, /圣殿护送旧线/, '主动 rescan 应刷新未接取且未锁定的旧剧情任务');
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

  // 1) 剧情任务 1 演出 + 1 博弈抽选分布与防饿死验证（取消 late 硬截断后 span 词条不被饿死）
  let storyComboCount = 0;
  let storyRoleSplitHits = 0;
  let combatControlLossHits = 0;
  let mysteryTabooHits = 0;
  const extractStoryCombos = (out) => {
    const line = out.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    const m = line.match(/本轮剧情推荐：([\s\S]*?)｜本轮本地主线推荐/);
    if (!m) return [];
    return m[1].split(/；(?=【)/).filter(Boolean).map((seg) => {
      const skMatch = seg.match(/【([^】]+)】/);
      const mcMatches = Array.from(seg.matchAll(/\[([^\]]+)\]（/g)).map((x) => x[1]);
      return { sk: skMatch ? skMatch[1] : '', micros: mcMatches };
    });
  };

  for (let d = 1; d <= 24; d += 1) {
    const out = renderEjs({
      世界: { 地点: d % 2 ? '霜语城' : '风语港', 时间: `复兴纪元488年-8月-${d}日-10:00` },
      事件: {},
    }, { source: updSrc });
    for (const c of extractStoryCombos(out)) {
      if (c.micros.length === 2) {
        storyComboCount += 1;
        const r1 = microRoleByTag.get(c.micros[0]);
        const r2 = microRoleByTag.get(c.micros[1]);
        if (r1 && r2 && r1 !== r2) storyRoleSplitHits += 1;
      }
    }
  }
  assert.ok(storyComboCount >= 40, `24 轮剧情任务应产出足够双词条组合（当前 ${storyComboCount}）`);
  assert.ok(
    storyRoleSplitHits >= Math.floor(storyComboCount * 0.8),
    `剧情任务 1 演出 + 1 博弈配对率应占绝对主流（当前 ${storyRoleSplitHits}/${storyComboCount}）`,
  );

  // 战斗偏好下验证 [控制损失] (span) 不会被 [拦截报信] (late) 饿死
  const combatPref = serializeQuestGenPrefs({
    groups: { combat: 'prefer', craft: 'normal', explore: 'off', mystery: 'off' },
    disabledSkeletons: ['打造试制', '工程修筑', '重振产业'],
    disabledMicros: [],
  });
  for (let d = 1; d <= 30; d += 1) {
    const out = renderEjs({
      世界: { 地点: `铁壁堡${d % 3}`, 时间: `复兴纪元488年-9月-${d}日-10:00` },
      事件: { 任务情报板: { 生成偏好: combatPref } },
    }, { source: updSrc });
    for (const c of extractStoryCombos(out)) {
      if (c.micros.includes('控制损失')) combatControlLossHits += 1;
    }
  }
  assert.ok(combatControlLossHits >= 1, `取消 late 硬截断后，战斗骨架下 [控制损失](span) 不应被饿死（当前命中 ${combatControlLossHits} 次）`);

  // 悬疑偏好下验证 [遵守禁忌] (span) 不会被 [收尾清理] (late) 锁死饿死
  const mysteryPref = serializeQuestGenPrefs({
    groups: { combat: 'off', craft: 'off', explore: 'normal', mystery: 'prefer' },
    disabledSkeletons: ['灾变探索', '护送突围', '异常处置'],
    disabledMicros: [],
  });
  for (let d = 1; d <= 30; d += 1) {
    const out = renderEjs({
      世界: { 地点: `白塔城${d % 3}`, 时间: `复兴纪元488年-9月-${d}日-10:00` },
      事件: { 任务情报板: { 生成偏好: mysteryPref } },
    }, { source: updSrc });
    for (const c of extractStoryCombos(out)) {
      if (c.micros.includes('遵守禁忌')) mysteryTabooHits += 1;
    }
  }
  assert.ok(mysteryTabooHits >= 1, `取消 late 硬截断后，悬疑骨架下 [遵守禁忌](span) 不应被 [收尾清理] 锁死饿死（当前命中 ${mysteryTabooHits} 次）`);

  // 1.5) 极端 5 演 + 5 博（含「隐秘行动」与其余 9 条全互斥）下，剧情抽选预筛搭档后绝不退化为单微词条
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
  assert.equal(validateQuestGenPrefs(stealthIsolated5v5).ok, true, '合法的 5 演 + 5 博跨城可配对组合必须通过校验（防 hasStoryPair 误杀 5+5）');
  const stealthIsoSerialized = serializeQuestGenPrefs(stealthIsolated5v5);
  let stealthComboCount = 0;
  for (let d = 1; d <= 16; d += 1) {
    const out = renderEjs({
      世界: { 地点: `暗雾港${d % 4}`, 时间: `复兴纪元488年-10月-${d}日-10:00` },
      事件: { 任务情报板: { 生成偏好: stealthIsoSerialized } },
    }, { source: updSrc });
    for (const c of extractStoryCombos(out)) {
      stealthComboCount += 1;
      assert.equal(c.micros.length, 2, `5+5 含孤立「隐秘行动」时剧情骨架【${c.sk}】不应退化为单词条（实际 ${JSON.stringify(c.micros)}）`);
    }
  }
  assert.ok(stealthComboCount >= 24, `16 轮 5+5 孤立「隐秘行动」测试须实际提取到足够剧情组合（当前 ${stealthComboCount}）`);

  // 1.6) 世界书强认 版本: 2：传入不带 版本: 2 的旧 v1 生成偏好时必须按全默认处理，绝不按旧偏好生效
  const legacyV1EjsOut = renderEjs({
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-10月-18日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          大类: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' },
          禁用微词条: MICRO_CATALOG.map((m) => m.tag),
        },
      },
    },
  }, { source: updSrc });
  assert.doesNotMatch(legacyV1EjsOut, /委托风格偏好:/, '世界书遇到不带版本 2 的旧生成偏好时不应输出自定义偏好规则');
  assert.ok(extractStoryCombos(legacyV1EjsOut).every((c) => c.micros.length === 2), '世界书忽略旧版全禁偏好后应正常按默认抽出双微词条');

  // 2) 每边 ≥ 5 校验 + 4 套内置预设校验 + 跨城剧情 1+1 无互斥死局拦截
  for (const preset of PREF_PRESETS) {
    const rc = countEnabledMicroRoles(preset.prefs);
    assert.ok(rc.total >= 10 && rc.performance >= 5 && rc.tactical >= 5, `内置预设 [${preset.key}] 须满足总数 ≥ 10 且演/博各 ≥ 5（当前 ${rc.performance}/${rc.tactical}）`);
    assert.equal(validateQuestGenPrefs(preset.prefs).ok, true, `内置预设 [${preset.key}] 须通过完整校验`);
  }

  // 演 4 博 10（总数 14 ≥ 10 但演出不足 5）必须被拦截
  const perfTags = MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.PERFORMANCE).map((m) => m.tag);
  const tactTags = MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.TACTICAL).map((m) => m.tag);
  const lowPerfRes = validateQuestGenPrefs({
    groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
    disabledMicros: perfTags.slice(4),
  });
  assert.equal(lowPerfRes.ok, false);
  assert.match(lowPerfRes.error, /演出型微词条至少保留 5 个/);

  // 演 10 博 4（总数 14 ≥ 10 但博弈不足 5）必须被拦截
  const lowTactRes = validateQuestGenPrefs({
    groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
    disabledMicros: tactTags.slice(4),
  });
  assert.equal(lowTactRes.ok, false);
  assert.match(lowTactRes.error, /博弈型微词条至少保留 5 个/);

  // 纸面 5+5 但对仅剩的跨城骨架（如 阵营调停 + 旧案重查）跨类全不兼容/全互斥时，必须被 hasStoryPair 拦截
  // 阵营调停(incompat 含 隐秘/收尾/资源/击倒/速战/坚守/拦截/现场加工/严守/成品/调试)
  // 旧案重查(incompat 含 严防/平衡/控制/收尾/资源/坚守/现场加工/严守/成品/调试)
  // 留 5 个演出：成品验收、现场调试、收尾清理、坚守阵地、严防破损（旧案重查全禁用；阵营调停仅兼容 严防破损）
  // 留 5 个博弈：控制损失、核实真伪、隐秘行动、活捉审问、资源调度（全与 严防破损 mutex 或被阵营调停禁用！）
  const deadlock5v5 = {
    groups: { combat: 'off', craft: 'off', explore: 'normal', mystery: 'normal' },
    disabledSkeletons: ['灾变探索', '护送突围', '异常处置', '悬疑反转', '拼图寻踪'], // 跨城仅剩 阵营调停 + 旧案重查 (2)，本地保留 多方竞速+协同守防+骗局反制+违约追讨
    disabledMicros: MICRO_CATALOG
      .filter((m) => ![
        '成品验收', '现场调试', '收尾清理', '坚守阵地', '严防破损',
        '控制损失', '核实真伪', '隐秘行动', '活捉审问', '资源调度',
      ].includes(m.tag))
      .map((m) => m.tag),
  };
  const deadlockCounts = countEnabledMicroRoles(deadlock5v5);
  assert.equal(deadlockCounts.performance, 5);
  assert.equal(deadlockCounts.tactical, 5);
  const deadlockRes = validateQuestGenPrefs(deadlock5v5);
  assert.equal(deadlockRes.ok, false, '纸面 5+5 但跨城剧情无法配出 1 演出 + 1 博弈的死局必须被拦截');
  assert.match(deadlockRes.error, /无法为跨城剧情骨架凑出 1 对互不冲突的「演出 \+ 博弈」组合/);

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
  // readStoredQuestPrefs 防护：即使存储层残留不带版本 2 的旧串或非法底线数据，也安全回退默认均衡
  const dirtyStore = new Map([
    [QUEST_PREF_STORAGE_KEY, JSON.stringify(legacyV1BoardPrefs)],
  ]);
  assert.equal(isDefaultQuestGenPrefs(readStoredQuestPrefs((k) => dirtyStore.get(k) || '')), true, 'readStoredQuestPrefs 遇到无版本 2 旧存储必须回退默认均衡');
  dirtyStore.set(QUEST_PREF_STORAGE_KEY, JSON.stringify({ 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } }));
  assert.equal(isDefaultQuestGenPrefs(readStoredQuestPrefs((k) => dirtyStore.get(k) || '')), true, 'readStoredQuestPrefs 遇到未通过新底线的脏存储必须回退默认均衡');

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

  const importedLowTact = parseImportedQuestPrefs(JSON.stringify({
    name: '不达标旧方案',
    prefs: {
      groups: { combat: 'prefer', craft: 'prefer', explore: 'off', mystery: 'off' },
      disabledMicros: ['严守工序', '控制损失', '资源调度', '主次取舍', '核实真伪', '平衡势力', '舆论掌控', '契约漏洞'],
    },
  }));
  assert.equal(importedLowTact.ok, false, '不满足新每边 ≥ 5 底线的外部导入方案应被拦截');
  assert.match(importedLowTact.error, /博弈型微词条至少保留 5 个/);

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
    assert.match(collectText(modalNode), /演出.*博弈.*1 演出 \+ 1 博弈/);
    const confirmBtn = findAll(modalNode, (n) => n.classList?.contains('qh-prefs-reset-confirm'))[0];
    assert.ok(confirmBtn, '大弹窗应包含确认主按钮');
    assert.equal(confirmBtn.classList.contains('qh-btn--teal'), true, '确认按钮应带彩色主按钮样式');
    assert.equal(collectText(confirmBtn).trim(), '我知道了', '确认按钮文案应为「我知道了」');
    confirmBtn.click();
    assert.equal(dismissed, true, '点击「我知道了」应触发关闭弹窗回调');

    const panelSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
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

    // 负例 1：总数 14 ≥ 10 但演出仅 4 < 5 时，主徽章与演出角标均高亮 is-warn，博弈角标不高亮，保存禁用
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
    assert.equal(lowPerfBadges[0].classList.contains('is-warn'), true, '演出不足 5 时主徽章应高亮 is-warn');
    assert.equal(lowPerfBadges[1].classList.contains('is-warn'), true, '演出角标不足 5 时应高亮 is-warn');
    assert.equal(lowPerfBadges[2].classList.contains('is-warn'), false, '博弈达标时博弈角标不应高亮 is-warn');
    assert.equal(findAll(lowPerfTree, (n) => n.classList?.contains('qh-cust-save-btn'))[0].disabled, true);

    // 负例 2：纸面 5+5 但跨城死局时，主徽章应高亮 is-warn 且保存按钮禁用
    const deadlockTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: deadlock5v5,
      prefsDetailOpen: true,
    });
    const deadlockRight = findAll(deadlockTree, (n) => n.classList?.contains('qh-page-right'))[0];
    const deadlockBadges = findAll(deadlockRight, (n) => n.classList?.contains('qh-cust-count-badge'));
    assert.equal(deadlockBadges[0].classList.contains('is-warn'), true, '5+5 跨城死局时主徽章应高亮 is-warn');
    assert.equal(deadlockBadges[1].classList.contains('is-warn'), false);
    assert.equal(deadlockBadges[2].classList.contains('is-warn'), false);
    assert.equal(findAll(deadlockTree, (n) => n.classList?.contains('qh-cust-save-btn'))[0].disabled, true);
  } finally {
    globalThis.document = prevDoc;
  }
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
  const panelSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  assert.doesNotMatch(panelSrc, /subParts\.push\(`时限 \$\{item\.deadline\}`\)/, '目录兜底预览不得再裸拼原始 item.deadline');
  assert.match(panelSrc, /const idxDlInfo = formatQuestDeadline\(item\);\s*\r?\n\s*if \(idxDlInfo\) subParts\.push\(idxDlInfo\.slipText\);/);
});

test('羁绊页防堆叠：本地好感门槛持久化、三视图一致口径、豁免/穿透筛选、僵尸关闭清理与懒渲染 DOM 交互', () => {
  // 1) 好感门槛偏好归一化与存储往返
  assert.equal(normalizeBondMinAffection(undefined), BOND_MIN_AFFECTION_DEFAULT);
  assert.equal(normalizeBondMinAffection(''), -100);
  assert.equal(normalizeBondMinAffection('abc'), -100);
  assert.equal(normalizeBondMinAffection(false), -100);
  assert.equal(normalizeBondMinAffection('-150'), -100);
  assert.equal(normalizeBondMinAffection('150'), 100);
  assert.equal(normalizeBondMinAffection('49.6'), 50);
  assert.equal(normalizeBondMinAffection(0), 0);

  const memStore = new Map();
  const readS = (k) => (memStore.has(k) ? memStore.get(k) : null);
  const writeS = (k, v) => memStore.set(k, String(v));
  assert.equal(readBondMinAffection(readS), -100);
  assert.equal(writeBondMinAffection(writeS, 40), 40);
  assert.equal(memStore.get(BOND_MIN_AFFECTION_KEY), '40');
  assert.equal(readBondMinAffection(readS), 40);
  assert.equal(readBondMinAffection(() => { throw new Error('denied'); }), -100);

  // 2) 全景角色样本：覆盖在场低好感、离场豁免(active/pending/hook_managed)、边界值50、普通已破冰/终章与僵尸已关闭
  const stat = {
    关系列表: {
      '在场新同伴': { 好感度: -20, 在场: true, 关系: '同行者', 职业: '游侠' },
      '在场召唤物': { 好感度: 0, 在场: true, 关系: '魔宠', 职业: '构装狼' },
      '在场高好感': { 好感度: 75, 在场: true, 关系: '挚友', 职业: '法师' },
      '离场进行中': { 好感度: 15, 在场: false, 关系: '旧识', 职业: '骑士' },
      '离场已预约': { 好感度: 20, 在场: false, 关系: '线索人', 职业: '密探' },
      '离场事件链': { 好感度: 55, 在场: false, 关系: '盟友', 职业: '祭司' },
      '离场刚好50': { 好感度: 50, 在场: false, 关系: '搭档', 职业: '猎人' },
      '离场已破冰60': { 好感度: 60, 在场: false, 关系: '伙伴', 职业: '学者' },
      '离场终章100': { 好感度: 100, 在场: false, 关系: '恋人', 职业: '剑士' },
      '离场边界49': { 好感度: 49, 在场: false, 关系: '熟人', 职业: '商人' },
      '老铁匠': { 好感度: 10, 在场: false, 关系: '店主', 职业: '铁匠' },
      '已关闭在表': { 好感度: 30, 在场: false, 关系: '路人', 职业: '卫兵' },
    },
    事件: {
      任务情报板: {
        羁绊: {
          解锁50: ['离场已破冰60', '离场终章100'],
          结案100: ['离场终章100'],
          已关闭: ['已关闭在表', '临时召唤狼'],
          进行中: { 角色: '离场进行中', 档位: 50, 类型: '破冰', 标题: '夜雨赴约', 阶段: '中段' },
          待开启: { 角色: '离场已预约', 档位: 50, 类型: '破冰' },
        },
      },
    },
  };
  const eventHooks = {
    priest_chain: { active: true, title: '圣堂往事', bond: { character: '离场事件链', tier: 50 } },
  };
  const bond = readBondState(stat, { eventHooks, bondLockEnabled: true });

  // 验证 disabledCharacters 的 inRelations 标记与 removeDisabledBondCharacter 清理
  const disInRel = bond.disabledCharacters.find((x) => x.name === '已关闭在表');
  const disMissing = bond.disabledCharacters.find((x) => x.name === '临时召唤狼');
  assert.equal(disInRel?.inRelations, true, '仍在关系列表的已关闭角色应标 inRelations=true');
  assert.equal(disMissing?.inRelations, false, '不在关系列表的残留已关闭名应标 inRelations=false');

  const rmRes = removeDisabledBondCharacter(stat, '临时召唤狼');
  assert.ok(rmRes.stat, 'removeDisabledBondCharacter 应返回更新后的 stat');
  assert.deepEqual(rmRes.stat['事件']['任务情报板']['羁绊']['已关闭'], ['已关闭在表'], '应仅移除指定僵尸名，保留其他已关闭角色');
  assert.deepEqual(removeDisabledBondCharacter(rmRes.stat, '临时召唤狼'), { skip: true }, '重复移除不存在名应返回 skip');
  assert.ok(removeDisabledBondCharacter(stat, '__proto__').error, 'removeDisabledBondCharacter 须拦截危险原型键');
  assert.ok(removeDisabledBondCharacter(stat, '  ').error, 'removeDisabledBondCharacter 须拦截空角色名');
  const onlyDisabledStat = { 事件: { 任务情报板: { 羁绊: { 已关闭: ['临时召唤狼'] } } } };
  const rmAllRes = removeDisabledBondCharacter(onlyDisabledStat, '临时召唤狼');
  assert.equal(Object.prototype.hasOwnProperty.call(rmAllRes.stat['事件']['任务情报板'], '羁绊'), false, '清空最后一项已关闭且无其他羁绊字段时应自动清理空羁绊键');

  // 3) filterBondCharacters 在门槛 50 下的三视图口径与豁免验证
  const fAll50 = filterBondCharacters(bond.characters, { viewMode: 'all', minAffection: 50 });
  const fPres50 = filterBondCharacters(bond.characters, { viewMode: 'present', minAffection: 50 });
  const fAway50 = filterBondCharacters(bond.characters, { viewMode: 'away', minAffection: 50 });

  assert.equal(fAll50.counts.all, fAll50.counts.present + fAll50.counts.away, '三视图人数须恒满足 全部 = 在场 + 离场可见');
  assert.equal(fAll50.counts.present, 3, '3 名在场角色（含好感 -20 与 0）须全部豁免门槛');
  assert.deepEqual(
    fAll50.hiddenList.map((c) => c.name),
    fAway50.hiddenList.map((c) => c.name),
    '全部与离场视图底部的隐藏抽屉名单必须完全一致',
  );
  assert.deepEqual(
    new Set(fAll50.hiddenList.map((c) => c.name)),
    new Set(['离场边界49', '老铁匠']),
    '离场 >=50 与 active/pending/hook_managed 豁免，仅 49 与 10 进入隐藏抽屉',
  );
  assert.equal(fPres50.hiddenList.length, 0, '在场视图不生成隐藏抽屉');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场刚好50'), '门槛判定须包含边界值（好感度 >= X）');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场进行中'), '进行中离场角色须豁免门槛');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场已预约'), '已预约离场角色须豁免门槛');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场事件链'), 'hook_managed 离场角色须豁免门槛');

  // 门槛拉高至 80：普通已破冰(60)遵循门槛进隐藏，终章(100)可见，hook_managed/active/pending 仍豁免
  const fAll80 = filterBondCharacters(bond.characters, { viewMode: 'all', minAffection: 80 });
  assert.equal(fAll80.belowThresholdNames.has('离场已破冰60'), true, '普通已破冰角色应遵循高门槛过滤');
  assert.equal(fAll80.belowThresholdNames.has('离场终章100'), false, '好感 100 角色在 80 门槛下可见');
  assert.equal(fAll80.belowThresholdNames.has('离场事件链'), false, '活跃 hook_managed 角色在高门槛下仍豁免');

  // 搜索穿透：门槛 80 下搜「铁匠」命中老铁匠且标记 belowThreshold，在场视图不串出离场项
  const fSearchAll = filterBondCharacters(bond.characters, { viewMode: 'all', minAffection: 80, query: '铁匠' });
  assert.deepEqual(fSearchAll.visibleChars.map((c) => c.name), ['老铁匠'], '全部视图搜索须直接穿透隐藏抽屉');
  assert.equal(fSearchAll.belowThresholdNames.has('老铁匠'), true);
  assert.equal(fSearchAll.hiddenList.length, 0, '搜索态不重复展示隐藏抽屉');
  const fSearchPresent = filterBondCharacters(bond.characters, { viewMode: 'present', minAffection: 80, query: '铁匠' });
  assert.equal(fSearchPresent.visibleChars.length, 0, '在场视图搜索不得串出离场角色');

  // 4) 真实 DOM 交互校验（懒渲染、两行工具栏、重置与搜索图标显隐、分段折叠、空态区分与僵尸清理）
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const clsSet = new Set();
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => clsSet.add(x)),
        remove: (...xs) => xs.forEach((x) => clsSet.delete(x)),
        contains: (x) => clsSet.has(x),
      },
      setAttribute: (k, v) => {
        attrs.set(k, String(v));
        if (k === 'class') { clsSet.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); }
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (t, fn) => { if (!listeners.has(t)) listeners.set(t, []); listeners.get(t).push(fn); },
      appendChild: (it) => {
        if (it !== null && it !== undefined && it !== false) {
          node.children.push(typeof it === 'object' ? it : { textContent: String(it), children: [] });
        }
        return it;
      },
      append: (...items) => { for (const it of items) node.appendChild(it); },
      dispatch: (type, ev = {}) => {
        const evt = {
          target: node,
          currentTarget: node,
          defaultPrevented: false,
          propagationStopped: false,
          preventDefault() { this.defaultPrevented = true; },
          stopPropagation() { this.propagationStopped = true; },
          ...ev,
        };
        for (const fn of (listeners.get(type) || [])) fn(evt);
        return evt;
      },
      blur: () => node.dispatch('blur'),
      click: () => node.dispatch('click'),
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
    });
    return node;
  };
  const findAll = (rootNode, pred, out = []) => {
    if (!rootNode || typeof rootNode !== 'object') return out;
    if (pred(rootNode)) out.push(rootNode);
    for (const c of rootNode.children || []) findAll(c, pred, out);
    return out;
  };
  const collectText = (n) => (!n ? '' : `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`);
  globalThis.document = { createElement: makeNode, createTextNode: (t) => ({ textContent: String(t), children: [] }) };
  try {
    // 11 位活跃角色（> 10 人），应显示 🔍；门槛 50 且隐藏抽屉默认折叠（懒渲染验证）
    let nextMinAff = null;
    let removedDisabled = '';
    const treeFolded = renderBondView({ bond }, {
      compact: true,
      viewMode: 'all',
      minAffection: 50,
      awaySectionOpen: true,
      hiddenOpen: false,
      disabledOpen: true,
      onChangeMinAffection: (v) => { nextMinAff = v; },
      onRemoveDisabledChar: (name) => { removedDisabled = name; },
    });
    const segBtns = findAll(treeFolded, (n) => n.classList?.contains('qh-bond-seg-btn'));
    assert.deepEqual(segBtns.map((b) => collectText(b)), ['全部 (9)', '在场 (3)', '离场 (6)'], '三等分胶囊人数须与筛选口径完全对齐');
    assert.equal(findAll(treeFolded, (n) => n.classList?.contains('qh-bond-search-toggle')).length, 1, '11 位角色（>10）时应显示搜索图标按钮');
    const resetBtn = findAll(treeFolded, (n) => n.classList?.contains('qh-bond-reset-btn'))[0];
    assert.ok(resetBtn, '门槛非 -100 时应显示重置按钮');
    resetBtn.click();
    assert.equal(nextMinAff, -100, '点击重置应将门槛归回 -100');

    // 懒渲染断言：折叠态不创建隐藏抽屉内部名片 DOM
    const hiddenToggle = findAll(treeFolded, (n) => n.classList?.contains('qh-bond-hidden-toggle'))[0];
    assert.match(collectText(hiddenToggle), /已隐藏 · 低于门槛（2）/);
    assert.equal(findAll(treeFolded, (n) => n.classList?.contains('qh-bond-hidden-list')).length, 0, '折叠态绝不应生成隐藏列表 DOM');
    assert.equal(findAll(treeFolded, (n) => n.getAttribute?.('data-bond-char') === '老铁匠').length, 0, '折叠态不应生成隐藏角色名片 DOM');

    // 展开隐藏抽屉后才懒渲染内部名片且带「低于门槛」轻标签
    const treeExpanded = renderBondView({ bond }, {
      compact: true,
      viewMode: 'all',
      minAffection: 50,
      hiddenOpen: true,
    });
    assert.equal(findAll(treeExpanded, (n) => n.classList?.contains('qh-bond-hidden-list')).length, 1);
    const hiddenCharRow = findAll(treeExpanded, (n) => n.getAttribute?.('data-bond-char') === '老铁匠')[0];
    assert.ok(hiddenCharRow, '展开隐藏抽屉后应渲染被隐藏角色名片');
    assert.match(collectText(hiddenCharRow), /低于门槛/);

    // 已关闭折叠区：在表角色显示「恢复」，不在表僵尸名显示「已不在关系列表」与「移除」
    const rmBtn = findAll(treeFolded, (n) => n.getAttribute?.('data-bond-remove-disabled') === '临时召唤狼')[0];
    const restoreBtn = findAll(treeFolded, (n) => n.getAttribute?.('data-bond-restore') === '已关闭在表')[0];
    assert.ok(restoreBtn, '仍在关系列表的已关闭角色应提供恢复按钮');
    assert.ok(rmBtn, '已不在关系列表的僵尸残留名应提供移除按钮');
    assert.match(collectText(treeFolded), /已不在关系列表/);
    rmBtn.click();
    assert.equal(removedDisabled, '临时召唤狼', '点击移除应触发 onRemoveDisabledChar');

    // 默认 -100 且 <=10 人：不显示重置、不显示搜索图标、不渲染隐藏抽屉、减号禁用
    const smallBond = readBondState({
      关系列表: {
        '路人甲': { 好感度: 5, 在场: false, 关系: '熟人' },
        '路人乙': { 好感度: 10, 在场: false, 关系: '熟人' },
      },
    });
    const treeDefault = renderBondView({ bond: smallBond }, { viewMode: 'all', minAffection: -100 });
    assert.equal(findAll(treeDefault, (n) => n.classList?.contains('qh-bond-reset-btn')).length, 0, '默认 -100 时不应显示重置按钮');
    assert.equal(findAll(treeDefault, (n) => n.classList?.contains('qh-bond-search-toggle')).length, 0, '角色数 <= 10 时默认不显示搜索按钮');
    assert.equal(findAll(treeDefault, (n) => n.classList?.contains('qh-bond-hidden-toggle')).length, 0, '隐藏数为 0 时不渲染隐藏抽屉');
    assert.equal(findAll(treeDefault, (n) => n.getAttribute?.('data-bond-aff-step') === '-10')[0].disabled, true, '-100 时减号按钮应禁用');

    // 被门槛滤空的空态区分（明确提示被门槛过滤并提供重置/展开入口）
    const treeFilteredEmpty = renderBondView({ bond: smallBond }, { viewMode: 'all', minAffection: 50, hiddenOpen: false });
    const emptyBox = findAll(treeFilteredEmpty, (n) => n.classList?.contains('qh-bond-list-empty'))[0];
    assert.ok(emptyBox);
    assert.match(collectText(emptyBox), /均低于「好感 ≥ 50」门槛/);
    assert.match(collectText(emptyBox), /重置门槛/);
    assert.match(collectText(emptyBox), /展开已隐藏 \(2\)/);

    // 搜索穿透 DOM：命中低好感离场角色时带「低于门槛」轻标签且不重复渲染隐藏抽屉
    let searchCleared = false;
    let composingEvents = [];
    let searchInputEvents = [];
    const treeSearch = renderBondView({ bond }, {
      viewMode: 'away',
      minAffection: 80,
      searchOpen: true,
      searchQuery: '老铁匠',
      onClearSearch: () => { searchCleared = true; },
      onSearchComposing: (c, v) => composingEvents.push([c, v]),
      onSearchInput: (v) => searchInputEvents.push(v),
    });
    const hitRow = findAll(treeSearch, (n) => n.getAttribute?.('data-bond-char') === '老铁匠')[0];
    assert.ok(hitRow, '搜索态须在结果区直接渲染穿透命中的低好感角色');
    assert.match(collectText(hitRow), /低于门槛/);
    assert.equal(findAll(treeSearch, (n) => n.classList?.contains('qh-bond-hidden-toggle')).length, 0, '搜索态不应重复渲染底部隐藏抽屉');

    // 搜索框 type="text" 防双清空钮、IME 组合态保护与 Escape 防冒泡关面板
    const searchInput = findAll(treeSearch, (n) => n.classList?.contains('qh-bond-search-input'))[0];
    assert.equal(searchInput.getAttribute('type'), 'text', '搜索框应为 type=text 避免 WebKit 双清空按钮');
    const escComposingEv = searchInput.dispatch('keydown', { key: 'Escape', isComposing: true });
    assert.equal(escComposingEv.propagationStopped, true, 'IME 组合态按 Escape 须阻止冒泡关面板');
    assert.equal(searchCleared, false, 'IME 组合态按 Escape 不应清空搜索');
    const escEv = searchInput.dispatch('keydown', { key: 'Escape', isComposing: false });
    assert.equal(escEv.defaultPrevented, true);
    assert.equal(escEv.propagationStopped, true, '搜索框按 Escape 须阻止冒泡避免关闭整个面板');
    assert.equal(searchCleared, true, '非组合态按 Escape 应触发清空搜索');
    searchInput.dispatch('input', { isComposing: true });
    assert.equal(searchInputEvents.length, 0, 'isComposing 期间的 input 不应触发实时搜索重绘');
    searchInput.value = '铁匠铺';
    searchInput.dispatch('compositionend');
    assert.deepEqual(composingEvents, [[false, '铁匠铺']], 'compositionend 应合并为单次 onSearchComposing(false, value) 回调');

    // 好感框 inputmode="text"（支持 iOS 负号）、Enter 触发 blur、步进按钮 mousedown 阻止抢焦点
    let affBlurArgs = null;
    const treeInputEvents = renderBondView({ bond }, {
      viewMode: 'all',
      minAffection: 50,
      onCommitMinAffDraft: (v, elNode) => { affBlurArgs = [v, elNode]; },
    });
    const affInput = findAll(treeInputEvents, (n) => n.classList?.contains('qh-bond-aff-input'))[0];
    assert.equal(affInput.getAttribute('inputmode'), 'text', '好感数字框应为 inputmode=text 兼容 iOS 负号输入');
    affInput.value = '-20';
    const enterEv = affInput.dispatch('keydown', { key: 'Enter' });
    assert.equal(enterEv.defaultPrevented, true);
    assert.equal(enterEv.propagationStopped, true);
    assert.deepEqual(affBlurArgs, ['-20', affInput], 'Enter 应经 blur 将输入值与节点一同提交给 onCommitMinAffDraft');
    const minusBtn = findAll(treeInputEvents, (n) => n.getAttribute?.('data-bond-aff-step') === '-10')[0];
    assert.equal(minusBtn.dispatch('mousedown').defaultPrevented, true, '步进按钮 mousedown 须 preventDefault 防止抢焦点触发 blur 吞 click');

    // 暂不在场分段折叠态懒渲染、PC 端切视图右页同步回退、在场/离场空态与手机端隐藏角色详情返回
    const treeAwayFolded = renderBondView({ bond }, { viewMode: 'all', minAffection: 50, awaySectionOpen: false });
    assert.equal(findAll(treeAwayFolded, (n) => n.getAttribute?.('data-bond-char') === '在场新同伴').length, 1);
    assert.equal(findAll(treeAwayFolded, (n) => n.getAttribute?.('data-bond-char') === '离场刚好50').length, 0, '暂不在场折叠态不应渲染离场名片 DOM');

    const treePresentSwitch = renderBondView({ bond }, { viewMode: 'present', selectedChar: '离场刚好50', minAffection: 50 });
    const rightDetailTitle = findAll(treePresentSwitch, (n) => n.classList?.contains('qh-bond-detail-name'))[0];
    assert.notEqual(collectText(rightDetailTitle), '离场刚好50', 'PC 端切到在场视图后右页不应滞留已不在当前视图的离场角色');

    const onlyPresentBond = readBondState({ 关系列表: { '在场同伴': { 好感度: 30, 在场: true } } });
    const treeAwayEmpty = renderBondView({ bond: onlyPresentBond }, { viewMode: 'away', minAffection: -100 });
    assert.match(collectText(treeAwayEmpty), /当前没有暂不在场的角色/);
    const treePresentEmpty = renderBondView({ bond: smallBond }, { viewMode: 'present', minAffection: -100 });
    assert.match(collectText(treePresentEmpty), /当前没有在场角色/);

    let backedToList = false;
    const treeMobileHiddenDetail = renderBondView({ bond }, {
      compact: true,
      mobileDetailOpen: true,
      selectedChar: '老铁匠',
      minAffection: 50,
      hiddenOpen: false,
      onBackMobileList: () => { backedToList = true; },
    });
    assert.equal(collectText(findAll(treeMobileHiddenDetail, (n) => n.classList?.contains('qh-bond-detail-name'))[0]), '老铁匠', '手机端打开隐藏角色详情时应正常展示该角色档案');
    const backBtn = findAll(treeMobileHiddenDetail, (n) => n.tagName === 'BUTTON' && collectText(n).includes('返回角色列表'))[0];
    assert.ok(backBtn);
    backBtn.click();
    assert.equal(backedToList, true);

    // panel.js 侧交互闭环契约：blur 值未变不重建 DOM、中间态不重建 DOM、switchTab 清理组合态与草稿
    const panelSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
    assert.match(panelSrc, /if \(nextVal === ui\.bondMinAffection\) return;/, 'onCommitMinAffDraft 值未变化时绝不在 blur 阶段同步重建 DOM 吞 click');
    assert.match(panelSrc, /if \(nextVal !== ui\.bondMinAffection\)\s*\{\s*\r?\n\s*ui\.bondMinAffection = nextVal;\s*\r?\n\s*render\(\);/, 'onInputMinAffDraft 仅在有效整数实际变化时触发 render');
    assert.match(panelSrc, /function switchTab[\s\S]*?ui\.bondMinAffDraft = null;[\s\S]*?bondSearchComposing = false;/, 'switchTab 须清理好感草稿与搜索 IME 组合态');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('跨区刷新死锁与版本假匹配综合加固：防重复脚本冲突、双端 geoData 读取对齐与自然地理区/断链树下钻', async () => {
  // 1) 版本自检防假匹配与重复脚本冲突检测
  const wb360 = { supported: true, found: true, enabled: true, version: 'v3.6.0', dualMode: true };
  const fakeMatchMeta = {
    runtimeVerified: true,
    remoteManaged: true,
    scriptVersion: 'v3.2.0',
    loadedRef: 'v3.6.0',
  };
  const fakeConflict = detectScriptMetaConflict(fakeMatchMeta);
  assert.equal(fakeConflict.conflict, true);
  assert.equal(fakeConflict.reason, 'ref_version_mismatch');
  const fakeCheck = checkWorldbookCompatibility(wb360, fakeMatchMeta);
  assert.equal(fakeCheck.status, 'script_duplicate');
  assert.equal(fakeCheck.mismatch, true);
  assert.equal(fakeCheck.scriptVersion, 'v3.2.0', 'runtimeVerified 模式下必须以真实运行的 scriptVersion 为准，不被加载器 loadedRef 蒙蔽');
  assert.deepEqual(worldbookCompatibilityBadge(fakeCheck, wb360), { text: '脚本冲突 · 请去重', tone: 'warn' });
  assert.equal(evaluateSettingsUpdateNotice({ wbCheck: fakeCheck, meta: fakeMatchMeta }).showSettingsDot, true);
  assert.equal(hasNewerScriptVersion('v3.6.0', fakeMatchMeta), true, '实际运行 v3.2.0 时不应因假 loadedRef=v3.6.0 跳过更新判断');
  const sumFake = summarizeWorldbookReleaseCompatibility(['v3.6.0', 'v3.5.0', 'v3.2.0'], wb360, fakeMatchMeta);
  assert.equal(sumFake.currentScriptVersion, 'v3.2.0');

  // 远程与本地离线共存 / 运行时检测到残留旧实例共存
  const dualLoaderCheck = checkWorldbookCompatibility(wb360, {
    runtimeVerified: true,
    remoteManaged: true,
    dualLoaderConflict: true,
    scriptVersion: 'v3.6.0',
    loadedRef: 'v3.6.0',
  });
  assert.equal(dualLoaderCheck.status, 'script_duplicate');
  assert.equal(dualLoaderCheck.mismatch, true);
  assert.match(dualLoaderCheck.message, /远程自动更新脚本与本地离线版/);

  const dupInstCheck = checkWorldbookCompatibility(wb360, {
    runtimeVerified: true,
    duplicateScriptDetected: true,
    duplicatePrevVersion: 'v3.2.0',
    scriptVersion: 'v3.6.0',
    loadedRef: 'main',
  });
  assert.equal(dupInstCheck.status, 'script_duplicate');
  assert.equal(dupInstCheck.mismatch, true);
  assert.match(dupInstCheck.message, /先前实例 v3\.2\.0.*当前接管 v3\.6\.0/);

  // 同号 prerelease 差异（如加载器标 v3.6.0 但实际跑 v3.6.0-dev）同样必须报 ref_version_mismatch
  const devMismatchMeta = {
    runtimeVerified: true,
    remoteManaged: true,
    scriptVersion: 'v3.6.0-dev',
    loadedRef: 'v3.6.0',
  };
  assert.equal(detectScriptMetaConflict(devMismatchMeta).conflict, true);
  assert.equal(detectScriptMetaConflict(devMismatchMeta).reason, 'ref_version_mismatch');
  assert.equal(checkWorldbookCompatibility(wb360, devMismatchMeta).status, 'script_duplicate');

  // 正常同版本与 main 分支绝不误报冲突
  const okMainMeta = { runtimeVerified: true, remoteManaged: true, scriptVersion: 'v3.6.0', worldbookVersion: 'v3.6.0', loadedRef: 'main' };
  assert.equal(detectScriptMetaConflict(okMainMeta).conflict, false);
  assert.equal(checkWorldbookCompatibility(wb360, okMainMeta).status, 'matched');
  const okPinnedMeta = { runtimeVerified: true, remoteManaged: true, scriptVersion: 'v3.6.0', worldbookVersion: 'v3.6.0', loadedRef: 'v3.6.0' };
  assert.equal(detectScriptMetaConflict(okPinnedMeta).conflict, false);
  assert.equal(checkWorldbookCompatibility(wb360, okPinnedMeta).status, 'matched');

  // 2) 前端 readGeoData()：支持 JSON 字符串、places 空数组不短路、chatMetadata.variables 兜底、参数校验与三路皆空返回 null
  const prevGetVars = globalThis.getVariables;
  const prevST = globalThis.SillyTavern;
  const sampleGeo = { places: [{ id: 'valentia', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' }] };
  try {
    const getVarCalls = [];
    globalThis.getVariables = (opts) => {
      getVarCalls.push(opts);
      return { runtime_geo_compact_data: JSON.stringify(sampleGeo) };
    };
    globalThis.SillyTavern = undefined;
    assert.deepEqual(readGeoData(), sampleGeo, 'readGeoData 应支持解析 JSON 字符串形态的 runtime_geo_compact_data');
    assert.deepEqual(getVarCalls, [{ type: 'chat' }], 'readGeoData 必须以 { type: "chat" } 调用 getVariables');

    globalThis.getVariables = () => ({ runtime_geo_compact_data: { places: [] } });
    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: { runtime_geo_compact_data: sampleGeo } } }) };
    assert.deepEqual(readGeoData(), sampleGeo, 'getVariables 返回空 places 数组时不得短路，应继续回退 chatMetadata.variables');

    globalThis.getVariables = () => ({ runtime_geo_compact_data: {} });
    assert.deepEqual(readGeoData(), sampleGeo, 'getVariables 返回缺 places 的空对象时应回退 chatMetadata.variables');

    globalThis.getVariables = undefined;
    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: { runtime_geo_compact_data: JSON.stringify(sampleGeo) } } }) };
    assert.deepEqual(readGeoData(), sampleGeo, '无 getVariables 时应支持从 chatMetadata.variables 解析 JSON 字符串');

    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: { runtime_geo_compact_data: '{bad json' } } }) };
    assert.equal(readGeoData(), null, '损坏 JSON 应安全返回 null');

    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: {} } }) };
    assert.equal(readGeoData(), null, '所有通道均无图谱时应返回 null');
  } finally {
    globalThis.getVariables = prevGetVars;
    globalThis.SillyTavern = prevST;
  }

  // 3) 世界书 EJS 端 _geoData 读取对齐：支持 getvar(scope:'local') JSON 字符串与 chatMetadata.variables 兜底
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updateSrc = dual.entries['1'].content;
  const chat2 = [{ is_user: true, mes: '继续前进' }, { is_user: false, mes: '雷云在树冠上方翻涌' }];
  const valentiaWithThunderGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'val_thunder_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: 'valentia_duchy' },
    ],
  };
  const baseRelocateStat = {
    世界: { 地点: '瓦伦蒂亚公国-永寂雷林', 时间: '复兴纪元488年-4月-13日-14:00' },
    事件: {
      任务情报板: {
        区域键: 'valentia_duchy',
        区域: '瓦伦蒂亚公国',
        更新日: '复兴纪元488年-4月-13日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'C', 标题: '失踪商队', 预期收益: ['金币 ×100'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '城防排查', 预期收益: ['金币 ×50'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '草药补给', 预期收益: ['金币 ×20'] },
        ],
      },
    },
  };
  const exploreRelocateStat = {
    ...baseRelocateStat,
    事件: {
      任务情报板: {
        ...baseRelocateStat.事件.任务情报板,
        待重扫: { 消息数: '2', 野外免费探索: true, 免费重扫: true },
      },
    },
  };
  const outFromGetvarJsonFrozen = ejs.render(updateSrc, {
    getvar: (k) => {
      if (k === 'stat_data') return baseRelocateStat;
      if (k === 'runtime_geo_compact_data') return JSON.stringify(valentiaWithThunderGeo);
      return undefined;
    },
    SillyTavern: { getContext: () => ({ chat: chat2 }) },
    lastUserMessageId: 1,
  });
  assert.match(outFromGetvarJsonFrozen, /本轮指令（永寂雷林｜/);
  assert.match(outFromGetvarJsonFrozen, /野外冒险区常规停留（暂留「瓦伦蒂亚公国」情报板）/);
  assert.doesNotMatch(outFromGetvarJsonFrozen, /已跨区域迁入/);

  const outFromGetvarJson = ejs.render(updateSrc, {
    getvar: (k) => {
      if (k === 'stat_data') return exploreRelocateStat;
      if (k === 'runtime_geo_compact_data') return JSON.stringify(valentiaWithThunderGeo);
      return undefined;
    },
    SillyTavern: { getContext: () => ({ chat: chat2 }) },
    lastUserMessageId: 1,
  });
  assert.match(outFromGetvarJson, /已启动当前野外区域机遇探索（免费）/);
  assert.match(outFromGetvarJson, /"val_thunder_forest"/, '无 getLocalVar 时世界书应通过 getvar(scope:local) 解析 JSON 图谱并拿到节点 ID');

  const outFromChatMeta = ejs.render(updateSrc, {
    getvar: (k) => (k === 'stat_data' ? exploreRelocateStat : undefined),
    SillyTavern: {
      getContext: () => ({
        chat: chat2,
        chatMetadata: { variables: { runtime_geo_compact_data: JSON.stringify(valentiaWithThunderGeo) } },
      }),
    },
    lastUserMessageId: 1,
  });
  assert.match(outFromChatMeta, /已启动当前野外区域机遇探索（免费）/);
  assert.match(outFromChatMeta, /"val_thunder_forest"/, 'getvar 与 getLocalVar 均无图谱时应回退 SillyTavern.chatMetadata.variables');

  // 4) 自然地理大区与断链节点树下钻（前端 state.js 与世界书 EJS 双端一致，消除 瓦伦蒂亚公国-永寂雷林 死锁）
  const valentiaOnlyGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'other_empire', name: '他国帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'far_thunder_town', name: '远方雷林镇', labels: ['城镇'], is_geographic: true, parent: 'other_empire', keywords: ['雷林'] },
    ],
  };
  const valentiaOrphanGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'orphan_thunder_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: '' },
      { id: 'broken_valley', name: '龙骨峡谷', labels: ['高危区域'], is_geographic: true, parent: 'non_existent_parent' },
    ],
  };
  // 4a) 图谱未收录「永寂雷林」时：前端与世界书均下钻至「永寂雷林」，默认野外冻结不误跳远方雷林镇，显式探索切野外轻模式
  assert.equal(resolveRegionText('瓦伦蒂亚公国-永寂雷林', valentiaOnlyGeo).name, '永寂雷林');
  assert.equal(resolveRegionText('瓦伦蒂亚公国-永寂雷林-雷霆祭坛', valentiaOnlyGeo).name, '永寂雷林');
  const ejsUnlistedWildFrozen = renderEjs(baseRelocateStat, { chat: chat2, lastUserMessageId: 1, geoData: valentiaOnlyGeo, source: updateSrc });
  assert.match(ejsUnlistedWildFrozen, /本轮指令（永寂雷林｜/);
  assert.match(ejsUnlistedWildFrozen, /野外冒险区常规停留（暂留「瓦伦蒂亚公国」情报板）/);
  assert.doesNotMatch(ejsUnlistedWildFrozen, /远方雷林镇|已跨区域迁入/);
  const ejsUnlistedWildExplore = renderEjs(exploreRelocateStat, { chat: chat2, lastUserMessageId: 1, geoData: valentiaOnlyGeo, source: updateSrc });
  assert.match(ejsUnlistedWildExplore, /已启动当前野外区域机遇探索（免费）/);
  assert.doesNotMatch(ejsUnlistedWildExplore, /远方雷林镇|同区域常规停留/);

  // 4b) 图谱中「永寂雷林」或「龙骨峡谷」漏填 parent / 断链时：双端精确下钻并保留注册节点 ID；祖先断链节点不得倒退误跳
  const ancestorGuardGeo = {
    places: [
      { id: 'astalia_cont', name: '阿斯塔利亚大陆', labels: ['大陆'], is_geographic: true, parent: '' },
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: 'astalia_cont' },
      { id: 'orphan_thunder_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: '' },
      { id: 'broken_valley', name: '龙骨峡谷', labels: ['高危区域'], is_geographic: true, parent: 'non_existent_parent' },
      { id: 'other_cont', name: '北境帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'other_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: 'other_cont' },
    ],
  };
  assert.deepEqual(
    (() => { const r = resolveRegionText('瓦伦蒂亚公国-阿斯塔利亚大陆', ancestorGuardGeo); return { key: r.key, name: r.name }; })(),
    { key: 'valentia_duchy', name: '瓦伦蒂亚公国' },
    'curPlace 的祖先节点（即使无 parent）不得被 orphanPool 反向命中导致倒退',
  );
  const orphanRes = resolveRegionText('瓦伦蒂亚公国-永寂雷林-外围', valentiaOrphanGeo);
  assert.deepEqual({ key: orphanRes.key, name: orphanRes.name }, { key: 'orphan_thunder_forest', name: '永寂雷林' });
  const brokenRes = resolveRegionText('瓦伦蒂亚公国-龙骨峡谷', valentiaOrphanGeo);
  assert.deepEqual({ key: brokenRes.key, name: brokenRes.name }, { key: 'broken_valley', name: '龙骨峡谷' });
  // 异支有效 parent 节点不得进入 orphanPool：当无孤儿同名节点时，绝不跨分支跳到 other_cont 下的 other_forest
  const crossBranchOnlyGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'other_cont', name: '北境帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'other_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: 'other_cont' },
    ],
  };
  assert.equal(resolveRegionText('瓦伦蒂亚公国-永寂雷林', crossBranchOnlyGeo).key, '永寂雷林', '异支有效父节点不得进入 orphanPool 冒充本国节点 ID');
  assert.notEqual(resolveRegionText('瓦伦蒂亚公国-永寂雷林', crossBranchOnlyGeo).key, 'other_forest');
  assert.equal(
    resolveRegionText('瓦伦蒂亚公国-翠风镇-永寂雷林', valentiaOrphanGeo).name,
    '翠风镇',
    '已落定未收录聚落后，后续孤儿节点同名段不得反向覆盖该聚落',
  );

  // 4c) 双端共用矩阵差分比对：确保前端 resolveRegionText 与世界书 EJS 对同一组 (rawText, geoData) 产出完全一致的 (key, name)
  const dualMatrix = [
    ['瓦伦蒂亚公国-永寂雷林', valentiaOnlyGeo, '永寂雷林', '永寂雷林'],
    ['瓦伦蒂亚公国-永寂雷林-雷霆祭坛', valentiaOnlyGeo, '永寂雷林', '永寂雷林'],
    ['瓦伦蒂亚公国-永寂雷林-外围', valentiaOrphanGeo, 'orphan_thunder_forest', '永寂雷林'],
    ['瓦伦蒂亚公国-龙骨峡谷', valentiaOrphanGeo, 'broken_valley', '龙骨峡谷'],
    ['瓦伦蒂亚公国-阿斯塔利亚大陆', ancestorGuardGeo, 'valentia_duchy', '瓦伦蒂亚公国'],
  ];
  for (const [loc, geo, expectKey, expectName] of dualMatrix) {
    const fe = resolveRegionText(loc, geo);
    assert.equal(fe.key, expectKey, `前端 key 应一致: ${loc}`);
    assert.equal(fe.name, expectName, `前端 name 应一致: ${loc}`);
    const escKey = JSON.stringify(expectKey).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escName = expectName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (isWildRegion(fe, geo)) {
      const ejsWildHold = renderEjs(
        { 世界: { 地点: loc, 时间: '复兴纪元488年-4月-13日' }, 事件: {} },
        { chat: chat2, lastUserMessageId: 1, geoData: geo, source: updateSrc },
      );
      assert.match(ejsWildHold, new RegExp(`本轮指令（${escName}｜`), `野外暂缓态世界书区域名应与前端一致: ${loc}`);
      assert.match(ejsWildHold, /当前暂缓自动初始化/, `野外无板态应暂缓自动初始化: ${loc}`);
      const ejsWildExplore = renderEjs(
        { 世界: { 地点: loc, 时间: '复兴纪元488年-4月-13日' }, 事件: { 任务情报板: { 待重扫: { 消息数: '2', 野外免费探索: true } } } },
        { chat: chat2, lastUserMessageId: 1, geoData: geo, source: updateSrc },
      );
      assert.match(ejsWildExplore, new RegExp(`（填 ${escKey}）`), `野外探索世界书区域键应与前端一致: ${loc}`);
      assert.match(ejsWildExplore, new RegExp(`本轮指令（${escName}｜`), `野外探索世界书区域名应与前端一致: ${loc}`);
    } else {
      const ejsInit = renderEjs(
        { 世界: { 地点: loc, 时间: '复兴纪元488年-4月-13日' }, 事件: {} },
        { chat: chat2, lastUserMessageId: 1, geoData: geo, source: updateSrc },
      );
      assert.match(ejsInit, new RegExp(`"区域键":\\s*${escKey}`), `世界书区域键应与前端一致: ${loc}`);
      assert.match(ejsInit, new RegExp(`"区域":\\s*${JSON.stringify(expectName).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}`), `世界书区域名应与前端一致: ${loc}`);
    }
  }

  // 4d) 未收录自然大区后接未收录聚落应继续细化至聚落；已有护栏（枯木林中、港口不误下钻）保持不变
  const nordGeo = {
    places: [
      { id: 'nord_league', name: '诺斯加德联盟', labels: ['联盟'], is_geographic: true, parent: '' },
      { id: 'redhill', name: '红丘省', labels: ['行省'], is_geographic: true, parent: '' },
      { id: 'silver_coast', name: '银湾海岸', labels: ['港口'], is_geographic: true, parent: '' },
    ],
  };
  assert.equal(resolveRegionText('诺斯加德联盟-云息盆地-白曜城', nordGeo).name, '白曜城');
  assert.equal(resolveRegionText('红丘省-东境山林区-枯木林中', nordGeo).name, '红丘省');
  assert.equal(resolveRegionText('银湾海岸-星月镇', nordGeo).name, '银湾海岸');

  // 5) 真实打包运行时 + 设置页 DOM 端到端验证：页面已存在存活旧脚本实例时，设置页明确报「脚本冲突 · 请去重」并亮红点
  const builtDistCode = fs.readFileSync(path.join(__dirname, 'dist', 'quest-assistant.js'), 'utf8');
  const dupHostState = {
    createdNodes: new Map(),
  };
  let oldStopCalled = false;
  const dupDoc = {
    readyState: 'complete',
    documentElement: { style: {}, dataset: {}, append() {}, appendChild() {}, querySelector: () => null },
    body: {
      append() {},
      appendChild() {},
      contains: () => true,
      querySelector: () => null,
    },
    head: { append() {}, appendChild() {} },
    querySelector: () => null,
    getElementById: (id) => dupHostState.createdNodes.get(id) || null,
    createElement: (tag) => {
      const classes = new Set();
      const children = [];
      const node = {
        tagName: String(tag).toUpperCase(),
        style: {},
        dataset: {},
        attrs: {},
        children,
        classList: {
          add: (...cs) => cs.forEach((c) => classes.add(c)),
          remove: (...cs) => cs.forEach((c) => classes.delete(c)),
          toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
          contains: (c) => classes.has(c),
        },
        append(...items) { children.push(...items); },
        appendChild(item) { children.push(item); return item; },
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 48, height: 48, right: 48, bottom: 48 }),
        setAttribute(k, v) {
          this.attrs[k] = String(v);
          if (k === 'id') this.id = String(v);
        },
        getAttribute(k) { return this.attrs[k] ?? null; },
        removeAttribute(k) { delete this.attrs[k]; },
        remove() { if (this.id) dupHostState.createdNodes.delete(this.id); },
        addEventListener() {},
        removeEventListener() {},
      };
      if (tag === 'iframe') {
        Object.defineProperty(node, 'id', {
          get() { return this._id || ''; },
          set(v) { this._id = String(v); dupHostState.createdNodes.set(this._id, this); },
        });
      }
      return node;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const dupHostWin = {
    document: dupDoc,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    QuestHelperApp: {
      version: 'v3.2.0',
      stop() {
        oldStopCalled = true;
        delete dupHostWin.QuestHelperApp;
      },
    },
    __QuestHelperRemoteLoader: {
      defaultRef: 'main',
      loadedRef: 'v3.6.0',
      loadedOrigin: 'https://cdn.jsdelivr.net',
      switchRef: async () => ({}),
    },
  };
  dupHostWin.window = dupHostWin;
  dupHostWin.parent = dupHostWin;
  dupHostWin.self = dupHostWin;
  const dupCtx = vm.createContext({
    window: dupHostWin,
    globalThis: dupHostWin,
    document: dupDoc,
    localStorage: dupHostWin.localStorage,
    setTimeout,
    clearTimeout,
    console,
    URL,
    Event,
    CustomEvent,
  });
  vm.runInContext(builtDistCode, dupCtx);
  try {
    assert.equal(oldStopCalled, true, '新脚本接管时应清理旧存活实例');
    const meta = dupHostWin.QuestHelperApp.getScriptMeta();
    assert.equal(meta.runtimeVerified, true);
    assert.equal(meta.duplicateScriptDetected, true, '检测到残留存活实例时应标记 duplicateScriptDetected');
    assert.equal(meta.duplicatePrevVersion, 'v3.2.0');
    const runtimeCheck = checkWorldbookCompatibility(wb360, meta);
    assert.equal(runtimeCheck.status, 'script_duplicate');
    assert.equal(runtimeCheck.mismatch, true);
  } finally {
    dupHostWin.QuestHelperApp?.stop?.();
  }

  // 5b) 真实打包运行时验证：离线版与远程加载器共存时 dualLoaderConflict=true、loadedRef 隔离不串台；正常先 stop() 后启动不误报，且离线版 stop() 清理 window.__QuestHelperOfflineBundle
  dupHostWin.__QuestHelperOfflineBundle = true;
  dupHostWin.__QuestHelperSelfBoot = { ref: 'v3.5.0', origin: 'https://fastly.jsdelivr.net' };
  const dualCtx = vm.createContext({
    window: dupHostWin,
    globalThis: dupHostWin,
    document: dupDoc,
    localStorage: dupHostWin.localStorage,
    setTimeout,
    clearTimeout,
    console,
    URL,
    Event,
    CustomEvent,
  });
  vm.runInContext(builtDistCode, dualCtx);
  try {
    const dualMeta = dupHostWin.QuestHelperApp.getScriptMeta();
    assert.equal(dualMeta.duplicateScriptDetected, false, '前序实例已 stop() 清理后再启动不应误报 duplicateScriptDetected');
    assert.equal(dualMeta.dualLoaderConflict, true, '同时存在离线标记与远程加载器时应判定 dualLoaderConflict');
    assert.equal(dualMeta.loadedRef, 'v3.5.0', '离线沙箱下 loadedRef 应取 selfBoot.ref 而不受远程 loader.loadedRef 污染');
    assert.equal(checkWorldbookCompatibility(wb360, dualMeta).status, 'script_duplicate');
  } finally {
    dupHostWin.QuestHelperApp?.stop?.();
  }
  assert.equal(dupHostWin.__QuestHelperOfflineBundle, undefined, '离线版 stop() 卸载时必须清理 window.__QuestHelperOfflineBundle，避免同页残留误报');
  delete dupHostWin.__QuestHelperSelfBoot;

  // 5c) 同窗口离线版执行 switchSelfRef 热切预览时：须保留离线隔离标记、不写入 localStorage、不被残留锁版键劫持
  const offLs = new Map([['quest_helper_script_ref_v1', 'v3.2.0']]);
  let previewEvaluated = false;
  const offHostWin = {
    document: dupDoc,
    localStorage: {
      getItem: (k) => (offLs.has(k) ? offLs.get(k) : null),
      setItem: (k, v) => { offLs.set(k, String(v)); },
      removeItem: (k) => { offLs.delete(k); },
    },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    fetch: async () => ({
      ok: true,
      status: 200,
      text: async () => `// @version ${SCRIPT_VERSION}\nwindow.__previewSawOffline = Boolean(window.__QuestHelperOfflineBundle); window.QuestHelperApp = { version: ${JSON.stringify(SCRIPT_VERSION)}, stop() { delete window.QuestHelperApp; } };`,
    }),
    __QuestHelperOfflineBundle: true,
  };
  offHostWin.window = offHostWin;
  offHostWin.parent = offHostWin;
  offHostWin.self = offHostWin;
  const offCtx = vm.createContext({
    window: offHostWin,
    globalThis: offHostWin,
    document: dupDoc,
    localStorage: offHostWin.localStorage,
    setTimeout,
    clearTimeout,
    fetch: offHostWin.fetch,
    console,
    URL,
    Event,
    CustomEvent,
  });
  // 通过 panel 挂载拿到 onScriptRefChange，直接触发同窗口离线版 switchSelfRef
  const offPanelShim = { open() {}, close() {}, refresh() {} };
  const prevCreateEl = dupDoc.createElement;
  dupDoc.createElement = (tag) => {
    const node = prevCreateEl(tag);
    if (tag === 'iframe') {
      const loadCbs = [];
      node.contentWindow = { questHelperPanel: offPanelShim };
      node.addEventListener = (ev, fn) => {
        if (ev === 'load' && typeof fn === 'function') loadCbs.push(fn);
      };
      Object.defineProperty(node, 'srcdoc', {
        set() {
          setTimeout(() => {
            node.onload?.();
            for (const fn of loadCbs) fn();
          }, 0);
        },
        get() { return ''; },
      });
    }
    return node;
  };
  try {
    vm.runInContext(builtDistCode, offCtx);
    await offHostWin.QuestHelperApp.open();
    assert.equal(typeof offPanelShim.onScriptRefChange, 'function');
    await offPanelShim.onScriptRefChange(SCRIPT_VERSION);
    previewEvaluated = true;
    assert.equal(offHostWin.__QuestHelperOfflineBundle, true, '同窗口离线版热切预览期间必须保留 __QuestHelperOfflineBundle');
    assert.equal(offHostWin.__previewSawOffline, true, '热切后新评估的预览脚本应继续识别到离线隔离标记');
    assert.equal(offLs.get('quest_helper_script_ref_v1'), 'v3.2.0', '离线版热切预览不得覆写 localStorage 中的正式版锁版键');
  } finally {
    dupDoc.createElement = prevCreateEl;
    offHostWin.QuestHelperApp?.stop?.();
  }
  assert.equal(previewEvaluated, true);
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
  const updTplStage = Object.values(wbJsonForStage.entries).find((e) => e.order === 99999)?.content || ejsSource;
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
  assert.equal(classifyRewardSlot('秘藏宝匣 ×1', { slot: 1, category: '剧情任务', rank: '5阶', totalSlots: 6 }).label, '神话', '剧情 5阶 第1栏核心应与 S 级一致升至神话');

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
  assert.equal(voidRcpt?.['收益结算']?.[0]?.['状态'], 'open', '已作废任务不得自动将奖励标为已兑现');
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
  const plotTpl = wbEntries.find((e) => e.order === 1150)?.content;
  const updTpl = wbEntries.find((e) => e.order === 99999)?.content;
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
  assert.doesNotMatch(plotFormalOnly, /波折节拍:|收益边界:|演化与完结:/);
  assert.match(updFormalOnly, /任务日记:/, '纯外部态应保留常规任务日记触发资格');
  assert.match(updFormalOnly, /无论停留当地还是返回旧区域/, '纯外部态应保留完整区域与世界词条规则');
  assert.doesNotMatch(updFormalOnly, /分批兑现:|折损与失效:/, '纯外部态变量更新条不得注入分批兑现与折损规则');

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
  assert.match(plotMixed, /波折节拍:/, '混合态应继续保留板上主线的波折节拍规则');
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
  assert.match(guildAskPlot, /禁止填入「非公开」条目/);
  assert.match(guildAskPlot, /不为了凑满 3 项而添加超标物品/);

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
  assert.match(beastPlot, /狩猎行会联动:[\s\S]*\[HuntBoard\][\s\S]*D~S 级对应 1~5 阶[\s\S]*积分与履历结算/);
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
  assert.doesNotMatch(sidePlusFormalPlot, /波折节拍:/);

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

test('方案 1.5：野外冒险区默认冻结 + 显式免费探索野外轻模式 + 原版冒险区域与标准城市双端对齐', () => {
  const wbJson = JSON.parse(fs.readFileSync(path.join(__dirname, `命定任务助手世界书${WORLDBOOK_VERSION}.json`), 'utf8'));
  const entries = Object.values(wbJson.entries || {});
  const plotTpl = entries.find((e) => Number(e.order) === 1150)?.content;
  const updTpl = entries.find((e) => Number(e.order) === 99999)?.content;
  assert.ok(plotTpl && updTpl, '应加载双条目模板');

  // 1) 原版冒险区域全量识别（无图谱与有图谱下均为野外冒险区）
  const officialGeo = {
    places: [
      { id: 'continent', name: '大陆', labels: ['世界'], is_geographic: true, parent: null },
      { id: 'endless_tree_sea', name: '无尽树海', labels: ['超巨型雨林', '冒险区域'], is_geographic: true, parent: 'continent' },
      { id: 'eternal_silent_forest', name: '永寂雷林', labels: ['森林', '极危区域'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'endless_dungeon', name: '无尽地城', labels: ['冒险区域', '高危'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'stinky_fish_nest', name: '臭鱼窝', labels: ['据点'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'civilization_outpost', name: '文明哨站', labels: ['据点'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'blackmarsh_town', name: '黑沼镇', labels: ['城镇', '通道'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'first_outpost', name: '第一前哨站', labels: ['堡垒'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'black_outpost', name: '黑色据点', labels: ['营地'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'white_outpost', name: '白色据点', labels: ['营地'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'borderland_country', name: '边陲之国', labels: ['DLC内容', '巨型城邦', '遗迹', '中危区域'], is_geographic: true, parent: 'continent' },
      { id: 'bibilabo', name: '比比喇泊', labels: ['封闭的文明', '低危区域'], is_geographic: true, parent: 'continent' },
      { id: 'city_of_bones', name: '骸骨之都', labels: ['巨型遗迹', '极危区域'], is_geographic: true, parent: 'continent' },
      { id: 'komosh_continent', name: '克摩什大陆', labels: ['冒险区域'], is_geographic: true, parent: 'continent' },
      { id: 'aethergard', name: '艾瑟嘉德', labels: ['巨型城邦', '首都'], is_geographic: true, parent: 'continent' },
      { id: 'custom_ruins', name: '暮光裂隙', labels: ['高危区域'], is_geographic: true, parent: 'continent' },
    ],
  };

  for (const loc of [
    '无尽树海',
    '无尽树海-永寂雷林',
    '无尽树海-无尽地城',
    '无尽树海-臭鱼窝',
    '无尽树海-生态瓶',
    '无尽树海-埋骨圣所',
    '无尽树海-龙骨丘陵',
    '无尽树海-真菌洼地',
    '悲鸣沼泽',
    '悲鸣沼泽-伯恩·瑞瑟喃斯',
    '亡灵帝国-骸骨之都',
    '碎星群岛-落星之岛',
    '永冻冰原（北）',
    '龙脊山脉-龙眠之地',
    '泣歌云海-艾琉德雷姆·尼尔',
    '克摩什大陆-绝望之巢',
    '金蚀荒海',
    '诺斯加德联盟-低语针叶林带',
    '大陆-放逐之地',
    '萨赫拉联邦-赤金沙海',
    '卡拉什利亚斯-冬帷林海',
    '卡拉什利亚斯-风泣雪原',
    '卡拉什利亚斯-月隐谷原',
    '云息盆地-诸王陵寝',
    '未知大陆-幽暗森林',
  ]) {
    const rNoGeo = resolveRegionText(loc, null);
    const rGeo = resolveRegionText(loc, officialGeo);
    assert.equal(isWildRegion(rNoGeo, null), true, `无图谱应识别为野外冒险区: ${loc} (解析=${rNoGeo.name})`);
    assert.equal(isIsolatedLoc(loc, rNoGeo, null), true, `无图谱应识别为隔绝态: ${loc}`);
    assert.equal(isWildRegion(rGeo, officialGeo), true, `有图谱应识别为野外冒险区: ${loc} (解析=${rGeo.name})`);
    assert.equal(isIsolatedLoc(loc, rGeo, officialGeo), true, `有图谱应识别为隔绝态: ${loc}`);
  }
  // 图谱未收录但位于大型冒险区下的未收录子区（如埋骨圣所）也能准确下钻
  assert.equal(resolveRegionText('无尽树海-埋骨圣所', officialGeo).name, '埋骨圣所');
  // 自定义高危图谱节点通过第 2 层标签识别
  assert.equal(isWildRegion(resolveRegionText('大陆-暮光裂隙', officialGeo), officialGeo), true);

  // 2) 原版文明据点与纯音译标准城市优先否决（绝不误判为野外）
  for (const loc of [
    '无尽树海-黑沼镇',
    '无尽树海-第一前哨站',
    '无尽树海-文明哨站',
    '无尽树海-黑色据点',
    '无尽树海-白色据点',
    '大陆-边陲之国',
    '鹿鸣峡湾-比比喇泊',
    '奥古斯提姆帝国-艾瑟嘉德',
    '卢泰西亚',
    '阿兹哈尔',
    '阿勒穆特',
    '拜特·纳尔',
    '达尔·苏克',
    '琥珀加德',
    '精灵王庭-艾尔文海姆',
    '圣都梵尼亚',
    '卡拉什利亚斯-巡天王庭',
    '潮汐王座',
    '珍珠湾',
    '眠根谷',
    '曙光瞭望',
    '隐风关',
    '凛风渡',
    '龙渊京',
  ]) {
    const rNoGeo = resolveRegionText(loc, null);
    const rGeo = resolveRegionText(loc, officialGeo);
    assert.equal(isWildRegion(rNoGeo, null), false, `无图谱不得误判文明据点为野外: ${loc}`);
    assert.equal(isIsolatedLoc(loc, rNoGeo, null), false, `无图谱不得误判文明据点为隔绝: ${loc}`);
    assert.equal(isWildRegion(rGeo, officialGeo), false, `有图谱不得误判文明据点为野外: ${loc}`);
    assert.equal(isIsolatedLoc(loc, rGeo, officialGeo), false, `有图谱不得误判文明据点为隔绝: ${loc}`);
  }

  // 3) 双标志分离：城内下水道/密室 → isIsolatedLoc=true, isWildRegion=false
  const sewerRegion = resolveRegionText('银月城-下水道', null);
  assert.equal(sewerRegion.name, '银月城');
  assert.equal(isWildRegion(sewerRegion, null), false, '城内下水道所属区域为银月城，不是野外冒险区');
  assert.equal(isIsolatedLoc('银月城-下水道', sewerRegion, null), true, '城内下水道属于信息隔绝态');
  const outpostCellar = resolveRegionText('无尽树海-文明哨站-地下密室', officialGeo);
  assert.equal(outpostCellar.name, '文明哨站');
  assert.equal(isWildRegion(outpostCellar, officialGeo), false);
  assert.equal(isIsolatedLoc('无尽树海-文明哨站-地下密室', outpostCellar, officialGeo), true);

  // 4) 世界书自动门控：野外冻结拦 init / relocate / refill，但保留 advance 与城内隔绝点行为
  const chatStroll = [{ is_user: true, mes: '继续前进探查周围。' }];
  const wildInitStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-10:00' },
    事件: {},
  };
  const wildInitUpd = renderEjs(wildInitStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(wildInitUpd, /首次初始化任务情报板|生成规格|"op": "insert", "path": "\/事件\/任务情报板"|区域访问日/, '开局身处野外应延迟 init 且不得在路径中反向命令建板');
  assert.match(wildInitUpd, /`\/事件\/任务情报板` 尚未创建，当前暂缓自动初始化/);
  assert.match(wildInitUpd, /野外冒险区常规停留（尚未初始化，抵达城镇或启动免费探索前暂缓自动初始化）：/);

  // 开局野外仅有控制字段空壳板（如先设置了行动立场）也不得命令补建基础键或写入区域访问日
  const wildControlOnlyStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-10:00' },
    事件: { 任务情报板: { 行动立场: '地下与反派' } },
  };
  const wildControlOnlyUpd = renderEjs(wildControlOnlyStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildControlOnlyUpd, /仅按需更新 `\/事件\/任务情报板` 下对应子字段（不预先补建基础键/);
  assert.doesNotMatch(wildControlOnlyUpd, /分别用 `insert` 写入|区域访问日/, '野外仅含控制字段空壳板不得反向命令补建基础键');

  const townBoardItems = [
    { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '码头失窃案', 方式: '委托', 引导: '港口告示板', 地点: '雾晶港', 摘要: '追查码头货箱', 预期收益: ['银币 ×50', '药剂 ×1', '通行证 ×1'] },
    { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '清点灯油', 方式: '跑腿', 引导: '灯塔管理员', 地点: '雾晶港', 摘要: '补给灯油', 预期收益: ['银币 ×20', '干粮 ×2'] },
  ];
  // 未接取仅 2 条（<3），且已跨区进永寂雷林 → 同时测试拦 relocate 与拦 refill
  const wildFrozenStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-12:00' },
    命运点数: 20,
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-20日',
        列表: townBoardItems,
      },
    },
  };
  const wildFrozenPlot = renderEjs(wildFrozenStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  const wildFrozenUpd = renderEjs(wildFrozenStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildFrozenPlot, /野外冒险区，暂留「雾晶港」情报板/);
  assert.match(wildFrozenPlot, /在板可接（当前处于隔绝环境/, '暂留旧城板在野外仍保持目录静音');
  assert.match(wildFrozenUpd, /野外冒险区常规停留（暂留「雾晶港」情报板）/);
  assert.doesNotMatch(wildFrozenUpd, /已跨区域迁入|补足空缺|生成规格/, '野外默认冻结须同时拦 relocate 与 refill');

  // 永寂雷林-临时营地：即使末段叫营地，因区域仍是永寂雷林（isWildRegion=true），仍必须拦截自动 relocate
  const wildCampStat = { ...wildFrozenStat, 世界: { ...wildFrozenStat.世界, 地点: '无尽树海-永寂雷林-临时营地' } };
  const wildCampUpd = renderEjs(wildCampStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(wildCampUpd, /已跨区域迁入|补足空缺/, '野外区域临时营地不得误触发自动 relocate');

  // 城内下水道（空位 < 3）：拦 refill，但不切野外冻结提示；若在城内下水道手动重扫，也不切野外轻模式
  const sewerStat = {
    世界: { 地点: '雾晶港-下水道', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 更新日: '复兴纪元488年-6月-24日', 列表: townBoardItems } },
  };
  const sewerUpd = renderEjs(sewerStat, { source: updTpl, chat: chatStroll });
  assert.doesNotMatch(sewerUpd, /补足空缺|野外冒险区常规停留/, '城内下水道应暂停自动 refill 且不误标野外区');
  const sewerRescanStat = {
    ...sewerStat,
    事件: { 任务情报板: { ...sewerStat.事件.任务情报板, 待重扫: { 消息数: '1', 花费FP: 100 } } },
  };
  const sewerRescanUpd = renderEjs(sewerRescanStat, { source: updTpl, chat: chatStroll });
  assert.doesNotMatch(sewerRescanUpd, /野外轻模式/, '城内下水道手动重扫必须走常规城镇重扫，不切野外轻模式');

  // 野外暂停自动生成时，已接取剧情任务搁置 advance 仍照常触发
  const wildAdvStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-28日-12:00' },
    任务列表: { '跨城追缉': { 状态: '进行中', 进展: '[复兴纪元488年-6月-20日] 刚出发。' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '跨城追缉', 更新日: '复兴纪元488年-6月-20日', 真相: '【拼图寻踪】[核实真伪] 暗线追踪。', 预期收益: ['秘宝 ×1', '素材 ×1', '凭证 ×1', '金币 ×20', '药水 ×1', '人情 ×1'] },
        ],
      },
    },
  };
  const wildAdvUpd = renderEjs(wildAdvStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildAdvUpd, /剧情任务搁置演进/, '野外冻结期间已接剧情任务 advance 照常生效');

  // 5) 前端免费探索（选 B：跨入新野外区首次 0 FP 且不占每日次数；二次同区回归常规收费/CD）+ staleRegion 对齐
  const qbWildFrozen = questBoardState(wildFrozenStat, { geoData: officialGeo, floor: 1, chatCount: 1, nullCore: false });
  assert.equal(qbWildFrozen.isWildRegion, true);
  assert.equal(qbWildFrozen.isIsolatedLoc, true);
  assert.equal(qbWildFrozen.wildFrozen, true);
  assert.equal(qbWildFrozen.wildFreeExplore, true);
  assert.equal(qbWildFrozen.items.every((it) => it.staleRegion === false), true, '野外暂留原城板时不得给原城未接委托打 staleRegion');

  // 仅 20 FP（不足 100 FP）也能发起野外首次免费探索，且不扣 FP、不动上次重扫日
  const freeExploreRes = requestQuestRescan(wildFrozenStat, 1, 1, { nullCore: false, geoData: officialGeo });
  assert.ok(freeExploreRes.stat && !freeExploreRes.error, '新野外区首次探索应免 FP');
  assert.equal(freeExploreRes.stat['命运点数'], 20, '免费野外探索不得扣除 FP');
  assert.equal(freeExploreRes.stat.事件.任务情报板.待重扫['野外免费探索'], true);
  assert.equal(freeExploreRes.stat.事件.任务情报板['上次重扫日'], undefined);

  // 取消野外免费探索：不退 100 FP、不动上次重扫日
  const cancelFreeRes = cancelQuestRescan(freeExploreRes.stat, 1, 1, { nullCore: false });
  assert.ok(cancelFreeRes.stat && !cancelFreeRes.error);
  assert.equal(cancelFreeRes.stat['命运点数'], 20, '取消免费野外探索不得误退 FP');
  assert.equal(cancelFreeRes.stat.事件.任务情报板.待重扫, undefined);

  // null核心今日已重扫过城里板子，跨入新野外区依然可以免费探索，且不覆写上次重扫日；取消也不清空今日已重扫日
  const nullCoreTodayStat = {
    ...wildFrozenStat,
    事件: { 任务情报板: { ...wildFrozenStat.事件.任务情报板, 上次重扫日: '复兴纪元488年-6月-24日' } },
  };
  const nullFreeRes = requestQuestRescan(nullCoreTodayStat, 1, 1, { nullCore: true, geoData: officialGeo });
  assert.ok(nullFreeRes.stat && !nullFreeRes.error, 'null核心今日已重扫过城镇后，跨入新野外区仍可免费探索');
  assert.equal(nullFreeRes.stat.事件.任务情报板['上次重扫日'], '复兴纪元488年-6月-24日');
  const nullCancelRes = cancelQuestRescan(nullFreeRes.stat, 1, 1, { nullCore: true });
  assert.equal(nullCancelRes.stat.事件.任务情报板['上次重扫日'], '复兴纪元488年-6月-24日', '取消野外免费探索不得清空原城镇今日已重扫日');

  // 开局直接出生在野外无板区也支持免费探索（即使没有世界时间）
  const wildNoTimeStat = { 世界: { 地点: '无尽树海-永寂雷林', 时间: '' }, 事件: {} };
  const qbWildEmpty = questBoardState(wildNoTimeStat, { geoData: officialGeo, nullCore: true });
  assert.equal(qbWildEmpty.wildFreeExplore, true);
  assert.equal(qbWildEmpty.wildFrozen, false);
  const emptyExploreRes = requestQuestRescan(wildNoTimeStat, 1, 1, { nullCore: true, geoData: officialGeo });
  assert.ok(emptyExploreRes.stat && !emptyExploreRes.error, '开局在野外无世界时间时也允许免费探索');

  // 6) 野外轻模式生成模板断言（含提示词审校定稿反回潮断言）
  const wildExploreStat = {
    ...freeExploreRes.stat,
    事件: {
      ...freeExploreRes.stat.事件,
      冒险者扩展: { 冒险者等级: 'B级', 团队系统: { 模式: '个人' } },
    },
  };
  const wildExplorePlot = renderEjs(wildExploreStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  const wildExploreUpd = renderEjs(wildExploreStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildExplorePlot, /已启动野外区域机遇探索/);
  assert.match(wildExploreUpd, /野外轻模式（共 2~3 条，全部非公开/);
  assert.match(wildExploreUpd, /写入 1~2 条环境、异象或势力盘踞现状词条/);
  assert.match(wildExploreUpd, /已启动当前野外区域机遇探索（免费）/);
  assert.doesNotMatch(wildExploreUpd, /应先写满 3 条常驻词条/, '野外轻模式限时词条不得与 1~2 条上限冲突');
  assert.doesNotMatch(wildExploreUpd, /稀缺伏笔槽/, '野外轻模式不得悬空引用稀缺伏笔槽');
  assert.doesNotMatch(wildExploreUpd, /本轮剧情推荐/, '野外轻模式不强凑跨城剧情推荐');
  assert.doesNotMatch(wildExploreUpd, /调查或狩猎/, '野外轻模式方式不得含触发公开分类的狩猎');
  assert.doesNotMatch(wildExploreUpd, /冒险者公会档案参考/, '野外轻模式全部非公开，不注入公会公开委托档案参考');

  // 7) 野外自刷板落地后：同野外区二次洗板回归常规 100 FP / 每日 1 次 + 仅解除在板可接目录静音（竞速/见闻/借板仍隔绝）
  const wildSelfBoardStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-15:00' },
    命运点数: 20,
    任务列表: { '竞速夺宝': { 状态: '进行中', 进展: '[复兴纪元488年-6月-20日] 出发。' } },
    事件: {
      冒险者扩展: { 冒险者等级: 'A级', 团队系统: { 模式: '个人' } },
      任务情报板: {
        区域键: 'eternal_silent_forest',
        区域: '永寂雷林',
        更新日: '复兴纪元488年-6月-24日',
        竞速暂存: { q_race: { 标题: '竞速夺宝', 最近演化日: '复兴纪元488年-6月-23日', 待失效: [3], 待揭晓风声: '对手已抢先抵达雷林外围' } },
        列表: [
          { id: 'q_race', 类别: '剧情任务', 等级: 'A', 标题: '竞速夺宝', 方式: '探索', 真相: '【多方竞速】双雄竞逐。', 更新日: '复兴纪元488年-6月-20日', 预期收益: ['雷核 ×1', '结晶 ×1', '古卷 ×1', '金币 ×50', '药剂 ×1', '线索 ×1'] },
          { id: 'w1', 类别: '本地主线', 等级: 'A', 标题: '古雷树残骸异动', 方式: '异象', 引导: '树冠下残存电弧裂痕', 地点: '永寂雷林', 摘要: '雷林深处古树残骸周期性放电', 预期收益: ['雷晶核心 ×1', '古木枝 ×1', '魔石 ×3'] },
          { id: 'w2', 类别: '支线任务', 等级: 'B', 标题: '失落探险队遗物', 方式: '探索', 引导: '焦黑岩壁旁的破损行囊', 地点: '永寂雷林', 摘要: '沿途遗留的探险笔记指向附近山洞', 预期收益: ['旧护符 ×1', '补给包 ×1'] },
        ],
      },
    },
  };
  const qbWildSelf = questBoardState(wildSelfBoardStat, { geoData: officialGeo, floor: 1, chatCount: 1, nullCore: false });
  assert.equal(qbWildSelf.wildFreeExplore, false, '同野外区二次洗板不再免单');
  assert.equal(qbWildSelf.wildFrozen, false);
  const secondRescanErr = requestQuestRescan(wildSelfBoardStat, 1, 1, { nullCore: false, geoData: officialGeo });
  assert.ok(secondRescanErr.error && /命运点数不足/.test(secondRescanErr.error), '同野外区二次洗板应正常校验 100 FP');

  const wildSelfPlot = renderEjs(wildSelfBoardStat, { source: plotTpl, chat: [{ is_user: true, mes: '查看委托板有什么任务，继续在雷林探路。' }], geoData: officialGeo });
  const wildSelfUpd = renderEjs(wildSelfBoardStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildSelfPlot, /在板可接（当前野外区域机遇，.*都是非公开项，禁止写成公告板张贴，探索途中按剧情自然察觉痕迹或遭遇/);
  assert.doesNotMatch(wildSelfPlot, /均为非公开/, '严禁半文言词「均」回潮');
  assert.match(wildSelfPlot, /古雷树残骸异动/, '野外自刷板在板目录应解除静音展示机遇');
  assert.match(wildSelfPlot, /隔绝留白:/, '解静范围不得波及【多方竞速】隔绝暂存');
  assert.doesNotMatch(wildSelfPlot, /冒险者公会联动:|\[GuildBoard\]/, '野外自刷板仍禁止冒险者公会借板');
  assert.doesNotMatch(wildSelfUpd, /旅途见闻:/, '野外自刷板仍暂停旅途见闻');

  // 8) 走出野外进入无尽树海内的文明哨站 → 自动恢复常规 relocate
  const enterOutpostStat = {
    ...wildSelfBoardStat,
    世界: { 地点: '无尽树海-文明哨站', 时间: '复兴纪元488年-6月-25日-09:00' },
  };
  const enterOutpostUpd = renderEjs(enterOutpostStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(enterOutpostUpd, /已跨区域迁入「文明哨站」（原「永寂雷林」）/, '进入无尽树海内的文明哨站应正常触发自动 relocate');

  // 9) 野外临时营地不分裂 + 野外固定信息据点例外 + 图谱聚落标签在 isIsolatedLoc 对齐
  const wildTempCampLoc = '无尽树海-永寂雷林-临时营地';
  const wildTempCampReg = resolveRegionText(wildTempCampLoc, officialGeo);
  assert.equal(isWildRegion(wildTempCampReg, officialGeo), true, '永寂雷林-临时营地解析区应为野外');
  assert.equal(isIsolatedLoc(wildTempCampLoc, wildTempCampReg, officialGeo), true, '永寂雷林-临时营地不得因末段「营地」分裂为非隔绝');
  const wildTempCampStat = {
    ...wildSelfBoardStat,
    世界: { 地点: wildTempCampLoc, 时间: '复兴纪元488年-6月-24日-18:00' },
  };
  const wildTempCampPlot = renderEjs(wildTempCampStat, { source: plotTpl, chat: [{ is_user: true, mes: '查看委托板有什么任务，在临时营地休整。' }], geoData: officialGeo });
  const wildTempCampUpd = renderEjs(wildTempCampStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildTempCampPlot, /隔绝留白:/, '野外临时营地仍应维持竞速风声隔绝');
  assert.doesNotMatch(wildTempCampPlot, /冒险者公会联动:|\[GuildBoard\]/, '野外临时营地不得借板冒险者公会');
  assert.doesNotMatch(wildTempCampUpd, /旅途见闻:/, '野外临时营地仍应暂停旅途见闻');

  const wildHuntHallLoc = '兽族联盟-风泣雪原-狩猎行会';
  const wildHuntHallReg = resolveRegionText(wildHuntHallLoc, officialGeo);
  assert.equal(isWildRegion(wildHuntHallReg, officialGeo), true, '风泣雪原-狩猎行会区域本身仍为野外区');
  assert.equal(isIsolatedLoc(wildHuntHallLoc, wildHuntHallReg, officialGeo), false, '野外固定狩猎行会分部不视为信息隔绝');

  const customCityGeo = {
    places: [
      ...officialGeo.places,
      { id: 'desert_avalonia', name: '阿瓦隆尼亚', parent: 'red_gold_desert', labels: ['大型城邦'], is_geographic: true },
    ],
  };
  const desertCityLoc = '赤金沙海-阿瓦隆尼亚';
  const desertCityReg = resolveRegionText(desertCityLoc, customCityGeo);
  assert.equal(isWildRegion(desertCityReg, customCityGeo), false, '带图谱聚落标签的新西幻音译主城应否决为非野外');
  assert.equal(isIsolatedLoc(desertCityLoc, desertCityReg, customCityGeo), false, '带图谱聚落标签的新西幻音译主城不得因上级赤金沙海误判为隔绝');
  const desertCityUpd = renderEjs(
    { ...wildSelfBoardStat, 世界: { 地点: desertCityLoc, 时间: '复兴纪元488年-6月-25日-10:00' } },
    { source: updTpl, chat: chatStroll, geoData: customCityGeo },
  );
  assert.match(desertCityUpd, /已跨区域迁入「阿瓦隆尼亚」（原「永寂雷林」）/, '图谱聚落标签新主城在世界书端同样应触发自动 relocate');

  // 10) 野外轻模式全立场无城镇冲突 + 池内野外优先且绝不越权复活禁用骨架 + 去城镇化转译
  for (const stanceVal of ['常规秩序', '地下与反派', '随人设自动']) {
    const stanceStat = {
      ...wildExploreStat,
      事件: {
        ...wildExploreStat.事件,
        任务情报板: {
          ...wildExploreStat.事件.任务情报板,
          行动立场: stanceVal,
        },
      },
    };
    const stanceUpd = renderEjs(stanceStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
    assert.doesNotMatch(stanceUpd, /以城镇明面委托为主|公开告示|守城维稳类委托|从当前驻地现有|本地公告板才可|｜公开（委托\/悬赏）|｜公开或非公开/, `野外轻模式（${stanceVal}）不得残存城镇公告板冲突指令`);
    if (stanceVal === '常规秩序') {
      assert.doesNotMatch(stanceUpd, /掠夺机遇/, '野外轻模式守序立场下外部事件隔离不得出现掠夺机遇');
    }
    const guideDescHits = stanceUpd.match(/写环境痕迹、实地目击、遗留线索或区域异动/g) || [];
    assert.equal(guideDescHits.length, 1, `野外轻模式（${stanceVal}）中「引导」字段说明不得跨行重复`);
    assert.match(stanceUpd, /如果推荐骨架偏城镇语境，转为野外遗迹设施、探险队或盘踞势力场景/, `野外轻模式（${stanceVal}）应含野外场景转化说明`);
  }

  const wildTownSkRe = /【(?:重振产业|打造试制|工程修筑|阵营调停|骗局反制|违约追讨|协同守防|旧案重查)】/;
  const wildTownMicroRe = /\[(?:舆论掌控|契约漏洞|成品验收)\]/;
  for (let d = 1; d <= 12; d += 1) {
    const seedStat = {
      ...wildExploreStat,
      世界: { ...wildExploreStat.世界, 时间: `复兴纪元488年-7月-${d}日-12:00` },
    };
    const seedUpd = renderEjs(seedStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
    const recLine = (seedUpd.match(/本轮本地主线推荐[^\n]+/) || [''])[0];
    assert.ok(recLine, '野外轻模式应输出本轮本地主线推荐');
    assert.doesNotMatch(recLine, wildTownSkRe, `默认池下野外轻模式第 ${d} 组推荐应优先避开纯城镇社会骨架`);
    assert.doesNotMatch(recLine, wildTownMicroRe, `默认池下野外轻模式第 ${d} 组推荐应优先避开强城镇微词条`);
  }

  // 玩家自定义偏好只留城内向骨架时：绝不越权复活禁用骨架，仍抽出 2 个玩家允许的骨架
  const townOnlyPrefStat = {
    ...wildExploreStat,
    事件: {
      ...wildExploreStat.事件,
      任务情报板: {
        ...wildExploreStat.事件.任务情报板,
        生成偏好: {
          版本: 2,
          大类: { combat: 'off', explore: 'off', craft: 'normal', mystery: 'normal' },
          禁用骨架: ['珍稀采集', '活体驯养', '拼图寻踪', '悬疑反转'],
        },
      },
    },
  };
  const townOnlyPrefUpd = renderEjs(townOnlyPrefStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  const townOnlyRec = (townOnlyPrefUpd.match(/本轮本地主线推荐[^\n]+/) || [''])[0];
  const townOnlyTags = [...townOnlyRec.matchAll(/【([^】]+)】/g)].map((m) => m[1]);
  assert.equal(townOnlyTags.length, 2, '仅剩城内向骨架时仍应抽满 2 个推荐骨架');
  assert.ok(
    townOnlyTags.every((t) => ['打造试制', '工程修筑', '阵营调停', '骗局反制', '违约追讨'].includes(t)),
    `绝不可越权复活玩家禁用的战斗/探索/采集骨架，实际抽出：${townOnlyTags.join('、')}`,
  );

  // 玩家自定义偏好只剩 1 个野外友好骨架（珍稀采集）时：必含该骨架 + 从玩家允许池补齐第 2 个，绝不复活禁用骨架
  const oneWildPrefStat = {
    ...wildExploreStat,
    事件: {
      ...wildExploreStat.事件,
      任务情报板: {
        ...wildExploreStat.事件.任务情报板,
        生成偏好: {
          版本: 2,
          大类: { combat: 'off', explore: 'off', craft: 'normal', mystery: 'normal' },
          禁用骨架: ['活体驯养', '拼图寻踪', '悬疑反转'],
        },
      },
    },
  };
  const oneWildPrefUpd = renderEjs(oneWildPrefStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  const oneWildRec = (oneWildPrefUpd.match(/本轮本地主线推荐[^\n]+/) || [''])[0];
  const oneWildTags = [...oneWildRec.matchAll(/【([^】]+)】/g)].map((m) => m[1]);
  assert.equal(oneWildTags.length, 2, '仅剩 1 个野外友好骨架时应由玩家允许池补齐至 2 个');
  assert.ok(oneWildTags.includes('珍稀采集'), `池内仅剩的野外友好骨架「珍稀采集」应被优先选中，实际抽出：${oneWildTags.join('、')}`);
  assert.ok(
    oneWildTags.every((t) => ['珍稀采集', '打造试制', '工程修筑', '阵营调停', '骗局反制', '违约追讨'].includes(t)),
    `补齐第 2 个骨架时不得越权复活禁用项，实际抽出：${oneWildTags.join('、')}`,
  );

  // 11) 预约野外免费探索后未消费即离开野外进入城镇（_qbDropStaleWildExplore）
  // 11a) 迁入新城镇（文明哨站）：降级为常规 relocate（保留未接剧情任务）+ 清理过期探索标记
  const staleExploreRelocateStat = {
    ...freeExploreRes.stat,
    世界: { 地点: '无尽树海-文明哨站', 时间: '复兴纪元488年-6月-25日-08:00' },
    事件: {
      ...freeExploreRes.stat.事件,
      任务情报板: {
        ...freeExploreRes.stat.事件.任务情报板,
        列表: [
          ...freeExploreRes.stat.事件.任务情报板.列表,
          { id: 'q_story_keep', 类别: '剧情任务', 等级: 'B', 标题: '雾港失踪商船', 方式: '调查', 引导: '港口总务处档案', 地点: '雾晶港', 摘要: '商船在雾海失踪', 更新日: '复兴纪元488年-6月-20日', 真相: '【拼图寻踪】[核实真伪] 暗线。', 预期收益: ['海图 ×1', '罗盘 ×1', '凭证 ×1', '金币 ×20', '药水 ×1', '人情 ×1'] },
        ],
      },
    },
  };
  const staleExploreRelocateUpd = renderEjs(staleExploreRelocateStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleExploreRelocateUpd, /已跨区域迁入「文明哨站」（原「雾晶港」）/, '离开野外进入新城镇时过期探索应降级为常规 relocate');
  assert.match(staleExploreRelocateUpd, /雾港失踪商船/, '降级为 relocate 后应保留原板未接剧情任务');
  assert.match(staleExploreRelocateUpd, /已离开野外，同步移除过期探索标记：`\{ "op": "remove", "path": "\/事件\/任务情报板\/待重扫" \}`/);
  assert.doesNotMatch(staleExploreRelocateUpd, /野外轻模式|已启动地区情报重扫/, '过期野外免费探索不得在城镇触发重扫或野外轻模式');

  // 11b) 回到原板所在城镇（雾晶港，maintain 模式）：不触发 rescan，且仍移除过期探索标记（不跳过写入）
  const staleExploreBackHomeStat = {
    ...freeExploreRes.stat,
    世界: { 地点: '阿斯塔利亚大陆-雾晶港', 时间: '复兴纪元488年-6月-25日-09:00' },
    事件: {
      ...freeExploreRes.stat.事件,
      任务情报板: {
        ...freeExploreRes.stat.事件.任务情报板,
        列表: [
          ...freeExploreRes.stat.事件.任务情报板.列表,
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '码头清点', 方式: '委托', 地点: '雾晶港', 摘要: '清点货箱', 预期收益: ['银币 ×10', '药水 ×1'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 方式: '委托', 地点: '雾晶港', 摘要: '修补旧缆绳', 预期收益: ['银币 ×10', '补给 ×1'] },
        ],
      },
    },
  };
  const staleExploreBackHomeUpd = renderEjs(staleExploreBackHomeStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleExploreBackHomeUpd, /同区域常规停留：/);
  assert.match(staleExploreBackHomeUpd, /已离开野外，同步移除过期探索标记：`\{ "op": "remove", "path": "\/事件\/任务情报板\/待重扫" \}`/);
  assert.match(staleExploreBackHomeUpd, /并按上方路径移除过期野外探索标记/);
  assert.doesNotMatch(staleExploreBackHomeUpd, /跳过写入任务情报板/, '存在待移除的过期野外探索标记时不得提示跳过写入');
  assert.doesNotMatch(staleExploreBackHomeUpd, /野外轻模式|已启动地区情报重扫/);
  const staleExploreBackHomePlot = renderEjs(staleExploreBackHomeStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(staleExploreBackHomePlot, /已启动野外区域机遇探索|已启动地区情报重扫/, 'plot 条不得对已失效野外探索标记输出探索提示');

  // 11c) 开局无板野外点免费探索 → 取消应清理空壳对象；若未取消直接走入城内下水道（空壳 + 弃标）不得命令建板；若走入城镇则降级为 init
  const cancelEmptyExplore = cancelQuestRescan(emptyExploreRes.stat, 1, 1, { nullCore: true });
  assert.ok(cancelEmptyExplore.stat && !cancelEmptyExplore.error);
  assert.equal(cancelEmptyExplore.stat.事件.任务情报板, undefined, '开局无板取消野外免费探索后应清理空壳任务情报板');
  const staleEmptyToSewerStat = {
    ...emptyExploreRes.stat,
    世界: { 地点: '银月城-下水道', 时间: '复兴纪元488年-6月-25日-11:00' },
  };
  const staleEmptyToSewerUpd = renderEjs(staleEmptyToSewerStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleEmptyToSewerUpd, /隔绝环境常规停留（尚未初始化，离开隔绝环境前暂缓自动初始化）：/);
  assert.match(staleEmptyToSewerUpd, /已离开野外，同步移除过期探索标记：`\{ "op": "remove", "path": "\/事件\/任务情报板\/待重扫" \}`/);
  assert.doesNotMatch(staleEmptyToSewerUpd, /分别用 `insert` 写入|区域访问日|生成规格/, '空壳板弃标进入下水道仅移除过期标记，不得诱发建板');
  const staleEmptyToTownStat = {
    ...emptyExploreRes.stat,
    世界: { 地点: '无尽树海-文明哨站', 时间: '复兴纪元488年-6月-25日-11:30' },
  };
  const staleEmptyToTownUpd = renderEjs(staleEmptyToTownStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleEmptyToTownUpd, /首次初始化任务情报板：/, '开局无板野外探索未消费直接进入城镇应降级为正常 init');
  assert.doesNotMatch(staleEmptyToTownUpd, /野外轻模式|已启动地区情报重扫/);

  // 12) 一审高危-1回归：sameRegion / isDirectProvinceChild / needsProvinceRegionRefine 严禁跨越「野外父区 ↔ 文明子聚落」边界
  const provWildGeo = {
    places: [
      ...officialGeo.places,
      { id: 'exile_land', name: '放逐之地', parent: 'continent', labels: ['荒原', '中危区域'], is_geographic: true },
      { id: 'hidden_wind_pass', name: '隐风关', parent: 'exile_land', labels: ['关口'], is_geographic: true },
      { id: 'north_border', name: '北部边境带', parent: 'continent', labels: ['边境带', '高危区域'], is_geographic: true },
      { id: 'dawn_watch', name: '曙光瞭望', parent: 'north_border', labels: ['哨站', '要塞'], is_geographic: true },
      { id: 'cloud_basin', name: '云息盆地', parent: 'continent', labels: ['地块'], is_geographic: true },
      { id: 'white_radiance_city', name: '白曜城', parent: 'cloud_basin', labels: ['大型城邦'], is_geographic: true },
      { id: 'red_hill_prov', name: '红丘省', parent: 'continent', labels: ['行省'], is_geographic: true },
      { id: 'windmill_town', name: '风车镇', parent: 'red_hill_prov', labels: ['小镇'], is_geographic: true },
      { id: 'kalashlias', name: '卡拉什利亚斯', parent: 'continent', labels: ['兽族联盟', '草原'], is_geographic: true },
      { id: 'dragon_spine', name: '龙脊山脉', parent: 'kalashlias', labels: ['山脉', '高危区域'], is_geographic: true },
      { id: 'continent', name: '大陆', labels: ['大陆'], is_geographic: true },
      { id: 'kemosh', name: '克摩什大陆', parent: 'continent', labels: ['极危区域'], is_geographic: true },
    ],
  };
  const northBorderReg = resolveRegionText('大陆-北部边境带', provWildGeo);
  const dawnWatchReg = resolveRegionText('大陆-北部边境带-曙光瞭望', provWildGeo);
  assert.equal(isWildRegion(northBorderReg, provWildGeo), true);
  assert.equal(isWildRegion(dawnWatchReg, provWildGeo), false);
  // 城镇/哨站 → 野外父区：不得判为 sameRegion，必须进入野外冻结 + 免费探索，且不得把文明据点公开板解静当野外机遇
  assert.equal(sameRegion(northBorderReg, 'dawn_watch', '曙光瞭望', provWildGeo), false, '曙光瞭望板走出至野外父区北部边境带不得判为同区');
  assert.equal(sameRegion(resolveRegionText('大陆-放逐之地', provWildGeo), 'hidden_wind_pass', '隐风关', provWildGeo), false, '隐风关走出至野外父区放逐之地不得判为同区');
  const cityToWildParentStat = {
    世界: { 地点: '大陆-北部边境带', 时间: '复兴纪元488年-6月-25日-12:00' },
    命运点数: 10,
    事件: {
      任务情报板: {
        区域键: 'dawn_watch',
        区域: '曙光瞭望',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { id: 'dw1', 类别: '本地主线', 等级: 'C', 标题: '哨站补给失窃', 方式: '委托', 引导: '哨站公告板', 地点: '曙光瞭望', 摘要: '追查军粮清单', 预期收益: ['银币 ×50', '凭证 ×1', '干粮 ×1'] },
        ],
      },
    },
  };
  const qbCityToWild = questBoardState(cityToWildParentStat, { geoData: provWildGeo, floor: 1, chatCount: 1, nullCore: false });
  assert.equal(qbCityToWild.wildFrozen, true, '带着曙光瞭望板走出进入北部边境带必须进入野外冻结态');
  assert.equal(qbCityToWild.wildFreeExplore, true, '带着曙光瞭望板走出进入北部边境带必须提供免费探索');
  const cityToWildPlot = renderEjs(cityToWildParentStat, { source: plotTpl, chat: chatStroll, geoData: provWildGeo });
  const cityToWildUpd = renderEjs(cityToWildParentStat, { source: updTpl, chat: chatStroll, geoData: provWildGeo });
  assert.doesNotMatch(cityToWildPlot, /当前野外区域机遇/, '带着曙光瞭望公开板进北部边境带不得解除静音冒充野外机遇');
  assert.match(cityToWildUpd, /野外冒险区常规停留（暂留「曙光瞭望」情报板）：/);

  // 野外父区自刷板 → 直属文明子聚落：不得判为 sameRegion，needsProvinceRegionRefine 必须返回 false，世界书正常触发 relocate
  assert.equal(sameRegion(dawnWatchReg, 'north_border', '北部边境带', provWildGeo), false, '北部边境带野外板进入曙光瞭望不得判为同区');
  assert.equal(isDirectProvinceChild(dawnWatchReg, 'north_border', '北部边境带', provWildGeo), false);
  const wildParentToCityStat = {
    世界: { 地点: '大陆-北部边境带-曙光瞭望', 时间: '复兴纪元488年-6月-25日-14:00' },
    事件: {
      任务情报板: {
        区域键: 'north_border',
        区域: '北部边境带',
        更新日: '复兴纪元488年-6月-25日',
        列表: [
          { id: 'nb1', 类别: '支线任务', 等级: 'C', 标题: '边境裂隙异动', 方式: '异象', 引导: '冰脊裂隙痕迹', 地点: '北部边境带', 摘要: '边境线外围出现异常魔力涡流', 预期收益: ['魔晶 ×2', '补给 ×1'] },
        ],
      },
    },
  };
  assert.equal(needsProvinceRegionRefine(wildParentToCityStat, { geoData: provWildGeo }), false, '野外父区自刷板进入直属哨站时禁止静默细化覆盖区域');
  const wildParentToCityUpd = renderEjs(wildParentToCityStat, { source: updTpl, chat: chatStroll, geoData: provWildGeo });
  assert.match(wildParentToCityUpd, /已跨区域迁入「曙光瞭望」（原「北部边境带」）/, '野外父区自刷板进入曙光瞭望应正常触发 relocate');

  // 文明省级/地块父区 → 直属文明子聚落（红丘省 → 风车镇、云息盆地[地块] → 白曜城）不受误伤，仍保持 sameRegion=true 与 needsProvinceRegionRefine=true
  const windmillReg = resolveRegionText('大陆-红丘省-风车镇', provWildGeo);
  const whiteCityReg = resolveRegionText('大陆-云息盆地-白曜城', provWildGeo);
  assert.equal(isWildRegion(resolveRegionText('大陆-云息盆地', provWildGeo), provWildGeo), false, '原版文明行政地块云息盆地不得误判为野外');
  assert.equal(sameRegion(whiteCityReg, 'cloud_basin', '云息盆地', provWildGeo), true, '文明地块云息盆地进入白曜城仍应保持同区延续');
  assert.equal(sameRegion(windmillReg, 'red_hill_prov', '红丘省', provWildGeo), true, '文明行省进入直属文明小镇仍应保持 sameRegion');
  assert.equal(
    needsProvinceRegionRefine(
      { 世界: { 地点: '大陆-红丘省-风车镇' }, 事件: { 任务情报板: { 区域键: 'red_hill_prov', 区域: '红丘省', 列表: [] } } },
      { geoData: provWildGeo },
    ),
    true,
    '文明行省细化为直属文明小镇应照常生效',
  );
  // 卡拉什利亚斯 → 龙脊山脉 & 大陆 ↔ 克摩什大陆不得跨野外边界判同区
  assert.equal(sameRegion(resolveRegionText('大陆-卡拉什利亚斯-龙脊山脉', provWildGeo), 'kalashlias', '卡拉什利亚斯', provWildGeo), false);
  assert.equal(sameRegion(resolveRegionText('大陆', provWildGeo), 'kemosh', '克摩什大陆', provWildGeo), false);

  // 13) 一审中危-3 & 低危-7 回归：天霜王国无图谱、黑方舟、鹿鸣峡湾、狩猎行会子场所与诺瓦·瓦伦蒂亚简称
  const frostKingdomLoc = '大陆-卡拉什利亚斯-风泣雪原-天霜王国';
  const frostKingdomRegNoGeo = resolveRegionText(frostKingdomLoc, null);
  assert.equal(frostKingdomRegNoGeo.name, '天霜王国');
  assert.equal(isWildRegion(frostKingdomRegNoGeo, null), false, '天霜王国无图谱不得判为野外');
  assert.equal(isIsolatedLoc(frostKingdomLoc, frostKingdomRegNoGeo, null), false, '天霜王国无图谱不得因上级风泣雪原误判为隔绝');

  const arkGeo = {
    places: [
      { id: 'shadowwave', name: '暗澜群岛', labels: ['群岛', '高危区域'], is_geographic: true },
      { id: 'shadow_ark', name: '黑方舟', parent: 'shadowwave', labels: ['巨大海船'], is_geographic: true },
      { id: 'deer_fjord', name: '鹿鸣峡湾', labels: ['峡湾', '低危地区'], is_geographic: true },
    ],
  };
  for (const gd of [arkGeo, null]) {
    const arkLoc = '暗澜群岛-黑方舟';
    const arkReg = resolveRegionText(arkLoc, gd);
    assert.equal(arkReg.name, '黑方舟');
    assert.equal(isWildRegion(arkReg, gd), false, '暗澜群岛-黑方舟无论有无图谱都应判为非野外据点');
    assert.equal(isIsolatedLoc(arkLoc, arkReg, gd), false, '暗澜群岛-黑方舟无论有无图谱都不应判为隔绝');
    const fjordLoc = '鹿鸣峡湾';
    const fjordReg = resolveRegionText(fjordLoc, gd);
    assert.equal(isWildRegion(fjordReg, gd), true, '鹿鸣峡湾无论有无图谱都应一致判为野外');
    assert.equal(isIsolatedLoc(fjordLoc, fjordReg, gd), true);
  }

  for (const hubLoc of ['兽族联盟-风泣雪原-狩猎行会大厅', '兽族联盟-风泣雪原-狩猎行会分部', '兽族联盟-风泣雪原-狩猎行会-前台']) {
    const r = resolveRegionText(hubLoc, officialGeo);
    assert.equal(isWildRegion(r, officialGeo), true);
    assert.equal(isIsolatedLoc(hubLoc, r, officialGeo), false, `${hubLoc} 应识别为野外信息据点（非隔绝）`);
  }
  const hubSecretLoc = '兽族联盟-风泣雪原-狩猎行会-地下密室';
  assert.equal(isIsolatedLoc(hubSecretLoc, resolveRegionText(hubSecretLoc, officialGeo), officialGeo), true, '狩猎行会-地下密室仍必须保持隔绝');

  assert.equal(resolveRegionText('瓦伦蒂亚公国-诺瓦·瓦伦蒂亚', null).name, '诺瓦·瓦伦蒂亚', '诺瓦·瓦伦蒂亚简称不得被中点劈半');

  // 14) 一审低危-5 & 低危-6 回归：野外自刷板主线静音理由 + 野外轻模式叠加关注方向/风格偏好 + 同野外区二次洗板渲染
  const wildMainEvtMuteStat = {
    ...wildSelfBoardStat,
    事件: {
      ...wildSelfBoardStat.事件,
      开启: true,
      结束: false,
      标题: '雷林天象异变',
      阶段: '第一阶段',
    },
  };
  const wildMainEvtPlot = renderEjs(wildMainEvtMuteStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildMainEvtPlot, /在板可接（当前优先进行中主线事件，不主动展开；仅 <user> 主动查问时/, '野外自刷板叠加主线静音时理由不得误报隔绝环境');
  assert.doesNotMatch(wildMainEvtPlot, /在板可接（当前处于隔绝环境/);

  const wildFocusPrefStat = {
    ...wildExploreStat,
    事件: {
      ...wildExploreStat.事件,
      任务情报板: {
        ...wildExploreStat.事件.任务情报板,
        关注方向: '寻找雷属性古龙素材',
        生成偏好: {
          版本: 2,
          大类: { combat: 'prefer', explore: 'normal', craft: 'normal', mystery: 'off' },
        },
      },
    },
  };
  const wildFocusPrefUpd = renderEjs(wildFocusPrefStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildFocusPrefUpd, /新生成的本地主线与支线机遇都可以围绕该方向展开，不必再凑无关野外遭遇/);
  assert.match(wildFocusPrefUpd, /偏好「战斗对抗」（本轮本地主线已优先推荐，支线机遇也优先贴合该风格）/);
  assert.match(wildFocusPrefUpd, /当前已关闭悬疑交涉，本轮新建的野外机遇按明面目标直截了当推进/);
  assert.doesNotMatch(wildFocusPrefUpd, /不必再凑无关常规本地委托|本轮新建的本地委托与支线/);

  // 同野外区二次洗板（常规付费 100 FP）端到端：requestQuestRescan 扣费 + EJS 渲染
  const wildSecondPaidReq = requestQuestRescan(
    { ...wildSelfBoardStat, 命运点数: 200 },
    1,
    1,
    { nullCore: false, geoData: officialGeo },
  );
  assert.ok(wildSecondPaidReq.stat && !wildSecondPaidReq.error);
  assert.equal(wildSecondPaidReq.stat['命运点数'], 100, '同野外区二次洗板应正常扣除 100 FP');
  const wildSecondPaidUpd = renderEjs(wildSecondPaidReq.stat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildSecondPaidUpd, /已支付 100 FP 启动野外区域重扫：/);
  assert.match(wildSecondPaidUpd, /野外轻模式（共 2~3 条，全部非公开/);
});

test('任务闭环二选一自洽、防死锁词条前提与可行收尾出口回归（不误伤地下反派与野外轻模式）', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const closedAntiArchaicRe = /有主托付|钱币酬金|保渠道|无处收尾|纯旁观|事后善后|直接挂钩|严禁|务必|切勿/;

  // 1) 常规建板：悬疑反转 + 平衡势力推荐均包含明确托付/获益前提与可行出口，且不触犯反古风黑名单
  const mysteryInitStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: 2,
          大类: { combat: 'off', craft: 'off', explore: 'off', mystery: 'prefer' },
          禁用骨架: ['骗局反制', '违约追讨', '拼图寻踪', '旧案重查', '阵营调停'],
          禁用微词条: ['隐秘行动', '核实真伪', '活捉审问', '契约漏洞', '舆论掌控'],
        },
      },
    },
  };
  const mysteryInitUpd = renderEjs(mysteryInitStat, { source: updTpl });
  assertCleanOutput(mysteryInitUpd, 'quest-closure-mystery-init');
  assert.match(mysteryInitUpd, /【悬疑反转】[^）\n]*写明委托方、悬赏收购方，或与 <user> 切身利害直接相关的获益落点，不写成没有委托也没有回报的旁观查案/);
  assert.match(mysteryInitUpd, /\[平衡势力\][^｜\n]*基于委托诉求或 <user> 自身利益才维持各方共存（不强求无关方替陌生势力保留渠道）/);
  assert.match(mysteryInitUpd, /包括非公开传闻或调查起手项，每条只在「有委托或收购方」与「无雇主主动机会」间自洽二选一/);
  assert.match(mysteryInitUpd, /两者都写明至少一条不违背微词条前提的可行处置与交割获益路径（明确由谁兑现或如何变现第 1 栏核心奖励），避免只列限制却缺少收尾方案/);
  assert.doesNotMatch(mysteryInitUpd, closedAntiArchaicRe);

  // 2) 地下反派立场：黑市悬赏与无雇主主动机会照常保留，仅屏蔽替无关陌生方守禁忌/保渠道
  const underworldStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日-12:00' },
    事件: { 任务情报板: { 行动立场: 'underworld' } },
  };
  const underworldUpd = renderEjs(underworldStat, { source: updTpl });
  assertCleanOutput(underworldUpd, 'quest-closure-underworld-init');
  assert.match(underworldUpd, /立场视角（地下与反派）:[\s\S]*主体任务取自黑市悬赏、地下密托、同行交易或无雇主的主动机会/);
  assert.match(underworldUpd, /无雇主主动机会只用于从现场战利品、秘藏劫掠、黑市变现或应对自身危机中直接获益，如实交代目标动向、戒备与潜在收获，不强设委托方，也不强加替无关方守禁忌或保留渠道的要求/);
  assert.doesNotMatch(underworldUpd, closedAntiArchaicRe);

  // 3) 野外轻模式：不被常规城镇有委托分流误伤，保持无雇主生态与战利品自洽，同时带可行交割/变现路径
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
  assert.match(wildScanUpd, /野外轻模式（共 2~3 条，全部非公开/);
  assert.match(wildScanUpd, /平实交代环境异象、生态威胁、目标动向与潜在收获，不强设委托方/);
  assert.match(wildScanUpd, /明确由谁兑现或如何变现第 1 栏核心奖励/);
  assert.doesNotMatch(wildScanUpd, /有委托或收购方时/);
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
