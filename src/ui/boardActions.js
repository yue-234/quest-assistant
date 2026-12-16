// 委托板笔记已阅/多选动作、任务快捷操作与隐藏事件链抽屉。

import { el, createPaperclipSvg, MAX_NOTE_SELECTION, buildNoteActionText, defaultNoteActionKind } from '../panelViews.js';
import { readNotesSeen, isNoteUnread, countUnreadNotes, markQuestNotesSeen } from '../notesSeen.js';
import { hideEventChain, unhideEventChain, clearHiddenChains } from '../hiddenChains.js';
import { toggleQuestIntent, cycleQuestRewardState, ignoreQuest, abandonQuest } from '../actions.js';
import * as host from '../host.js';
import {
  ui,
  render,
  switchTab,
  toast,
  run,
  chatArray,
  chatCount,
  buildQuestDraft,
  questKeyOf,
} from './panelStore.js';
import { formatQuestDeadline } from '../panelViews.js';
import { formatQuestRankLabel } from '../state.js';
import { ps, copyTextToClipboard, currentEventHooks } from './panelStore.js';

export function ensureNotesSeenSnapshot() {
  if (ui.notesSeenSnapshot === null) {
    ui.notesSeenSnapshot = readNotesSeen(host.readStorage, host.readChatId?.() || '');
  }
  return ui.notesSeenSnapshot;
}

export function recordQuestNotesSeen(item) {
  if (!ps.root || !ps.root.classList.contains('qh-open')) return;
  if (!item || !Array.isArray(item.notes) || item.notes.length === 0) return;
  const qKey = item.notesKey || item.stableNoteId || item.id || '';
  if (!qKey) return;
  const res = markQuestNotesSeen(
    host.readStorage,
    host.writeStorage,
    host.readChatId?.() || '',
    qKey,
    item.notes,
  );
  if (res && res.changed) {
    ps.app?.onUnreadSync?.();
  }
}

export function syncNoteSelectionForItem(item) {
  const qKey = item ? (item.notesKey || item.stableNoteId || item.id || '') : '';
  if (!item || !qKey || !Array.isArray(item.notes) || item.notes.length === 0) {
    ui.noteSel = [];
    ui.noteSelQuestKey = '';
    return [];
  }
  if (ui.noteSelQuestKey !== qKey) {
    ui.noteSel = [];
    ui.noteSelQuestKey = qKey;
    ui.noteActionKind = '';
    return [];
  }
  const byKey = new Map(item.notes.map((n) => [n.key, n]));
  const nextSel = [];
  for (const sel of ui.noteSel) {
    const live = byKey.get(sel.noteKey);
    if (!live) continue;
    nextSel.push({
      uid: `${qKey}:${live.key}`,
      questKey: qKey,
      noteKey: live.key,
      tag: live.tag,
      status: live.status,
    });
    if (nextSel.length >= MAX_NOTE_SELECTION) break;
  }
  ui.noteSel = nextSel;
  return nextSel;
}

export async function handleNoteAppendAction() {
  if (!ui.noteSel.length) return;
  const kind = ui.noteActionKind || defaultNoteActionKind(ui.noteSel);
  const sentence = buildNoteActionText(kind, ui.noteSel.map((n) => n.tag));
  if (!sentence) return;
  if (ui.insertedPiece) {
    host.undoAppend(ui.insertedPiece);
    ui.insertedPiece = '';
  }
  const res = await host.appendInput(sentence);
  if (res.mode === 'appended') {
    ui.insertedPiece = res.insertedPiece;
    toast('已追加到输入框末尾（未自动发送）', 'ok');
  } else if (res.mode === 'clipboard') {
    ui.insertedPiece = '';
    toast('当前输入框不可直接写入，已复制到剪贴板', 'ok');
  } else {
    ui.insertedPiece = '';
    toast('未能写入输入框或剪贴板，请手动复制', 'err');
  }
}

