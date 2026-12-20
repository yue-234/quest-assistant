import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

import { DATA, SCRIPT_VERSION, WORLDBOOK_VERSION } from '../../src/data.js';
import {
  questBoardState,
  stripQuestBackendTags,
  effectiveChatCount,
  progressChatCount,
  isRescanWindowConsumed,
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
} from '../../src/state.js';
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
  syncBondRewardPrefsToBoard,
  syncClueHighlightPrefToBoard,
  syncRewardScalePrefToBoard,
  startStoryArcRequest,
  wakeStoryOmenRequest,
  cancelStoryArcRequest,
  toggleStoryOmenLock,
  dismissStoryOmen,
  requestStoryArcWrap,
  removeActiveStoryArc,
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  departCharacterBond,
  restoreDepartedCharacterBond,
  manualUnlockBond50,
  abandonActiveBondQuest,
  needsProvinceRegionRefine,
} from '../../src/actions.js';
import {
  STORY_GENDER_KEY,
  STORY_GENDER_MAX_LEN,
  STORY_GENDER_PRESETS,
  normalizeStoryGenderPref,
  readStoryGenderPref,
  writeStoryGenderPref,
} from '../../shared/storyGender.js';
import {
  STORY_ARC_BOARD_KEY,
  STORY_ARC_STAGES,
  readStoryArcNode,
  parseActiveStoryArc,
  parseStoryArcOmen,
  parseStoryArcPending,
  parseStoryArcCompleted,
  parseStoryArcSettledInterlude,
  isStoryArcTitle,
  isStoryArcClimax,
  buildStoryRoleInquiryDraft,
  buildStoryOmenWakeDraft,
  buildStoryOmenEngageDraft,
  readStoryArcState,
  computeStoryArcMaintenance,
} from '../../src/storyArc.js';
import {
  BOND_LOCK_KEY,
  BOND_REWARD_ITEM_KEY,
  BOND_REWARD_SKILL_KEY,
  BOND_MIN_AFFECTION_KEY,
  BOND_MIN_AFFECTION_DEFAULT,
  readBondLockEnabled,
  writeBondLockEnabled,
  normalizeBondRewardPref,
  normalizeBondRewardPrefs,
  readBondRewardPrefs,
  writeBondRewardPrefs,
  bondRewardStatusLabel,
  normalizeBondMinAffection,
  readBondMinAffection,
  writeBondMinAffection,
  filterBondCharacters,
  readBondState,
  filterBondAffectionCommands,
  enforceBond50OnMvuEnded,
  clampPendingBond50Stat,
  computeBondMaintenance,
} from '../../src/bond.js';
import {
  ENTRY_MODES,
  ENTRY_MODE_KEY,
  CLUE_NOTIFY_KEY,
  CLUE_HIGHLIGHT_KEY,
  normalizeEntryMode,
  readEntryMode,
  writeEntryMode,
  normalizeClueNotify,
  readClueNotifyEnabled,
  writeClueNotifyEnabled,
  normalizeClueHighlight,
  readClueHighlightEnabled,
  writeClueHighlightEnabled,
} from '../../src/entryMode.js';
import {
  CLUE_HIGHLIGHT_STYLE_ID,
  buildClueHighlightCss,
  syncClueHighlightStyle,
  removeClueHighlightStyle,
} from '../../src/runtime/clueHighlightStyle.js';
import {
  MOTION_PREFS,
  MOTION_PREF_KEY,
  normalizeMotionPref,
  readMotionEnabled,
  writeMotionEnabled,
} from '../../src/motionPref.js';
import {
  THEME_PREFS,
  THEME_PREF_KEY,
  normalizeThemePref,
  resolveTheme,
  readThemePref,
  writeThemePref,
} from '../../src/themePref.js';
import {
  renderQuestNotesPane,
  renderNotesStickyBar,
  buildNoteActionText,
  defaultNoteActionKind,
  MAX_NOTE_SELECTION,
  formatQuestDeadline,
  renderDiaryView,
  renderBondView,
  patchBondViewInPlace,
} from '../../src/panelViews.js';
import { appendInput, undoAppend } from '../../src/host.js';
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
} from '../../src/notesSeen.js';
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
} from '../../src/hiddenChains.js';
import {
  REWARD_DISPLAY_KEY,
  REWARD_DISPLAY_MODES,
  REWARD_SCALE_KEY,
  REWARD_SCALES,
  normalizeRewardDisplayMode,
  readRewardDisplayMode,
  writeRewardDisplayMode,
  normalizeRewardScale,
  readRewardScale,
  writeRewardScale,
  cleanRewardDisplayText,
  classifyRewardSlot,
} from '../../src/rewardDisplay.js';
import { mountFab } from '../../src/fab.js';
import { mountWand } from '../../src/wand.js';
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
} from '../../src/frameLayout.js';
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
} from '../../src/scriptRef.js';
import {
  clearReplySettle,
  commit,
  generating,
  markMvuSettled,
  markReplyReceived,
  replySettleRemainingMs,
} from '../../src/commit.js';
import {
  readMessages,
  readActiveWorldbookInfo,
  readGeoData,
} from '../../src/host.js';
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
} from '../../build.mjs';
import { renderLoreView, renderQuestRewardsBox, renderPrefsResetModal, renderQuestCustomizeView } from '../../src/panelViews.js';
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
} from '../../src/questPrefs.js';

