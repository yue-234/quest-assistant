// 21 骨架 × 23 微词条与旧别名统一从 shared/skeletons.js + shared/skeletonPrompts.js 注入。
const _skeletonDefs = _qa.buildWorldbookSkeletonDefs();
const _skeletonMap = Object.assign(Object.create(null), Object.fromEntries(_skeletonDefs.map((s) => [s.tag, s])));
const _microDefs = _qa.buildWorldbookMicroDefs();
const _oldSkeletonAliases = _qa.OLD_SKELETON_ALIASES;
const _oldMicroAliases = _qa.OLD_MICRO_ALIASES;
const _resolveSkeletonTag = _qa.resolveSkeletonTag;
const _resolveMicroTag = _qa.resolveMicroTag;
const _townSparkDefs = _qa.QUEST_TOWN_SEEDS;
const _wildSparkDefs = _qa.QUEST_WILD_SEEDS;
const _townOppSparkDefs = _qa.QUEST_TOWN_OPP_SEEDS;
const _oppSkeletonBan = new Set(_qa.OPPORTUNITY_SKELETON_BAN);
const _wildSkeletonSoftBan = new Set(_qa.WILD_SKELETON_SOFT_BAN);
const _oppMicroBan = new Set(_qa.OPPORTUNITY_MICRO_BAN);
