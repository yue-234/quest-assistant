// 远程脚本版本号（Git Ref）配置与实时最新版本查询工具。

import {
  DEFAULT_SCRIPT_REF,
  BASELINE_SCRIPT_TAG,
  SCRIPT_REF_KEY,
  CDN_ORIGIN_KEY,
  PERSIST_NOTICE_KEY,
  SCRIPT_REPO,
  SCRIPT_ASSET_PATH,
  CDN_ORIGINS,
  JSDELIVR_VERSIONS_URL,
  GITHUB_TAGS_URL,
} from '../shared/cdn.js';

export {
  DEFAULT_SCRIPT_REF,
  BASELINE_SCRIPT_TAG,
  SCRIPT_REF_KEY,
  CDN_ORIGIN_KEY,
  PERSIST_NOTICE_KEY,
  SCRIPT_REPO,
  SCRIPT_ASSET_PATH,
  CDN_ORIGINS,
  JSDELIVR_VERSIONS_URL,
  GITHUB_TAGS_URL,
};

/** 校验并归一化版本号/分支名（支持去掉前导 @；空或非法输入返回空字符串）。 */
export function normalizeScriptRef(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^@+/, '');
  if (!cleaned) return '';
  if (
    cleaned.length > 64
    || cleaned.includes('..')
    || /^[+/.-]|[+/.-]$/.test(cleaned)
  ) {
    return '';
  }
  return /^[A-Za-z0-9._/+-]+$/.test(cleaned) ? cleaned : '';
}

/** 解析语义化版本号（支持可选 v 前缀、-pre 预发布与本地约定 +dev 后缀），非数字版本返回 null。 */
export function parseSemverTag(tag) {
  const m = String(tag ?? '').trim().match(
    /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([A-Za-z0-9.]+))?(?:\+([A-Za-z0-9.]+))?$/i,
  );
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2] ?? 0),
    patch: Number(m[3] ?? 0),
    pre: m[4] || '',
    build: m[5] || '',
  };
}

function comparePreRelease(preA, preB) {
  const partsA = String(preA || '').split('.').filter(Boolean);
  const partsB = String(preB || '').split('.').filter(Boolean);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i += 1) {
    const a = partsA[i];
    const b = partsB[i];
    if (a === undefined) return 1; // 段数少者版本较旧（降序返回正数）
    if (b === undefined) return -1;
    const numA = /^\d+$/.test(a);
    const numB = /^\d+$/.test(b);
    if (numA && numB) {
      const diff = Number(b) - Number(a);
      if (diff !== 0) return diff;
    } else if (numA !== numB) {
      return numA ? 1 : -1; // SemVer: 数字段优先级低于字母段
    } else if (a !== b) {
      return b.localeCompare(a);
    }
  }
  return 0;
}

/** 比较两个版本 Tag，降序排列时返回负数表示 a 新于 b（本地约定：vX.Y.Z < vX.Y.Z+dev < vX.Y.(Z+1)）。 */
export function compareSemverTags(a, b) {
  const pa = parseSemverTag(a);
  const pb = parseSemverTag(b);
  if (pa && pb) {
    if (pa.major !== pb.major) return pb.major - pa.major;
    if (pa.minor !== pb.minor) return pb.minor - pa.minor;
    if (pa.patch !== pb.patch) return pb.patch - pa.patch;
    if (pa.pre !== pb.pre) {
      if (!pa.pre) return -1;
      if (!pb.pre) return 1;
      const preDiff = comparePreRelease(pa.pre, pb.pre);
      if (preDiff !== 0) return preDiff;
    }
    if (pa.build !== pb.build) {
      if (pa.build && !pb.build) return -1;
      if (!pa.build && pb.build) return 1;
      return pb.build.localeCompare(pa.build);
    }
    return 0;
  }
  if (pa) return -1;
  if (pb) return 1;
  return String(b ?? '').localeCompare(String(a ?? ''));
}

function resolveCurrentScriptVersion(meta = {}) {
  const scriptVersion = normalizeScriptRef(meta?.scriptVersion);
  if (meta?.runtimeVerified && scriptVersion) {
    return scriptVersion;
  }
  const loadedRef = normalizeScriptRef(meta?.loadedRef);
  return (!loadedRef || !parseSemverTag(loadedRef)) ? scriptVersion : loadedRef;
}

/** 检测当前运行时是否存在重复脚本共存、离线/远程混开或加载器宣称版本与实际代码版本不符。 */
export function detectScriptMetaConflict(meta = {}) {
  if (!meta || typeof meta !== 'object') {
    return { conflict: false, reason: '', actualVersion: '', reportedRef: '', prevVersion: '', message: '' };
  }
  const actualRaw = normalizeScriptRef(meta.scriptVersion);
  const actualVersion = extractVersionFromText(actualRaw) || actualRaw;
  const reportedRef = normalizeScriptRef(meta.loadedRef);
  const prevVersion = normalizeScriptRef(meta.duplicatePrevVersion);

  if (meta.dualLoaderConflict) {
    return {
      conflict: true,
      reason: 'dual_loader',
      actualVersion,
      reportedRef,
      prevVersion,
      message: `检测到同时启用了远程自动更新脚本与本地离线版脚本（当前实际运行 ${actualVersion || '未知'}），请在酒馆脚本助手中关闭多余副本后刷新页面`,
    };
  }

  if (meta.duplicateScriptDetected) {
    const prevPart = prevVersion && prevVersion !== actualVersion
      ? `（先前实例 ${prevVersion}，当前接管 ${actualVersion || '未知'}）`
      : (actualVersion ? `（当前运行 ${actualVersion}）` : '');
    return {
      conflict: true,
      reason: 'duplicate_instance',
      actualVersion,
      reportedRef,
      prevVersion,
      message: `检测到同时启用了多份任务助手脚本${prevPart}，请在酒馆脚本助手中关闭重复或旧版脚本仅保留一份后刷新页面`,
    };
  }

  if (meta.runtimeVerified && actualVersion && reportedRef) {
    const actualParsed = parseSemverTag(actualVersion);
    const refParsed = parseSemverTag(reportedRef);
    if (
      actualParsed
      && refParsed
      && (
        actualParsed.major !== refParsed.major
        || actualParsed.minor !== refParsed.minor
        || actualParsed.patch !== refParsed.patch
        || actualParsed.pre !== refParsed.pre
      )
    ) {
      return {
        conflict: true,
        reason: 'ref_version_mismatch',
        actualVersion,
        reportedRef,
        prevVersion,
        message: `检测到实际运行脚本（${actualVersion}）与加载器标注版本（${reportedRef}）不符，请检查酒馆脚本助手中是否启用了重复旧版脚本或残留缓存，清理后刷新页面`,
      };
    }
  }

  return { conflict: false, reason: '', actualVersion, reportedRef, prevVersion, message: '' };
}

/** 判断远端最新 Tag 是否严格高于当前运行版本。 */
export function hasNewerScriptVersion(latestTag, meta = {}) {
  const latest = normalizeScriptRef(latestTag);
  if (!latest) return false;
  const current = resolveCurrentScriptVersion(meta);
  if (!current) return false;
  return compareSemverTags(latest, current) < 0;
}

