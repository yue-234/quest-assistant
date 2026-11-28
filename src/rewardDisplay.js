// 预期收益显示模式与品质盲盒解析：
// 默认「神秘盲盒（mystery）」仅展示品质色框与「？」，已兑现后自动揭晓，修改模式临时展开明文；
// 可在设置页切换为「完整明文（detail）」。

export const REWARD_DISPLAY_KEY = 'quest_helper_reward_display_v1';

export const REWARD_DISPLAY_MODES = Object.freeze({
  MYSTERY: 'mystery',
  DETAIL: 'detail',
});

/** 归一化收益显示模式，仅 'detail' 切回完整明文，其余默认返回 'mystery'。 */
export function normalizeRewardDisplayMode(value) {
  const cleaned = String(value ?? '').trim().toLowerCase();
  if (cleaned === REWARD_DISPLAY_MODES.DETAIL || cleaned === 'plain' || cleaned === 'full') {
    return REWARD_DISPLAY_MODES.DETAIL;
  }
  return REWARD_DISPLAY_MODES.MYSTERY;
}

/** 从宿主存储读取预期收益显示模式，默认返回 'mystery'。 */
export function readRewardDisplayMode(readStorage) {
  if (typeof readStorage !== 'function') return REWARD_DISPLAY_MODES.MYSTERY;
  try {
    return normalizeRewardDisplayMode(readStorage(REWARD_DISPLAY_KEY));
  } catch {
    return REWARD_DISPLAY_MODES.MYSTERY;
  }
}

/** 将预期收益显示模式持久化到宿主存储并返回归一化值。 */
export function writeRewardDisplayMode(writeStorage, mode) {
  const normalized = normalizeRewardDisplayMode(mode);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(REWARD_DISPLAY_KEY, normalized);
    } catch {
      /* 忽略存储异常 */
    }
  }
  return normalized;
}

/** 清洗模型偶尔带入的后台分层备注（如「（核心层+1档）」），保持明文自然。 */
export function cleanRewardDisplayText(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  return text
    .replace(/[（(]\s*(?:核心层|中坚层|基础层|原等级|同等级|品质\+1档?|仅核心层\+1档?)[^）)]*[）)]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim() || text;
}

function inferTierFromRankAndSlot(rank, category, slot) {
  const r = String(rank ?? '').trim().toUpperCase();
  const cat = String(category ?? '').trim();
  const s = Number(slot);
  let band = 'mid';
  if (cat === '剧情任务') {
    band = s >= 1 && s <= 3 ? 'core' : (s >= 4 && s <= 7 ? 'mid' : 'base');
  } else if (cat === '本地主线') {
    band = s === 1 ? 'core' : (s >= 2 && s <= 3 ? 'mid' : 'base');
  } else if (cat === '支线任务') {
    band = 'base';
  }
  if (band === 'base') {
    if (r === 'S' || r === 'A') return { tier: 'uncommon', label: '优良' };
    return { tier: 'common', label: '普通' };
  }
  if (band === 'core') {
    if (r === 'S') return { tier: 'legendary', label: '传说' };
    if (r === 'A') return { tier: 'epic', label: '史诗' };
    if (r === 'B' || r === 'C') return { tier: 'rare', label: '稀有' };
    return { tier: 'uncommon', label: '优良' };
  }
  // mid
  if (r === 'S') return { tier: 'epic', label: '史诗' };
  if (r === 'A' || r === 'B') return { tier: 'rare', label: '稀有' };
  if (r === 'C') return { tier: 'uncommon', label: '优良' };
  return { tier: 'common', label: '普通' };
}

/**
 * 解析单条预期收益的品质色阶与短标签（纯前端规则，零世界书改动）。
 * 返回 { tier, label, fullLabel }。
 */
export function classifyRewardSlot(rawText, { slot = 0, category = '', rank = '' } = {}) {
  const text = cleanRewardDisplayText(rawText);

  if (/唯一/.test(text)) {
    return { tier: 'unique', label: '唯一', fullLabel: '唯一品质' };
  }
  if (/神话|神级|神器|不朽/.test(text)) {
    return { tier: 'mythic', label: '神话', fullLabel: '神话品质' };
  }
  if (/传说|传奇/.test(text)) {
    return { tier: 'legendary', label: '传说', fullLabel: '传说品质' };
  }
  if (/史诗/.test(text)) {
    return { tier: 'epic', label: '史诗', fullLabel: '史诗品质' };
  }
  if (/稀有/.test(text)) {
    return { tier: 'rare', label: '稀有', fullLabel: '稀有品质' };
  }
  if (/精良/.test(text)) {
    return { tier: 'uncommon', label: '精良', fullLabel: '精良品质' };
  }
  if (/优良|优秀/.test(text)) {
    return { tier: 'uncommon', label: '优良', fullLabel: '优良品质' };
  }
  if (/金币|银币|铜币|帝冕币|票据|赏金|货币|资金|\d+\s*[Zz](?:\b|[^a-zA-Z])/.test(text)) {
    return { tier: 'currency', label: '货币', fullLabel: '货币赏金' };
  }
  if (/通行|徽记|徽章|凭证|许可|推荐信|委任状|契约/.test(text)) {
    return { tier: 'reputation', label: '凭证', fullLabel: '身份凭证' };
  }
  if (/声望|名望|好感|人脉|情报|头衔|爵位/.test(text)) {
    return { tier: 'reputation', label: '声望', fullLabel: '声望人脉' };
  }
  if (/普通|常见|常规/.test(text)) {
    return { tier: 'common', label: '普通', fullLabel: '普通品质' };
  }

  const inferred = inferTierFromRankAndSlot(rank, category, slot);
  return {
    tier: inferred.tier,
    label: inferred.label,
    fullLabel: `${inferred.label}品质`,
  };
}
