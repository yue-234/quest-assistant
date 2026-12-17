// 双轨对话计数与短周期窗口判定（前后端与世界书唯一真源）。

const toFiniteNum = (v) => {
  if (v === undefined || v === null || typeof v === 'boolean') return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** 判断当前最新可见非系统消息是否为 AI 回复（仅看末条未隐藏发言角色，用于重 roll / 生成中识别）。 */
export function lastNonSystemIsAssistant(chat) {
  if (!Array.isArray(chat) || !chat.length) return null;
  for (let i = chat.length - 1; i >= 0; i -= 1) {
    const m = chat[i];
    if (!m || m.is_system) continue;
    return m.is_user === false;
  }
  return null;
}

/** 统计已被标为 is_system 隐藏但仍为真实玩家发言（is_user === true）的楼层数。 */
export function countHiddenUserMessages(chat) {
  if (!Array.isArray(chat)) return 0;
  let count = 0;
  for (let i = 0; i < chat.length; i += 1) {
    const m = chat[i];
    if (m && m.is_system && m.is_user === true) count += 1;
  }
  return count;
}

/** 短周期轨道：统计排除 is_system 后的当前可见对话条数（显式传入非 chat.length 的数字时尊重调用方指定值）。 */
export function effectiveChatCount(chat, fallbackCount = null) {
  const explicitNum = toFiniteNum(fallbackCount);
  if (Array.isArray(chat) && (explicitNum === null || chat.length === explicitNum)) {
    let count = 0;
    for (let i = 0; i < chat.length; i += 1) {
      const m = chat[i];
      if (m && !m.is_system) count += 1;
    }
    return count;
  }
  return explicitNum;
}

/**
 * 长周期轨道：免疫 is_system 隐藏楼层的对话进度计数（保留 1 轮 ≈ +2 消息数的既有刻度）。
 * 算法：非系统可见消息数 + 已隐藏玩家楼层数 × 2。
 * - 无隐藏玩家楼层时与 effectiveChatCount 数学恒等（零偏差兼容开场白与各类合成数组）；
 * - 记忆压缩插件按轮隐藏旧对话并插入系统摘要楼时，仅按被隐藏的真实玩家楼层等比折算增量，
 *   既不随滚动隐藏冻死，也不被插件插入的 is_user=false 系统卡片虚增。
 * 注：假定被隐藏旧对话以「1 玩家 + 1 AI」成对为主；极少数含多条 Continue AI 的旧轮次在被隐藏后会按 1 轮（+2）折算。
 */
export function progressChatCount(chat, fallbackCount = null, explicitProgress = null) {
  const explicitProg = toFiniteNum(explicitProgress);
  if (explicitProg !== null) return Math.floor(explicitProg);
  if (Array.isArray(chat)) {
    const nonSys = effectiveChatCount(chat) ?? 0;
    const hiddenUser = countHiddenUserMessages(chat);
    return nonSys + hiddenUser * 2;
  }
  const explicitFallback = toFiniteNum(fallbackCount);
  return explicitFallback !== null ? Math.floor(explicitFallback) : null;
}

/** 判定某数值基准在单步推进下是否仍处于同一回合内（<= baseVal 或 +1 且末条非 AI 回复）。 */
export function isWithinSingleTurn(curVal, baseVal, isAssistantTail) {
  if (curVal <= baseVal) return true;
  if (curVal === baseVal + 1) return isAssistantTail !== true;
  return false;
}

/** 综合评估短周期窗口（待重扫 / 仅本次关注方向）的新鲜度与已消费状态。 */
export function evaluateRescanWindow(pending, current = {}) {
  if (!pending || typeof pending !== 'object' || Array.isArray(pending) || !Object.keys(pending).length) {
    return { hasBounds: false, fresh: false, consumed: false };
  }
  const isAssistantTail = typeof current.lastIsAssistant === 'boolean'
    ? current.lastIsAssistant
    : lastNonSystemIsAssistant(current.chat);
  const atCount = toFiniteNum(pending['消息数'] ?? pending.messageCount);
  const nowCount = toFiniteNum(effectiveChatCount(current.chat, current.chatCount));
  const atProg = toFiniteNum(pending['进度'] ?? pending.progress);
  const nowProg = toFiniteNum(progressChatCount(current.chat, null, current.progressCount));
  const atFloor = toFiniteNum(pending['楼层'] ?? pending.floor);
  const nowFloor = toFiniteNum(current.floor);

  const hasCountBound = atCount !== null && nowCount !== null;
  const hasProgBound = atProg !== null && nowProg !== null;
  const hasFloorBound = atFloor !== null && nowFloor !== null;
  const hasAnyDeclaredBound = atCount !== null || atFloor !== null || atProg !== null;

  if (!hasAnyDeclaredBound) {
    return { hasBounds: false, fresh: false, consumed: true };
  }

  // 具备进度锚点时直接以单步推进为准，避免取消隐藏旧楼层时被短周期可见条数误否决
  if (hasProgBound) {
    const fresh = isWithinSingleTurn(nowProg, atProg, isAssistantTail);
    return { hasBounds: true, fresh, consumed: !fresh };
  }

  // 兼容无进度字段的老存档：仅当可见消息数停滞或倒退（发生滚动隐藏）时，才借原始楼层防连环重扫
  if (hasFloorBound && (!hasCountBound || nowCount <= atCount) && !isWithinSingleTurn(nowFloor, atFloor, isAssistantTail)) {
    return { hasBounds: true, fresh: false, consumed: true };
  }

  if (hasCountBound) {
    const fresh = isWithinSingleTurn(nowCount, atCount, isAssistantTail);
    return { hasBounds: true, fresh, consumed: !fresh };
  }
  if (hasFloorBound) {
    const fresh = isWithinSingleTurn(nowFloor, atFloor, isAssistantTail);
    return { hasBounds: true, fresh, consumed: !fresh };
  }
  return { hasBounds: true, fresh: false, consumed: false };
}

/** 一次重扫请求是否仍然新鲜（尚未经过下一轮主模型回复消费）。 */
export function rescanFresh(pending, current = {}) {
  return evaluateRescanWindow(pending, current).fresh;
}

/** 一次重扫请求是否已超过单轮窗口、可以由后台维护清理。 */
export function isRescanWindowConsumed(pending, current = {}) {
  return evaluateRescanWindow(pending, current).consumed;
}

/** 当前是否正处于已预约重扫的回复生成阶段（含流式回复推入占位楼后的短暂过渡期）。 */
export function rescanInFlight(pending, current = {}) {
  if (!current.generating || !pending || typeof pending !== 'object' || Array.isArray(pending) || !Object.keys(pending).length) {
    return false;
  }
  if (rescanFresh(pending, current)) return true;
  const isAssistantTail = typeof current.lastIsAssistant === 'boolean'
    ? current.lastIsAssistant
    : lastNonSystemIsAssistant(current.chat);
  if (isAssistantTail !== true) return false;
  const atCount = toFiniteNum(pending['消息数'] ?? pending.messageCount);
  const nowCount = toFiniteNum(effectiveChatCount(current.chat, current.chatCount));
  if (atCount !== null && nowCount !== null && nowCount > atCount + 2) {
    return false;
  }
  const atProg = toFiniteNum(pending['进度'] ?? pending.progress);
  const nowProg = toFiniteNum(progressChatCount(current.chat, null, current.progressCount));
  if (atProg !== null && nowProg !== null) {
    return nowProg === atProg + 1 || nowProg === atProg + 2;
  }
  if (atCount !== null && nowCount !== null) {
    return nowCount === atCount + 1 || nowCount === atCount + 2;
  }
  const atFloor = toFiniteNum(pending['楼层'] ?? pending.floor);
  const nowFloor = toFiniteNum(current.floor);
  if (atFloor !== null && nowFloor !== null) {
    return nowFloor === atFloor + 1 || nowFloor === atFloor + 2;
  }
  return false;
}

/** 判定当前是否为重扫结果楼的右滑 Swipe 或未弹出尾楼 Regenerate 重试（步进 +1 或 +2，且末条 AI 前紧邻玩家发言）。 */
export function isRescanRerollRetry(pending, current = {}) {
  if (!pending || typeof pending !== 'object' || Array.isArray(pending) || !Object.keys(pending).length) {
    return false;
  }
  const atProg = toFiniteNum(pending['进度'] ?? pending.progress);
  const atCount = toFiniteNum(pending['消息数'] ?? pending.messageCount);
  const atFloor = toFiniteNum(pending['楼层'] ?? pending.floor);
  if (atProg === null && atCount === null && atFloor === null) return false;
  if (!Array.isArray(current.chat) || !current.chat.length) return false;

  let lastAiIdx = -1;
  let prevVisIsUser = false;
  for (let i = current.chat.length - 1; i >= 0; i -= 1) {
    const m = current.chat[i];
    if (!m || m.is_system) continue;
    if (lastAiIdx < 0) {
      if (m.is_user !== false) return false;
      lastAiIdx = i;
    } else {
      prevVisIsUser = m.is_user === true;
      break;
    }
  }
  if (lastAiIdx < 0 || !prevVisIsUser) return false;

  if (atProg !== null) {
    const nowProg = toFiniteNum(progressChatCount(current.chat, null, current.progressCount));
    if (nowProg === null) return false;
    const d = nowProg - atProg;
    return d === 1 || d === 2;
  }
  if (atCount !== null) {
    const nowCount = toFiniteNum(effectiveChatCount(current.chat, current.chatCount));
    if (nowCount === null) return false;
    const d = nowCount - atCount;
    return d === 1 || d === 2;
  }
  if (atFloor !== null) {
    const d = lastAiIdx - atFloor;
    return d === 1 || d === 2;
  }
  return false;
}
