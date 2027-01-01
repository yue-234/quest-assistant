// 原创剧情主角与旅途擦肩性别偏好（前后端与世界书单一真源，纯 localStorage 零存档污染）。

export const STORY_GENDER_KEY = 'quest_helper_story_gender_v1';
export const STORY_GENDER_MAX_LEN = 100;

export const STORY_GENDER_PRESETS = Object.freeze([
  { id: 'random', label: '随机', badge: '默认', raw: '' },
  { id: 'female', label: '女性', raw: '女性' },
  { id: 'male', label: '男性', raw: '男性' },
  { id: 'neutral', label: '中性', raw: '中性' },
]);

const RANDOM_ALIAS_RE = /^(?:随机|不限|任意|默认|auto|random|default)$/i;
const FEMALE_ALIAS_RE = /^(?:女|女性|female)$/i;
const MALE_ALIAS_RE = /^(?:男|男性|male)$/i;

/**
 * 归一化原创主角性别偏好：
 * - 清洗换行、制表符、多余空白，并剥离 Markdown/标签/嵌套引号字符（防破坏世界书加粗门禁或结构）；
 * - 空值及随机别名归为 `{ mode: 'random', value: '' }`；
 * - 标准女/男归为 `{ mode: 'female'|'male', value: '女性'|'男性' }`（世界书仍保留年龄段过滤与轮换）；
 * - 其余 ≤100 字自由词归为 `{ mode: 'custom', value }`（不强拼随机年龄段）。
 */
export function normalizeStoryGenderPref(raw) {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\*{2,}|[`<>「」『』]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, STORY_GENDER_MAX_LEN)
    .trim();
  if (!cleaned || RANDOM_ALIAS_RE.test(cleaned)) {
    return { mode: 'random', value: '' };
  }
  if (FEMALE_ALIAS_RE.test(cleaned)) {
    return { mode: 'female', value: '女性' };
  }
  if (MALE_ALIAS_RE.test(cleaned)) {
    return { mode: 'male', value: '男性' };
  }
  return { mode: 'custom', value: cleaned };
}

/** 从宿主存储读取原创主角性别偏好。 */
export function readStoryGenderPref(readStorage) {
  if (typeof readStorage !== 'function') return { mode: 'random', value: '' };
  try {
    return normalizeStoryGenderPref(readStorage(STORY_GENDER_KEY));
  } catch {
    return { mode: 'random', value: '' };
  }
}

/** 将原创主角性别偏好写入宿主存储（随机态写入 null 以执行 removeItem 零残留）。 */
export function writeStoryGenderPref(writeStorage, raw) {
  const norm = normalizeStoryGenderPref(raw);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(STORY_GENDER_KEY, norm.mode === 'random' ? null : norm.value);
    } catch {
      /* 忽略存储受限异常 */
    }
  }
  return norm;
}
