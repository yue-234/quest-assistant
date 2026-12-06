// 任务生成风格偏好与词条目录共享模块（供 state.js / actions.js / panel.js / runtime.js 共用）。
// 注意：骨架与微词条标签、group、role、scope、phase 与 worldbook/20-skeletons-micros.js 保持字面同步。

export const QUEST_PREF_VERSION = 2;
export const QUEST_PREF_STORAGE_KEY = 'quest_helper_gen_prefs_v1';
export const QUEST_PREF_LEGACY_SEED_PREFIX = 'quest_helper_gen_prefs_seeded_v1:';
export const QUEST_PREF_SEED_PREFIX = 'quest_helper_gen_prefs_seeded_v2:';
export const QUEST_PREF_MIGRATION_V2_KEY = 'quest_helper_gen_prefs_migrated_v2';
export const QUEST_PREF_RESET_NOTICE_KEY = 'quest_helper_gen_prefs_reset_notice_v2';
export const QUEST_CUSTOM_PRESETS_STORAGE_KEY = 'quest_helper_custom_presets_v1';
export const QUEST_CUSTOM_PRESETS_LIMIT = 24;
export const QUEST_PREF_EXPORT_FORMAT = 'qa-quest-prefs-v1';

export const MICRO_ROLES = {
  PERFORMANCE: 'performance',
  TACTICAL: 'tactical',
};

export const MICRO_ROLE_LABELS = {
  performance: '演出',
  tactical: '博弈',
};

export const MIN_ENABLED_MICROS = 10;
export const MIN_ENABLED_PERFORMANCE_MICROS = 5;
export const MIN_ENABLED_TACTICAL_MICROS = 5;

export const PREF_GROUP_MODES = {
  OFF: 'off',
  NORMAL: 'normal',
  PREFER: 'prefer',
};

export const PREF_GROUPS = [
  {
    key: 'combat',
    label: '战斗对抗',
    shortDesc: '据点强攻、围点打援、斩首与狩猎阻击',
  },
  {
    key: 'craft',
    label: '生产建造',
    shortDesc: '珍稀采集、打造试制、工程、驯养与产业',
  },
  {
    key: 'explore',
    label: '探索守防',
    shortDesc: '灾变探索、护送突围、异常处置、竞速与守防',
  },
  {
    key: 'mystery',
    label: '悬疑交涉',
    shortDesc: '推理反转、反制追讨、重查旧案与势力调停',
  },
];

export const MICRO_DISPLAY_GROUPS = [
  { key: 'combat', label: '战斗行动词条', shortDesc: '独立开关，可自由混搭到战斗、探索、生产与交涉任务' },
  { key: 'craft', label: '生产建造词条', shortDesc: '独立开关，注重现场加工、工序守序与调试验收' },
  { key: 'common', label: '通用行动条件', shortDesc: '跨风格通用的护物、禁忌、控损、收尾与取舍要求' },
  { key: 'mystery', label: '侦察与交涉词条', shortDesc: '独立开关，仅提供潜入、审问、验真与周旋手法，不决定剧情是否走阴谋线' },
];

