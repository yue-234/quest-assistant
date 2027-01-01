// 预期收益显示模式与品质盲盒解析：
// 默认「神秘盲盒（mystery）」仅展示品质色框与「？」，已兑现后自动揭晓，修改模式临时展开明文；
// 可在设置页切换为「完整明文（detail）」。

export const REWARD_DISPLAY_KEY = 'quest_helper_reward_display_v1';
export const REWARD_SCALE_KEY = 'quest_helper_reward_scale_v1';

export const REWARD_DISPLAY_MODES = Object.freeze({
  MYSTERY: 'mystery',
  DETAIL: 'detail',
});

export const REWARD_SCALES = Object.freeze({
  STANDARD: 'standard',
  GENEROUS: 'generous',
});

/** 归一化任务奖励尺度，仅 'generous'/丰厚越级 切入丰厚越级，其余默认返回 'standard'（原版写实）。 */
export function normalizeRewardScale(value) {
  const cleaned = String(value ?? '').trim().toLowerCase();
  if (cleaned === REWARD_SCALES.GENEROUS || cleaned === '丰厚' || cleaned === '丰厚越级' || cleaned === '越级') {
    return REWARD_SCALES.GENEROUS;
  }
  return REWARD_SCALES.STANDARD;
}

/** 从宿主存储读取任务奖励尺度，默认返回 'standard'。 */
export function readRewardScale(readStorage) {
  if (typeof readStorage !== 'function') return REWARD_SCALES.STANDARD;
  try {
    return normalizeRewardScale(readStorage(REWARD_SCALE_KEY));
  } catch {
    return REWARD_SCALES.STANDARD;
  }
}

/** 将任务奖励尺度持久化到宿主存储并返回归一化值。 */
export function writeRewardScale(writeStorage, scale) {
  const normalized = normalizeRewardScale(scale);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(REWARD_SCALE_KEY, normalized);
    } catch {
      /* 忽略存储异常 */
    }
  }
  return normalized;
}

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

/** 清洗模型偶尔带入的后台分层备注或估值注记（如「（核心层+1档）」「（估值: 400Z）」），保持明文自然。 */
export function cleanRewardDisplayText(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  return text
    .replace(/[（(]\s*(?:(?:核心层|中坚层|基础层|原等级|同等级|品质\s*\+\s*1\s*档?|仅核心层\s*\+\s*1\s*档?)[^）)]*|(?:约|大约|单件|市场)?(?:估值|估价|作价|价值|市价|总价|预算|折合|折价|约值|参考价)\s*[:：]?\s*(?:约\s*)?\d[^）)]*)[）)]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim() || text;
}

const TIER_LADDER = [
  { tier: 'common', label: '普通' },
  { tier: 'uncommon', label: '优良' },
  { tier: 'rare', label: '稀有' },
  { tier: 'epic', label: '史诗' },
  { tier: 'legendary', label: '传说' },
  { tier: 'mythic', label: '神话' },
];
const RANK_BASE_IDX = {
  D: 0, C: 1, B: 2, A: 3, S: 4, EX: 5,
  '1阶': 0, '2阶': 1, '3阶': 2, '4阶': 3, '5阶': 4, '6阶': 5,
};

function tierAtOffset(baseIdx, offset) {
  const idx = Math.max(0, Math.min(TIER_LADDER.length - 1, baseIdx + offset));
  return TIER_LADDER[idx];
}

