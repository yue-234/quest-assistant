// 委托板顶部常驻「剧情篇章」专属横幅、防剧透卷宗与启幕台。

import { el } from '../panelViews.js';
import {
  STORY_ARC_STAGES,
  buildStoryOmenEngageDraft,
  buildStoryReunionDraft,
  buildStoryRoleInquiryDraft,
} from '../storyArc.js';
import {
  startStoryArcRequest,
  wakeStoryOmenRequest,
  cancelStoryArcRequest,
  toggleStoryOmenLock,
  dismissStoryOmen,
  requestStoryArcWrap,
  removeActiveStoryArc,
} from '../actions.js';
import { effectiveChatCount, progressChatCount } from '../state.js';
import * as host from '../host.js';
import {
  ps,
  ui,
  render,
  toast,
  run,
  chatArray,
  currentEventHooks,
  jumpToDiary,
  switchTab,
  syncStoryRoleScan,
} from './panelStore.js';

const AVATAR_CACHE_TTL_MS = 8000;
const STORY_SCAN_ROLE_SEP_RE = /^[·•・‧･.\s]/;
const storyAvatarCache = new Map();
const storyAvatarInFlight = new Map();
let lastAvatarCacheEpoch = -1;

function sameScanRole(scanName, expectedName) {
  const a = String(scanName || '').trim();
  const b = String(expectedName || '').trim();
  if (!a || !b) return false;
  if (a === b) return true;
  if (b.length >= 2 && a.length > b.length && a.startsWith(b) && STORY_SCAN_ROLE_SEP_RE.test(a.slice(b.length, b.length + 1))) {
    return true;
  }
  if (a.length >= 2 && b.length > a.length && b.startsWith(a) && STORY_SCAN_ROLE_SEP_RE.test(b.slice(a.length, a.length + 1))) {
    return true;
  }
  return false;
}

function findAvatarImg(avatarEl) {
  if (!avatarEl) return null;
  if (typeof avatarEl.querySelector === 'function') {
    return avatarEl.querySelector('.qh-story-hero-avatar-img');
  }
  if (Array.isArray(avatarEl.children)) {
    return avatarEl.children.find((c) => c?.classList?.contains?.('qh-story-hero-avatar-img')) || null;
  }
  return null;
}

function applyAvatarImg(avatarEl, url) {
  if (!avatarEl) return;
  const existing = findAvatarImg(avatarEl);
  if (!url) {
    avatarEl.classList?.remove('has-img');
    existing?.remove?.();
    return;
  }
  if (existing) {
    if (existing.getAttribute?.('src') !== url) {
      existing.setAttribute?.('src', url);
    }
    avatarEl.classList?.add('has-img');
    return;
  }
  const img = el('img', 'qh-story-hero-avatar-img', '', { src: url, alt: '', loading: 'lazy' });
  img.addEventListener?.('error', () => {
    avatarEl.classList?.remove('has-img');
    img.remove?.();
  });
  avatarEl.classList?.add('has-img');
  avatarEl.append(img);
}

function hydratePartnerAvatar(avatarEl, heroName) {
  const name = String(heroName || '').trim();
  if (!avatarEl || !name) return;
  const reqEpoch = ps.chatEpoch;
  if (lastAvatarCacheEpoch !== reqEpoch) {
    storyAvatarCache.clear();
    storyAvatarInFlight.clear();
    lastAvatarCacheEpoch = reqEpoch;
  }
  const scopeKey = typeof host.readAvatarScopeKey === 'function' ? host.readAvatarScopeKey() : '';
  const chatId = typeof host.readChatId === 'function' ? host.readChatId() : '';
  const cacheKey = `${reqEpoch}::${scopeKey}::${chatId}::${name}`;
  const now = Date.now();
  const cached = storyAvatarCache.get(cacheKey);
  if (cached && now - cached.at < AVATAR_CACHE_TTL_MS) {
    if (cached.url) applyAvatarImg(avatarEl, cached.url);
    return;
  }
  const syncUrl = typeof host.readChatPartnerAvatarUrl === 'function'
    ? host.readChatPartnerAvatarUrl(name)
    : '';
  if (syncUrl) {
    applyAvatarImg(avatarEl, syncUrl);
  }
  if (typeof host.readPartnerAvatarUrl !== 'function') return;
  let pending = storyAvatarInFlight.get(cacheKey);
  if (!pending) {
    pending = Promise.resolve(host.readPartnerAvatarUrl(name))
      .then((url) => {
        const safeUrl = url || '';
        if (reqEpoch === ps.chatEpoch) {
          storyAvatarCache.set(cacheKey, { url: safeUrl, at: Date.now() });
        }
        return safeUrl;
      })
      .finally(() => {
        if (storyAvatarInFlight.get(cacheKey) === pending) {
          storyAvatarInFlight.delete(cacheKey);
        }
      });
    storyAvatarInFlight.set(cacheKey, pending);
  }
  void pending.then((url) => {
    if (reqEpoch !== ps.chatEpoch || avatarEl.isConnected === false) return;
    applyAvatarImg(avatarEl, url);
  }).catch(() => {});
}

