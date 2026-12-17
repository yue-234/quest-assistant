// 剧情篇章世界书角色隐形扫描运行时控制器：
// - 通过 TavernHelper.injectPrompts({ position: 'none', should_scan: true }) 在不污染正文的情况下激活已启用世界书角色条目
// - 同步即时生效 + 异步精准提取主/次关键词，带序号与聊天切换防竞态保护

import {
  STORY_ROLE_SCAN_INJECT_ID,
  inspectStoryRoleWorldbook,
  resolveStoryRoleScanTarget,
} from '../storyRoleScan.js';

const WORLDBOOK_SCAN_CACHE_TTL_MS = 30 * 1000;

function makeIdleStatus(supported) {
  return {
    supported: Boolean(supported),
    status: supported ? 'idle' : 'unsupported',
    roleName: '',
    mode: '',
    scanText: '',
    bookName: '',
    entryName: '',
  };
}

export function createStoryRoleScanController(rt, { now = () => Date.now() } = {}) {
  const { host } = rt;
  const cache = new Map();
  let syncSeq = 0;
  let inFlightKey = '';
  let inFlightRefreshKey = '';
  let activeInjectedText = '';
  let lastStatus = makeIdleStatus(Boolean(host.hasPromptInjectionSupport?.()));

  const notifyPanel = (statusObj) => {
    try {
      rt.frame?.contentWindow?.questHelperPanel?.syncStoryRoleScanStatus?.(statusObj);
    } catch {
      /* 忽略未就绪或跨窗口异常 */
    }
  };

  const applyInject = (scanText) => {
    const clean = String(scanText || '').trim();
    if (!clean) {
      const ok = Boolean(host.uninjectScanPrompt?.(STORY_ROLE_SCAN_INJECT_ID));
      if (ok) activeInjectedText = '';
      return false;
    }
    const ok = Boolean(host.injectScanPrompt?.(STORY_ROLE_SCAN_INJECT_ID, clean));
    if (ok) activeInjectedText = clean;
    else if (!activeInjectedText) activeInjectedText = '';
    return ok;
  };

  const clear = ({ resetCache = true } = {}) => {
    syncSeq += 1;
    inFlightKey = '';
    inFlightRefreshKey = '';
    if (resetCache) cache.clear();
    const ok = Boolean(host.uninjectScanPrompt?.(STORY_ROLE_SCAN_INJECT_ID));
    if (ok) activeInjectedText = '';
    const supported = Boolean(host.hasPromptInjectionSupport?.());
    lastStatus = makeIdleStatus(supported);
    notifyPanel(lastStatus);
    return lastStatus;
  };

  const resolveStatSafe = (providedStat) => {
    if (providedStat && typeof providedStat === 'object') return providedStat;
    try {
      return host.readStat?.() || null;
    } catch {
      return null;
    }
  };

  const sync = ({ stat = null, refreshWorldbook = false, skipAsync = false } = {}) => {
    if (rt.stopped) return Promise.resolve(lastStatus);

    const supported = Boolean(host.hasPromptInjectionSupport?.());
    const resolvedStat = resolveStatSafe(stat);
    const chatSnapshot = rt.readHostChat?.() ?? null;
    const eventHooks = rt.readHostEventHooks?.() ?? null;
    const target = resolveStoryRoleScanTarget(resolvedStat, {
      chat: chatSnapshot,
      eventHooks,
    });

    if (!target) {
      syncSeq += 1;
      inFlightKey = '';
      inFlightRefreshKey = '';
      applyInject('');
      lastStatus = makeIdleStatus(supported);
      notifyPanel(lastStatus);
      return Promise.resolve(lastStatus);
    }

    if (!supported) {
      syncSeq += 1;
      inFlightKey = '';
      inFlightRefreshKey = '';
      applyInject('');
      lastStatus = {
        supported: false,
        status: 'unsupported',
        roleName: target.roleName,
        mode: target.mode,
        scanText: '',
        bookName: '',
        entryName: '',
      };
      notifyPanel(lastStatus);
      return Promise.resolve(lastStatus);
    }

    const chatId = String(host.readChatId?.() || '');
    const cacheKey = `${chatId}::${target.roleName}`;
    const curNow = now();
    const cached = !refreshWorldbook ? cache.get(cacheKey) : null;
    const cacheFresh = Boolean(cached && curNow - cached.at < WORLDBOOK_SCAN_CACHE_TTL_MS);

    if (cacheFresh) {
      // 若同角色正在执行手动重检，不递增 syncSeq，避免截断在途重检回包
      if (inFlightRefreshKey !== cacheKey) {
        syncSeq += 1;
        inFlightKey = '';
        inFlightRefreshKey = '';
      }
      const res = cached.result;
      if (res.status === 'disabled') {
        applyInject('');
      } else {
        applyInject(res.scanText || target.roleName);
      }
      lastStatus = { supported: true, mode: target.mode, ...res };
      notifyPanel(lastStatus);
      return Promise.resolve(lastStatus);
    }

    // 缓存已过期时清除陈旧 disabled 项，避免用户刚启用条目后仍被过期缓存阻断；
    // 但手动 refreshWorldbook 重检（含同角色重检在途期间的并发同步）已知 disabled 条目时，绝不抢先兜底注入
    const prevEntry = cache.get(cacheKey) || null;
    const prevCached = prevEntry?.result || null;
    const isSameRecheckInFlight = inFlightRefreshKey === cacheKey;
    const keepDisabledDuringRecheck = Boolean((refreshWorldbook || isSameRecheckInFlight) && prevCached?.status === 'disabled');
    if (cached && !cacheFresh && prevCached?.status === 'disabled' && !isSameRecheckInFlight) {
      cache.delete(cacheKey);
    }

    if (keepDisabledDuringRecheck) {
      applyInject('');
      lastStatus = { supported: true, mode: target.mode, ...prevCached };
    } else {
      const usablePrev = prevCached && prevCached.status !== 'disabled' ? prevCached : null;
      const provisionalText = (usablePrev && usablePrev.scanText) || target.roleName;
      applyInject(provisionalText);
      lastStatus = {
        supported: true,
        status: usablePrev ? usablePrev.status : 'fallback',
        roleName: target.roleName,
        mode: target.mode,
        scanText: provisionalText,
        bookName: usablePrev ? usablePrev.bookName : '',
        entryName: usablePrev ? usablePrev.entryName : '',
      };
    }

    if (skipAsync || typeof host.readActiveWorldbookEntries !== 'function') {
      // 若此前有不同角色的在途异步请求，必须作废以免回包覆盖当前同步写入
      if (inFlightKey && inFlightKey !== cacheKey) {
        syncSeq += 1;
        inFlightKey = '';
        inFlightRefreshKey = '';
      }
      notifyPanel(lastStatus);
      return Promise.resolve(lastStatus);
    }

    const mySeq = ++syncSeq;
    inFlightKey = cacheKey;
    inFlightRefreshKey = refreshWorldbook ? cacheKey : '';
    return Promise.resolve()
      .then(() => host.readActiveWorldbookEntries())
      .then((wb) => {
        if (rt.stopped || mySeq !== syncSeq) return lastStatus;
        inFlightKey = '';
        inFlightRefreshKey = '';
        let inspected;
        if (wb && wb.supported) {
          inspected = inspectStoryRoleWorldbook(target.roleName, wb.bookEntriesList);
        } else {
          inspected = {
            status: 'fallback',
            roleName: target.roleName,
            scanText: target.roleName,
            bookName: '',
            entryName: '',
          };
        }
        cache.set(cacheKey, { result: inspected, at: now() });
        if (inspected.status === 'disabled') {
          applyInject('');
        } else {
          applyInject(inspected.scanText || target.roleName);
        }
        lastStatus = { supported: true, mode: target.mode, ...inspected };
        notifyPanel(lastStatus);
        return lastStatus;
      })
      .catch(() => {
        if (rt.stopped || mySeq !== syncSeq) return lastStatus;
        inFlightKey = '';
        inFlightRefreshKey = '';
        notifyPanel(lastStatus);
        return refreshWorldbook ? { ...lastStatus, failed: true } : lastStatus;
      });
  };

  /** 生成前同步入口（GENERATION_AFTER_COMMANDS）：0ms 同步确保当前隐形扫描串已挂入酒馆扫描器。 */
  const syncBeforeGeneration = () => {
    void sync({ skipAsync: true });
  };

  return {
    sync,
    syncBeforeGeneration,
    clear,
    getStatus: () => ({ ...lastStatus }),
  };
}
