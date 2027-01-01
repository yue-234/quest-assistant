// 独立任务助手的操作函数门面（子模块位于 src/actions/*.js，对外导出保持完全兼容）。

export {
  toggleQuestIntent,
  ignoreQuest,
  abandonQuest,
  toggleQuestRewardClaimed,
  cycleQuestRewardState,
} from './actions/quests.js';

export {
  deleteAftermathEntry,
  hasExpiredAftermath,
  sweepExpiredAftermath,
  setQuestStance,
  setQuestFocus,
  hasExpiredOnceFocus,
  clearExpiredOnceFocus,
  setQuestGenPrefs,
  requestQuestRescan,
  cancelQuestRescan,
  questRescanDone,
  clearQuestRescan,
} from './actions/boardControls.js';

export {
  needsQuestAcceptedRecord,
  recordAcceptedQuests,
  hasClosedQuestLeftovers,
  hasExpiredDirectorLeads,
  sweepExpiredDirectorLeads,
} from './actions/director.js';

export {
  hasAiRemovedClosedEntries,
  captureAiRemovedReceipts,
  markReceiptsRead,
  dismissReceipt,
  hasExpiredReceipts,
  sweepExpiredReceipts,
  sweepClosedQuests,
} from './actions/closing.js';

export {
  hasLoreMaintenance,
  maintainLoreNotes,
  deleteLoreNote,
  hasMalformedDiaryContainer,
  normalizeDiaryContainer,
  hasNotesMaintenance,
  normalizeNotesContainer,
  deleteQuestNote,
  toggleExternalQuestNotes,
  needsProvinceRegionRefine,
  refineProvinceRegion,
} from './actions/loreNotes.js';

export {
  startStoryArcRequest,
  wakeStoryOmenRequest,
  cancelStoryArcRequest,
  toggleStoryOmenLock,
  dismissStoryOmen,
  requestStoryArcWrap,
  removeActiveStoryArc,
} from './actions/storyArc.js';

export {
  syncBondRewardPrefsToBoard,
  syncClueHighlightPrefToBoard,
  syncRewardScalePrefToBoard,
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  departCharacterBond,
  restoreDepartedCharacterBond,
  manualUnlockBond50,
  abandonActiveBondQuest,
  hasPendingMaintenance,
  maintainQuestBoard,
} from './actions/bondAndMaintain.js';
