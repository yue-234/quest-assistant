// 设置页版本通道状态读取、远端标签拉取与热切换。

import { SCRIPT_VERSION, WORLDBOOK_VERSION } from '../data.js';
import {
  DEFAULT_SCRIPT_REF,
  PERSIST_NOTICE_KEY,
  buildImportSnippet,
  checkWorldbookCompatibility,
  detectScriptMetaConflict,
  evaluateSettingsUpdateNotice,
  fetchRemoteScriptTags,
  hasNewerScriptVersion,
  normalizeScriptRef,
  parseSemverTag,
  readScriptRef,
  summarizeWorldbookReleaseCompatibility,
  worldbookCompatibilityBadge,
} from '../scriptRef.js';
import * as host from '../host.js';
import { ui, ps, TAG_CHECK_TTL_MS, toast, copyTextToClipboard } from './panelStore.js';
import { el } from '../panelViews.js';
import { BASELINE_SCRIPT_TAG } from '../scriptRef.js';

export function consumePersistNotice() {
  try {
    const raw = host.readStorage(PERSIST_NOTICE_KEY);
    if (!raw) return null;
    host.writeStorage(PERSIST_NOTICE_KEY, '');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.text) return null;
    if (parsed.at && Date.now() - parsed.at > 10 * 60 * 1000) return null;
    return {
      kind: ['ok', 'warn', 'err', 'info'].includes(parsed.kind) ? parsed.kind : 'info',
      text: String(parsed.text),
    };
  } catch {
    return null;
  }
}

export function refreshHostScriptScan() {
  if (typeof ps.app?.scanHostScript === 'function') {
    try {
      ui.hostScriptScan = ps.app.scanHostScript();
      return ui.hostScriptScan;
    } catch {
      /* 忽略 */
    }
  }
  ui.hostScriptScan = null;
  return null;
}

export function getVersionMeta() {
  const fallback = {
    remoteManaged: false,
    offlineBundle: false,
    canSwitchVersion: true,
    scriptVersion: SCRIPT_VERSION,
    worldbookVersion: WORLDBOOK_VERSION,
    defaultRef: DEFAULT_SCRIPT_REF,
    loadedRef: SCRIPT_VERSION,
    loadedOrigin: '',
    overrideRef: readScriptRef(host.readStorage),
    selfBooted: false,
  };
  if (typeof ps.app?.getScriptMeta === 'function') {
    try {
      const meta = ps.app.getScriptMeta();
      if (meta && typeof meta === 'object') return { ...fallback, ...meta };
    } catch {
      /* 退回默认元信息 */
    }
  }
  return fallback;
}