function inferTierFromRankAndSlot(
  rank,
  category,
  slot,
  totalSlots = 0,
  rewardScale = REWARD_SCALES.STANDARD,
  fromFormalOnly = false,
) {
  const r = String(rank ?? '').trim().toUpperCase();
  const cat = String(category ?? '').trim();
  const s = Number(slot);
  const tot = Number(totalSlots) || 0;
  const baseIdx = Object.prototype.hasOwnProperty.call(RANK_BASE_IDX, r) ? RANK_BASE_IDX[r] : 0;
  if (fromFormalOnly) {
    return tierAtOffset(baseIdx, 0);
  }
  if (cat === '支线任务') {
    const cappedIdx = Math.min(2, baseIdx);
    return s <= 1 ? tierAtOffset(cappedIdx, 0) : tierAtOffset(cappedIdx, -1);
  }
  let band = 'mid';
  if (cat === '剧情任务') {
    band = tot >= 8
      ? (s >= 1 && s <= 3 ? 'core' : (s >= 4 && s <= 7 ? 'mid' : 'base'))
      : (s === 1 ? 'core' : (s >= 2 && s <= 3 ? 'mid' : 'base'));
    // 剧情任务三阶梯：原版写实 0/-1/-2（与本地主线一致）；丰厚越级 +1/0/-1（C~S 级与 2~5 阶最高神话）
    if (normalizeRewardScale(rewardScale) === REWARD_SCALES.GENEROUS) {
      if (band === 'core') {
        const allowShift = baseIdx >= 1 && baseIdx <= 4;
        return tierAtOffset(baseIdx, allowShift ? 1 : 0);
      }
      if (band === 'mid') return tierAtOffset(baseIdx, 0);
      return tierAtOffset(baseIdx, -1);
    }
    if (band === 'core') return tierAtOffset(baseIdx, 0);
    if (band === 'mid') return tierAtOffset(baseIdx, -1);
    return tierAtOffset(baseIdx, -2);
  }
  if (cat === '本地主线') {
    band = tot >= 5
      ? (s === 1 ? 'core' : (s >= 2 && s <= 3 ? 'mid' : 'base'))
      : (s === 1 ? 'core' : (s === 2 ? 'mid' : 'base'));
  }
  // 本地主线三阶梯：核心 +0（原等级）、中坚 -1 档、基础 -2 档（均最低普通）
  if (band === 'core') return tierAtOffset(baseIdx, 0);
  if (band === 'mid') return tierAtOffset(baseIdx, -1);
  return tierAtOffset(baseIdx, -2);
}

/**
 * 解析单条预期收益的品质色阶与短标签（纯前端规则，零世界书改动）。
 * 优先识别带「级」的显式品级前缀，避免括号补充说明或道具名字里的品质词误判。
 * 返回 { tier, label, fullLabel }。
 */
