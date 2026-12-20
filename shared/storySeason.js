// 剧情篇章跨季冷却、老档来源兼容与前序记忆裁剪纯函数（前后端与世界书唯一真源）。

/** 仅用于已完结/待开启/续季前兆：命中世界书/原创返回规范值，老档缺省保留空串不误判为原创。 */
export function parseOptionalStorySource(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return '';
  if (/世界书|原版|已有|既有|lore|worldbook/i.test(s)) return '世界书';
  if (/原创|新角|新建|路人|original/i.test(s)) return '原创';
  return '';
}

/** 按主角当前已演最大季数返回下一季目标与阶梯冷却阈值（满 3 季彻底收官）。 */
export function getStorySeasonCooldown(maxSeason, storyArcCfg = {}) {
  const cfg = storyArcCfg && typeof storyArcCfg === 'object' ? storyArcCfg : {};
  const maxSeasons = Math.max(1, Math.floor(Number(cfg.maxSeasons) || 3));
  const cur = Math.max(0, Math.floor(Number(maxSeason) || 0));
  if (cur >= maxSeasons) {
    return { nextSeason: maxSeasons, reqDays: Infinity, reqMsgs: Infinity, retired: true };
  }
  const idx = Math.max(0, cur - 1);
  const pickStep = (raw, fallbackArr) => {
    if (Array.isArray(raw) && raw.length > 0) {
      const v = Number(raw[Math.min(idx, raw.length - 1)]);
      if (Number.isFinite(v) && v >= 0) return v;
    } else if (raw !== undefined && raw !== null && raw !== '') {
      const v = Number(raw);
      if (Number.isFinite(v) && v >= 0) return v;
    }
    return fallbackArr[Math.min(idx, fallbackArr.length - 1)];
  };
  return {
    nextSeason: cur + 1,
    reqDays: pickStep(cfg.reunionCooldownDays, [365, 730]),
    reqMsgs: pickStep(cfg.reunionCooldownMessages, [60, 100]),
    retired: false,
  };
}

/** 前序完结记录回喂裁剪：3 条以内全取，超过 3 条固定取最早 1 条（初遇底色）+ 最近 2 条（当下近况）。 */
export function pickPriorStoryArcs(rows) {
  if (!Array.isArray(rows) || !rows.length) return [];
  if (rows.length <= 3) return rows.slice();
  return [rows[0], rows[rows.length - 2], rows[rows.length - 1]];
}