const __dirname = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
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

function renderEjs(statData, { chat = [], chatId = '', name1 = '', lastUserMessageId = 0, geoData = {}, eventHooks, systemCore = '', destinyImmersiveMode, generateType = '', Mvu, qaDeterministicGen = true, localStorage: mockLocalStorage, source = ejsSource } = {}) {
  const stContext = { chat };
  if (chatId) stContext.chatId = chatId;
  if (name1) stContext.name1 = name1;
  const storageObj = mockLocalStorage && typeof mockLocalStorage === 'object'
    ? (typeof mockLocalStorage.getItem === 'function'
      ? mockLocalStorage
      : { getItem: (k) => (Object.prototype.hasOwnProperty.call(mockLocalStorage, k) ? mockLocalStorage[k] : null) })
    : undefined;
  const ctx = {
    getvar: (k) => {
      if (k === 'stat_data') return statData;
      if (k === '系统核心') return systemCore;
      if (k === 'qa_event_hooks') return eventHooks;
      return undefined;
    },
    getLocalVar: (k) => (k === 'runtime_geo_compact_data' ? geoData : {}),
    SillyTavern: { getContext: () => stContext },
    lastUserMessageId,
    qaDeterministicGen,
    ...(storageObj ? { localStorage: storageObj } : {}),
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

export {
  test,
  assert,
  fs,
  path,
  fileURLToPath,
  createRequire,
  vm,
  __dirname,
  require,
  ejs,
  ejsSource,
  builtDistScriptPath,
  builtScriptJsonName,
  builtScriptJsonPath,
  builtOfflineScriptJsonName,
  builtOfflineScriptJsonPath,
  builtWorldbookName,
  builtWorldbookPath,
  renderEjs,
  assertCleanOutput,
  createMiniDom,
  DATA,
  SCRIPT_VERSION,
  WORLDBOOK_VERSION,
  STORY_GENDER_KEY,
  STORY_GENDER_MAX_LEN,
  STORY_GENDER_PRESETS,
  normalizeStoryGenderPref,
  readStoryGenderPref,
  writeStoryGenderPref,
  questBoardState,
  stripQuestBackendTags,
  effectiveChatCount,
  progressChatCount,
  isRescanWindowConsumed,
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
  syncBondRewardPrefsToBoard,
  syncClueHighlightPrefToBoard,
  syncRewardScalePrefToBoard,
  startStoryArcRequest,
  wakeStoryOmenRequest,
  cancelStoryArcRequest,
  toggleStoryOmenLock,
  dismissStoryOmen,
  requestStoryArcWrap,
  removeActiveStoryArc,
  STORY_ARC_BOARD_KEY,
  STORY_ARC_STAGES,
  readStoryArcNode,
  parseActiveStoryArc,
  parseStoryArcOmen,
  parseStoryArcPending,
  parseStoryArcCompleted,
  parseStoryArcSettledInterlude,
  isStoryArcTitle,
  isStoryArcClimax,
  buildStoryRoleInquiryDraft,
  buildStoryOmenWakeDraft,
  buildStoryOmenEngageDraft,
  readStoryArcState,
  computeStoryArcMaintenance,
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  departCharacterBond,
  restoreDepartedCharacterBond,
  manualUnlockBond50,
  abandonActiveBondQuest,
  needsProvinceRegionRefine,
  BOND_LOCK_KEY,
  BOND_REWARD_ITEM_KEY,
  BOND_REWARD_SKILL_KEY,
  BOND_MIN_AFFECTION_KEY,
  BOND_MIN_AFFECTION_DEFAULT,
  readBondLockEnabled,
  writeBondLockEnabled,
  normalizeBondRewardPref,
  normalizeBondRewardPrefs,
  readBondRewardPrefs,
  writeBondRewardPrefs,
  bondRewardStatusLabel,
  normalizeBondMinAffection,
  readBondMinAffection,
  writeBondMinAffection,
  filterBondCharacters,
  readBondState,
  filterBondAffectionCommands,
  enforceBond50OnMvuEnded,
  clampPendingBond50Stat,
  computeBondMaintenance,
  ENTRY_MODES,
  ENTRY_MODE_KEY,
  CLUE_NOTIFY_KEY,
  CLUE_HIGHLIGHT_KEY,
  normalizeEntryMode,
  readEntryMode,
  writeEntryMode,
  normalizeClueNotify,
  readClueNotifyEnabled,
  writeClueNotifyEnabled,
  normalizeClueHighlight,
  readClueHighlightEnabled,
  writeClueHighlightEnabled,
  CLUE_HIGHLIGHT_STYLE_ID,
  buildClueHighlightCss,
  syncClueHighlightStyle,
  removeClueHighlightStyle,
  MOTION_PREFS,
  MOTION_PREF_KEY,
  normalizeMotionPref,
  readMotionEnabled,
  writeMotionEnabled,
  THEME_PREFS,
  THEME_PREF_KEY,
  normalizeThemePref,
  resolveTheme,
  readThemePref,
  writeThemePref,
  renderQuestNotesPane,
  renderNotesStickyBar,
  buildNoteActionText,
  defaultNoteActionKind,
  MAX_NOTE_SELECTION,
  formatQuestDeadline,
  renderDiaryView,
  renderBondView,
  patchBondViewInPlace,
  appendInput,
  undoAppend,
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
  REWARD_DISPLAY_KEY,
  REWARD_DISPLAY_MODES,
  REWARD_SCALE_KEY,
  REWARD_SCALES,
  normalizeRewardDisplayMode,
  readRewardDisplayMode,
  writeRewardDisplayMode,
  normalizeRewardScale,
  readRewardScale,
  writeRewardScale,
  cleanRewardDisplayText,
  classifyRewardSlot,
  mountFab,
  mountWand,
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
  clearReplySettle,
  commit,
  generating,
  markMvuSettled,
  markReplyReceived,
  replySettleRemainingMs,
  readMessages,
  readActiveWorldbookInfo,
  readGeoData,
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
  renderLoreView,
  renderQuestRewardsBox,
  renderPrefsResetModal,
  renderQuestCustomizeView,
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
};

export function readPanelCss() {
  const entryPath = path.join(__dirname, 'src', 'panel.css');
  const raw = fs.readFileSync(entryPath, 'utf8');
  if (!/@import\s+['"]/.test(raw)) return raw;
  return raw.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, rel) => {
    const p = path.resolve(path.dirname(entryPath), rel);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  });
}

function readFilesConcat(relFiles) {
  return relFiles
    .filter((f) => fs.existsSync(path.join(__dirname, f)))
    .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'))
    .join('\n');
}

export function readRuntimeSources() {
  const subDir = path.join(__dirname, 'src', 'runtime');
  const subFiles = fs.existsSync(subDir)
    ? fs.readdirSync(subDir).filter((n) => n.endsWith('.js')).sort().map((n) => path.join('src', 'runtime', n))
    : [];
  return readFilesConcat(['src/runtime.js', ...subFiles]);
}

export function readPanelSources() {
  const subDir = path.join(__dirname, 'src', 'ui');
  const subFiles = fs.existsSync(subDir)
    ? fs.readdirSync(subDir).filter((n) => n.endsWith('.js')).sort().map((n) => path.join('src', 'ui', n))
    : [];
  return readFilesConcat(['src/panel.js', 'src/panelViews.js', ...subFiles]);
}