/** 从文本（如世界书子标题 "任务助手v1.4.4"）中提取并归一化版本号（vX.Y.Z）。 */
export function extractVersionFromText(text) {
  const matches = [...String(text ?? '').matchAll(/(?:^|[^a-zA-Z0-9_.])v?(\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9.]+)?(?:\+[a-zA-Z0-9.]+)?)(?=$|[^a-zA-Z0-9_.+-])/gi)];
  if (!matches.length) return '';
  return `v${matches[matches.length - 1][1]}`;
}

/** 从打包脚本前 2KB 头部注释中精确提取 // @version 标注。 */
export function extractScriptHeaderVersion(code) {
  const head = String(code ?? '').slice(0, 2048);
  const m = head.match(/^\s*(?:\/\/|\*)\s*@version\s+(v?\d+\.\d+(?:\.\d+)?(?:-[A-Za-z0-9.]+)?(?:\+[A-Za-z0-9.]+)?)\b/im);
  if (!m) return '';
  const raw = m[1];
  return raw.startsWith('v') || raw.startsWith('V') ? `v${raw.slice(1)}` : `v${raw}`;
}

/** 判断加载目标是否为可变分支名（如 main / dev），非 Semver Tag 与非 Commit SHA。 */
export function isMutableScriptRef(ref) {
  const cleaned = normalizeScriptRef(ref);
  if (!cleaned) return true;
  if (/^[0-9a-f]{7,40}$/i.test(cleaned)) return false;
  return !parseSemverTag(cleaned);
}

function isLikelyHtmlPayload(text) {
  const head = String(text ?? '').trimStart().slice(0, 256).toLowerCase();
  return head.startsWith('<') && (head.includes('<!doctype') || head.includes('<html') || head.includes('<head') || head.includes('<body'));
}

/** 按 ref 类型构建 CDN 尝试顺序：可变分支避开 gcore/testingcf 脏缓存，不可变 Tag/SHA 四节点全开。 */
export function buildCandidateScriptOrigins(ref, savedOrigin = '') {
  const mutable = isMutableScriptRef(ref);
  const baseOrigins = mutable
    ? CDN_ORIGINS.filter((o) => o !== 'https://gcore.jsdelivr.net')
    : CDN_ORIGINS.slice();
  const skipSaved = savedOrigin === 'https://testingcf.jsdelivr.net'
    || (mutable && savedOrigin === 'https://gcore.jsdelivr.net');
  if (savedOrigin && !skipSaved && baseOrigins.includes(savedOrigin)) {
    return [savedOrigin, ...baseOrigins.filter((o) => o !== savedOrigin)];
  }
  return baseOrigins;
}

/** 根据发版约定推算指定前端版本号配套的世界书基准版本。 */
export function resolveWorldbookVersionForScript(scriptVer) {
  const ver = extractVersionFromText(scriptVer) || normalizeScriptRef(scriptVer);
  const parsed = parseSemverTag(ver);
  if (!parsed) return '';
  if (parsed.major === 2 && parsed.minor === 0) {
    return parsed.patch >= 3 ? 'v2.0.3' : 'v2.0.0';
  }
  if (parsed.major >= 3 || (parsed.major === 2 && parsed.minor >= 1)) {
    return `v${parsed.major}.${parsed.minor}.0`;
  }
  return `v${parsed.major}.${parsed.minor}.${parsed.patch}`;
}

/** 判断一条世界书条目是否属于「任务助手」（避免主世界书备忘、分组标题、说明条目或其他双 [mvu_plot] 第三方世界书误判）。 */
export function isQuestAssistantEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const content = String(entry.content ?? '');
  const title = String(entry.name ?? entry.comment ?? '').trim();
  const hasMetaHeader = /\/\/\s*@role\s+(?:plot|update|all)\b/i.test(content)
    || /const\s+_wbRole\s*=\s*['"](?:plot|update|all)['"]/.test(content)
    || /\/\/\s*@version\b/i.test(content);
  const hasOwnAnchor = content.includes('/事件/任务情报板')
    || content.includes('独立任务助手世界书条目');
  const hasProtocolMarkup = content.includes('<任务情报板变量更新协议>')
    || content.includes('<任务情报板当前状态>')
    || content.includes('任务情报板变量更新规则')
    || (content.includes('<任务情报板>') && content.includes('</任务情报板>'));
  const isExternalHookEntry = content.includes('qa_event_hooks')
    && !content.includes('独立任务助手世界书条目')
    && !hasProtocolMarkup;

  if (hasProtocolMarkup || (hasMetaHeader && hasOwnAnchor && !isExternalHookEntry)) {
    return true;
  }

  // 兼容极早期无元信息头的单条目：仅凭标题或仓库链接不再无条件命中，须同时包含核心路径/身份锚点
  // 并排除仅注册 qa_event_hooks 的外部事件链联动条目，避免说明、备忘、分组分隔符与第三方扩展误报混用
  const hasTitleHint = title.includes('任务助手')
    || (/\[(?:mvu_plot|mvu_update)\]/i.test(title) && title.includes('任务情报板'));
  return hasTitleHint && hasOwnAnchor && !isExternalHookEntry;
}

function formatEntryRef(item, { showVersion = false } = {}) {
  const title = String(item?.title || '').trim() || '未命名条目';
  const bookName = String(item?.bookName || '').trim();
  const base = bookName ? `《${bookName}》中的「${title}」` : `「${title}」`;
  if (showVersion && item?.version) {
    const titleVer = extractVersionFromText(title);
    const sameVerInTitle = Boolean(titleVer && compareSemverTags(titleVer, item.version) === 0);
    if (!sameVerInTitle) return `${base}[${item.version}]`;
  }
  return base;
}

function formatEntryRefList(list = [], { max = 3, showVersion = false } = {}) {
  if (!Array.isArray(list) || list.length === 0) return '';
  const shown = list.slice(0, max).map((item) => formatEntryRef(item, { showVersion }));
  return list.length > max ? `${shown.join('、')} 等 ${list.length} 项` : shown.join('、');
}

function extractEntryContentVersion(content) {
  const m = String(content ?? '').match(/\/\/\s*@version\s+([^\s\r\n]+)/i);
  return m ? extractVersionFromText(m[1]) : '';
}

