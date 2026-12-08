// 冒险手记辅助视图门面（分片位于 src/ui/*.js，对外导出保持完全兼容）。

export {
  el,
  renderNoteCallout,
  formatTraitCountdown,
  formatQuestDeadline,
  createCrestIcon,
  createMetalCornerSvg,
  createShellSvgDefs,
  createCompassWatermarkSvg,
  createPaperclipSvg,
  createWaxSealSvg,
} from './ui/domPrimitives.js';

export {
  renderReceiptsStrip,
  renderQuestRewardsBox,
} from './ui/rewardsAndReceipts.js';

export {
  renderLoreView,
  renderDiaryView,
} from './ui/loreDiaryViews.js';

export {
  MAX_NOTE_SELECTION,
  NOTE_ACTION_MODES,
  buildNoteActionText,
  defaultNoteActionKind,
  renderQuestNotesPane,
  renderNotesStickyBar,
  renderPrefsResetModal,
} from './ui/notesView.js';

export { renderQuestCustomizeView } from './ui/customizeView.js';
export { renderBondView, patchBondViewInPlace } from './ui/bondView.js';