export const SKELETON_CATALOG = [
  { tag: '正面强攻', group: 'combat', scope: 'both', aftershockHost: true, incompatMicros: ['隐秘行动'], summary: '锁定敌对据点或营寨，正面突破与决战解除目标' },
  { tag: '悬赏狩猎', group: 'combat', scope: 'local', aftershockHost: true, incompatMicros: ['活捉审问'], summary: '追踪会转移或藏匿的强敌猎物，寻踪设伏猎杀' },
  { tag: '围点打援', group: 'combat', scope: 'both', aftershockHost: true, incompatMicros: ['速战速决', '严防破损', '成品验收', '现场调试'], summary: '围住据点作饵，真正胜负落在野战伏击援军' },
  { tag: '断后掩护', group: 'combat', scope: 'local', aftershockHost: false, incompatMicros: ['速战速决', '严防破损', '成品验收', '现场加工', '现场调试', '隐秘行动', '平衡势力', '契约漏洞'], summary: '卡住要道拖住追兵，为己方撤离争取安全时限' },
  { tag: '斩首行动', group: 'combat', scope: 'local', aftershockHost: true, incompatMicros: ['坚守阵地', '连续作战', '成品验收', '现场加工', '现场调试', '舆论掌控'], summary: '绕开外围大群兵力直扑指挥中枢，击垮核心瓦解敌军' },
  { tag: '珍稀采集', group: 'craft', scope: 'local', aftershockHost: true, incompatMicros: ['成品验收', '现场调试', '拦截报信', '平衡势力', '契约漏洞'], summary: '深入险地采集罕见素材，应对守巢生物与环境条件' },
  { tag: '打造试制', group: 'craft', scope: 'both', aftershockHost: true, incompatMicros: ['拦截报信', '活捉审问'], summary: '研制锻造炼金工艺，筹备原料并完成实地试测' },
  { tag: '工程修筑', group: 'craft', scope: 'both', aftershockHost: true, incompatMicros: ['活捉审问', '击倒头目', '拦截报信'], summary: '勘测并修通水渠、矿道、法阵或码头等多节点工程' },
  { tag: '活体驯养', group: 'craft', scope: 'local', aftershockHost: true, incompatMicros: ['严守工序', '成品验收', '现场调试', '核实真伪', '契约漏洞'], summary: '保活捕获魔兽或特殊魔法植物，治伤安抚并完成驯服交付' },
  { tag: '重振产业', group: 'craft', scope: 'story', aftershockHost: false, incompatMicros: ['速战速决', '击倒头目', '坚守阵地', '利用地形', '隐秘行动', '收尾清理'], summary: '接手荒废工坊、矿区或产线，招人复工重通产销' },
  { tag: '灾变探索', group: 'explore', scope: 'both', aftershockHost: true, incompatMicros: ['核实真伪', '平衡势力', '活捉审问', '舆论掌控', '成品验收', '契约漏洞', '击倒头目'], summary: '自然异变或古迹失控，揭露规律逆转控制源头' },
  { tag: '护送突围', group: 'explore', scope: 'both', aftershockHost: true, incompatMicros: ['核实真伪', '契约漏洞', '严守工序', '现场加工', '成品验收', '现场调试'], summary: '线路布防与准备度考验，沿途护送突围到位' },
  { tag: '异常处置', group: 'explore', scope: 'both', aftershockHost: true, incompatMicros: ['活捉审问', '舆论掌控', '契约漏洞'], summary: '失控造物、封印或仪式处置，控制、转移或终止' },
  { tag: '多方竞速', group: 'explore', scope: 'local', aftershockHost: true, incompatMicros: ['严防破损', '核实真伪', '遵守禁忌', '活捉审问', '收尾清理', '契约漏洞', '主次取舍', '严守工序', '现场加工'], summary: '限时争夺同一时间窗口与共享筹码' },
  { tag: '协同守防', group: 'explore', scope: 'local', aftershockHost: true, incompatMicros: ['核实真伪', '隐秘行动', '遵守禁忌', '收尾清理', '资源调度', '现场加工'], summary: '应对周期袭扰或围剿，协调人手物资守住防线' },
  { tag: '悬疑反转', group: 'mystery', scope: 'both', aftershockHost: false, incompatMicros: ['严防破损', '控制损失', '资源调度', '主次取舍', '成品验收', '现场加工', '严守工序', '现场调试', '坚守阵地'], summary: '微矛盾铺垫，调查推进触发旧线索重解' },
  { tag: '骗局反制', group: 'mystery', scope: 'local', aftershockHost: false, incompatMicros: ['平衡势力', '遵守禁忌', '控制损失', '收尾清理', '资源调度', '坚守阵地', '连续作战', '现场加工', '严守工序', '现场调试'], summary: '识破委托或交易骗局，暗中留证反向反制' },
  { tag: '违约追讨', group: 'mystery', scope: 'local', aftershockHost: false, incompatMicros: ['收尾清理', '资源调度', '契约漏洞', '主次取舍', '现场加工', '严守工序', '现场调试', '坚守阵地'], summary: '围绕违约条款、往来账目与抵押物追偿追讨' },
  { tag: '拼图寻踪', group: 'mystery', scope: 'story', aftershockHost: false, incompatMicros: ['收尾清理', '舆论掌控', '主次取舍', '坚守阵地', '现场加工', '严守工序', '成品验收', '现场调试'], summary: '跨地核验旧物与失踪记录，拼合完整链条' },
  { tag: '旧案重查', group: 'mystery', scope: 'story', aftershockHost: false, incompatMicros: ['严防破损', '平衡势力', '控制损失', '收尾清理', '资源调度', '坚守阵地', '现场加工', '严守工序', '成品验收', '现场调试'], summary: '重查既定旧案或通缉，跨地取证推翻原有裁决' },
  { tag: '阵营调停', group: 'mystery', scope: 'both', aftershockHost: false, incompatMicros: ['隐秘行动', '收尾清理', '资源调度', '击倒头目', '速战速决', '坚守阵地', '拦截报信', '现场加工', '严守工序', '成品验收', '现场调试'], summary: '多方势力对峙利益置换，促成可执行停火盟约' },
];