function detectEntryRole(entry) {
  const title = String(entry?.name ?? entry?.comment ?? '').trim();
  const content = String(entry?.content ?? '');
  const hasPlotTag = /\[mvu_plot\]/i.test(title);
  const hasUpdateTag = /\[mvu_update\]/i.test(title);
  const hasPlotMarkup = content.includes('<任务情报板>') || content.includes('推进规则:');
  const hasUpdateMarkup = content.includes('<任务情报板变量更新协议>') || content.includes('任务情报板变量更新规则');

  let role = 'all';
  const roleMeta = content.match(/\/\/\s*@role\s+(plot|update|all)\b/i);
  const roleConst = !roleMeta && content.match(/const\s+_wbRole\s*=\s*['"](plot|update|all)['"]/);
  if (roleMeta) {
    const r = roleMeta[1].toLowerCase();
    role = r === 'plot' || r === 'update' ? r : 'all';
  } else if (roleConst) {
    const r = roleConst[1];
    role = r === 'plot' || r === 'update' ? r : 'all';
  } else if (title.includes('剧情引导')) {
    role = 'plot';
  } else if (title.includes('变量更新')) {
    role = 'update';
  } else if (hasPlotMarkup && hasUpdateMarkup) {
    role = 'all';
  } else if (hasUpdateMarkup) {
    role = 'update';
  } else if (hasPlotMarkup) {
    role = 'plot';
  } else if (hasPlotTag && !hasUpdateTag) {
    role = 'plot';
  } else if (hasUpdateTag && !hasPlotTag) {
    role = 'update';
  }

  return {
    role,
    hasMvuTag: hasPlotTag,
    hasLegacyUpdateTag: hasUpdateTag,
  };
}

/** 从当前启用的世界书集合中定位任务助手条目，并优先从其子标题提取版本号。 */
export function inspectWorldbookEntries(bookEntriesList = []) {
  const candidates = [];
  for (const book of bookEntriesList) {
    const bookName = String(book?.bookName ?? '').trim();
    const entries = Array.isArray(book?.entries) ? book.entries : [];
    for (const entry of entries) {
      if (!isQuestAssistantEntry(entry)) continue;
      const title = String(entry.name ?? entry.comment ?? '').trim();
      const enabled = entry.enabled !== false && entry.disable !== true;
      const titleVer = extractVersionFromText(title);
      const contentVer = extractEntryContentVersion(entry.content);
      const bookVer = bookName.includes('任务助手') ? extractVersionFromText(bookName) : '';
      const version = titleVer || contentVer || bookVer;
      const { role, hasMvuTag, hasLegacyUpdateTag } = detectEntryRole(entry);
      candidates.push({ bookName, title, enabled, version, role, hasMvuTag, hasLegacyUpdateTag });
    }
  }

  if (candidates.length === 0) {
    return { supported: true, found: false, enabled: false, version: '', title: '', bookName: '' };
  }

  candidates.sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    if (!!a.version !== !!b.version) return a.version ? -1 : 1;
    return 0;
  });

  const enabledCandidates = candidates.filter((c) => c.enabled);
  if (enabledCandidates.length === 0) {
    const best = candidates[0];
    const hasDual = candidates.some((c) => c.role === 'plot') || candidates.some((c) => c.role === 'update');
    return {
      supported: true,
      found: true,
      enabled: false,
      version: best.version,
      title: best.title,
      bookName: best.bookName,
      ...(hasDual ? { dualMode: true } : {}),
    };
  }

  const enabledPlot = enabledCandidates.filter((c) => c.role === 'plot');
  const enabledUpdate = enabledCandidates.filter((c) => c.role === 'update');
  const enabledLegacy = enabledCandidates.filter((c) => c.role === 'all');
  const hasDualEnabled = enabledPlot.length > 0 || enabledUpdate.length > 0;
  const legacyDualMixed = hasDualEnabled && enabledLegacy.length > 0;
  const duplicateConflict = enabledPlot.length > 1 || enabledUpdate.length > 1 || enabledLegacy.length > 1;

  // 收集已启用条目的去重语义版本号（按 semver 降序，末尾为较低版本）
  const distinctVersions = [];
  for (const c of enabledCandidates) {
    if (!c.version) continue;
    if (!distinctVersions.some((v) => compareSemverTags(v, c.version) === 0)) {
      distinctVersions.push(c.version);
    }
  }
  distinctVersions.sort(compareSemverTags);

  const hasPartialDisabled = hasDualEnabled
    && (enabledPlot.length === 0 || enabledUpdate.length === 0);
  const missingRole = hasPartialDisabled
    ? (enabledPlot.length === 0 ? 'plot' : 'update')
    : '';

  const hasVersioned = enabledCandidates.some((c) => !!c.version);
  const hasUnversioned = enabledCandidates.some((c) => !c.version);
  const missingRoleVersion = hasVersioned && hasUnversioned;
  const versionConflict = distinctVersions.length > 1;

  const legacyMvuUpdate = enabledCandidates.some((c) => c.hasLegacyUpdateTag);
  const missingMvuTag = hasDualEnabled
    && enabledCandidates.some((c) => (c.role === 'plot' || c.role === 'update') && !c.hasMvuTag);

  const primary = enabledPlot[0] || enabledUpdate[0] || enabledCandidates[0];
  const bookNames = [...new Set(enabledCandidates.map((c) => c.bookName).filter(Boolean))];
  const resolvedVersion = versionConflict
    ? (distinctVersions[distinctVersions.length - 1] || primary.version)
    : (distinctVersions[0] || primary.version);

  const result = {
    supported: true,
    found: true,
    enabled: true,
    version: resolvedVersion,
    title: primary.title,
    bookName: bookNames.join(' / ') || primary.bookName,
  };
  if (hasDualEnabled) {
    result.dualMode = true;
    result.titles = [enabledPlot[0]?.title, enabledUpdate[0]?.title].filter(Boolean);
  }
  const pickEntryMeta = ({ bookName, title, role, version }) => ({ bookName, title, role, version });
  if (hasPartialDisabled) {
    result.partialDisabled = true;
    result.missingRole = missingRole;
    result.enabledEntries = enabledCandidates.map(pickEntryMeta);
  }
  if (legacyDualMixed) {
    result.legacyDualMixed = true;
    result.legacyEntries = enabledLegacy.map(pickEntryMeta);
  }
  if (duplicateConflict) {
    result.duplicateConflict = true;
    result.duplicateEntries = [
      ...(enabledPlot.length > 1 ? enabledPlot : []),
      ...(enabledUpdate.length > 1 ? enabledUpdate : []),
      ...(enabledLegacy.length > 1 ? enabledLegacy : []),
    ].map(pickEntryMeta);
  }
  if (legacyMvuUpdate) {
    result.legacyMvuUpdate = true;
    result.legacyUpdateEntries = enabledCandidates.filter((c) => c.hasLegacyUpdateTag).map(pickEntryMeta);
  }
  if (missingMvuTag) {
    result.missingMvuTag = true;
    result.missingTagEntries = enabledCandidates
      .filter((c) => (c.role === 'plot' || c.role === 'update') && !c.hasMvuTag)
      .map(pickEntryMeta);
  }
  if (missingRoleVersion) {
    result.missingRoleVersion = true;
    result.unversionedEntries = enabledCandidates.filter((c) => !c.version).map(pickEntryMeta);
  }
  if (versionConflict) {
    result.versionConflict = true;
    result.versions = distinctVersions;
    result.conflictEntries = enabledCandidates.filter((c) => !!c.version).map(pickEntryMeta);
  }
  return result;
}

