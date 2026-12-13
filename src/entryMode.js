// 任务情报板入口方式、外部线索提醒与正文线索高亮配置：
// - 入口模式：默认「悬浮书本 + 线索快捷栏（fab）」，可切换为「极简悬浮书本（fab_min）」或「魔法棒扩展菜单（wand）」
// - 线索动态提醒开关：控制外部悬浮入口的新增/更新线索 4 秒提示（展开态原位闪字 / 收起态带尖角对话气泡），默认开启
// - 正文线索高亮开关：控制世界书是否按需注入正文 <u> 线索轻标规则及宿主 CSS 显示，默认开启

export const ENTRY_MODE_KEY = 'quest_helper_entry_mode_v1';
export const CLUE_NOTIFY_KEY = 'quest_helper_clue_notify_v1';
export const CLUE_HIGHLIGHT_KEY = 'quest_helper_clue_highlight_v1';

export const ENTRY_MODES = Object.freeze({
  FAB: 'fab',
  FAB_MIN: 'fab_min',
  WAND: 'wand',
});

/** 归一化入口模式：支持 'fab' / 'fab_min' / 'wand'，其余默认返回 'fab'。 */
export function normalizeEntryMode(mode) {
  const s = String(mode ?? '').trim().toLowerCase();
  if (s === ENTRY_MODES.WAND) return ENTRY_MODES.WAND;
  if (s === ENTRY_MODES.FAB_MIN) return ENTRY_MODES.FAB_MIN;
  return ENTRY_MODES.FAB;
}

/** 从宿主存储读取入口模式，默认返回 'fab'。 */
export function readEntryMode(readStorage) {
  if (typeof readStorage !== 'function') return ENTRY_MODES.FAB;
  try {
    return normalizeEntryMode(readStorage(ENTRY_MODE_KEY));
  } catch {
    return ENTRY_MODES.FAB;
  }
}

/** 将入口模式持久化到宿主存储并返回归一化后的模式。 */
export function writeEntryMode(writeStorage, mode) {
  const normalized = normalizeEntryMode(mode);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(ENTRY_MODE_KEY, normalized);
    } catch {
      /* 忽略存储异常 */
    }
  }
  return normalized;
}

/** 归一化线索动态提醒开关（'off'/'false'/'0' 为关闭，其余默认开启）。 */
export function normalizeClueNotify(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  return !(s === 'off' || s === 'false' || s === '0');
}

/** 读取外部线索动态提醒开关，默认 true（开启）。 */
export function readClueNotifyEnabled(readStorage) {
  if (typeof readStorage !== 'function') return true;
  try {
    return normalizeClueNotify(readStorage(CLUE_NOTIFY_KEY));
  } catch {
    return true;
  }
}

/** 持久化外部线索动态提醒开关并返回归一化布尔值。 */
export function writeClueNotifyEnabled(writeStorage, enabled) {
  const next = !!enabled;
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(CLUE_NOTIFY_KEY, next ? 'on' : 'off');
    } catch {
      /* 忽略存储异常 */
    }
  }
  return next;
}

/** 归一化正文线索高亮开关（false/0/'off'/'false'/'0'/'关闭' 为关闭，其余默认开启）。 */
export function normalizeClueHighlight(raw) {
  if (raw === false || raw === 0) return false;
  const s = String(raw ?? '').trim().toLowerCase();
  return !(s === 'off' || s === 'false' || s === '0' || s === '关闭');
}

/** 读取正文线索高亮全局开关，默认 true（开启）。 */
export function readClueHighlightEnabled(readStorage) {
  if (typeof readStorage !== 'function') return true;
  try {
    return normalizeClueHighlight(readStorage(CLUE_HIGHLIGHT_KEY));
  } catch {
    return true;
  }
}

/** 持久化正文线索高亮全局开关并返回归一化布尔值。 */
export function writeClueHighlightEnabled(writeStorage, enabled) {
  const next = normalizeClueHighlight(enabled);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(CLUE_HIGHLIGHT_KEY, next ? 'on' : 'off');
    } catch {
      /* 忽略存储异常 */
    }
  }
  return next;
}
