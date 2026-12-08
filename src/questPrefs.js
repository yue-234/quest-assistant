// 任务生成风格偏好与词条目录共享模块（元数据由 shared/skeletons.js 单一真源提供）。

import {
  MICRO_ROLES,
  MICRO_ROLE_LABELS,
  MIN_ENABLED_MICROS,
  MIN_ENABLED_PERFORMANCE_MICROS,
  MIN_ENABLED_TACTICAL_MICROS,
  PREF_GROUP_MODES,
  PREF_GROUPS,
  MICRO_DISPLAY_GROUPS,
  SKELETON_CATALOG,
  MICRO_CATALOG,
  OLD_SKELETON_ALIASES,
  OLD_MICRO_ALIASES,
  PREF_PRESETS,
} from '../shared/skeletons.js';

export {
  MICRO_ROLES,
  MICRO_ROLE_LABELS,
  MIN_ENABLED_MICROS,
  MIN_ENABLED_PERFORMANCE_MICROS,
  MIN_ENABLED_TACTICAL_MICROS,
  PREF_GROUP_MODES,
  PREF_GROUPS,
  MICRO_DISPLAY_GROUPS,
  SKELETON_CATALOG,
  MICRO_CATALOG,
  OLD_SKELETON_ALIASES,
  OLD_MICRO_ALIASES,
  PREF_PRESETS,
};

export const QUEST_PREF_VERSION = 2;
export const QUEST_PREF_STORAGE_KEY = 'quest_helper_gen_prefs_v1';
export const QUEST_PREF_LEGACY_SEED_PREFIX = 'quest_helper_gen_prefs_seeded_v1:';
export const QUEST_PREF_SEED_PREFIX = 'quest_helper_gen_prefs_seeded_v2:';
export const QUEST_PREF_MIGRATION_V2_KEY = 'quest_helper_gen_prefs_migrated_v2';
export const QUEST_PREF_RESET_NOTICE_KEY = 'quest_helper_gen_prefs_reset_notice_v2';
export const QUEST_CUSTOM_PRESETS_STORAGE_KEY = 'quest_helper_custom_presets_v1';
export const QUEST_CUSTOM_PRESETS_LIMIT = 24;
export const QUEST_PREF_EXPORT_FORMAT = 'qa-quest-prefs-v1';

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