/** 校验世界书版本与当前脚本运行版本是否匹配（决定设置按钮是否显示红点提醒）。 */
export function checkWorldbookCompatibility(wbInfo, scriptMeta = {}) {
  const loadedRef = normalizeScriptRef(scriptMeta?.loadedRef);
  const scriptRaw = resolveCurrentScriptVersion(scriptMeta);
  const scriptVer = extractVersionFromText(scriptRaw) || normalizeScriptRef(scriptRaw);
  const scriptConflict = detectScriptMetaConflict(scriptMeta);

  if (scriptConflict.conflict) {
    return {
      status: 'script_duplicate',
      mismatch: true,
      worldbookVersion: wbInfo?.version || '',
      scriptVersion: scriptVer,
      scriptConflict,
      message: scriptConflict.message,
    };
  }

  if (!wbInfo || wbInfo.supported === false) {
    return {
      status: 'unsupported',
      mismatch: false,
      worldbookVersion: '',
      scriptVersion: scriptVer,
      message: '当前环境未提供世界书读取接口',
    };
  }
  if (!wbInfo.found) {
    return {
      status: 'not_found',
      mismatch: false,
      worldbookVersion: '',
      scriptVersion: scriptVer,
      message: '未在当前启用世界书中检测到任务助手条目',
    };
  }
  if (!wbInfo.enabled) {
    const hasLoc = Boolean(String(wbInfo.bookName || '').trim() || String(wbInfo.title || '').trim());
    const detail = hasLoc ? `（${formatEntryRef(wbInfo)}）` : '';
    return {
      status: 'disabled',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `世界书中的任务助手条目当前处于关闭状态${detail}，请启用并保持版本一致`,
    };
  }
  if (wbInfo.legacyDualMixed) {
    const refText = formatEntryRefList(wbInfo.legacyEntries);
    const detail = refText ? `（疑似旧条目：${refText}）` : '';
    return {
      status: 'legacy_dual_mixed',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `检测到旧版单条目与新版双条目同时启用${detail}，请关闭或删除旧条目仅保留一套`,
    };
  }
  if (wbInfo.duplicateConflict) {
    const refText = formatEntryRefList(wbInfo.duplicateEntries, { max: 4 });
    const detail = refText ? `（${refText}）` : '';
    return {
      status: 'duplicate_role',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `世界书中同时启用了多份同角色任务助手条目${detail}，请清理重复条目`,
    };
  }
  if (wbInfo.legacyMvuUpdate) {
    const refText = formatEntryRefList(wbInfo.legacyUpdateEntries);
    const detail = refText ? `（${refText}）` : '';
    return {
      status: 'legacy_mvu_update',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `检测到世界书条目标题仍包含 [mvu_update] 前缀${detail}，当前版本已改为双 [mvu_plot] 条目随主模型运行，请重新导入最新双条目世界书或将分拆条目标题前缀改为 [mvu_plot]`,
    };
  }
  if (wbInfo.partialDisabled) {
    const missingLabel = wbInfo.missingRole === 'plot'
      ? '「剧情引导 [mvu_plot]」'
      : (wbInfo.missingRole === 'update' ? '「变量更新 [mvu_plot]」' : '另一半');
    const refText = formatEntryRefList(wbInfo.enabledEntries);
    const detail = refText ? `（当前仅启用：${refText}）` : '';
    return {
      status: 'partial_disabled',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `任务助手双条目世界书仅启用了部分条目${detail}，缺少${missingLabel}，请同时启用两个条目`,
    };
  }
  if (wbInfo.missingMvuTag) {
    const refText = formatEntryRefList(wbInfo.missingTagEntries);
    const detail = refText ? `（${refText}）` : '';
    return {
      status: 'missing_mvu_tag',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `分拆条目标题缺少 [mvu_plot] 前缀${detail}，请补上 [mvu_plot] 标签或重新导入世界书`,
    };
  }
  if (wbInfo.versionConflict) {
    const refText = formatEntryRefList(wbInfo.conflictEntries, { max: 4, showVersion: true });
    const detail = refText ? `（${refText}）` : '';
    return {
      status: 'mismatch',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `世界书中存在多个不同版本的任务助手条目${detail}，请清理旧条目并保持版本一致`,
    };
  }
  if (wbInfo.missingRoleVersion) {
    const refText = formatEntryRefList(wbInfo.unversionedEntries);
    const detail = refText ? `（未标注：${refText}）` : '';
    return {
      status: 'version_unannotated',
      mismatch: true,
      worldbookVersion: wbInfo.version || '',
      scriptVersion: scriptVer,
      message: `已启用的任务助手条目中部分未标注版本号${detail}，请重新导入一致版本`,
    };
  }
  if (!wbInfo.version) {
    return {
      status: 'unversioned',
      mismatch: false,
      worldbookVersion: '',
      scriptVersion: scriptVer,
      message: `已检测到「${wbInfo.title || '任务助手'}」，但子标题未标注版本号`,
    };
  }
  const usingCurrentScript = !loadedRef
    || !parseSemverTag(loadedRef)
    || (scriptMeta?.scriptVersion && compareSemverTags(loadedRef, scriptMeta.scriptVersion) === 0);
  const derivedWbVer = resolveWorldbookVersionForScript(scriptVer);
  const expectedWbRaw = usingCurrentScript ? (scriptMeta?.worldbookVersion || derivedWbVer) : derivedWbVer;
  const expectedWbVer = extractVersionFromText(expectedWbRaw) || normalizeScriptRef(expectedWbRaw);

  if (scriptVer && compareSemverTags(wbInfo.version, scriptVer) === 0) {
    return {
      status: 'matched',
      mismatch: false,
      worldbookVersion: wbInfo.version,
      scriptVersion: scriptVer,
      message: '世界书与脚本版本匹配',
    };
  }
  if (expectedWbVer && compareSemverTags(wbInfo.version, expectedWbVer) === 0) {
    return {
      status: 'matched',
      mismatch: false,
      worldbookVersion: wbInfo.version,
      scriptVersion: scriptVer,
      message: `世界书与当前脚本兼容（世界书无更新，沿用 ${expectedWbVer}）`,
    };
  }
  const targetWbVer = expectedWbVer || scriptVer || '未知';
  const scriptOutdated = Boolean(
    expectedWbVer && compareSemverTags(wbInfo.version, expectedWbVer) < 0,
  );
  return {
    status: 'mismatch',
    mismatch: true,
    mismatchDirection: scriptOutdated ? 'script_outdated' : 'worldbook_outdated',
    worldbookVersion: wbInfo.version,
    scriptVersion: scriptVer,
    message: scriptOutdated
      ? `世界书 ${wbInfo.version} 高于当前脚本 ${scriptVer || '未知'}，请更新或切换脚本至适配版本（如 ${wbInfo.version}）`
      : `世界书版本 ${wbInfo.version} 与当前脚本 ${scriptVer || '未知'} 不匹配，建议更新世界书至 ${targetWbVer}`,
  };
}