export async function handleNoteCopyAction() {
  if (!ui.noteSel.length) return;
  const kind = ui.noteActionKind || defaultNoteActionKind(ui.noteSel);
  const sentence = buildNoteActionText(kind, ui.noteSel.map((n) => n.tag));
  if (!sentence) return;
  const copied = (await host.copyToClipboard?.(sentence)) || (await copyTextToClipboard(sentence));
  if (copied) {
    toast('已复制到剪贴板', 'ok');
  } else {
    toast('复制失败，请手动选中预览句式复制', 'err');
  }
}

export function rememberViewedClueQuest(item) {
  if (!item || !(item.noteCount > 0)) return;
  const qKey = questKeyOf(item);
  const nKey = String(item.notesKey || item.stableNoteId || item.id || '').trim();
  if (!qKey && !nKey) return;
  ui.lastViewedClueQuest = { questKey: qKey, notesKey: nKey };
}

export function pickNextSelectedQuestKey(list, removedKey) {
  if (!Array.isArray(list) || !list.length) return '';
  const idx = list.findIndex((it) => questKeyOf(it) === removedKey);
  if (idx < 0) return '';
  const nextItem = list[idx + 1] || list[idx - 1] || null;
  return nextItem ? questKeyOf(nextItem) : '';
}

export function clearRemovedQuestSelection(item, removedKey, siblingItems) {
  ui.confirmIgnoreQuest = '';
  ui.confirmDeleteNote = '';
  if (removedKey) {
    delete ui.questSubTab[removedKey];
  }
  if (ui.noteSelQuestKey === removedKey) {
    ui.noteSel = [];
    ui.noteSelQuestKey = '';
    ui.noteActionKind = '';
  }
  if (ui.selectedQuestKey === removedKey) {
    ui.selectedQuestKey = pickNextSelectedQuestKey(siblingItems, removedKey);
  }
  if (ui.mobileExpandedQuestKey === removedKey) {
    ui.mobileExpandedQuestKey = '';
  }
  const nKey = String(item?.notesKey || item?.stableNoteId || item?.id || '').trim();
  if (
    ui.lastViewedClueQuest
    && (
      (removedKey && ui.lastViewedClueQuest.questKey === removedKey)
      || (nKey && ui.lastViewedClueQuest.notesKey === nKey)
    )
  ) {
    ui.lastViewedClueQuest = null;
  }
}

export function executeIgnoreQuest(item, siblingItems = null) {
  const removedKey = questKeyOf(item);
  return run(
    '已忽略',
    (s) => ignoreQuest(s, item.id, item.title, { eventHooks: currentEventHooks() }),
    {
      redraw: false,
      after: () => {
        clearRemovedQuestSelection(item, removedKey, siblingItems);
      },
    },
  );
}

export function executeAbandonQuest(item, siblingItems = null) {
  if (!item || item.isEventChain) return Promise.resolve();
  const removedKey = questKeyOf(item);
  return run(
    '已放弃委托',
    (s) => abandonQuest(s, item.id, item.title, {
      formalTaskName: item.formalTaskName || '',
      eventHooks: currentEventHooks(),
    }),
    {
      redraw: false,
      after: () => {
        clearRemovedQuestSelection(item, removedKey, siblingItems);
      },
    },
  );
}

export function executeHideEventChain(item, siblingItems = null) {
  if (!item || !item.isEventChain) return;
  const removedKey = questKeyOf(item);
  const chatId = host.readChatId?.() || '';
  const res = hideEventChain(host.readStorage, host.writeStorage, chatId, item);
  clearRemovedQuestSelection(item, removedKey, siblingItems);
  const shown = item.displayTitle || item.title || '事件链';
  toast(res.changed ? `已从手记隐藏「${shown}」，可在列表底部恢复` : `「${shown}」已处于隐藏状态`, 'ok');
  render({ resetScroll: false });
  ps.app?.onUnreadSync?.();
}