export const MICRO_CATALOG = [
  { tag: '攻打弱点', group: 'combat', role: 'performance', phase: 'span', summary: '敌方带硬甲、阵眼或蓄力破绽，常规强攻受阻、击破弱点有防护瓦解反馈，不限唯一打法', mutex: [] },
  { tag: '连续作战', group: 'combat', role: 'performance', phase: 'span', summary: '多波次连续交锋缺少安全休整，演出连续消耗与紧迫拉锯，撑住不溃', mutex: ['速战速决', '拦截报信'] },
  { tag: '击倒头目', group: 'combat', role: 'performance', phase: 'early', summary: '有鲜明辨识度的压阵头目坐镇指挥，正面击倒或制服引发其余敌人动摇溃散', mutex: ['隐秘行动'] },
  { tag: '速战速决', group: 'combat', role: 'performance', phase: 'late', summary: '敌方蓄势呼援或场地逼近临界，演出紧迫变化并抢在失控前快速突破', mutex: ['隐秘行动', '连续作战', '资源调度', '坚守阵地', '利用地形', '拦截报信', '现场加工', '严守工序', '现场调试'] },
  { tag: '坚守阵地', group: 'combat', role: 'performance', phase: 'span', summary: '守住划定阵位或界线不退让，退离不算圆满', mutex: ['速战速决', '隐秘行动'] },
  { tag: '利用地形', group: 'combat', role: 'performance', phase: 'early', summary: '战场存在可借势地势或环境机关，演出地形牵制与触发连锁反馈，不限唯一打法', mutex: ['严防破损', '速战速决', '严守工序'] },
  { tag: '拦截报信', group: 'combat', role: 'tactical', phase: 'late', summary: '盯死并拦住试图突围报信或带信逃窜的目标', mutex: ['连续作战', '速战速决', '隐秘行动'] },
  { tag: '成品验收', group: 'craft', role: 'performance', phase: 'late', summary: '成品或工事由委托方当场试测与查验，演出实测反馈与在场反应', mutex: ['现场加工', '现场调试'] },
  { tag: '现场加工', group: 'craft', role: 'tactical', phase: 'early', summary: '原料离开原产地后极快失活，必须在危险现场就地初步加工定型', mutex: ['速战速决', '隐秘行动', '成品验收'] },
  { tag: '严守工序', group: 'craft', role: 'tactical', phase: 'span', summary: '严格按步骤与冷却间隔施工制作，跳步抢工留暗伤', mutex: ['速战速决', '利用地形', '主次取舍'] },
  { tag: '现场调试', group: 'craft', role: 'performance', phase: 'late', summary: '成品需要装入既有旧设施或使用人身上实装磨合', mutex: ['速战速决', '成品验收'] },
  { tag: '严防破损', group: 'common', role: 'performance', phase: 'span', summary: '脆弱器物或娇贵素材防碰撞余波，损毁品相按普通完成处理', mutex: ['控制损失', '隐秘行动', '核实真伪', '活捉审问', '利用地形'] },
  { tag: '遵守禁忌', group: 'common', role: 'performance', phase: 'span', summary: '场所、仪式或行规含明示禁忌，触犯一次就失圆满', mutex: ['隐秘行动', '活捉审问', '主次取舍'] },
  { tag: '控制损失', group: 'common', role: 'tactical', phase: 'span', summary: '预设人手、人质、货物或据点损耗上限，超限失圆满', mutex: ['严防破损', '核实真伪', '隐秘行动', '活捉审问', '主次取舍'] },
  { tag: '收尾清理', group: 'common', role: 'performance', phase: 'late', summary: '平息主事态后留出事后收尾段落，完成救治、封锁、清迹或封口防泄密', mutex: ['舆论掌控', '资源调度', '主次取舍'] },
  { tag: '资源调度', group: 'common', role: 'tactical', phase: 'early', summary: '委托方有限人手载具补给多线合理分配', mutex: ['收尾清理', '主次取舍', '速战速决'] },
  { tag: '主次取舍', group: 'common', role: 'tactical', phase: 'late', summary: '两个互斥短时间窗冲突，保主兼顾次项', mutex: ['控制损失', '遵守禁忌', '收尾清理', '资源调度', '契约漏洞', '严守工序'] },
  { tag: '核实真伪', group: 'mystery', role: 'tactical', phase: 'early', summary: '关键物证、线索或货品印记交叉验真，防误信伪件', mutex: ['严防破损', '隐秘行动', '平衡势力', '控制损失'] },
  { tag: '隐秘行动', group: 'mystery', role: 'tactical', phase: 'early', summary: '避开警戒潜入，或封存显眼强装换用常规装具混入', mutex: ['严防破损', '核实真伪', '平衡势力', '遵守禁忌', '活捉审问', '控制损失', '舆论掌控', '击倒头目', '速战速决', '坚守阵地', '拦截报信', '现场加工'] },
  { tag: '平衡势力', group: 'mystery', role: 'tactical', phase: 'late', summary: '多方互持筹码牵制，单边消灭一方会断绝渠道', mutex: ['隐秘行动', '核实真伪', '活捉审问', '契约漏洞'] },
  { tag: '活捉审问', group: 'mystery', role: 'tactical', phase: 'early', summary: '留住关键目标性命与神智并问出可核验情报', mutex: ['隐秘行动', '平衡势力', '遵守禁忌', '控制损失', '严防破损'] },
  { tag: '舆论掌控', group: 'mystery', role: 'tactical', phase: 'late', summary: '控制目击者口径与外界风声，防恶名失控或败露行迹', mutex: ['隐秘行动', '收尾清理', '契约漏洞'] },
  { tag: '契约漏洞', group: 'mystery', role: 'tactical', phase: 'early', summary: '文书含模糊附加条件与违约罚则，核对规避', mutex: ['平衡势力', '舆论掌控', '主次取舍'] },
];

export const OLD_SKELETON_ALIASES = {
  正面讨伐: '正面强攻',
  稀材采猎: '珍稀采集',
  匠造试制: '打造试制',
  护送破局: '护送突围',
  收容干预: '异常处置',
  防线共建: '协同守防',
  契约追索: '违约追讨',
  错案翻查: '旧案重查',
};

export const OLD_MICRO_ALIASES = {
  弱点破袭: '攻打弱点',
  连战续航: '连续作战',
  强敌截击: '击倒头目',
  速战止损: '速战速决',
  原料保真: '严防破损',
  原料完好: '严防破损',
  试制验收: '成品验收',
  精密保护: '严防破损',
  规则禁忌: '遵守禁忌',
  限损代价: '控制损失',
  善后稳控: '收尾清理',
  择时取舍: '主次取舍',
  真伪查证: '核实真伪',
  派系制衡: '平衡势力',
  活捉问讯: '活捉审问',
  舆论声誉: '舆论掌控',
  隐蔽潜入: '隐秘行动',
};

const SKELETON_TAG_SET = new Set(SKELETON_CATALOG.map((s) => s.tag));
const MICRO_TAG_SET = new Set(MICRO_CATALOG.map((m) => m.tag));
const GROUP_KEY_SET = new Set(PREF_GROUPS.map((g) => g.key));

const GROUP_ALIASES = {
  combat: 'combat',
  战斗对抗: 'combat',
  战斗讨伐: 'combat',
  战斗攻坚: 'combat',
  craft: 'craft',
  生产建造: 'craft',
  生产营造: 'craft',
  explore: 'explore',
  探索守防: 'explore',
  探索护防: 'explore',
  mystery: 'mystery',
  悬疑交涉: 'mystery',
  悬疑博弈: 'mystery',
};