async function pushStoryDraftToInput(sentence, okMsg) {
  if (!sentence) return;
  if (ui.insertedPiece) {
    host.undoAppend(ui.insertedPiece);
    ui.insertedPiece = '';
  }
  const res = await host.appendInput(sentence);
  if (res.mode === 'appended') {
    ui.insertedPiece = res.insertedPiece;
    toast(okMsg || '已填入输入框（未自动发送）', 'ok');
  } else if (res.mode === 'clipboard') {
    ui.insertedPiece = '';
    toast('当前输入框不可直接写入，已复制到剪贴板', 'ok');
  } else {
    ui.insertedPiece = '';
    toast('未能写入输入框，请手动输入打听内容', 'err');
  }
}

function buildRecheckScanBtn(roleName) {
  return el(
    'button',
    'qh-btn qh-btn--sm qh-btn--teal',
    '重新检测',
    { type: 'button', title: '重新读取当前世界书状态，检测该角色条目是否已启用' },
    {
      click: async () => {
        const reqEpoch = ps.chatEpoch;
        const res = await syncStoryRoleScan({ refreshWorldbook: true });
        if (reqEpoch !== ps.chatEpoch) return;
        if (!res || res.failed) {
          toast('重新检测失败，请稍后重试', 'err');
        } else if (!res.supported) {
          toast('当前环境不支持自动世界书扫描，可使用填入打听引子', 'err');
        } else if (res.roleName !== roleName) {
          render({ skipInputRestore: true });
          return;
        } else if (res.status === 'active' || res.status === 'constant') {
          toast(`已检测到「${res.entryName || roleName}」已启用并自动激活扫描`, 'ok');
        } else if (res.status === 'disabled') {
          toast(`「${res.entryName || roleName}」仍处于未启用状态`, 'err');
        } else {
          toast('已刷新世界书扫描状态', 'ok');
        }
        render({ skipInputRestore: true });
      },
    },
  );
}

function openStorySpaceSubPage() {
  ui.boardSubPage = 'storySpace';
  ui.storyGenderDraft = null;
  ui.quietZoneDraft = '';
  ps.storyGenderComposing = false;
  ps.quietZoneComposing = false;
  render({ resetScroll: true });
}

function buildStoryPrefBtn() {
  const pref = String(ui.storyGenderPref || '').trim();
  const shortPref = pref.length > 6 ? `${pref.slice(0, 6)}…` : pref;
  return el(
    'button',
    'qh-btn qh-btn--sm qh-btn--paper qh-story-pref-btn' + (pref ? ' is-intent-on' : ''),
    pref ? `主角性别 · ${shortPref}` : '主角偏好',
    {
      type: 'button',
      title: pref
        ? `当前原创剧情主角性别偏好：${pref}（点击打开剧情与空间设置）`
        : '打开「剧情与空间设置」二级页，配置原创剧情主角性别与静默空间',
    },
    { click: openStorySpaceSubPage },
  );
}

function buildStoryYieldNote(sa, scene = 'pending') {
  const info = sa && sa.yieldInfo && sa.yieldInfo.yielding ? sa.yieldInfo : null;
  if (!info) return null;
  const label = info.label || '当前优先事件';
  const endWord = info.kind === 'bond100' ? '终章结束' : '事件结束';
  const tail = info.checkHint ? `；${info.checkHint}` : '';
  let msg = '';
  if (scene === 'launcher') {
    msg = `当前正礼让${label}，现在预约将待该${endWord}后自动启幕${tail}`;
  } else if (scene === 'pending') {
    msg = `当前正礼让${label}，待该${endWord}后自动启幕${tail}`;
  } else if (scene === 'omenWake') {
    msg = `当前正礼让${label}，待该${endWord}后自动重逢启幕${tail}`;
  } else if (scene === 'omen') {
    msg = `当前正礼让${label}，待该${endWord}后恢复触发${tail}`;
  } else {
    msg = `当前正礼让${label}，本篇章暂缓推进，待该${endWord}后恢复${tail}`;
  }
  return el('div', 'qh-story-yield-note', msg);
}

