// 自定义静默空间名单（不刷任务、不触发野外探索与旅途偶遇；前后端与世界书单一真源，纯 localStorage 零存档污染）。

export const QUIET_ZONES_KEY = 'quest_helper_quiet_zones_v1';
export const QUIET_ZONE_MAX_LEN = 24;
export const QUIET_ZONES_MAX_COUNT = 30;

export function normalizeQuietKey(v) {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/[•・]/g, '·')
    .replace(/\s+/g, '');
}

/** 清洗单条自定义静默空间名称（去除换行、控制符号与多余空白，限 24 字）。 */
export function normalizeQuietZoneEntry(raw) {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\*{2,}|[`<>「」『』]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, QUIET_ZONE_MAX_LEN)
    .trim();
  return cleaned;
}

/**
 * 归一化自定义静默空间列表（兼容 JSON 数组字符串、分隔字符串或字符串数组，按规范化地名去重并限 30 条）。
 */
export function normalizeQuietZones(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed[0] === '[') {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
    } else {
      list = trimmed.split(/[\r\n,，;；]+/);
    }
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = normalizeQuietZoneEntry(item);
    if (!clean) continue;
    const key = normalizeQuietKey(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= QUIET_ZONES_MAX_COUNT) break;
  }
  return out;
}

/** 判断某地点名称是否已存在于自定义静默空间列表中。 */
export function hasQuietZone(list, zoneName) {
  const target = normalizeQuietKey(normalizeQuietZoneEntry(zoneName));
  if (!target || !Array.isArray(list) || !list.length) return false;
  return list.some((item) => normalizeQuietKey(item) === target);
}

/** 向自定义静默空间列表添加一条地点（去重且不超过上限）。 */
export function addQuietZone(list, zoneName) {
  const clean = normalizeQuietZoneEntry(zoneName);
  const base = normalizeQuietZones(list);
  if (!clean) return base;
  if (hasQuietZone(base, clean)) return base;
  return normalizeQuietZones([...base, clean]);
}

/** 从自定义静默空间列表移除一条地点。 */
export function removeQuietZone(list, zoneName) {
  const target = normalizeQuietKey(normalizeQuietZoneEntry(zoneName));
  const base = normalizeQuietZones(list);
  if (!target) return base;
  return base.filter((item) => normalizeQuietKey(item) !== target);
}

/** 从宿主存储读取自定义静默空间列表。 */
export function readQuietZones(readStorage) {
  if (typeof readStorage !== 'function') return [];
  try {
    return normalizeQuietZones(readStorage(QUIET_ZONES_KEY));
  } catch {
    return [];
  }
}

/** 将自定义静默空间列表写入宿主存储（空列表写入 null 以执行 removeItem 零残留）。 */
export function writeQuietZones(writeStorage, list) {
  const norm = normalizeQuietZones(list);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(QUIET_ZONES_KEY, norm.length ? JSON.stringify(norm) : null);
    } catch {
      /* 忽略存储受限异常 */
    }
  }
  return norm;
}