export const PREF_PRESETS = [
  {
    key: 'default',
    label: '全部均衡',
    desc: '恢复全部风格常规轮换，不禁用任何词条',
    prefs: {
      groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
      disabledSkeletons: [],
      disabledMicros: [],
    },
  },
  {
    key: 'action_craft',
    label: '战斗 + 生产爽刷',
    desc: '强攻狩猎与采集打造优先，停用探索与悬疑主轴及慢节奏权谋词条（可按需单独启用）',
    prefs: {
      groups: { combat: 'prefer', craft: 'prefer', explore: 'off', mystery: 'off' },
      disabledSkeletons: ['断后掩护', '重振产业'],
      disabledMicros: ['严守工序', '资源调度', '主次取舍', '核实真伪', '平衡势力', '舆论掌控', '契约漏洞'],
    },
  },
  {
    key: 'pure_adventure',
    label: '纯正冒险（关阴谋）',
    desc: '关闭悬疑交涉主轴与文书权谋词条，保留潜入、审问等冒险动作手法',
    prefs: {
      groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' },
      disabledSkeletons: ['重振产业'],
      disabledMicros: ['核实真伪', '平衡势力', '舆论掌控', '契约漏洞'],
    },
  },
  {
    key: 'hardcore_mystery',
    label: '硬核推理交涉',
    desc: '偏重推理反转、重查与势力周旋，收起纯强攻、守点与生产工序词条（保留探索与追捕调剂）',
    prefs: {
      groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'prefer' },
      disabledSkeletons: ['正面强攻', '断后掩护', '多方竞速', '协同守防'],
      disabledMicros: ['连续作战', '坚守阵地', '速战速决', '现场加工', '严守工序', '成品验收', '现场调试'],
    },
  },
];

export function defaultQuestGenPrefs() {
  return {
    groups: {
      combat: PREF_GROUP_MODES.NORMAL,
      craft: PREF_GROUP_MODES.NORMAL,
      explore: PREF_GROUP_MODES.NORMAL,
      mystery: PREF_GROUP_MODES.NORMAL,
    },
    disabledSkeletons: [],
    disabledMicros: [],
  };
}

function normGroupMode(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'off' || s === '关闭' || s === '禁用') return PREF_GROUP_MODES.OFF;
  if (s === 'prefer' || s === '偏好' || s === '加权') return PREF_GROUP_MODES.PREFER;
  return PREF_GROUP_MODES.NORMAL;
}