/** 根据世界书兼容性检查结果生成设置页徽章文案与样式色调。 */
export function worldbookCompatibilityBadge(wbCheck, wbInfo, { loading = false } = {}) {
  if (loading && !wbInfo) return { text: '检测中', tone: 'muted' };
  if (wbCheck?.status === 'matched') return { text: '✓ 与脚本匹配', tone: 'ok' };
  if (wbCheck?.mismatch) {
    if (wbCheck.status === 'script_duplicate') return { text: '脚本冲突 · 请去重', tone: 'warn' };
    if (wbCheck.status === 'disabled') return { text: '条目未启用', tone: 'warn' };
    if (wbCheck.status === 'partial_disabled') return { text: '双条目未全开', tone: 'warn' };
    if (wbCheck.status === 'duplicate_role') return { text: '同角色条目重复', tone: 'warn' };
    if (wbCheck.status === 'legacy_dual_mixed') return { text: '新旧条目混用', tone: 'warn' };
    if (wbCheck.status === 'legacy_mvu_update') return { text: '含旧 [mvu_update] 前缀', tone: 'warn' };
    if (wbCheck.status === 'missing_mvu_tag') return { text: '缺少 [mvu_plot] 标签', tone: 'warn' };
    if (wbCheck.status === 'version_unannotated') return { text: '部分未标版本', tone: 'warn' };
    if (wbInfo?.versionConflict) return { text: '双条目版本不一致', tone: 'warn' };
    if (wbCheck.mismatchDirection === 'script_outdated') return { text: '脚本偏低 · 请更新脚本', tone: 'warn' };
    return { text: '版本不匹配 · 建议更新', tone: 'warn' };
  }
  return { text: wbCheck?.status === 'unversioned' ? '无版本号' : '未识别', tone: 'muted' };
}

/** 读取玩家自定义覆盖的版本号；未设置时返回空字符串（由加载器采用默认 main 最新分支）。 */
export function readScriptRef(readStorage) {
  if (typeof readStorage !== 'function') return '';
  try {
    return normalizeScriptRef(readStorage(SCRIPT_REF_KEY));
  } catch {
    return '';
  }
}

/** 保存玩家自定义覆盖的版本号；传入空值时恢复跟随加载器默认版本（main）。 */
export function writeScriptRef(writeStorage, ref) {
  const normalized = normalizeScriptRef(ref);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(SCRIPT_REF_KEY, normalized);
    } catch {
      /* 忽略存储异常 */
    }
  }
  return normalized;
}

let ghRateLimitedUntil = 0;

