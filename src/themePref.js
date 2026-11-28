// 冒险手记皮肤主题配置：默认「暖昼羊皮（light）」，可切换为「暮夜炭纸（dark）」或「跟随系统（auto）」。

export const THEME_PREF_KEY = 'quest_helper_theme_v1';

export const THEME_PREFS = Object.freeze({
  LIGHT: 'light',
  DARK: 'dark',
  AUTO: 'auto',
});

/** 归一化皮肤主题配置，仅合法值返回对应枚举，其余默认返回 'light'。 */
export function normalizeThemePref(value) {
  const cleaned = String(value ?? '').trim().toLowerCase();
  if (cleaned === THEME_PREFS.DARK) return THEME_PREFS.DARK;
  if (cleaned === THEME_PREFS.AUTO || cleaned === 'system') return THEME_PREFS.AUTO;
  return THEME_PREFS.LIGHT;
}

/** 将主题偏好解析为实际生效主题（'light' 或 'dark'）。 */
export function resolveTheme(pref, matchMediaFn) {
  const normalized = normalizeThemePref(pref);
  if (normalized === THEME_PREFS.DARK) return THEME_PREFS.DARK;
  if (normalized === THEME_PREFS.LIGHT) return THEME_PREFS.LIGHT;
  try {
    const mm = typeof matchMediaFn === 'function'
      ? matchMediaFn
      : (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? (q) => window.matchMedia(q)
        : null);
    if (mm && mm('(prefers-color-scheme: dark)')?.matches) {
      return THEME_PREFS.DARK;
    }
  } catch {
    /* 忽略受限环境 */
  }
  return THEME_PREFS.LIGHT;
}

/** 从宿主存储读取皮肤主题偏好，默认返回 'light'。 */
export function readThemePref(readStorage) {
  if (typeof readStorage !== 'function') return THEME_PREFS.LIGHT;
  try {
    return normalizeThemePref(readStorage(THEME_PREF_KEY));
  } catch {
    return THEME_PREFS.LIGHT;
  }
}

/** 将皮肤主题偏好持久化到宿主存储并返回归一化后的枚举值。 */
export function writeThemePref(writeStorage, pref) {
  const normalized = normalizeThemePref(pref);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(THEME_PREF_KEY, normalized);
    } catch {
      /* 忽略存储异常 */
    }
  }
  return normalized;
}