export function executeUnhideEventChain(item) {
  if (!item) return;
  const chatId = host.readChatId?.() || '';
  const res = unhideEventChain(host.readStorage, host.writeStorage, chatId, item);
  ui.confirmIgnoreQuest = '';
  if (!res.keys.length) ui.hiddenChainsExpanded = false;
  const restoredKey = questKeyOf(item);
  if (restoredKey) {
    ui.questCategory = '全部';
    ui.selectedQuestKey = restoredKey;
  }
  const shown = item.displayTitle || item.title || '事件链';
  toast(`已恢复显示「${shown}」`, 'ok');
  render({ resetScroll: false });
  ps.app?.onUnreadSync?.();
}

export function executeClearHiddenChains(hiddenList = []) {
  const chatId = host.readChatId?.() || '';
  clearHiddenChains(host.writeStorage, chatId);
  ui.confirmIgnoreQuest = '';
  ui.hiddenChainsExpanded = false;
  if (Array.isArray(hiddenList) && hiddenList.length) {
    ui.questCategory = '全部';
    if (!ui.selectedQuestKey) {
      ui.selectedQuestKey = questKeyOf(hiddenList[0]);
    }
  }
  toast('已恢复全部已隐藏事件链', 'ok');
  render({ resetScroll: false });
  ps.app?.onUnreadSync?.();
}

/** 渲染列表底部的低调折叠入口：仅在当前存在活跃的已隐藏事件链时显示，随时一键拉回。 */
export function renderHiddenChainsDrawer(hiddenList = []) {
  if (!Array.isArray(hiddenList) || hiddenList.length === 0) {
    ui.hiddenChainsExpanded = false;
    return null;
  }
  const open = Boolean(ui.hiddenChainsExpanded);
  const box = el('div', 'qh-hidden-chains' + (open ? ' is-open' : ''));
  box.append(
    el(
      'button',
      'qh-hidden-chains-toggle',
      [
        el('span', 'qh-hidden-chains-label', `已隐藏事件链 (${hiddenList.length})`),
        el('span', 'qh-hidden-chains-arrow', open ? '▾' : '▸', { 'aria-hidden': 'true' }),
      ],
      {
        type: 'button',
        'aria-expanded': open ? 'true' : 'false',
        title: open ? '收起已隐藏事件链' : '展开并恢复已隐藏的事件链',
      },
      {
        click: () => {
          ui.hiddenChainsExpanded = !ui.hiddenChainsExpanded;
          render({ resetScroll: false });
        },
      },
    ),
  );
  if (open) {
    const body = el('div', 'qh-hidden-chains-body');
    const headRow = el('div', 'qh-hidden-chains-meta', [
      el('span', 'qh-hidden-chains-hint', '仅从手记隐藏，不影响原事件链变量'),
      hiddenList.length > 1
        ? el(
            'button',
            'qh-hidden-chains-restore-all',
            '全部恢复',
            { type: 'button', title: '恢复显示全部已隐藏事件链' },
            { click: () => executeClearHiddenChains(hiddenList) },
          )
        : null,
    ]);
    body.append(headRow);
    const ul = el('div', 'qh-hidden-chains-list');
    hiddenList.forEach((item) => {
      const subText = item.eventStage || item.location || item.category || '';
      ul.append(
        el('div', 'qh-hidden-chains-row', [
          el('div', 'qh-hidden-chains-info', [
            el('span', 'qh-hidden-chains-title', item.displayTitle || item.title),
            subText ? el('span', 'qh-hidden-chains-sub', subText) : null,
          ]),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-hidden-chains-restore-btn',
            '恢复显示',
            { type: 'button', title: '将该事件链恢复显示到委托列表' },
            { click: () => executeUnhideEventChain(item) },
          ),
        ]),
      );
    });
    body.append(ul);
    box.append(body);
  }
  return box;
}