async function fetchJsonWithTimeout(fetchFn, url, timeoutMs = 5041, { isGithub = false } = {}) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchFn(url, {
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res || !res.ok) {
      if (isGithub && res && (res.status === 403 || res.status === 429)) {
        try {
          const rem = res.headers?.get?.('x-ratelimit-remaining');
          const retryRaw = res.headers?.get?.('retry-after');
          const retryNum = Number(retryRaw);
          const retryMs = Number.isFinite(retryNum) && retryNum > 0
            ? retryNum * 1000
            : (retryRaw && Number.isFinite(Date.parse(retryRaw)) ? Math.max(0, Date.parse(retryRaw) - Date.now()) : 0);
          if (rem === '0' || retryMs > 0 || res.status === 429) {
            const resetSec = Number(res.headers?.get?.('x-ratelimit-reset') || 0);
            const nowMs = Date.now();
            const resetMs = retryMs > 0
              ? nowMs + retryMs
              : (Number.isFinite(resetSec) && resetSec > 0
                ? resetSec * 1000
                : nowMs + (rem === '0' ? 5 * 60 * 1000 : 60 * 1000));
            ghRateLimitedUntil = Math.min(Math.max(resetMs, nowMs + 60 * 1000), nowMs + 60 * 60 * 1000);
          }
        } catch {
          /* 忽略 headers 访问异常 */
        }
      }
      return null;
    }
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(fetchFn, url, timeoutMs = 3546) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchFn(url, {
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res || !res.ok || typeof res.text !== 'function') return '';
    return await res.text();
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function extractVersionsFromChangelog(text) {
  const out = [];
  const re = /^#{2,3}[ \t]*`?(v?\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?(?:\+[A-Za-z0-9.]+)?)`?(?=[ \t（(]|$)/gm;
  let m;
  while ((m = re.exec(String(text ?? '')))) {
    const n = normalizeScriptRef(m[1]);
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

function extractVersionFromDataJs(text) {
  const m = String(text ?? '').match(/^[ \t]*export\s+const\s+SCRIPT_VERSION\s*=\s*['"]([^'"]+)['"]/m);
  return m ? normalizeScriptRef(m[1]) : '';
}

async function queryRemoteTags(fetchFn) {
  if (typeof fetchFn !== 'function') return [];

  const collect = (rawList, extract) => {
    const out = [];
    for (const entry of rawList) {
      const n = normalizeScriptRef(extract(entry));
      if (n && !out.includes(n)) out.push(n);
    }
    return out;
  };

  // 第 1 层：优先直接查询 GitHub Tags API（若已命中共享出口 IP 限流则冷却期内跳过）
  if (Date.now() >= ghRateLimitedUntil) {
    const ghTags = await fetchJsonWithTimeout(fetchFn, GITHUB_TAGS_URL, 5000, { isGithub: true });
    if (Array.isArray(ghTags)) {
      const parsed = collect(ghTags, (t) => t?.name);
      if (parsed.length > 0) return parsed;
    }
  }

  // 第 2 层：回退 jsDelivr Package Versions API（为缺省前导 v 的版本如 3.2.0 补齐 v 前缀，避免直拼 @ref 404）
  const jsdPayload = await fetchJsonWithTimeout(fetchFn, JSDELIVR_VERSIONS_URL);
  const jsdVersions = Array.isArray(jsdPayload?.versions) ? jsdPayload.versions : [];
  const fromJsdApi = collect(jsdVersions, (v) => {
    const raw = typeof v === 'string' ? v : v?.version;
    const n = normalizeScriptRef(raw);
    if (n && parseSemverTag(n) && !/^[vV]/.test(n)) return `v${n}`;
    return n;
  });
  if (fromJsdApi.length > 0) return fromJsdApi;

  // 第 3 层：当 GitHub 限流且 jsDelivr API 不可达时，走静态 CDN 多节点读 CHANGELOG / data.js（限制总预算 8s）
  const bust = Date.now();
  const tier3Deadline = bust + 8000;
  const cdnOrigins = [...buildCandidateScriptOrigins('main'), 'https://raw.githubusercontent.com'];
  for (const origin of cdnOrigins) {
    const left = tier3Deadline - Date.now();
    if (left <= 200) break;
    const isRaw = origin === 'https://raw.githubusercontent.com';
    const changelogUrl = isRaw
      ? `${origin}/${SCRIPT_REPO}/main/CHANGELOG.md?t=${bust}`
      : `${origin}/gh/${SCRIPT_REPO}@main/CHANGELOG.md?t=${bust}`;
    const changelog = await fetchTextWithTimeout(fetchFn, changelogUrl, Math.min(2500, left));
    const fromChangelog = extractVersionsFromChangelog(changelog);
    if (fromChangelog.length > 0) return fromChangelog;
  }
  for (const origin of cdnOrigins) {
    const left = tier3Deadline - Date.now();
    if (left <= 200) break;
    const isRaw = origin === 'https://raw.githubusercontent.com';
    const dataUrl = isRaw
      ? `${origin}/${SCRIPT_REPO}/main/src/data.js?t=${bust}`
      : `${origin}/gh/${SCRIPT_REPO}@main/src/data.js?t=${bust}`;
    const dataText = await fetchTextWithTimeout(fetchFn, dataUrl, Math.min(2500, left));
    const ver = extractVersionFromDataJs(dataText);
    if (ver) return [ver];
  }
  return [];
}

/** 实时获取已发布的正式语义版本号 Tag 列表（过滤预发布/开发构建并降序去重），失败时返回空数组。 */
export async function fetchRemoteScriptTags(fetchFn = globalThis.fetch) {
  const tags = await queryRemoteTags(fetchFn);
  if (!tags.length) return [];
  const out = [];
  for (const t of tags) {
    const ver = extractVersionFromText(t);
    const parsed = ver ? parseSemverTag(ver) : null;
    if (!parsed || parsed.pre || parsed.build) continue;
    if (!out.some((item) => compareSemverTags(item, ver) === 0)) out.push(ver);
  }
  return out.sort(compareSemverTags);
}

/** 实时获取最新发布的正式版本 Tag（按语义化版本号降序取最高），失败时返回空字符串。 */
export async function fetchLatestScriptTag(fetchFn = globalThis.fetch) {
  const tags = await fetchRemoteScriptTags(fetchFn);
  return tags[0] || '';
}

/** 根据远端 Tag 列表推算「最新世界书版本」与「适配当前世界书的最新前端版本」。 */
export function summarizeWorldbookReleaseCompatibility(remoteTags = [], wbInfo = null, scriptMeta = {}) {
  const releaseTags = [];
  for (const t of Array.isArray(remoteTags) ? remoteTags : []) {
    const ver = extractVersionFromText(t);
    const parsed = ver ? parseSemverTag(ver) : null;
    if (!parsed || parsed.pre || parsed.build) continue;
    if (!releaseTags.some((item) => compareSemverTags(item, ver) === 0)) releaseTags.push(ver);
  }
  releaseTags.sort(compareSemverTags);

  const latestScriptVersion = releaseTags[0] || '';
  const wbVersions = [];
  for (const t of releaseTags) {
    const wb = resolveWorldbookVersionForScript(t);
    if (wb && !wbVersions.some((item) => compareSemverTags(item, wb) === 0)) {
      wbVersions.push(wb);
    }
  }
  wbVersions.sort(compareSemverTags);
  const latestWorldbookVersion = wbVersions[0] || '';

  const scriptRaw = resolveCurrentScriptVersion(scriptMeta);
  const currentScriptVersion = extractVersionFromText(scriptRaw) || '';
  const currentWorldbookVersion = wbInfo?.version ? extractVersionFromText(wbInfo.version) : '';

  let compatibleScriptVersion = '';
  if (currentWorldbookVersion && releaseTags.length) {
    const wbParsed = parseSemverTag(currentWorldbookVersion);
    const wbBase = resolveWorldbookVersionForScript(currentWorldbookVersion);
    for (const tag of releaseTags) {
      if (wbParsed && wbParsed.major >= 2) {
        const tagWb = resolveWorldbookVersionForScript(tag);
        if (tagWb && wbBase && compareSemverTags(tagWb, wbBase) === 0 && compareSemverTags(tag, currentWorldbookVersion) <= 0) {
          compatibleScriptVersion = tag;
          break;
        }
      } else if (compareSemverTags(tag, currentWorldbookVersion) === 0) {
        compatibleScriptVersion = tag;
        break;
      }
    }
  }

  return {
    latestScriptVersion,
    latestWorldbookVersion,
    currentWorldbookVersion,
    currentScriptVersion,
    compatibleScriptVersion,
    hasWorldbookUpdate: Boolean(
      latestWorldbookVersion
      && currentWorldbookVersion
      && compareSemverTags(latestWorldbookVersion, currentWorldbookVersion) < 0,
    ),
    hasCompatibleScriptUpdate: Boolean(
      compatibleScriptVersion
      && currentScriptVersion
      && compareSemverTags(compatibleScriptVersion, currentScriptVersion) < 0,
    ),
    hasAnyScriptUpdate: Boolean(
      latestScriptVersion
      && currentScriptVersion
      && compareSemverTags(latestScriptVersion, currentScriptVersion) < 0,
    ),
  };
}

/** 拉取已发布版本列表并补齐 main 与基准版本（默认过滤预发布/开发构建 Tag）。 */
export async function fetchAvailableScriptRefs(
  fetchFn = globalThis.fetch,
  defaultRef = DEFAULT_SCRIPT_REF,
  { includePrerelease = false } = {},
) {
  const list = [];
  const pushUnique = (val) => {
    const n = normalizeScriptRef(val);
    if (n && !list.includes(n)) list.push(n);
  };

  pushUnique(defaultRef || DEFAULT_SCRIPT_REF);
  const tags = includePrerelease ? await queryRemoteTags(fetchFn) : await fetchRemoteScriptTags(fetchFn);
  tags.slice().sort(compareSemverTags).forEach(pushUnique);
  pushUnique('main');
  pushUnique(BASELINE_SCRIPT_TAG);
  return list;
}

/** 综合世界书诊断与版本状态，判断设置页签是否应亮红点及内联引导策略。 */
export function evaluateSettingsUpdateNotice({ wbCheck, releaseSummary, meta = {} } = {}) {
  const isOffline = !!meta.offlineBundle;
  const loadedRef = normalizeScriptRef(meta.loadedRef);
  const scriptVer = normalizeScriptRef(meta.scriptVersion);
  const defaultRef = normalizeScriptRef(meta.defaultRef);
  const isDevChannel = /-dev(?:\.\d+)?$/i.test(loadedRef) || /-dev(?:\.\d+)?$/i.test(scriptVer) || defaultRef === 'dev';

  if (wbCheck?.mismatch) {
    return {
      showSettingsDot: true,
      kind: 'worldbook_issue',
      message: wbCheck.message || '世界书状态异常，请查看兼容说明',
      actionRef: '',
      actionLabel: '',
    };
  }
  if (!isOffline && !isDevChannel && releaseSummary?.hasCompatibleScriptUpdate && releaseSummary?.compatibleScriptVersion) {
    return {
      showSettingsDot: true,
      kind: 'compatible_patch',
      message: `当前世界书线有新补丁 ${releaseSummary.compatibleScriptVersion} 可一键升级（无需重导世界书）`,
      actionRef: releaseSummary.compatibleScriptVersion,
      actionLabel: `一键更新至 ${releaseSummary.compatibleScriptVersion}`,
    };
  }
  if (releaseSummary?.hasWorldbookUpdate && releaseSummary?.latestWorldbookVersion) {
    return {
      showSettingsDot: false,
      kind: 'worldbook_update',
      message: `远端已发布新版本（配套世界书 ${releaseSummary.latestWorldbookVersion}），需同步重导世界书后再升级`,
      actionRef: '',
      actionLabel: '',
    };
  }
  if (isOffline && releaseSummary?.hasAnyScriptUpdate && releaseSummary?.latestScriptVersion) {
    return {
      showSettingsDot: false,
      kind: 'offline_newer',
      message: `远端已有新版 ${releaseSummary.latestScriptVersion}，当前为本地离线版，请重新下载离线 JSON 覆盖导入`,
      actionRef: '',
      actionLabel: '',
    };
  }
  return {
    showSettingsDot: false,
    kind: 'clean',
    message: '',
    actionRef: '',
    actionLabel: '',
  };
}

/** 构造可复制的单行 import 直链脚本代码（始终指向 jsDelivr，严禁使用 raw.githubusercontent.com）。 */
export function buildImportSnippet(ref = DEFAULT_SCRIPT_REF) {
  const cleanRef = normalizeScriptRef(ref) || DEFAULT_SCRIPT_REF;
  return `import 'https://fastly.jsdelivr.net/gh/${SCRIPT_REPO}@${cleanRef}/${SCRIPT_ASSET_PATH}'`;
}

/** 从酒馆 iframe 名称（TH-script--<name>--<id>）兜底提取脚本 ID。 */
export function parseScriptIdFromIframeName(iframeName) {
  const raw = String(iframeName ?? '').trim();
  const m = raw.match(/^TH-script--[\s\S]*--([^\s--][^]*)$/);
  if (m && m[1]) return m[1].trim();
  const parts = raw.split('--');
  if (parts.length >= 3 && parts[0] === 'TH-script') {
    return String(parts[parts.length - 1] || '').trim();
  }
  return '';
}

function cloneTreeWithUpdate(nodes, matchFn, updater, visited = new Set()) {
  if (!Array.isArray(nodes)) return { list: [], hit: null, changed: false };
  let hit = null;
  let changed = false;
  const list = nodes.map((node) => {
    if (!node || typeof node !== 'object' || visited.has(node)) return node;
    visited.add(node);
    if (node.type === 'folder' && Array.isArray(node.scripts)) {
      const childRes = cloneTreeWithUpdate(node.scripts, matchFn, updater, visited);
      if (childRes.hit && !hit) hit = childRes.hit;
      if (childRes.changed) {
        changed = true;
        return { ...node, scripts: childRes.list };
      }
      return node;
    }
    if (node.type === 'script' && !hit && matchFn(node)) {
      const nextNode = updater(node);
      hit = nextNode || node;
      if (nextNode && nextNode !== node) {
        changed = true;
        return nextNode;
      }
    }
    return node;
  });
  return { list, hit, changed };
}

/**
 * 精准重写直链单行 import 脚本中的版本号（仅改写指向本仓库 dist/quest-assistant.js 的 import/url）。
 * 绝不改写本地离线包、远程加载器正文、或本就追踪可变分支（@main/@dev）的脚本。
 */
export function rewriteImportScriptContent(content, nextRef) {
  const text = String(content ?? '');
  const targetRef = normalizeScriptRef(nextRef);
  if (!targetRef) return { changed: false, reason: 'invalid_ref', content: text };
  if (text.includes('__QuestHelperOfflineBundle') || text.includes('__QuestHelperRemoteLoader')) {
    return { changed: false, reason: 'managed_bundle', content: text };
  }
  if (text.length > 4000) {
    return { changed: false, reason: 'inline_too_large', content: text };
  }
  const importRe = /(^\s*import\s+['"])(https?:\/\/[^'"\s]+\/yue-234\/quest-assistant(?:@|\/)([^'"/\s?#]+)\/dist\/quest-assistant\.js(?:[?#][^'"\s]*)?)(['"])/im;
  const m = text.match(importRe);
  if (!m) {
    return { changed: false, reason: 'not_import_script', content: text };
  }
  const currentRef = normalizeScriptRef(m[3]);
  if (currentRef === 'main' || currentRef === 'dev') {
    return { changed: false, reason: 'already_branch_tracking', currentRef, content: text };
  }
  if (currentRef === targetRef && !m[2].includes('raw.githubusercontent.com')) {
    return { changed: false, reason: 'already_target', currentRef, content: text };
  }
  const nextUrl = `https://fastly.jsdelivr.net/gh/${SCRIPT_REPO}@${targetRef}/${SCRIPT_ASSET_PATH}`;
  const updated = text.replace(importRe, `$1${nextUrl}$4`);
  return { changed: updated !== text, reason: 'updated', currentRef, content: updated };
}

/** 两阶段跨作用域只读定位当前运行脚本（仅以当前脚本作用域 getScriptId / getIframeName 精确匹配）。 */
export function scanHostScriptEntry({
  getScriptIdFn = null,
  getIframeNameFn = null,
  getScriptTreesFn = null,
} = {}) {
  if (typeof getScriptTreesFn !== 'function') {
    return { supported: false, found: false, scope: '', scriptId: '', canPersist: false, reason: 'no_api' };
  }
  let scriptId = '';
  try {
    if (typeof getScriptIdFn === 'function') scriptId = String(getScriptIdFn() || '').trim();
  } catch {
    scriptId = '';
  }
  if (!scriptId) {
    try {
      if (typeof getIframeNameFn === 'function') scriptId = parseScriptIdFromIframeName(getIframeNameFn());
    } catch {
      scriptId = '';
    }
  }
  if (!scriptId) {
    return { supported: true, found: false, scope: '', scriptId: '', canPersist: false, reason: 'no_script_id' };
  }

  for (const scope of ['global', 'character', 'preset']) {
    let trees;
    try {
      trees = getScriptTreesFn({ type: scope });
    } catch {
      continue;
    }
    if (!Array.isArray(trees)) continue;
    const { hit } = cloneTreeWithUpdate(trees, (node) => String(node.id || '').trim() === scriptId, (node) => node);
    if (hit) {
      const probe = rewriteImportScriptContent(hit.content, 'v0.0.0-probe');
      const isManagedLoader = String(hit.content || '').includes('__QuestHelperRemoteLoader');
      const isOffline = String(hit.content || '').includes('__QuestHelperOfflineBundle');
      const canRewrite = !isManagedLoader && !isOffline && (probe.reason === 'updated' || probe.reason === 'already_target');
      return {
        supported: true,
        found: true,
        scope,
        scriptId,
        name: String(hit.name || '').trim(),
        currentRef: probe.currentRef || '',
        canPersist: canRewrite,
        reason: isManagedLoader ? 'managed_loader' : (isOffline ? 'offline_bundle' : probe.reason),
      };
    }
  }
  return { supported: true, found: false, scope: '', scriptId, canPersist: false, reason: 'not_found' };
}

/** 只读预检后，通过 updateScriptTreesWith 将直链单行 import 脚本持久化固定到指定版本（保留文件夹结构）。 */
export async function persistHostScriptRef(
  nextRef,
  {
    getScriptIdFn = null,
    getIframeNameFn = null,
    getScriptTreesFn = null,
    updateScriptTreesWithFn = null,
    timeoutMs = 3500,
  } = {},
) {
  const targetRef = normalizeScriptRef(nextRef);
  if (!targetRef) return { ok: false, reason: 'invalid_ref', message: '目标版本号无效' };
  if (typeof getScriptTreesFn !== 'function' || typeof updateScriptTreesWithFn !== 'function') {
    return { ok: false, reason: 'unsupported', message: '当前环境未提供酒馆脚本库写入接口，请手动复制 import 代码替换' };
  }
  const scan = scanHostScriptEntry({ getScriptIdFn, getIframeNameFn, getScriptTreesFn });
  if (!scan.found) {
    return { ok: false, reason: scan.reason || 'not_found', message: '未能匹配到当前运行的酒馆脚本条目，请手动复制代码更新' };
  }
  if (!scan.canPersist) {
    return { ok: false, reason: scan.reason || 'not_applicable', message: '当前脚本类型无需或不可通过写入 import 覆盖' };
  }

  let preTrees;
  try {
    preTrees = getScriptTreesFn({ type: scan.scope });
  } catch {
    return { ok: false, reason: 'read_error', message: '读取酒馆脚本库失败' };
  }
  const preCheck = cloneTreeWithUpdate(
    preTrees,
    (node) => String(node.id || '').trim() === scan.scriptId,
    (node) => {
      const rw = rewriteImportScriptContent(node.content, targetRef);
      return rw.changed ? { ...node, content: rw.content } : node;
    },
  );
  if (!preCheck.hit) {
    return { ok: false, reason: 'not_found', message: '未能匹配到当前运行的酒馆脚本条目' };
  }
  if (!preCheck.changed) {
    return { ok: true, changed: false, scope: scan.scope, ref: targetRef, message: `脚本库已固定为 ${targetRef}` };
  }

  let didChange = false;
  let timer = null;
  try {
    const writePromise = Promise.resolve(
      updateScriptTreesWithFn(
        (trees) => {
          const res = cloneTreeWithUpdate(
            trees,
            (node) => String(node.id || '').trim() === scan.scriptId,
            (node) => {
              const rw = rewriteImportScriptContent(node.content, targetRef);
              return rw.changed ? { ...node, content: rw.content } : node;
            },
          );
          if (res.changed) didChange = true;
          return res.changed ? res.list : trees;
        },
        { type: scan.scope },
      ),
    );
    await Promise.race([
      writePromise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('写入酒馆脚本库超时')), timeoutMs);
      }),
    ]);
    return {
      ok: true,
      changed: didChange,
      scope: scan.scope,
      ref: targetRef,
      message: didChange ? `已将版本 ${targetRef} 固定到酒馆脚本` : `脚本库已处于 ${targetRef}`,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'write_error',
      message: `固定到酒馆脚本失败：${err && err.message ? err.message : err}`,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 仅剥除构建元数据(+dev)，严禁剥除预发布段(-dev/-beta)；跨 main/dev 分支互切时清零下限防卡死。 */
export function resolveSwitchMinVersion({ targetRef, currentVersion = '', loadedRef = '', defaultRef = '' } = {}) {
  const cleanTarget = normalizeScriptRef(targetRef);
  if (cleanTarget && parseSemverTag(cleanTarget)) return '';
  const curVer = String(currentVersion || '').trim();
  if (!curVer) return '';
  const cleanLoaded = normalizeScriptRef(loadedRef);
  const cleanDefault = normalizeScriptRef(defaultRef);
  const fromDevChannel = /-(?:dev|alpha|beta|rc)/i.test(curVer)
    || cleanLoaded === 'dev'
    || cleanDefault === 'dev';
  if ((cleanTarget === 'main' && fromDevChannel) || (cleanTarget === 'dev' && !fromDevChannel)) {
    return '';
  }
  return curVer.replace(/\+[A-Za-z0-9.]+$/, '');
}

/** 从 jsDelivr 多节点依次拉取指定 ref 的脚本并校验头部版本（可变分支跳过 gcore 并支持 raw 兜底），记住可用节点。 */
export async function fetchScriptByRef(
  ref,
  {
    fetchFn = globalThis.fetch,
    readStorage = null,
    writeStorage = null,
    timeoutMs = 8043,
    currentVersion = '',
    allowDowngrade = false,
    includeRawFallback = true,
  } = {},
) {
  const targetRef = normalizeScriptRef(ref) || DEFAULT_SCRIPT_REF;
  if (typeof fetchFn !== 'function') {
    throw new Error('当前环境不支持网络请求');
  }
  let savedOrigin = '';
  if (typeof readStorage === 'function') {
    try {
      savedOrigin = String(readStorage(CDN_ORIGIN_KEY) || '');
    } catch {
      savedOrigin = '';
    }
  }
  const mutable = isMutableScriptRef(targetRef);
  const origins = buildCandidateScriptOrigins(targetRef, savedOrigin);
  const targetVerParsed = parseSemverTag(targetRef);
  const minVer = !allowDowngrade && currentVersion ? extractVersionFromText(currentVersion) || currentVersion : '';

  const validateFetchedCode = (code, enforceMinVersion = true) => {
    if (!code || isLikelyHtmlPayload(code) || !code.includes('QuestHelperApp')) {
      throw new Error('返回内容不是有效的任务助手脚本');
    }
    const headerVer = extractScriptHeaderVersion(code);
    if (headerVer) {
      if (targetVerParsed) {
        const hv = parseSemverTag(headerVer);
        if (hv && (hv.major !== targetVerParsed.major || hv.minor !== targetVerParsed.minor || hv.patch !== targetVerParsed.patch)) {
          throw new Error(`节点返回版本(${headerVer})与目标(${targetRef})不符`);
        }
      } else if (enforceMinVersion && minVer && compareSemverTags(headerVer, minVer) > 0) {
        throw new Error(`节点返回旧版脏缓存(${headerVer} < ${minVer})`);
      }
    }
    return headerVer;
  };

  const errors = [];
  let notFoundCount = 0;
  let totalTried = 0;

  const tryFetchUrl = async (url, originName, { remember = false, enforceMinVersion = true } = {}) => {
    totalTried += 1;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetchFn(url, {
        cache: mutable ? 'no-store' : 'no-cache',
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res || !res.ok) {
        throw new Error(`HTTP ${res ? res.status : 'ERR'}`);
      }
      const code = await res.text();
      const headerVer = validateFetchedCode(code, enforceMinVersion);
      if (remember && typeof writeStorage === 'function') {
        try {
          writeStorage(CDN_ORIGIN_KEY, originName);
        } catch {
          /* 忽略 */
        }
      }
      return { code, origin: originName, ref: targetRef, version: headerVer };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err || '');
      if (/HTTP\s*404|不是有效/.test(msg)) notFoundCount += 1;
      errors.push(`${originName}: ${msg}`);
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const cacheQuery = mutable ? `?t=${Date.now()}` : '';
  for (const origin of origins) {
    const url = `${origin}/gh/${SCRIPT_REPO}@${targetRef}/${SCRIPT_ASSET_PATH}${cacheQuery}`;
    const hit = await tryFetchUrl(url, origin, { remember: true, enforceMinVersion: true });
    if (hit) return hit;
  }

  // 所有 jsDelivr 节点不可达或均吐出脏缓存时，在 IIFE fetch+eval 模式下回退 raw.githubusercontent.com 源站兜底（源站不以 minVersion 拒收真实文件）
  if (includeRawFallback) {
    const rawOrigin = 'https://raw.githubusercontent.com';
    const rawUrl = `${rawOrigin}/${SCRIPT_REPO}/${targetRef}/${SCRIPT_ASSET_PATH}${cacheQuery}`;
    const hit = await tryFetchUrl(rawUrl, rawOrigin, { remember: false, enforceMinVersion: false });
    if (hit) return hit;
  }

  const aggErr = new Error(errors.join(' | '));
  aggErr.allNotFound = totalTried > 0 && notFoundCount === totalTried;
  throw aggErr;
}