function buildLauncherDrawer(sa, bond) {
  const blockedSet = new Set(sa.blockedCharacters || []);
  const activeBondChar = bond && bond.active ? bond.active.character : '';
  const pendingBondChar = bond && bond.pendingStart ? bond.pendingStart.character : '';
  const departedSet = new Set(Array.isArray(bond && bond.departed) ? bond.departed : []);
  const completedHeroes = Array.isArray(sa.completedHeroes) ? sa.completedHeroes : [];
  const continuableHeroes = completedHeroes.filter((h) => !h.retired);
  const shownOldKeys = new Set(continuableHeroes.map((h) => h.heroKey).concat(continuableHeroes.map((h) => h.heroName)));
  const retiredKeys = new Set(
    completedHeroes.filter((h) => h.retired).flatMap((h) => [h.heroKey, h.heroName]),
  );
  const relList = (sa.relationNames || [])
    .filter((name) => !shownOldKeys.has(name))
    .slice(0, 14);

  const roleInput = el('input', 'qh-story-input qh-story-role-input', null, {
    type: 'text',
    maxlength: '24',
    value: ui.storyRoleDraft || '',
    placeholder: '留空生成原创主角，或输入世界书角色名',
  }, {
    input: (ev) => { ui.storyRoleDraft = ev.target.value; },
  });

  const themeInput = el('input', 'qh-story-input qh-story-theme-input', null, {
    type: 'text',
    maxlength: '40',
    value: ui.storyThemeDraft || '',
    placeholder: '可选题材、基调或人设倾向（如秘境奇遇、逃亡女剑士，≤40字）',
  }, {
    input: (ev) => { ui.storyThemeDraft = ev.target.value; },
  });

  const oldHeroRow = continuableHeroes.length > 0
    ? el('div', 'qh-story-rel-picks qh-story-old-picks', [
        el('span', 'qh-story-rel-label', '续开往季主角：'),
        ...continuableHeroes.map((h) => {
          const disabled = Boolean(h.departed || h.conflictReason);
          const selected = (ui.storyRoleDraft || '').trim() === h.heroName;
          const suffix = h.isPromote
            ? (h.targetSeason >= 3 ? '第3季·收官' : `第${h.targetSeason}季`)
            : '续篇';
          const spanLabel = h.reqDays >= 730 ? '2 年' : '1 年';
          const tip = disabled
            ? (h.conflictReason || '该角色当前暂不可预约')
            : (h.isPromote
              ? `已跨满时间，为「${h.heroName}」正式开启第 ${h.targetSeason} 季`
              : `距上次结案尚未满 ${spanLabel}，当前开启同阶段续篇不升季；跨满时间后将正式升入第 ${h.maxSeason + 1} 季`);
          return el(
            'button',
            'qh-story-rel-chip' + (selected ? ' is-selected' : '') + (disabled ? ' is-disabled' : ''),
            `${h.heroName} · ${suffix}`,
            { type: 'button', disabled, title: tip },
            {
              click: () => {
                ui.storyRoleDraft = selected ? '' : h.heroName;
                render();
              },
            },
          );
        }),
      ])
    : null;

  const relRow = relList.length > 0
    ? el('div', 'qh-story-rel-picks', [
        el('span', 'qh-story-rel-label', '快捷点选已有角色：'),
        ...relList.map((name) => {
          const isRetired = retiredKeys.has(name);
          const isDeparted = departedSet.has(name);
          const disabled = isRetired || isDeparted || blockedSet.has(name) || activeBondChar === name || pendingBondChar === name;
          const selected = (ui.storyRoleDraft || '').trim() === name;
          const tip = isRetired
            ? '该角色三季剧情篇章已彻底收官'
            : (isDeparted
              ? '该角色已标记退场，需先在羁绊页恢复'
              : (disabled ? '该角色当前正处于羁绊线或活跃事件链中' : `以「${name}」作为本篇主角`));
          return el(
            'button',
            'qh-story-rel-chip' + (selected ? ' is-selected' : '') + (disabled ? ' is-disabled' : ''),
            name,
            {
              type: 'button',
              disabled,
              title: tip,
            },
            {
              click: () => {
                ui.storyRoleDraft = selected ? '' : name;
                render();
              },
            },
          );
        }),
      ])
    : null;

  const submitBtn = el(
    'button',
    'qh-btn qh-btn--sm qh-btn--teal',
    '预约启幕',
    { type: 'button' },
    {
      click: async () => {
        const roleName = String(ui.storyRoleDraft || '').trim();
        const theme = String(ui.storyThemeDraft || '').trim();
        let draftOut = '';
        let needsKeywordTrigger = false;
        let mergedOmenWake = false;
        let expectedScanRole = roleName;
        let succeeded = false;
        await run(
          roleName ? `已预约围绕「${roleName}」开启剧情篇章` : '已预约开启新剧情篇章',
          (s) => {
            const liveChat = chatArray();
            const res = startStoryArcRequest(s, {
              roleName,
              theme,
              chat: liveChat,
              chatCount: effectiveChatCount(liveChat),
              progressCount: progressChatCount(liveChat),
              eventHooks: currentEventHooks(),
            });
            if (res && res.draftText) draftOut = res.draftText;
            if (res && res.needsKeywordTrigger) needsKeywordTrigger = true;
            if (res && res.mergedOmenWake) mergedOmenWake = true;
            if (res && res.resolvedRoleName) expectedScanRole = res.resolvedRoleName;
            return res;
          },
          {
            redraw: false,
            after: () => {
              succeeded = true;
              ui.storyLauncherOpen = false;
              ui.storyRoleDraft = '';
              ui.storyThemeDraft = '';
            },
          },
        );
        const reqEpoch = ps.chatEpoch;
        if (succeeded) {
          const scanRes = roleName ? await syncStoryRoleScan({ refreshWorldbook: true }) : await syncStoryRoleScan();
          if (reqEpoch !== ps.chatEpoch) return;
          const scanMatched = Boolean(
            roleName
            && scanRes
            && scanRes.supported
            && sameScanRole(scanRes.roleName, expectedScanRole),
          );
          if (mergedOmenWake) {
            if (draftOut) {
              await pushStoryDraftToInput(draftOut, '已预约重逢并填入打听引子（未自动发送）');
            }
            if (scanMatched && scanRes.status === 'disabled') {
              const loc = scanRes.bookName ? `世界书「${scanRes.bookName}」中` : '世界书中';
              toast(`已预约「${expectedScanRole}」，但${loc}的「${scanRes.entryName || expectedScanRole}」当前未启用，请先开启`, 'err');
            }
          } else if (draftOut && !needsKeywordTrigger) {
            await pushStoryDraftToInput(draftOut, '已预约并填入重逢引子（未自动发送）');
          } else if (scanMatched) {
            if (scanRes.status === 'active' || scanRes.status === 'constant') {
              toast(`已预约围绕「${expectedScanRole}」启幕，并已自动激活世界书扫描`, 'ok');
            } else if (scanRes.status === 'disabled') {
              const loc = scanRes.bookName ? `世界书「${scanRes.bookName}」中` : '世界书中';
              toast(`已预约「${expectedScanRole}」，但${loc}的「${scanRes.entryName || expectedScanRole}」当前未启用，请先开启`, 'err');
            } else if (scanRes.status === 'not_found' || scanRes.status === 'fallback') {
              toast(`已预约「${expectedScanRole}」并挂载角色名扫描；若需特定关键词触发，可点「填入打听引子」`, 'ok');
            }
          } else if (draftOut && (!scanRes || (scanRes.status === 'unsupported' && sameScanRole(scanRes.roleName, expectedScanRole)))) {
            await pushStoryDraftToInput(draftOut, '已预约并填入打听引子，发送后可触发角色世界书设定');
          }
        }
      },
    },
  );

  const cancelBtn = el(
    'button',
    'qh-btn qh-btn--sm qh-btn--paper',
    '收起',
    { type: 'button' },
    {
      click: () => {
        ui.storyLauncherOpen = false;
        render();
      },
    },
  );

  const shortGenderPref = ui.storyGenderPref && ui.storyGenderPref.length > 24
    ? `${ui.storyGenderPref.slice(0, 24)}…`
    : ui.storyGenderPref;
  const genderNote = ui.storyGenderPref
    ? el('div', 'qh-story-gender-note', [
        el('span', null, `当前原创性别偏好：${shortGenderPref}（同时作用于旅途偶遇）`, { title: ui.storyGenderPref }),
        el(
          'button',
          'qh-story-gender-link',
          '修改偏好',
          { type: 'button' },
          { click: openStorySpaceSubPage },
        ),
      ])
    : el('div', 'qh-story-gender-note', [
        el('span', null, '原创主角性别：随机（同时作用于旅途偶遇）'),
        el(
          'button',
          'qh-story-gender-link',
          '偏好设置',
          { type: 'button' },
          { click: openStorySpaceSubPage },
        ),
      ]);

  return el('div', 'qh-story-launcher', [
    el('div', 'qh-story-launcher-title', '启幕台 · 预约新剧情篇章'),
    el('div', 'qh-story-launcher-tip', '剧情篇章围绕另一位核心人物的成长线展开（起势 → 变局 → 终局）；留空将在当前区域生成原创主角，也可指定世界书已有角色或续开往季主角。'),
    buildStoryYieldNote(sa, 'launcher'),
    oldHeroRow,
    relRow,
    el('div', 'qh-story-form-grid', [roleInput, themeInput]),
    genderNote,
    el('div', 'qh-story-launcher-actions', [submitBtn, cancelBtn]),
  ]);
}