/** 渲染未接取任务卡片右上角快捷操作（锁定 + 两步确认忽略，PC 左页与手机列表共用）。 */
export function renderCardQuickActions(item, key, siblingItems = null) {
  const confirmToken = `card:${key}`;
  if (ui.confirmIgnoreQuest === confirmToken) {
    return el('div', 'qh-index-quick is-confirming', [
      el(
        'button',
        'qh-trait-btn is-confirm qh-ignore-confirm-btn',
        '确认忽略',
        { type: 'button', title: '确认忽略并移出当前委托板' },
        {
          click: (ev) => {
            ev.stopPropagation();
            void executeIgnoreQuest(item, siblingItems);
          },
        },
      ),
      el(
        'button',
        'qh-trait-btn is-cancel qh-ignore-cancel-btn',
        '取消',
        { type: 'button', title: '取消忽略' },
        {
          click: (ev) => {
            ev.stopPropagation();
            ui.confirmIgnoreQuest = '';
            render();
          },
        },
      ),
    ]);
  }
  return el('div', 'qh-index-quick', [
    el(
      'button',
      'qh-icon-mini' + (item.intent ? ' is-on' : ''),
      item.intent ? '★' : '☆',
      {
        type: 'button',
        title: item.intent ? '取消锁定' : '锁定委托（换区或重扫不清除）',
        'aria-label': item.intent ? '取消锁定' : '锁定委托',
      },
      {
        click: (ev) => {
          ev.stopPropagation();
          ui.confirmIgnoreQuest = '';
          void run(
            item.intent ? '已取消锁定' : '已锁定任务',
            (s) => toggleQuestIntent(s, item.id, item.title),
            { redraw: false },
          );
        },
      },
    ),
    el(
      'button',
      'qh-icon-mini is-danger',
      '✕',
      { type: 'button', title: '忽略该委托（需二次确认）', 'aria-label': '忽略该委托' },
      {
        click: (ev) => {
          ev.stopPropagation();
          ui.confirmIgnoreQuest = confirmToken;
          render();
        },
      },
    ),
  ]);
}

/** 按优先级筛选任务卡片左上角标签（最多 5 枚；已接取「进行中」已挪至右上角专属角标，笔记优先级高于已锁定 ★ 防截断未读红点）。 */
export function buildCardPriorityBadges(item, catCls, unreadNoteCnt = 0, { onOpenNotes = null } = {}) {
  const leadBadge = item.isEventChain
    ? el('span', 'qh-qbadge qh-qbadge--chain', '事件链')
    : (item.fromFormalOnly
      ? el('span', 'qh-qbadge qh-qbadge--sync', '原版任务')
      : el('span', `qh-qbadge qh-qbadge--cat ${catCls}`, item.category));
  const badges = [leadBadge];
  if (item.rank && item.rank !== '事件链' && item.rank !== '原版') {
    badges.push(el('span', 'qh-qbadge qh-qbadge--rank', formatQuestRankLabel(item.rank)));
  }
  if (item.progress) badges.push(el('span', 'qh-qbadge qh-qbadge--progress', '变动'));
  const dlInfo = formatQuestDeadline(item);
  if (dlInfo) badges.push(el('span', `qh-qbadge qh-qbadge--deadline is-${dlInfo.urgency}`, dlInfo.badgeText));
  if (item.noteCount > 0) {
    const noteChildren = [
      `笔记 ${item.noteCount}`,
      unreadNoteCnt > 0 ? el('span', 'qh-note-unread-dot', null, { 'aria-label': '未读笔记' }) : null,
    ];
    if (typeof onOpenNotes === 'function') {
      badges.push(
        el(
          'button',
          'qh-qbadge qh-qbadge--notes is-clickable',
          noteChildren,
          { type: 'button', title: '点击直接打开本任务的行动笔记' },
          {
            click: (ev) => {
              ev.stopPropagation();
              onOpenNotes(item);
            },
          },
        ),
      );
    } else {
      badges.push(el('span', 'qh-qbadge qh-qbadge--notes', noteChildren));
    }
  }
  if (item.intent && !item.accepted) badges.push(el('span', 'qh-qbadge qh-qbadge--intent', '★'));
  return badges.slice(0, 5);
}