function cleanTagList(raw, allowSet, aliasMap = null) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const rawTag = String(item ?? '').trim().replace(/^[【\[]\s*|\s*[】\]]$/g, '').trim();
    const t = (aliasMap && aliasMap[rawTag]) ? aliasMap[rawTag] : rawTag;
    if (!t || !allowSet.has(t) || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

/** 归一化任务生成风格偏好（兼容中英文键与别名及旧版词条名）。 */
export function normalizeQuestGenPrefs(raw) {
  const base = defaultQuestGenPrefs();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const rawGroups = (raw['大类'] && typeof raw['大类'] === 'object' && !Array.isArray(raw['大类']))
    ? raw['大类']
    : ((raw.groups && typeof raw.groups === 'object' && !Array.isArray(raw.groups)) ? raw.groups : {});

  for (const [k, v] of Object.entries(rawGroups)) {
    const mapped = GROUP_ALIASES[String(k).trim()];
    if (mapped && GROUP_KEY_SET.has(mapped)) {
      base.groups[mapped] = normGroupMode(v);
    }
  }
  base.disabledSkeletons = cleanTagList(raw['禁用骨架'] ?? raw.disabledSkeletons, SKELETON_TAG_SET, OLD_SKELETON_ALIASES);
  base.disabledMicros = cleanTagList(raw['禁用微词条'] ?? raw.disabledMicros, MICRO_TAG_SET, OLD_MICRO_ALIASES);
  return base;
}

export function isDefaultQuestGenPrefs(prefs) {
  const norm = normalizeQuestGenPrefs(prefs);
  return PREF_GROUPS.every((g) => norm.groups[g.key] === PREF_GROUP_MODES.NORMAL)
    && norm.disabledSkeletons.length === 0
    && norm.disabledMicros.length === 0;
}

/** 判断任务情报板存档里的 `生成偏好` 是否为带新版协议版本号（版本: 2）的有效结构。 */
export function hasCurrentGenPrefsVersion(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  return Number(raw['版本'] ?? raw.version) === QUEST_PREF_VERSION;
}

/** 判断存档里的 `生成偏好` 是否为 v1 时代遗留的非默认旧偏好（不带 版本: 2）。 */
export function isLegacyBoardGenPrefsValue(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  if (hasCurrentGenPrefsVersion(raw)) return false;
  return hasExplicitPrefShape(raw) && !isDefaultQuestGenPrefs(normalizeQuestGenPrefs(raw));
}

/** 统计当前偏好中已启用的演出型、博弈型及总微词条数量。 */
export function countEnabledMicroRoles(prefs) {
  const norm = normalizeQuestGenPrefs(prefs);
  const disabledMc = new Set(norm.disabledMicros);
  let performance = 0;
  let tactical = 0;
  let maxPerformance = 0;
  let maxTactical = 0;
  for (const m of MICRO_CATALOG) {
    const isPerf = m.role === MICRO_ROLES.PERFORMANCE;
    if (isPerf) maxPerformance += 1;
    else maxTactical += 1;
    if (!disabledMc.has(m.tag)) {
      if (isPerf) performance += 1;
      else tactical += 1;
    }
  }
  return {
    total: performance + tactical,
    performance,
    tactical,
    maxTotal: MICRO_CATALOG.length,
    maxPerformance,
    maxTactical,
  };
}

/** 转为写入 /事件/任务情报板/生成偏好 的紧凑对象（附带 版本: 2）；全默认返回 null（不留多余键）。 */
export function serializeQuestGenPrefs(prefs) {
  const norm = normalizeQuestGenPrefs(prefs);
  if (isDefaultQuestGenPrefs(norm)) return null;
  const out = {
    版本: QUEST_PREF_VERSION,
    大类: { ...norm.groups },
  };
  if (norm.disabledSkeletons.length) out['禁用骨架'] = [...norm.disabledSkeletons];
  if (norm.disabledMicros.length) out['禁用微词条'] = [...norm.disabledMicros];
  return out;
}

/**
 * 校验偏好合法性（骨架与微词条分开检查：骨架看主类与跨城/本地可用数；微词条独立于主类开关，总数 ≥ 10 且演出 ≥ 5、博弈 ≥ 5，且跨城剧情至少能配出 1 对演出 + 博弈）。
 * 返回 { ok: true } 或 { ok: false, error: string }。
 */
export function validateQuestGenPrefs(prefs) {
  const norm = normalizeQuestGenPrefs(prefs);
  const disabledSk = new Set(norm.disabledSkeletons);
  const disabledMc = new Set(norm.disabledMicros);

  const enabledGroups = PREF_GROUPS.filter((g) => {
    if (norm.groups[g.key] === PREF_GROUP_MODES.OFF) return false;
    return SKELETON_CATALOG.some((sk) => sk.group === g.key && !disabledSk.has(sk.tag));
  });
  if (enabledGroups.length < 2) {
    return { ok: false, error: '主轴骨架校验未通过：为保证委托多样性，请至少保留 2 个启用中的风格大类' };
  }

  const enabledSkeletons = SKELETON_CATALOG.filter(
    (sk) => norm.groups[sk.group] !== PREF_GROUP_MODES.OFF && !disabledSk.has(sk.tag),
  );
  const storySkeletons = enabledSkeletons.filter((sk) => sk.scope !== 'local');
  const localSkeletons = enabledSkeletons.filter((sk) => sk.scope !== 'story');
  if (storySkeletons.length < 2) {
    return { ok: false, error: `主轴骨架校验未通过：跨城剧情可用骨架不足 2 个（当前 ${storySkeletons.length} 个），请多保留至少 1 个跨城兼容骨架` };
  }
  if (localSkeletons.length < 2) {
    return { ok: false, error: `主轴骨架校验未通过：本地主线可用骨架不足 2 个（当前 ${localSkeletons.length} 个），请多保留至少 1 个本地兼容骨架` };
  }

  // 微词条独立校验：不再因所属主轴大类设为 off 而剔除；要求总数 ≥ 10 且演出 ≥ 5、博弈 ≥ 5
  const enabledMicros = MICRO_CATALOG.filter((m) => !disabledMc.has(m.tag));
  const roleCounts = countEnabledMicroRoles(norm);
  if (roleCounts.total < MIN_ENABLED_MICROS) {
    return {
      ok: false,
      error: `微词条校验未通过：正交微词条至少保留 ${MIN_ENABLED_MICROS} 个（当前 ${roleCounts.total} 个，演出 ${roleCounts.performance} / 博弈 ${roleCounts.tactical}）`,
    };
  }
  if (roleCounts.performance < MIN_ENABLED_PERFORMANCE_MICROS) {
    return {
      ok: false,
      error: `微词条校验未通过：演出型微词条至少保留 ${MIN_ENABLED_PERFORMANCE_MICROS} 个（当前仅剩 ${roleCounts.performance} 个），以保证剧情任务 1 演出 + 1 博弈搭配`,
    };
  }
  if (roleCounts.tactical < MIN_ENABLED_TACTICAL_MICROS) {
    return {
      ok: false,
      error: `微词条校验未通过：博弈型微词条至少保留 ${MIN_ENABLED_TACTICAL_MICROS} 个（当前仅剩 ${roleCounts.tactical} 个），以保证剧情任务 1 演出 + 1 博弈搭配`,
    };
  }
  const enabledPhases = new Set(enabledMicros.map((m) => m.phase));
  if (enabledPhases.size < 2) {
    return { ok: false, error: '微词条校验未通过：已启用的微词条至少需要覆盖 2 个不同阶段（前期 / 全程 / 后期）' };
  }

  // 防死胡同检查：至少 4 个微词条可挂入当前骨架，且跨城剧情骨架至少能合法配出 1 对「1 演出 + 1 博弈」（互不 mutex 且兼容骨架）
  const usableMicros = enabledMicros.filter((m) => enabledSkeletons.some((sk) => !sk.incompatMicros.includes(m.tag)));
  if (usableMicros.length < 4) {
    return {
      ok: false,
      error: `微词条校验未通过：能实际搭配当前主轴骨架的微词条不足 4 个（当前 ${usableMicros.length} 个），请多保留兼容微词条`,
    };
  }
  const hasStoryPair = storySkeletons.some((sk) => {
    const compat = enabledMicros.filter((m) => !sk.incompatMicros.includes(m.tag));
    return compat.some((m1, i) => compat.slice(i + 1).some(
      (m2) => m1.role !== m2.role && !m1.mutex.includes(m2.tag) && !m2.mutex.includes(m1.tag),
    ));
  });
  if (!hasStoryPair) {
    return {
      ok: false,
      error: '微词条校验未通过：当前启用的微词条无法为跨城剧情骨架凑出 1 对互不冲突的「演出 + 博弈」组合，请多放开至少 1 个兼容词条',
    };
  }

  return { ok: true };
}

export function isMatchingQuestPrefs(a, b) {
  const normA = normalizeQuestGenPrefs(a);
  const normB = normalizeQuestGenPrefs(b);
  const skSet = new Set(normA.disabledSkeletons);
  const mcSet = new Set(normA.disabledMicros);
  return PREF_GROUPS.every((g) => normA.groups[g.key] === normB.groups[g.key])
    && skSet.size === normB.disabledSkeletons.length
    && mcSet.size === normB.disabledMicros.length
    && normB.disabledSkeletons.every((t) => skSet.has(t))
    && normB.disabledMicros.every((t) => mcSet.has(t));
}

export function isMatchingPreset(prefs, presetKey) {
  const preset = PREF_PRESETS.find((p) => p.key === presetKey);
  return preset ? isMatchingQuestPrefs(prefs, preset.prefs) : false;
}

export function summarizeQuestGenPrefs(prefs) {
  const norm = normalizeQuestGenPrefs(prefs);
  if (isDefaultQuestGenPrefs(norm)) return '全部均衡';
  const prefers = PREF_GROUPS.filter((g) => norm.groups[g.key] === PREF_GROUP_MODES.PREFER).map((g) => `偏好${g.label}`);
  const offs = PREF_GROUPS.filter((g) => norm.groups[g.key] === PREF_GROUP_MODES.OFF).map((g) => `关${g.label}`);
  const parts = [...prefers, ...offs];
  const fineOff = norm.disabledSkeletons.length + norm.disabledMicros.length;
  if (fineOff > 0) parts.push(`停用 ${fineOff} 项细则`);
  return parts.join(' · ') || '自定义';
}

export function readStoredQuestPrefs(readStorage) {
  try {
    if (typeof readStorage !== 'function') return defaultQuestGenPrefs();
    const raw = readStorage(QUEST_PREF_STORAGE_KEY);
    if (!raw) return defaultQuestGenPrefs();
    const parsed = JSON.parse(raw);
    if (!hasCurrentGenPrefsVersion(parsed)) return defaultQuestGenPrefs();
    const norm = normalizeQuestGenPrefs(parsed);
    return validateQuestGenPrefs(norm).ok ? norm : defaultQuestGenPrefs();
  } catch {
    return defaultQuestGenPrefs();
  }
}

export function writeStoredQuestPrefs(writeStorage, prefs) {
  try {
    if (typeof writeStorage !== 'function') return false;
    const norm = normalizeQuestGenPrefs(prefs);
    if (!validateQuestGenPrefs(norm).ok) return false;
    const serialized = serializeQuestGenPrefs(norm);
    if (!serialized) {
      writeStorage(QUEST_PREF_STORAGE_KEY, '');
      return true;
    }
    writeStorage(QUEST_PREF_STORAGE_KEY, JSON.stringify(serialized));
    return true;
  } catch {
    return false;
  }
}

export function hasChatPrefsSeeded(readStorage, chatId) {
  try {
    if (typeof readStorage !== 'function' || !chatId) return false;
    return readStorage(`${QUEST_PREF_SEED_PREFIX}${chatId}`) === '1';
  } catch {
    return false;
  }
}

export function markChatPrefsSeeded(writeStorage, chatId) {
  try {
    if (typeof writeStorage !== 'function' || !chatId) return;
    writeStorage(`${QUEST_PREF_SEED_PREFIX}${chatId}`, '1');
  } catch {
    // ignore storage errors
  }
}

export const QUEST_PREF_RESET_NOTICE_PENDING = 'pending';
export const QUEST_PREF_RESET_NOTICE_DISMISSED = 'dismissed';

/** 判断玩家是否已显式确认关闭过本次 v2 重置提示（关闭后后台维护与切回老存档均不再二次弹窗）。 */
export function isQuestPrefsResetNoticeDismissed(readStorage) {
  try {
    if (typeof readStorage !== 'function') return false;
    return readStorage(QUEST_PREF_RESET_NOTICE_KEY) === QUEST_PREF_RESET_NOTICE_DISMISSED;
  } catch {
    return false;
  }
}

/** 读取是否需要在首次点开「委托定制」时展示旧预设重置提示。 */
export function hasQuestPrefsResetNotice(readStorage) {
  try {
    if (typeof readStorage !== 'function') return false;
    const raw = readStorage(QUEST_PREF_RESET_NOTICE_KEY);
    return raw === QUEST_PREF_RESET_NOTICE_PENDING || raw === '1';
  } catch {
    return false;
  }
}

/** 置位一次性「委托定制旧预设已重置」提示标记；若玩家已确认关闭（dismissed），则绝不覆写复活。 */
export function markQuestPrefsResetNotice(writeStorage, readStorage = null) {
  try {
    if (typeof writeStorage !== 'function') return false;
    if (typeof readStorage === 'function' && isQuestPrefsResetNoticeDismissed(readStorage)) {
      return false;
    }
    writeStorage(QUEST_PREF_RESET_NOTICE_KEY, QUEST_PREF_RESET_NOTICE_PENDING);
    return true;
  } catch {
    return false;
  }
}

/** 确认关闭「委托定制旧预设已重置」提示，写入永久 dismissed 态，避免后续后台落盘或切换老存档反复弹窗。 */
export function dismissQuestPrefsResetNotice(writeStorage) {
  try {
    if (typeof writeStorage !== 'function') return;
    writeStorage(QUEST_PREF_RESET_NOTICE_KEY, QUEST_PREF_RESET_NOTICE_DISMISSED);
  } catch {
    // ignore storage errors
  }
}

/**
 * 一次性 v2 存储迁移：清空 v1 时代遗留的全局默认偏好、旧自定义方案与旧 seed 标记。
 * 仅当玩家原本确实存过非默认偏好或自定义方案时，才记入一次性提示标记（原本全默认玩家不打扰）。
 */
export function migrateLegacyQuestPrefsStorage(readStorage, writeStorage, { rawStorage = null } = {}) {
  try {
    if (typeof readStorage !== 'function' || typeof writeStorage !== 'function') {
      return { migrated: false, hadLegacyData: false };
    }
    if (readStorage(QUEST_PREF_MIGRATION_V2_KEY) === '1') {
      return { migrated: false, hadLegacyData: false };
    }

    let hadLegacyPrefs = false;
    const rawPrefs = readStorage(QUEST_PREF_STORAGE_KEY);
    if (rawPrefs && String(rawPrefs).trim()) {
      try {
        const parsed = JSON.parse(rawPrefs);
        if (hasExplicitPrefShape(parsed) && !isDefaultQuestGenPrefs(normalizeQuestGenPrefs(parsed))) {
          hadLegacyPrefs = true;
        }
      } catch {
        // 脏数据静默清空即可，不打扰玩家
      }
    }

    let hadLegacyCustomPresets = false;
    const rawPresets = readStorage(QUEST_CUSTOM_PRESETS_STORAGE_KEY);
    if (rawPresets && String(rawPresets).trim()) {
      try {
        const parsed = JSON.parse(rawPresets);
        if (Array.isArray(parsed) && parsed.length > 0) {
          hadLegacyCustomPresets = true;
        }
      } catch {
        // 脏数据静默清空即可
      }
    }

    const hadLegacyData = hadLegacyPrefs || hadLegacyCustomPresets;
    // 先置位提示再执行清空、最后写 migrated 标记，防止清空后中断导致提示永久丢失
    if (hadLegacyData) {
      markQuestPrefsResetNotice(writeStorage, readStorage);
    }
    if (rawPrefs) writeStorage(QUEST_PREF_STORAGE_KEY, '');
    if (rawPresets) writeStorage(QUEST_CUSTOM_PRESETS_STORAGE_KEY, '');

    // 尽力清理旧版 seeded_v1:* 前缀键（无枚举接口时静默跳过，新前缀已升至 v2 互不干扰）
    try {
      const store = rawStorage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
      if (store && typeof store.length === 'number' && typeof store.key === 'function' && typeof store.removeItem === 'function') {
        const legacySeedKeys = [];
        for (let i = 0; i < store.length; i += 1) {
          const k = store.key(i);
          if (typeof k === 'string' && k.startsWith(QUEST_PREF_LEGACY_SEED_PREFIX)) {
            legacySeedKeys.push(k);
          }
        }
        for (const k of legacySeedKeys) {
          store.removeItem(k);
        }
      }
    } catch {
      // ignore storage enumeration errors
    }

    writeStorage(QUEST_PREF_MIGRATION_V2_KEY, '1');
    return { migrated: true, hadLegacyData };
  } catch {
    return { migrated: false, hadLegacyData: false };
  }
}

export function normalizeCustomPresetName(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
}

function makeCustomPresetId(seed = '') {
  const suffix = Math.random().toString(36).slice(2, 6);
  const base = seed ? String(seed).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) : '';
  return `cp_${Date.now().toString(36)}${base ? `_${base}` : ''}_${suffix}`;
}

