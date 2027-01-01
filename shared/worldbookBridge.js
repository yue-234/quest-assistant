// 世界书 EJS 专用单一真源桥接模块（仅导出世界书所需的纯逻辑与配置，构建时经 tree-shaking 编译注入）。

export { DATA } from './config.js';
export {
  validMD,
  ymdOrd,
  normalizeDay,
  parseEraYmd,
  sameEraGapDays,
  formatElapsedSpan,
  classifyLoreNote,
  normalizeRawLoreItems,
} from './calendar.js';
export {
  normGeo,
  splitLoc,
  isProvincePlace,
  resolveRegionText,
  isWildRegion,
  isIsolatedLoc,
  classifyQuietSpace,
  isQuietSpace,
  isDirectProvinceChild,
  sameRegion,
  PROVINCE_REGION_SUFFIX,
  MACRO_REGION_SUFFIX,
} from './geo.js';
export {
  OLD_SKELETON_ALIASES,
  OLD_MICRO_ALIASES,
  resolveSkeletonTag,
  resolveMicroTag,
} from './skeletons.js';
export {
  buildWorldbookSkeletonDefs,
  buildWorldbookMicroDefs,
  QUEST_TOWN_SEEDS,
  QUEST_WILD_SEEDS,
  QUEST_TOWN_OPP_SEEDS,
  OPPORTUNITY_SKELETON_BAN,
  WILD_SKELETON_SOFT_BAN,
  OPPORTUNITY_MICRO_BAN,
} from './skeletonPrompts.js';
export {
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  splitRewardTextTopLevel,
  parseQuestRewardField,
  cleanRewardText,
  cleanStoryStatus,
  isClosedTaskStatus,
  classifyQuestChannel,
  PRIVATE_UNDERWORLD_CUE_RE,
  stripTaskTitleWith,
  matchFormalTaskWith,
  QUEST_STANCE_VALUES,
  normalizeQuestStance,
  normalizeQuestRank,
  LIFE_TIER_QUALITY_MAP,
  parseLifeTier,
} from './statusRules.js';
export {
  lastNonSystemIsAssistant,
  effectiveChatCount,
  progressChatCount,
  rescanFresh,
  isRescanRerollRetry,
} from './chatCount.js';
export {
  DIARY_CORE_STOP_RE,
  GENERIC_QUEST_SLOT_ID_RE,
  ARC_ID_RE,
  DIARY_ONGOING_RE,
  isGenericQuestSlotId,
  diarySharedCoreScore,
  diarySplitCoreBonus,
  matchDiaryEntry,
} from './diaryMatch.js';
export {
  parseOptionalStorySource,
  getStorySeasonCooldown,
  pickPriorStoryArcs,
} from './storySeason.js';
export {
  STORY_GENDER_KEY,
  normalizeStoryGenderPref,
} from './storyGender.js';
export {
  QUIET_ZONES_KEY,
  normalizeQuietZones,
} from './quietZones.js';