function buildCompletedDrawer(completed, sa = null, { allowLaunch = false } = {}) {
  if (!completed.length || !ui.storyHistoryOpen) return null;
  const heroMap = new Map();
  if (sa && Array.isArray(sa.completedHeroes)) {
    for (const h of sa.completedHeroes) {
      if (h && h.heroKey) heroMap.set(h.heroKey, h);
    }
  }
  return el('div', 'qh-story-history', [
    el('div', 'qh-story-history-title', `已完结篇章（${completed.length}）`),
    ...completed.map((item, origIdx) => ({ item, origIdx })).reverse().map(({ item, origIdx }) => {
      const seasonNum = Number(item.season) || 1;
      const seasonTag = seasonNum >= 3 ? '第3季·收官' : `第${seasonNum}季`;
      const heroInfo = item.heroKey ? heroMap.get(item.heroKey) : null;
      const isLatestOfHero = Boolean(heroInfo && heroInfo.latestIndex === origIdx);
      let actionNode = null;
      if (allowLaunch && heroInfo && isLatestOfHero) {
        if (heroInfo.retired) {
          actionNode = el('button', 'qh-btn qh-btn--sm qh-btn--ghost-ink is-disabled', '已收官', {
            type: 'button',
            disabled: true,
            title: '该角色三季剧情篇章已彻底收官',
          });
        } else if (heroInfo.departed || heroInfo.conflictReason) {
          actionNode = el('button', 'qh-btn qh-btn--sm qh-btn--ghost-ink is-disabled', heroInfo.departed ? '已退场' : '暂不可开', {
            type: 'button',
            disabled: true,
            title: heroInfo.conflictReason || '该角色当前暂不可预约',
          });
        } else {
          const btnLabel = heroInfo.isPromote ? `开启第${heroInfo.targetSeason}季` : '开启续篇';
          const spanLabel = heroInfo.reqDays >= 730 ? '2 年' : '1 年';
          actionNode = el(
            'button',
            'qh-btn qh-btn--sm qh-btn--teal',
            btnLabel,
            {
              type: 'button',
              title: heroInfo.isPromote
                ? `展开启幕台并预填「${heroInfo.heroName}」开启第 ${heroInfo.targetSeason} 季`
                : `距上次结案尚未满 ${spanLabel}，当前开启同阶段续篇不升季`,
            },
            {
              click: () => {
                ui.storyRoleDraft = heroInfo.heroName;
                ui.storyLauncherOpen = true;
                render();
              },
            },
          );
        }
      }
      return el('div', 'qh-story-history-row', [
        el('div', 'qh-story-history-head', [
          el('span', 'qh-story-history-name', item.title),
          el('span', 'qh-story-hero-source', seasonTag),
          item.hero ? el('span', 'qh-story-history-hero', `主角：${item.hero}`) : null,
          item.date ? el('span', 'qh-story-history-date', item.date) : null,
          actionNode,
        ]),
        item.ending ? el('div', 'qh-story-history-ending', item.ending) : null,
      ]);
    }),
  ]);
}