function hasExplicitPrefShape(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const gObj = raw.groups ?? raw['大类'];
  if (
    gObj
    && typeof gObj === 'object'
    && !Array.isArray(gObj)
    && Object.keys(gObj).some((k) => GROUP_KEY_SET.has(GROUP_ALIASES[String(k).trim()]))
  ) {
    return true;
  }
  const skRaw = raw.disabledSkeletons ?? raw['禁用骨架'];
  if (Array.isArray(skRaw) && skRaw.length > 0) return true;
  const mcRaw = raw.disabledMicros ?? raw['禁用微词条'];
  if (Array.isArray(mcRaw) && mcRaw.length > 0) return true;
  return false;
}

function normalizeCustomPresetEntry(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = normalizeCustomPresetName(raw.name ?? raw['名称']);
  const prefSrc = raw.prefs ?? raw['偏好'] ?? raw['配置'];
  if (!name || !hasExplicitPrefShape(prefSrc)) return null;
  const prefs = normalizeQuestGenPrefs(prefSrc);
  if (!validateQuestGenPrefs(prefs).ok) return null;
  const idRaw = String(raw.id || '').trim();
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : (Date.now() - fallbackIdx);
  return {
    id: idRaw || makeCustomPresetId(String(fallbackIdx)),
    name,
    prefs,
    updatedAt,
  };
}

