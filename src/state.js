// 独立任务助手的状态推算门面（模块位于 src/state/*.js，对外导出保持完全兼容）。

export {
  BOARD_KEY,
  CORE_NAME,
  SPEAKER,
  fpOf,
  worldDay,
  boardNode,
  LORE_CATEGORIES,
  normalizeDay,
  normalizeLoreCategory,
  parseEraYmd,
  classifyLoreNote,
  addWorldDays,
  normalizeRawLoreItems,
  resolveRegion,
  resolveRegionText,
  isWildRegion,
  isIsolatedLoc,
  isDirectProvinceChild,
  sameRegion,
  NOTE_STATUS_LIST,
  NOTE_STATUS_ORDER,
  NOTE_STATUS_TIER,
  normalizeNoteStatus,
  CLOSED_TASK_RE,
  isClosedTaskStatus,
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  cleanRewardText,
  normalizeQuestRank,
  extractFormalQuestRank,
  formatQuestRankLabel,
  normalizeQuestCategory,
  questDisplayGroup,
  classifyQuestChannel,
  lastNonSystemIsAssistant,
  effectiveChatCount,
  progressChatCount,
  evaluateRescanWindow,
  rescanFresh,
  isRescanWindowConsumed,
  rescanInFlight,
  QUEST_STANCE_VALUES,
  QUEST_STANCE_META,
  normalizeQuestStance,
  normalizeQuestFocus,
  isOnceFocusExpired,
  QUEST_BACKEND_TAG_RE,
  stripQuestBackendTags,
  stripTaskTitle,
  matchFormalTask,
  extractHistoryStats,
  wasInHistoryFormalTasks,
  formalEntriesOf,
} from './state/common.js';

export {
  stableQuestNoteId,
  parseTaskNotesBucket,
  findQuestNotesEntry,
} from './state/notes.js';

export {
  RELATIVE_DEADLINE_DAYS_RE,
  normalizeQuestDeadline,
  parseAftermathEntry,
  isAftermathEntryExpired,
  parseLoreState,
} from './state/lore.js';

export {
  mergeRewardMapEntries,
  parseClaimedSet,
  parseLostSet,
  normalizeQuestRewards,
  normalizeRawDiaryItems,
} from './state/diaryReceipts.js';

export {
  questBoardState,
  readState,
} from './state/board.js';