/** 渲染委托板顶部常驻「剧情篇章」横幅、防剧透卷宗与启幕台。 */
export function renderStoryBanner(storyArc, { bond = null, compact = false } = {}) {
  const sa = storyArc || { active: null, omen: null, pending: null, completed: [], relationNames: [], blockedCharacters: [] };
  const completed = Array.isArray(sa.completed) ? sa.completed : [];
  const stateCls = sa.active
    ? ' is-active'
    : (sa.pending ? ' is-pending' : (sa.omen ? ' is-omen' : ' is-idle'));
  const wrap = el('section', 'qh-story-banner' + stateCls + (compact ? ' is-compact' : ''));

  // 状态 1：进行中史诗篇章
  if (sa.active) {
    const act = sa.active;
    const expanded = ui.storyExpanded !== false;
    const statusLabel = act.pendingWrap
      ? '待中断'
      : (sa.yielding
        ? '礼让中'
        : (act.away ? '分道中' : (act.climax ? '终局高潮' : '')));
    const statusCls = act.pendingWrap
      ? 'is-wrap'
      : (sa.yielding
        ? 'is-yield'
        : (act.climax ? 'is-climax' : (act.away ? 'is-away' : '')));

    const stageDots = el(
      'span',
      'qh-story-stage-dots',
      STORY_ARC_STAGES.map((st, idx) => {
        const cls = idx < act.stageIndex ? 'is-done' : (idx === act.stageIndex ? 'is-cur' : 'is-next');
        return el('span', `qh-story-stage-dot ${cls}`, '', { title: st });
      }),
      { 'aria-hidden': 'true' },
    );

    const header = el(
      'div',
      'qh-story-head is-clickable',
      [
        el('div', 'qh-story-head-main', [
          el('span', 'qh-story-kicker', `剧情篇章 · ${act.rank}级${act.season >= 2 ? ` · 第${act.season}季` : ''}`),
          el('span', 'qh-story-title', act.title),
          statusLabel ? el('span', `qh-story-status-pill ${statusCls}`, statusLabel) : null,
        ]),
        el('div', 'qh-story-head-right', [
          el('span', 'qh-story-stage-pill', [stageDots, el('span', '', act.stage)]),
          el('span', 'qh-story-chevron', expanded ? '收起 ▲' : '展开 ▼'),
        ]),
      ],
      { role: 'button', tabindex: '0', 'aria-expanded': expanded ? 'true' : 'false' },
      {
        click: () => {
          ui.storyExpanded = !expanded;
          render();
        },
        keydown: (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            ui.storyExpanded = !expanded;
            render();
          }
        },
      },
    );
    wrap.append(header);

    if (expanded) {
      const avatarChar = String(act.hero.name || '').trim().slice(0, 1) || '主';
      const avatarEl = el('span', 'qh-story-hero-avatar', [
        el('span', 'qh-story-hero-avatar-char', avatarChar),
      ], { 'aria-hidden': 'true' });
      hydratePartnerAvatar(avatarEl, act.hero.avatarKey || act.hero.name);
      const metaRows = [];
      if (act.location) {
        metaRows.push(
          el('div', 'qh-story-meta-row', [
            el('span', 'qh-story-meta-label', '动向'),
            el('span', 'qh-story-meta-val', act.location),
          ]),
        );
      }
      if (act.updatedDay) {
        metaRows.push(
          el('div', 'qh-story-meta-row', [
            el('span', 'qh-story-meta-label', '更新'),
            el('span', 'qh-story-meta-val', act.updatedDay),
          ]),
        );
      }

      const heroRow = el('div', 'qh-story-hero', [
        avatarEl,
        el('div', 'qh-story-hero-body', [
          el('div', 'qh-story-hero-main', [
            el('span', 'qh-story-hero-name', act.hero.name),
            el('span', 'qh-story-hero-source', act.hero.source),
            act.hero.present ? el('span', 'qh-story-hero-present', '在场') : null,
          ]),
          act.hero.identity ? el('div', 'qh-story-hero-id', act.hero.identity) : null,
        ]),
      ]);
      const metaNode = metaRows.length > 0 ? el('div', 'qh-story-meta-list', metaRows) : null;

      const recapsNode = act.recaps.length > 0
        ? el('div', 'qh-story-recaps', act.recaps.map((line) => el('div', 'qh-story-recap-item', line)))
        : null;

      const actions = [];
      if (act.diaryIndex >= 0) {
        actions.push(
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '查看日记',
            { type: 'button' },
            { click: () => jumpToDiary(act.diaryIndex) },
          ),
        );
      }
      actions.push(
        el(
          'button',
          'qh-btn qh-btn--sm ' + (act.pendingWrap ? 'qh-btn--teal' : 'qh-btn--paper'),
          act.pendingWrap ? '取消中断' : '中断任务',
          {
            type: 'button',
            title: act.pendingWrap
              ? '取消下一回合中断并收尾当前篇章'
              : '下一回合由剧情体面写出分道或淡出并结束本篇章',
          },
          {
            click: () => run(
              act.pendingWrap ? '已取消中断任务预约' : '已预约下一回合中断任务',
              (s) => requestStoryArcWrap(s, { cancel: act.pendingWrap }),
              { redraw: false, after: () => { void syncStoryRoleScan(); } },
            ),
          },
        ),
      );
      if (ui.confirmRemoveStoryArc) {
        actions.push(
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--danger',
            '确认删除任务',
            { type: 'button' },
            {
              click: () => {
                ui.confirmRemoveStoryArc = false;
                void run('已删除当前剧情篇章', (s) => removeActiveStoryArc(s), {
                  redraw: false,
                  after: () => { void syncStoryRoleScan(); },
                });
              },
            },
          ),
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '取消',
            { type: 'button' },
            {
              click: () => {
                ui.confirmRemoveStoryArc = false;
                render();
              },
            },
          ),
        );
      } else {
        actions.push(
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--ghost-ink',
            '删除任务',
            { type: 'button', title: '立即彻底删除当前篇章（不占回合、不记入往期）' },
            {
              click: () => {
                ui.confirmRemoveStoryArc = true;
                render();
              },
            },
          ),
        );
      }
      if (completed.length > 0) {
        actions.push(
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--ghost-ink',
            ui.storyHistoryOpen ? '收起往期' : `往期 ${completed.length} 篇`,
            { type: 'button' },
            {
              click: () => {
                ui.storyHistoryOpen = !ui.storyHistoryOpen;
                render();
              },
            },
          ),
        );
      }

      const actScan = ui.storyRoleScan && ui.storyRoleScan.roleName === act.hero.name
        ? ui.storyRoleScan
        : null;
      const actScanDisabled = Boolean(
        !act.away
        && !act.pendingWrap
        && act.hero.source === '世界书'
        && actScan
        && actScan.supported
        && actScan.status === 'disabled',
      );
      if (actScanDisabled) {
        actions.unshift(buildRecheckScanBtn(act.hero.name));
      }
      const actScanWarn = actScanDisabled
        ? el(
          'div',
          'qh-story-scan-note is-warn',
          `世界书${actScan.bookName ? `「${actScan.bookName}」` : ''}中的「${actScan.entryName || act.hero.name}」当前未启用，开启后可点击「重新检测」。`,
        )
        : null;

      wrap.append(
        el('div', 'qh-story-dossier', [
          heroRow,
          metaNode,
          buildStoryYieldNote(sa, 'active'),
          actScanWarn,
          recapsNode,
          el('div', 'qh-story-actions', actions),
        ]),
      );
      const hist = buildCompletedDrawer(completed, sa, { allowLaunch: false });
      if (hist) wrap.append(hist);
    }
    return wrap;
  }

  // 状态 2：待开启预约
  if (sa.pending) {
    const pend = sa.pending;
    const isOrigOld = Boolean(pend.source === '原创');
    const inRel = typeof pend.inRelations === 'boolean'
      ? pend.inRelations
      : Boolean(pend.roleName && (sa.relationNames || []).includes(pend.roleName));
    const desc = !pend.roleName
      ? `已预约在当前区域开启新剧情篇章${pend.theme ? `（倾向：${pend.theme}）` : ''}`
      : (pend.isOldHero
        ? (pend.isPromote
          ? `已预约为「${pend.roleName}」续开第 ${pend.season} 季${pend.season >= 3 ? '（收官季）' : ''}${pend.theme ? `（倾向：${pend.theme}）` : ''}`
          : `已预约为「${pend.roleName}」开启同阶段续篇${pend.theme ? `（倾向：${pend.theme}）` : ''}`)
        : `已预约围绕「${pend.roleName}」启幕${pend.theme ? `（倾向：${pend.theme}）` : ''}`);
    const scan = !isOrigOld && pend.roleName && ui.storyRoleScan && ui.storyRoleScan.roleName === pend.roleName
      ? ui.storyRoleScan
      : null;
    const scanAutoActive = Boolean(scan && scan.supported && (scan.status === 'active' || scan.status === 'constant'));
    const scanDisabled = Boolean(scan && scan.supported && scan.status === 'disabled');
    let scanNoteNode = null;
    if (!isOrigOld && pend.roleName && scan && scan.supported) {
      if (scanAutoActive) {
        const label = scan.entryName || pend.roleName;
        scanNoteNode = el(
          'div',
          'qh-story-scan-note is-ok',
          `已自动激活世界书角色扫描（${label}），直接发送即可按剧情篇章规则启幕。`,
        );
      } else if (scanDisabled) {
        const loc = scan.bookName ? `「${scan.bookName}」` : '';
        scanNoteNode = el(
          'div',
          'qh-story-scan-note is-warn',
          `世界书${loc}中的「${scan.entryName || pend.roleName}」当前未启用，请先在酒馆世界书开启后点击「重新检测」。`,
        );
      } else if (scan.status === 'not_found' || scan.status === 'fallback') {
        scanNoteNode = el(
          'div',
          'qh-story-scan-note',
          `已挂载「${pend.roleName}」隐形关键词扫描；若该角色依赖其他触发词，可在对话中提及或填入打听引子。`,
        );
      }
    }
    const actions = [];
    if (scanDisabled) {
      actions.push(buildRecheckScanBtn(pend.roleName));
    }
    if (isOrigOld && pend.roleName && !pend.heroPresent) {
      actions.push(
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--teal',
          '填入重逢引子',
          { type: 'button', title: '往输入框填入一条打听往季主角近况的重逢引子句' },
          { click: () => { void pushStoryDraftToInput(buildStoryReunionDraft(pend.roleName)); } },
        ),
      );
    } else if (!isOrigOld && pend.roleName && !inRel) {
      actions.push(
        el(
          'button',
          'qh-btn qh-btn--sm ' + (scanAutoActive || scanDisabled ? 'qh-btn--paper' : 'qh-btn--teal'),
          '填入打听引子',
          { type: 'button', title: '填入含角色名的打听句，便于酒馆加载该角色的世界书设定' },
          { click: () => { void pushStoryDraftToInput(buildStoryRoleInquiryDraft(pend.roleName)); } },
        ),
      );
    }
    actions.push(
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        '取消预约',
        { type: 'button' },
        {
          click: () => run('已取消剧情篇章预约', (s) => cancelStoryArcRequest(s), {
            redraw: false,
            after: () => { void syncStoryRoleScan(); },
          }),
        },
      ),
    );
    wrap.append(
      el('div', 'qh-story-pending', [
        el('div', 'qh-story-head-main', [
          el('span', 'qh-story-kicker', '剧情篇章 · 待启幕'),
          el('span', 'qh-story-pending-desc', desc),
        ]),
        buildStoryYieldNote(sa, 'pending'),
        scanNoteNode,
        el('div', 'qh-story-actions', actions),
      ]),
    );
    return wrap;
  }

  // 状态 3：存在轻量前兆（含旅途擦肩过客与老熟人重逢）
  if (sa.omen) {
    const om = sa.omen;
    const isBrush = om.kind === '擦肩';
    const isReunionBrush = isBrush && Number(om.season) >= 2;
    const metaParts = [
      isBrush && !isReunionBrush ? om.alias : (om.heroName || om.alias),
      om.location,
    ].filter(Boolean).join(' · ');
    const kickerText = isReunionBrush
      ? `老熟人重逢 · 第${om.season}季${om.season >= 3 ? '·收官' : ''} · ${om.rank}级`
      : `${isBrush ? '旅途擦肩' : '剧情前兆'} · ${om.rank}级`;
    const actions = [];
    if (isBrush) {
      actions.push(
        el(
          'button',
          'qh-btn qh-btn--sm ' + (om.wakeActive ? 'qh-btn--paper' : 'qh-btn--teal'),
          om.wakeActive ? '取消待重逢' : '开启篇章',
          {
            type: 'button',
            title: om.wakeActive
              ? '取消下一回合重逢启幕预约'
              : '预约下一回合与该过客重逢并正式开启剧情篇章',
          },
          {
            click: async () => {
              let draftOut = '';
              let succeeded = false;
              await run(
                om.wakeActive ? '已取消待重逢预约' : '已预约重逢启幕',
                (s) => {
                  const liveChat = chatArray();
                  const res = wakeStoryOmenRequest(s, {
                    cancel: om.wakeActive,
                    chat: liveChat,
                    chatCount: effectiveChatCount(liveChat),
                    progressCount: progressChatCount(liveChat),
                    eventHooks: currentEventHooks(),
                  });
                  if (res && res.draftText) draftOut = res.draftText;
                  return res;
                },
                {
                  redraw: false,
                  after: () => {
                    succeeded = true;
                    void syncStoryRoleScan();
                  },
                },
              );
              if (succeeded && !om.wakeActive && draftOut) {
                await pushStoryDraftToInput(draftOut, '已预约重逢并填入打听引子（未自动发送）');
              }
            },
          },
        ),
      );
    }
    actions.push(
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper' + (om.locked ? ' is-intent-on' : ''),
        om.locked ? '★ 已锁定' : '☆ 锁定',
        {
          type: 'button',
          title: isBrush
            ? '锁定后跨城遇新过客时不会被替换'
            : '锁定后跨区迁入或重扫不会清除此剧情前兆',
        },
        { click: () => run(om.locked ? '已取消锁定剧情前兆' : '已锁定剧情前兆', (s) => toggleStoryOmenLock(s), { redraw: false }) },
      ),
    );
    if (!isBrush) {
      actions.push(
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--teal',
          '填入切入引子',
          { type: 'button', title: '往输入框填入一条打听风声的引子句' },
          { click: () => { void pushStoryDraftToInput(buildStoryOmenEngageDraft(om)); } },
        ),
      );
    }
    actions.push(
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        ui.storyLauncherOpen ? '收起启幕台' : '自定义启幕',
        { type: 'button' },
        {
          click: () => {
            ui.storyLauncherOpen = !ui.storyLauncherOpen;
            render();
          },
        },
      ),
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--ghost-ink',
        isBrush ? '略过' : '略过前兆',
        { type: 'button', title: isBrush ? '略过该擦肩过客，不再在当前城镇重复触发' : '清除当前剧情前兆，不再提示' },
        {
          click: () => run(isBrush ? '已略过该擦肩过客' : '已略过当前剧情前兆', (s) => dismissStoryOmen(s), {
            redraw: false,
            after: () => { void syncStoryRoleScan(); },
          }),
        },
      ),
    );
    if (completed.length > 0) {
      actions.push(
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--ghost-ink',
          ui.storyHistoryOpen ? '收起往期' : `往期 ${completed.length} 篇`,
          { type: 'button' },
          {
            click: () => {
              ui.storyHistoryOpen = !ui.storyHistoryOpen;
              render();
            },
          },
        ),
      );
    }
    wrap.append(
      el('div', 'qh-story-omen', [
        el('div', 'qh-story-head-main', [
          el('span', 'qh-story-kicker', kickerText),
          el('span', 'qh-story-title', om.title),
          isBrush && om.wakeActive ? el('span', 'qh-story-stage-pill', '待重逢') : null,
          metaParts ? el('span', 'qh-story-omen-meta', metaParts) : null,
        ]),
        om.hook ? el('div', 'qh-story-omen-hook', om.hook) : null,
        buildStoryYieldNote(sa, isBrush && om.wakeActive ? 'omenWake' : 'omen'),
        el('div', 'qh-story-actions', actions),
      ]),
    );
    if (ui.storyLauncherOpen) wrap.append(buildLauncherDrawer(sa, bond));
    const hist = buildCompletedDrawer(completed, sa, { allowLaunch: true });
    if (hist) wrap.append(hist);
    return wrap;
  }

  // 状态 4：空闲精简一行横幅
  const idleActions = [
    el(
      'button',
      'qh-btn qh-btn--sm qh-btn--teal',
      ui.storyLauncherOpen ? '收起启幕台' : '开启新篇章',
      { type: 'button' },
      {
        click: () => {
          ui.storyLauncherOpen = !ui.storyLauncherOpen;
          render();
        },
      },
    ),
    buildStoryPrefBtn(),
  ];
  if (completed.length > 0) {
    idleActions.push(
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--ghost-ink',
        ui.storyHistoryOpen ? '收起往期' : `往期 ${completed.length} 篇`,
        { type: 'button' },
        {
          click: () => {
            ui.storyHistoryOpen = !ui.storyHistoryOpen;
            render();
          },
        },
      ),
    );
  }
  wrap.append(
    el('div', 'qh-story-idle', [
      el('div', 'qh-story-head-main', [
        el('span', 'qh-story-kicker', '剧情篇章'),
        sa.yielding ? el('span', 'qh-story-status-pill is-yield', '礼让中', { title: sa.yieldInfo?.label ? `当前正礼让${sa.yieldInfo.label}` : '当前正礼让优先事件' }) : null,
        el('span', 'qh-story-idle-tip', '围绕其他关键人物展开的长线篇章 · 旅途偶遇、旧案熟人再会或主动预约开启'),
      ]),
      el('div', 'qh-story-actions', idleActions),
    ]),
  );
  if (ui.storyLauncherOpen) wrap.append(buildLauncherDrawer(sa, bond));
  const hist = buildCompletedDrawer(completed, sa, { allowLaunch: true });
  if (hist) wrap.append(hist);
  return wrap;
}