export function readCustomQuestPresets(readStorage) {
  try {
    if (typeof readStorage !== 'function') return [];
    const raw = readStorage(QUEST_CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out = [];
    const seenIds = new Set();
    const seenNames = new Set();
    for (let i = 0; i < parsed.length; i += 1) {
      const entry = normalizeCustomPresetEntry(parsed[i], i);
      if (!entry || seenIds.has(entry.id) || seenNames.has(entry.name)) continue;
      seenIds.add(entry.id);
      seenNames.add(entry.name);
      out.push(entry);
      if (out.length >= QUEST_CUSTOM_PRESETS_LIMIT) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function writeCustomQuestPresets(writeStorage, list) {
  try {
    if (typeof writeStorage !== 'function') return false;
    if (!Array.isArray(list) || list.length === 0) {
      writeStorage(QUEST_CUSTOM_PRESETS_STORAGE_KEY, '');
      return true;
    }
    const clean = [];
    const seenIds = new Set();
    const seenNames = new Set();
    for (let i = 0; i < list.length; i += 1) {
      const entry = normalizeCustomPresetEntry(list[i], i);
      if (!entry || seenIds.has(entry.id) || seenNames.has(entry.name)) continue;
      seenIds.add(entry.id);
      seenNames.add(entry.name);
      clean.push({
        id: entry.id,
        name: entry.name,
        prefs: serializeQuestGenPrefs(entry.prefs) || { 大类: { ...entry.prefs.groups } },
        updatedAt: entry.updatedAt,
      });
      if (clean.length >= QUEST_CUSTOM_PRESETS_LIMIT) break;
    }
    writeStorage(QUEST_CUSTOM_PRESETS_STORAGE_KEY, clean.length ? JSON.stringify(clean) : '');
    return true;
  } catch {
    return false;
  }
}

export function upsertCustomQuestPreset(list, { id = '', name = '', prefs = null } = {}) {
  const safeList = Array.isArray(list) ? list.slice() : [];
  const cleanName = normalizeCustomPresetName(name);
  if (!cleanName) return { ok: false, error: '请输入方案名称' };
  const normPrefs = normalizeQuestGenPrefs(prefs);
  const val = validateQuestGenPrefs(normPrefs);
  if (!val.ok) return { ok: false, error: val.error };
  const now = Date.now();
  const targetId = String(id || '').trim();

  if (targetId) {
    const curIdx = safeList.findIndex((p) => p && p.id === targetId);
    if (curIdx < 0) return { ok: false, error: '未找到要修改的方案' };
    if (safeList.some((p, idx) => idx !== curIdx && p && p.name === cleanName)) {
      return { ok: false, error: `已有同名方案「${cleanName}」，请换一个名称` };
    }
    const updated = { id: targetId, name: cleanName, prefs: normPrefs, updatedAt: now };
    const nextList = safeList.map((p, idx) => (idx === curIdx ? updated : p));
    return { ok: true, mode: 'updated', preset: updated, list: nextList };
  }

  const sameNameIdx = safeList.findIndex((p) => p && p.name === cleanName);
  if (sameNameIdx >= 0) {
    const existing = safeList[sameNameIdx];
    const updated = { id: existing.id, name: cleanName, prefs: normPrefs, updatedAt: now };
    const nextList = [updated, ...safeList.filter((_, idx) => idx !== sameNameIdx)];
    return { ok: true, mode: 'updated', preset: updated, list: nextList };
  }

  if (safeList.length >= QUEST_CUSTOM_PRESETS_LIMIT) {
    return { ok: false, error: `自定义方案最多保存 ${QUEST_CUSTOM_PRESETS_LIMIT} 套，请先删除不用的旧方案` };
  }
  const created = { id: makeCustomPresetId(), name: cleanName, prefs: normPrefs, updatedAt: now };
  return { ok: true, mode: 'created', preset: created, list: [created, ...safeList] };
}

export function deleteCustomQuestPreset(list, id) {
  const targetId = String(id || '').trim();
  const safeList = Array.isArray(list) ? list : [];
  return safeList.filter((p) => p && p.id !== targetId);
}

function toExportPrefObject(prefs) {
  const norm = normalizeQuestGenPrefs(prefs);
  const compact = { groups: { ...norm.groups } };
  if (norm.disabledSkeletons.length) compact.disabledSkeletons = [...norm.disabledSkeletons];
  if (norm.disabledMicros.length) compact.disabledMicros = [...norm.disabledMicros];
  return compact;
}

export function exportQuestPrefsBundle({ mode = 'single', name = '', prefs = null, presets = [] } = {}) {
  if (mode === 'all') {
    const safePresets = Array.isArray(presets) ? presets : [];
    const items = safePresets
      .map((p, idx) => normalizeCustomPresetEntry(p, idx))
      .filter(Boolean)
      .map((p) => ({
        name: p.name,
        prefs: toExportPrefObject(p.prefs),
      }));
    return JSON.stringify(
      {
        format: QUEST_PREF_EXPORT_FORMAT,
        presets: items,
      },
      null,
      2,
    );
  }
  const cleanName = normalizeCustomPresetName(name) || '自定义委托方案';
  return JSON.stringify(
    {
      format: QUEST_PREF_EXPORT_FORMAT,
      name: cleanName,
      prefs: toExportPrefObject(prefs),
    },
    null,
    2,
  );
}

export function parseImportedQuestPrefs(rawText) {
  const txt = String(rawText ?? '').trim();
  if (!txt) return { ok: false, error: '请先粘贴配置代码或选择导出文件' };
  let parsed;
  try {
    parsed = JSON.parse(txt);
  } catch {
    return { ok: false, error: 'JSON 格式有误，请确认粘贴了完整的配置内容' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '配置格式无效，应为方案对象或方案列表' };
  }

  const rawItems = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed.presets) ? parsed.presets : null);

  if (rawItems) {
    if (rawItems.length === 0) return { ok: false, error: '导入的方案列表为空' };
    const validItems = [];
    const seenNames = new Set();
    let firstErr = '';
    for (let i = 0; i < rawItems.length; i += 1) {
      const it = rawItems[i];
      if (!it || typeof it !== 'object') continue;
      const prefSrc = it.prefs ?? it['偏好'] ?? it['配置'] ?? (hasExplicitPrefShape(it) ? it : null);
      if (!hasExplicitPrefShape(prefSrc)) continue;
      const norm = normalizeQuestGenPrefs(prefSrc);
      const val = validateQuestGenPrefs(norm);
      if (!val.ok) {
        if (!firstErr) firstErr = val.error;
        continue;
      }
      let baseName = normalizeCustomPresetName(it.name ?? it['名称']) || `导入方案 ${i + 1}`;
      let finalName = baseName;
      let suffixNum = 2;
      while (seenNames.has(finalName)) {
        const suf = ` (${suffixNum})`;
        finalName = normalizeCustomPresetName(`${baseName.slice(0, 24 - suf.length)}${suf}`);
        suffixNum += 1;
      }
      seenNames.add(finalName);
      validItems.push({ name: finalName, prefs: norm });
    }
    if (validItems.length === 0) {
      return { ok: false, error: firstErr || '未识别到有效的委托定制方案，请检查格式' };
    }
    return { ok: true, kind: 'bundle', presets: validItems };
  }

  const prefSrc = parsed.prefs ?? parsed['偏好'] ?? parsed['配置'] ?? parsed;
  if (!hasExplicitPrefShape(prefSrc)) {
    return { ok: false, error: '未识别到有效的偏好配置字段，请确认导出文件内容' };
  }
  const norm = normalizeQuestGenPrefs(prefSrc);
  const val = validateQuestGenPrefs(norm);
  if (!val.ok) return { ok: false, error: val.error };
  const name = normalizeCustomPresetName(parsed.name ?? parsed['名称']) || '导入方案';
  return { ok: true, kind: 'single', name, prefs: norm };
}