export function syncVersionControls() {
  if (!ps.root) return;
  const meta = getVersionMeta();
  const canSwitch = meta.canSwitchVersion !== false;
  const wbCheck = checkWorldbookCompatibility(ui.worldbookInfo, meta);
  const releaseSummary = summarizeWorldbookReleaseCompatibility(ui.remoteTags, ui.worldbookInfo, meta);
  const hasUpdate = hasNewerScriptVersion(ui.latestTag, meta);
  const updateNotice = evaluateSettingsUpdateNotice({ wbCheck, releaseSummary, meta });
  const showDot = !!updateNotice.showSettingsDot;

  // 同步书签页签上的设置红点（仅阻塞性世界书异常或同线可一键升级补丁时亮红点）
  const settingsTabs = ps.root.querySelectorAll('[data-tab="settings"]');
  settingsTabs.forEach((tabBtn) => {
    tabBtn.classList.toggle('has-update', showDot);
    const tip = showDot ? `设置：${updateNotice.message}` : '任务助手设置';
    tabBtn.setAttribute('title', tip);
  });

  // 同步卡片内版本行、状态徽章与唯一动作按钮（合并冗余文案，消除重复）
  const scriptConflict = detectScriptMetaConflict(meta);
  const metaEl = ps.root.querySelector('.qh-setting-ver-meta');
  if (metaEl) {
    if (scriptConflict.conflict) {
      const refHint = scriptConflict.reason === 'ref_version_mismatch' && scriptConflict.reportedRef
        ? `，加载器标注 ${scriptConflict.reportedRef}`
        : '';
      metaEl.textContent = `实际运行：${meta.scriptVersion}（检测到重复脚本或版本冲突${refHint}）`;
    } else if (meta.offlineBundle) {
      const tempSuffix = meta.selfBooted ? ` · 本次预览 ${meta.loadedRef}` : '';
      metaEl.textContent = `当前脚本：${meta.scriptVersion}（本地离线版${tempSuffix}，热切仅本会话生效）`;
    } else if (meta.remoteManaged || meta.selfBooted) {
      const originLabel = meta.loadedOrigin ? meta.loadedOrigin.replace(/^https?:\/\//, '') : 'jsDelivr';
      const isPinned = Boolean(meta.overrideRef || parseSemverTag(meta.loadedRef));
      const customTag = isPinned ? ' · 已固定版本' : ' · 默认同步最新';
      const loadedParsed = parseSemverTag(meta.loadedRef);
      const scriptParsed = parseSemverTag(meta.scriptVersion);
      const sameVer = Boolean(
        loadedParsed && scriptParsed
        && loadedParsed.major === scriptParsed.major
        && loadedParsed.minor === scriptParsed.minor
        && loadedParsed.patch === scriptParsed.patch
        && loadedParsed.pre === scriptParsed.pre,
      );
      const verTail = meta.scriptVersion && !sameVer && meta.loadedRef !== meta.scriptVersion
        ? `（${meta.scriptVersion}）`
        : '';
      metaEl.textContent = `当前加载：${meta.loadedRef}${verTail}${customTag}（${originLabel}）`;
    } else {
      metaEl.textContent = `当前脚本：${meta.scriptVersion}（直链 / 本地脚本）`;
    }
  }

  const input = ps.root.querySelector('.qh-setting-ver-input');
  if (input && !ui.switchingRef && ps.root.ownerDocument.activeElement !== input && ui.verDraftText === null) {
    input.value = meta.overrideRef || meta.loadedRef || meta.defaultRef;
  }
  if (input) input.readOnly = !!ui.switchingRef;

  const datalist = ps.root.querySelector('#qh-setting-ver-list');
  if (datalist) {
    const candidates = [];
    const pushCand = (val, label) => {
      const norm = normalizeScriptRef(val);
      if (!norm || candidates.some((c) => c.value === norm)) return;
      candidates.push({ value: norm, label });
    };
    if (releaseSummary.compatibleScriptVersion) {
      pushCand(releaseSummary.compatibleScriptVersion, '适配当前世界书最新');
    }
    pushCand(meta.defaultRef || DEFAULT_SCRIPT_REF, '默认追踪分支');
    if (Array.isArray(ui.remoteTags)) {
      for (const tag of ui.remoteTags.slice(0, 12)) {
        pushCand(tag, '');
      }
    }
    pushCand('main', '正式主分支');
    pushCand(BASELINE_SCRIPT_TAG, '基线版本');
    datalist.innerHTML = '';
    for (const item of candidates) {
      const opt = el('option', null, null, { value: item.value });
      if (item.label) opt.textContent = item.label;
      datalist.append(opt);
    }
  }

  const applyBtn = ps.root.querySelector('.qh-setting-ver-apply');
  if (applyBtn) {
    applyBtn.disabled = !!ui.switchingRef || !canSwitch;
    applyBtn.textContent = ui.switchingRef ? '切换中…' : '切换版本';
  }

  const checkBtn = ps.root.querySelector('.qh-setting-ver-check');
  if (checkBtn) {
    const checking = ui.latestTagState === 'loading';
    checkBtn.disabled = checking || !!ui.switchingRef;
    checkBtn.textContent = checking ? '检查中…' : '检查更新';
  }

  const advToggleBtn = ps.root.querySelector('.qh-setting-ver-adv-toggle');
  const advBody = ps.root.querySelector('.qh-setting-ver-adv-body');
  if (advToggleBtn) {
    advToggleBtn.setAttribute('aria-expanded', ui.verAdvancedOpen ? 'true' : 'false');
    advToggleBtn.textContent = ui.verAdvancedOpen
      ? '▾ 收起手动切换与高级工具'
      : '▸ 手动切换指定版本 / 高级工具';
  }
  if (advBody) {
    advBody.hidden = !ui.verAdvancedOpen;
  }

  const actionsRow = ps.root.querySelector('.qh-setting-ver-actions');
  const persistBtn = ps.root.querySelector('.qh-setting-ver-persist');
  if (persistBtn) {
    const scan = ui.hostScriptScan;
    const desiredRef = normalizeScriptRef(meta.overrideRef || (meta.selfBooted ? meta.loadedRef : '') || meta.scriptVersion);
    const showPersist = Boolean(
      !meta.offlineBundle
      && scan?.canPersist
      && desiredRef
      && parseSemverTag(desiredRef)
      && desiredRef !== scan.currentRef
      && typeof ps.app?.persistHostScript === 'function',
    );
    if (showPersist) {
      persistBtn.hidden = false;
      persistBtn.disabled = !!ui.persistingHost || !!ui.switchingRef;
      persistBtn.dataset.ref = desiredRef;
      persistBtn.textContent = ui.persistingHost ? '固定中…' : `将 ${desiredRef} 固定到酒馆脚本`;
    } else {
      persistBtn.hidden = true;
      persistBtn.dataset.ref = '';
    }
    if (actionsRow) actionsRow.hidden = !showPersist;
  }

  const feedbackEl = ps.root.querySelector('.qh-setting-ver-feedback');
  if (feedbackEl) {
    feedbackEl.classList.remove('is-ok', 'is-warn', 'is-err', 'is-info');
    if (ui.verNotice && ui.verNotice.text) {
      feedbackEl.hidden = false;
      feedbackEl.classList.add(`is-${ui.verNotice.kind || 'info'}`);
      feedbackEl.textContent = ui.verNotice.text;
    } else if (updateNotice.kind === 'worldbook_update' || updateNotice.kind === 'offline_newer') {
      feedbackEl.hidden = false;
      feedbackEl.classList.add('is-warn');
      feedbackEl.textContent = updateNotice.message;
    } else {
      feedbackEl.hidden = true;
      feedbackEl.textContent = '';
    }
  }

  const wbVerEl = ps.root.querySelector('.qh-setting-wb-ver');
  const wbBadgeEl = ps.root.querySelector('.qh-setting-wb-badge');
  const wbCompatRow = ps.root.querySelector('.qh-setting-wb-compat-row');
  const wbCompatEl = ps.root.querySelector('.qh-setting-wb-compat');
  const wbCompatBtn = ps.root.querySelector('.qh-setting-wb-compat-btn');
  const wbSubEl = ps.root.querySelector('.qh-setting-wb-sub');
  if (wbVerEl) {
    if (ui.worldbookState === 'loading' && !ui.worldbookInfo) {
      wbVerEl.textContent = '当前世界书：检测中…';
    } else if (wbCheck.worldbookVersion) {
      if (ui.latestTagState === 'loading' && !releaseSummary.latestWorldbookVersion) {
        wbVerEl.textContent = `当前世界书：${wbCheck.worldbookVersion}（检测中…）`;
      } else if (releaseSummary.latestWorldbookVersion) {
        wbVerEl.textContent = releaseSummary.hasWorldbookUpdate
          ? `当前世界书：${wbCheck.worldbookVersion}（最新：${releaseSummary.latestWorldbookVersion}）`
          : `当前世界书：${wbCheck.worldbookVersion}（已最新）`;
      } else {
        wbVerEl.textContent = `当前世界书：${wbCheck.worldbookVersion}`;
      }
    } else if (ui.worldbookInfo?.found && !ui.worldbookInfo.enabled) {
      wbVerEl.textContent = '当前世界书：未启用';
    } else if (ui.worldbookInfo?.found) {
      wbVerEl.textContent = '当前世界书：未标注';
    } else {
      wbVerEl.textContent = '当前世界书：未检测到';
    }
  }
  if (wbBadgeEl) {
    wbBadgeEl.classList.remove('is-ok', 'is-warn', 'is-muted');
    const badge = worldbookCompatibilityBadge(wbCheck, ui.worldbookInfo, {
      loading: ui.worldbookState === 'loading' && !ui.worldbookInfo,
    });
    wbBadgeEl.textContent = badge.text;
    wbBadgeEl.classList.add(`is-${badge.tone}`);
  }
  let compatActionRef = '';
  const canHotSwitch = canSwitch && typeof ps.app?.onScriptRefChange === 'function';
  if (wbCompatRow && wbCompatEl) {
    if (!wbCheck.worldbookVersion) {
      wbCompatRow.hidden = true;
      if (wbCompatBtn) wbCompatBtn.hidden = true;
    } else {
      const compatVer = releaseSummary.compatibleScriptVersion;
      let actionLabel = '';
      let showCompatRow = true;

      wbCompatEl.classList.remove('is-ok', 'is-action', 'is-warn', 'is-muted');

      if (wbCheck.status === 'script_duplicate') {
        wbCompatEl.textContent = '适配前端：请先在酒馆脚本助手中关闭多余重复脚本并刷新页面';
        wbCompatEl.classList.add('is-warn');
      } else if (ui.latestTagState === 'loading' && !ui.remoteTags.length) {
        wbCompatEl.textContent = '适配前端：查询中…';
        wbCompatEl.classList.add('is-muted');
      } else if (wbCheck.status === 'mismatch' && ui.worldbookInfo?.versionConflict) {
        wbCompatEl.textContent = compatVer
          ? `适配前端：${compatVer}（世界书存在多版本条目冲突，请先统一）`
          : '适配前端：请先统一多版本条目冲突';
        wbCompatEl.classList.add('is-warn');
      } else if (compatVer) {
        if (releaseSummary.hasCompatibleScriptUpdate) {
          if (updateNotice.kind === 'compatible_patch') {
            wbCompatEl.textContent = `发现配套新补丁：${compatVer}（无需重导世界书）`;
            wbCompatEl.classList.add('is-action');
            compatActionRef = compatVer;
            actionLabel = `一键更新至 ${compatVer}`;
          } else {
            wbCompatEl.textContent = `适配当前最新前端：${compatVer}（可更新）`;
            wbCompatEl.classList.add('is-action');
            compatActionRef = compatVer;
            actionLabel = `切至 ${compatVer}`;
          }
        } else if (wbCheck.status === 'mismatch' && wbCheck.mismatchDirection === 'worldbook_outdated') {
          wbCompatEl.textContent = `适配当前最新前端：${compatVer}（当前脚本版本过高）`;
          wbCompatEl.classList.add('is-warn');
          compatActionRef = compatVer;
          actionLabel = `切回 ${compatVer}`;
        } else if (wbCheck.status === 'mismatch') {
          wbCompatEl.textContent = `适配当前最新前端：${compatVer}（版本不匹配）`;
          wbCompatEl.classList.add('is-warn');
        } else if (ui.latestTagState === 'error') {
          if (ui.verNotice?.transientCheck && ui.verNotice?.kind === 'err') {
            showCompatRow = false;
          } else {
            wbCompatEl.textContent = '适配前端：沿用最近检查缓存（本次未连通远端）';
            wbCompatEl.classList.add('is-muted');
          }
        } else {
          // 正常匹配且当前线已最新时不额外占行复读
          showCompatRow = false;
        }
      } else if (ui.latestTagState === 'error' && wbCheck.mismatchDirection !== 'script_outdated') {
        if (ui.verNotice?.transientCheck && ui.verNotice?.kind === 'err') {
          showCompatRow = false;
        } else {
          wbCompatEl.textContent = '适配前端：暂未获取远端版本';
          wbCompatEl.classList.add('is-muted');
        }
      } else if (wbCheck.mismatchDirection === 'script_outdated') {
        const wbTarget = parseSemverTag(wbCheck.worldbookVersion) ? wbCheck.worldbookVersion : '';
        wbCompatEl.textContent = wbTarget
          ? `适配前端：需要 ${wbTarget} 配套脚本`
          : '适配前端：需要配套新版本脚本';
        wbCompatEl.classList.add('is-warn');
        if (wbTarget) {
          compatActionRef = wbTarget;
          actionLabel = `切至 ${wbTarget}`;
        }
      } else if (wbCheck.status === 'matched' && !releaseSummary.hasWorldbookUpdate) {
        // 正在运行与世界书完全匹配的测试版/未发版构建且远端无更新世界书时，不误报「建议升级到更旧正式版」
        showCompatRow = false;
      } else {
        wbCompatEl.textContent = releaseSummary.latestWorldbookVersion
          ? `暂无更高兼容前端（建议升级世界书至 ${releaseSummary.latestWorldbookVersion}）`
          : '暂无更高兼容前端';
        wbCompatEl.classList.add('is-warn');
      }

      wbCompatRow.hidden = !showCompatRow;
      if (wbCompatBtn) {
        if (showCompatRow && compatActionRef && canHotSwitch) {
          wbCompatBtn.hidden = false;
          wbCompatBtn.disabled = !!ui.switchingRef;
          wbCompatBtn.dataset.ref = compatActionRef;
          wbCompatBtn.textContent = ui.switchingRef ? '切换中…' : actionLabel;
        } else {
          wbCompatBtn.hidden = true;
          wbCompatBtn.dataset.ref = '';
        }
      }
    }
  }
  if (wbSubEl) {
    if (wbCheck.mismatch || wbCheck.status === 'version_unannotated') {
      wbSubEl.textContent = wbCheck.mismatchDirection === 'script_outdated' && compatActionRef && canHotSwitch
        ? `世界书 ${wbCheck.worldbookVersion} 高于当前脚本 ${wbCheck.scriptVersion || '未知'}，点击上方按钮即可升级`
        : wbCheck.message;
      wbSubEl.classList.add('is-warn');
    } else {
      wbSubEl.classList.remove('is-warn');
      if (ui.worldbookInfo?.found) {
        const bookSuffix = ui.worldbookInfo.bookName ? `（${ui.worldbookInfo.bookName}）` : '';
        if (ui.worldbookInfo.dualMode) {
          const titleLines = Array.isArray(ui.worldbookInfo.titles) && ui.worldbookInfo.titles.length
            ? ui.worldbookInfo.titles.map((t) => `· ${t}`).join('\n')
            : `· ${ui.worldbookInfo.title || '任务助手'}`;
          wbSubEl.textContent = `当前识别双条目${bookSuffix}：\n${titleLines}`;
        } else {
          wbSubEl.textContent = `当前识别条目：${ui.worldbookInfo.title || '任务助手'}${bookSuffix}`;
        }
      } else {
        wbSubEl.textContent = wbCheck.message;
      }
    }
  }
}

export async function refreshWorldbookStatus() {
  if (ps.worldbookFetchPromise) return ps.worldbookFetchPromise;
  const reqSeq = ++ps.worldbookFetchSeq;
  const startChatId = host.readChatId?.() || '';
  ui.worldbookState = 'loading';
  syncVersionControls();
  ps.worldbookFetchPromise = (async () => {
    try {
      const info = await host.readActiveWorldbookInfo();
      if (reqSeq !== ps.worldbookFetchSeq || (startChatId && (host.readChatId?.() || '') !== startChatId)) {
        if (!ui.worldbookInfo) ui.worldbookState = 'idle';
        return;
      }
      ui.worldbookInfo = info;
      ui.worldbookState = 'ready';
    } catch {
      if (reqSeq !== ps.worldbookFetchSeq) {
        if (!ui.worldbookInfo) ui.worldbookState = 'idle';
        return;
      }
      ui.worldbookInfo = { supported: false, found: false, enabled: false, version: '', title: '', bookName: '' };
      ui.worldbookState = 'ready';
    } finally {
      if (reqSeq === ps.worldbookFetchSeq) {
        ps.worldbookFetchPromise = null;
        syncVersionControls();
      }
    }
  })();
  return ps.worldbookFetchPromise;
}

export async function refreshLatestTag({ force = false, notifyResult = false } = {}) {
  const ttl = ui.latestTagState === 'error' ? 15000 : TAG_CHECK_TTL_MS;
  if (!force && ui.latestCheckedAt && Date.now() - ui.latestCheckedAt < ttl) {
    return;
  }
  if (ps.tagFetchPromise) return ps.tagFetchPromise;
  ui.latestTagState = 'loading';
  syncVersionControls();
  ps.tagFetchPromise = (async () => {
    try {
      const tags = await fetchRemoteScriptTags(globalThis.fetch);
      if (tags.length > 0) {
        ui.remoteTags = tags;
        ui.latestTag = tags[0] || '';
        ui.latestTagState = 'ready';
        if (ui.verNotice?.transientCheck) ui.verNotice = null;
      } else {
        ui.latestTagState = 'error';
      }
      ui.latestCheckedAt = Date.now();
      if (notifyResult) {
        if (tags.length > 0 && ui.latestTag) {
          const metaNow = getVersionMeta();
          const hasUpdateNow = hasNewerScriptVersion(ui.latestTag, metaNow);
          toast(
            hasUpdateNow
              ? `发现远端新版 ${ui.latestTag}`
              : `当前已是最新版（远端最新：${ui.latestTag}）`,
            'ok',
          );
        } else {
          ui.verNotice = {
            kind: 'err',
            transientCheck: true,
            text: '检查更新失败：暂未能连通 GitHub 或 CDN 节点，请稍后重试',
          };
          toast('检查更新失败，请稍后重试', 'err');
        }
      }
    } catch {
      ui.latestTagState = 'error';
      ui.latestCheckedAt = Date.now();
      if (notifyResult) {
        ui.verNotice = {
          kind: 'err',
          transientCheck: true,
          text: '检查更新失败：暂未能连通 GitHub 或 CDN 节点，请稍后重试',
        };
        toast('检查更新失败，请稍后重试', 'err');
      }
    } finally {
      ps.tagFetchPromise = null;
      syncVersionControls();
    }
  })();
  return ps.tagFetchPromise;
}

export async function copyImportSnippetForRef(rawRef) {
  const meta = getVersionMeta();
  const targetRef = normalizeScriptRef(rawRef)
    || normalizeScriptRef(meta.overrideRef)
    || normalizeScriptRef(meta.loadedRef)
    || normalizeScriptRef(meta.scriptVersion)
    || meta.defaultRef
    || DEFAULT_SCRIPT_REF;
  const snippet = buildImportSnippet(targetRef);
  const ok = (await copyTextToClipboard(snippet)) || (await host.copyToClipboard?.(snippet));
  if (ok) {
    ui.verNotice = { kind: 'ok', text: `已复制 ${targetRef} 的单行 import 代码` };
    toast(`已复制 ${targetRef} 导入代码`, 'ok');
  } else {
    ui.verNotice = { kind: 'err', text: '复制失败，请检查浏览器剪贴板权限' };
    toast('复制失败，请手动复制', 'err');
  }
  syncVersionControls();
}

export async function persistScriptRefToHost(rawRef) {
  if (ui.persistingHost || typeof ps.app?.persistHostScript !== 'function') return;
  const targetRef = normalizeScriptRef(rawRef);
  if (!targetRef) return;
  ui.persistingHost = true;
  syncVersionControls();
  try {
    // 写库会触发宿主重建脚本 iframe，写库前先预留持久化回执并关闭弹窗防止死遮罩
    try {
      host.writeStorage(
        PERSIST_NOTICE_KEY,
        JSON.stringify({ kind: 'ok', text: `已将 ${targetRef} 固定到酒馆脚本`, at: Date.now() }),
      );
    } catch {
      /* 忽略存储异常 */
    }
    ps.app.close();
    const res = await ps.app.persistHostScript(targetRef);
    if (res && res.ok) {
      try {
        host.writeStorage(
          PERSIST_NOTICE_KEY,
          JSON.stringify({ kind: 'ok', text: res.message, at: Date.now() }),
        );
      } catch {
        /* 忽略 */
      }
      host.toast(res.message || `已将 ${targetRef} 固定到酒馆脚本`, 'ok');
    } else {
      const errMsg = res?.message || '固定到酒馆脚本失败，请尝试复制 import 代码手动更新';
      try {
        host.writeStorage(
          PERSIST_NOTICE_KEY,
          JSON.stringify({ kind: 'err', text: errMsg, at: Date.now() }),
        );
      } catch {
        /* 忽略 */
      }
      host.toast(errMsg, 'error');
    }
  } finally {
    ui.persistingHost = false;
    refreshHostScriptScan();
    syncVersionControls();
  }
}

export async function applyScriptRef(rawRef) {
  if (ui.switchingRef) return;
  const meta = getVersionMeta();
  if (meta.canSwitchVersion === false || typeof ps.app?.onScriptRefChange !== 'function') {
    toast('当前运行环境暂不支持热切换版本', 'warn');
    return;
  }
  const normalized = normalizeScriptRef(rawRef);
  if (!normalized) {
    toast('请输入有效的版本号（如 v2.0.3 或 main）', 'err');
    return;
  }
  const defaultRef = meta.defaultRef || DEFAULT_SCRIPT_REF;
  const targetRef = normalized;
  if (
    targetRef === meta.loadedRef
    && (normalized === meta.overrideRef || (targetRef === defaultRef && !meta.overrideRef))
  ) {
    ui.verNotice = { kind: 'info', text: `当前已处于版本 ${targetRef}` };
    toast(`当前已处于版本 ${targetRef}`, 'info');
    syncVersionControls();
    return;
  }

  ui.switchingRef = true;
  ui.verNotice = { kind: 'info', text: `正在拉取并切换到 ${targetRef}…` };
  syncVersionControls();
  try {
    await ps.app.onScriptRefChange(normalized, { returnTab: 'settings' });
    ui.verDraftText = null;
    ui.verNotice = { kind: 'ok', text: `已切换至版本 ${targetRef}` };
    host.toast(`已切换至版本 ${targetRef}`, 'ok');
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    ui.verNotice = { kind: 'err', text: `切换版本 ${targetRef} 失败：${msg}` };
    toast(`切换版本 ${targetRef} 失败：${msg}`, 'err');
  } finally {
    ui.switchingRef = false;
    refreshHostScriptScan();
    syncVersionControls();
  }
}
ps._syncVersionControlsFn = syncVersionControls;
ps._refreshWorldbookStatusFn = refreshWorldbookStatus;
ps._refreshLatestTagFn = refreshLatestTag;