export function classifyRewardSlot(
  rawText,
  {
    slot = 0,
    category = '',
    rank = '',
    totalSlots = 0,
    rewardScale = REWARD_SCALES.STANDARD,
    fromFormalOnly = false,
  } = {},
) {
  const text = cleanRewardDisplayText(rawText);

  // 1) 剥离括号后的主文本显式品级标签（带「级」），避免括号后半句比喻（如「对标史诗级上限」）抢先劫持
  const bare = text.replace(/[（(][^）)]*[）)]/g, '').trim() || text;
  if (/唯一级/.test(bare)) return { tier: 'unique', label: '唯一', fullLabel: '唯一品质' };
  if (/(?:神话级|神级)/.test(bare)) return { tier: 'mythic', label: '神话', fullLabel: '神话品质' };
  if (/(?:传说级|传奇级)/.test(bare)) return { tier: 'legendary', label: '传说', fullLabel: '传说品质' };
  if (/史诗级/.test(bare)) return { tier: 'epic', label: '史诗', fullLabel: '史诗品质' };
  if (/稀有级/.test(bare)) return { tier: 'rare', label: '稀有', fullLabel: '稀有品质' };
  if (/精良级/.test(bare)) return { tier: 'uncommon', label: '精良', fullLabel: '精良品质' };
  if (/(?:优良级|优秀级)/.test(bare)) return { tier: 'uncommon', label: '优良', fullLabel: '优良品质' };
  if (/普通级/.test(bare)) return { tier: 'common', label: '普通', fullLabel: '普通品质' };

  // 2) 未带「级」字后缀时的品质关键词识别（基于去括号主文本）
  if (/唯一/.test(bare)) return { tier: 'unique', label: '唯一', fullLabel: '唯一品质' };
  if (/神话|神器|不朽/.test(bare)) return { tier: 'mythic', label: '神话', fullLabel: '神话品质' };
  if (/传说|传奇/.test(bare)) return { tier: 'legendary', label: '传说', fullLabel: '传说品质' };
  if (/史诗/.test(bare)) return { tier: 'epic', label: '史诗', fullLabel: '史诗品质' };
  if (/稀有/.test(bare)) return { tier: 'rare', label: '稀有', fullLabel: '稀有品质' };
  if (/精良/.test(bare)) return { tier: 'uncommon', label: '精良', fullLabel: '精良品质' };
  if (/优良|优秀/.test(bare)) return { tier: 'uncommon', label: '优良', fullLabel: '优良品质' };

  // 2.5) 括号开头显式品质标签兜底（如「凝练圣痕（唯一｜数值对标史诗级上限）」只认括号首位品质词，不误读后半句比喻）
  const parenHead = text.match(/[（(]\s*(唯一|神话|传说|传奇|史诗|稀有|精良|优良|优秀|普通)(?:级|品质|[\s|｜，,、:：·•/\-—)）])/);
  if (parenHead) {
    const kw = parenHead[1];
    if (kw === '唯一') return { tier: 'unique', label: '唯一', fullLabel: '唯一品质' };
    if (kw === '神话') return { tier: 'mythic', label: '神话', fullLabel: '神话品质' };
    if (kw === '传说' || kw === '传奇') return { tier: 'legendary', label: '传说', fullLabel: '传说品质' };
    if (kw === '史诗') return { tier: 'epic', label: '史诗', fullLabel: '史诗品质' };
    if (kw === '稀有') return { tier: 'rare', label: '稀有', fullLabel: '稀有品质' };
    if (kw === '精良') return { tier: 'uncommon', label: '精良', fullLabel: '精良品质' };
    if (kw === '优良' || kw === '优秀') return { tier: 'uncommon', label: '优良', fullLabel: '优良品质' };
    if (kw === '普通') return { tier: 'common', label: '普通', fullLabel: '普通品质' };
  }

  // 2.6) 若括号内仅在非首位出现显式「XX级」（如「矿石（罕见史诗级材料）」），在首位未命中时再兜底
  if (/唯一级/.test(text)) return { tier: 'unique', label: '唯一', fullLabel: '唯一品质' };
  if (/(?:神话级|神级)/.test(text)) return { tier: 'mythic', label: '神话', fullLabel: '神话品质' };
  if (/(?:传说级|传奇级)/.test(text)) return { tier: 'legendary', label: '传说', fullLabel: '传说品质' };
  if (/史诗级/.test(text)) return { tier: 'epic', label: '史诗', fullLabel: '史诗品质' };
  if (/稀有级/.test(text)) return { tier: 'rare', label: '稀有', fullLabel: '稀有品质' };
  if (/精良级/.test(text)) return { tier: 'uncommon', label: '精良', fullLabel: '精良品质' };
  if (/(?:优良级|优秀级)/.test(text)) return { tier: 'uncommon', label: '优良', fullLabel: '优良品质' };
  if (/普通级/.test(text)) return { tier: 'common', label: '普通', fullLabel: '普通品质' };

  // 3) 非装备类别（货币 / 凭证 / 声望）与常规普通词汇（金额匹配基于去括号后文本 bare，防止括号备注误触发货币识别）
  if (/金币|银币|铜币|帝冕币|票据|赏金|货币|资金/.test(text) || /\d+\s*[Zz](?:\b|[^a-zA-Z])/.test(bare)) {
    return { tier: 'currency', label: '货币', fullLabel: '货币赏金' };
  }
  if (/通行|徽记|徽章|凭证|许可|推荐信|引荐信|折扣券|盟约|委任状|契约/.test(text)) {
    return { tier: 'reputation', label: '凭证', fullLabel: '身份凭证' };
  }
  if (/声望|名望|好感|人脉|人情|情报|头衔|爵位/.test(text)) {
    return { tier: 'reputation', label: '声望', fullLabel: '声望人脉' };
  }
  if (/普通|常见|常规/.test(bare)) {
    return { tier: 'common', label: '普通', fullLabel: '普通品质' };
  }

  const inferred = inferTierFromRankAndSlot(rank, category, slot, totalSlots, rewardScale, fromFormalOnly);
  return {
    tier: inferred.tier,
    label: inferred.label,
    fullLabel: `${inferred.label}品质`,
  };
}
