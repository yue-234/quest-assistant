// 任务行动笔记列表、粘底交互操作栏与旧偏好升级提醒弹窗。

import {
  MIN_ENABLED_MICROS,
  MIN_ENABLED_PERFORMANCE_MICROS,
  MIN_ENABLED_TACTICAL_MICROS,
} from '../questPrefs.js';
import { el, createPaperclipSvg } from './domPrimitives.js';

export const MAX_NOTE_SELECTION = 5;

export const NOTE_ACTION_MODES = [
  { id: 'verify', label: '核实' },
  { id: 'show', label: '出示' },
  { id: 'prep', label: '准备' },
  { id: 'raw', label: '只插入词条' },
];

const NOTE_STATUS_META = {
  备忘: { cls: 'is-memo', label: '' },
  已核实: { cls: 'is-verified', label: '已核实' },
  已准备: { cls: 'is-prepared', label: '已准备' },
  已推翻: { cls: 'is-refuted', label: '已推翻' },
};

/** 构造 4 种固定单主语句式（核实 / 出示 / 准备 / 只插入词条）。 */
export function buildNoteActionText(actionKind, tags = []) {
  const cleanTags = (Array.isArray(tags) ? tags : [])
    .map((t) => String(t ?? '').trim())
    .filter(Boolean)
    .slice(0, MAX_NOTE_SELECTION);
  if (!cleanTags.length) return '';
  const quoted = cleanTags.map((t) => `「${t}」`).join('');
  if (actionKind === 'show') return `我把${quoted}拿给对方看。`;
  if (actionKind === 'prep') return `我已经按${quoted}做好准备，现在出发。`;
  if (actionKind === 'raw') return quoted;
  return cleanTags.length === 1
    ? `我想核实${quoted}这条线索。`
    : `我想核实${quoted}这几条线索。`;
}

/** 按首个选中条目的状态给出默认动作类型（素纸备忘默认只插入词条，不预设动作）。 */
export function defaultNoteActionKind(selectedNotes = []) {
  const first = Array.isArray(selectedNotes) && selectedNotes.length ? selectedNotes[0] : null;
  if (!first) return 'raw';
  if (first.status === '已准备') return 'prep';
  if (first.status === '已核实') return 'show';
  return 'raw';
}

/** 渲染单个任务的「行动笔记」便签墙（素纸备忘 + 成果印章：常驻完整展示，整张卡片可点勾选，修改模式支持两步确认删除）。 */
export function renderQuestNotesPane(
  item,
  {
    compact = false,
    editMode = false,
    seenSnapshot = null,
    selectedUids = null,
    confirmDeleteNote = '',
    isNoteUnreadFn = null,
    onToggleSelect,
    onToggleConfirmDelete,
    onDeleteNote,
  } = {},
) {
  const pane = el('div', 'qh-notes-pane' + (compact ? ' is-compact' : ''));
  const notes = Array.isArray(item?.notes) ? item.notes : [];
  const counts = item?.noteCounts || { total: 0, memo: 0, verified: 0, prepared: 0, refuted: 0 };
  const questKey = item?.notesKey || item?.stableNoteId || item?.id || '';
  const selSet = selectedUids instanceof Set ? selectedUids : new Set(Array.isArray(selectedUids) ? selectedUids : []);

  // PC 端迷你状态计数行（手机端 <=768px 隐藏且 compact 下不渲染多余 1 行摘要）
  if (!compact) {
    const bits = [];
    const memoCount = Number(counts.memo ?? counts.pending) || 0;
    if (memoCount > 0) bits.push(`${memoCount} 条备忘`);
    if (counts.verified > 0) bits.push(`${counts.verified} 已核实`);
    if (counts.prepared > 0) bits.push(`${counts.prepared} 已准备`);
    if (counts.refuted > 0) bits.push(`${counts.refuted} 已推翻`);
    if (bits.length > 0) {
      pane.append(
        el('div', 'qh-notes-mini-counts', [
          el('span', 'qh-notes-mini-text', bits.join(' · ')),
          el('span', 'qh-notes-pc-tip', `点选便签组合句式（最多 ${MAX_NOTE_SELECTION} 条）`),
        ]),
      );
    }
  }

  if (notes.length === 0) {
    pane.append(el('div', 'qh-notes-empty', '当前任务暂无行动笔记。'));
    return pane;
  }

  const board = el('div', 'qh-note-board' + (editMode ? ' is-edit-mode' : ''));
  const useTwoColMasonry = !compact && !editMode;
  const cols = useTwoColMasonry ? [el('div', 'qh-note-col'), el('div', 'qh-note-col')] : null;

  notes.forEach((note, idx) => {
    const noteUid = `${questKey}:${note.key}`;
    const isSelected = selSet.has(noteUid);
    const isUnread = typeof isNoteUnreadFn === 'function' ? Boolean(isNoteUnreadFn(seenSnapshot, questKey, note)) : false;
    const meta = NOTE_STATUS_META[note.status] || NOTE_STATUS_META['备忘'];
    const confirming = Boolean(editMode && !note.preset && confirmDeleteNote === noteUid);

    const row = el(
      'div',
      `qh-note-row ${meta.cls}${isSelected ? ' is-selected' : ''}${note.used ? ' is-used' : ''}${confirming ? ' is-confirming' : ''}`,
      null,
      {
        'data-note-uid': noteUid,
        'data-note-key': note.key,
        style: `--qh-note-order: ${idx};`,
        role: 'checkbox',
        tabindex: '0',
        'aria-checked': isSelected ? 'true' : 'false',
        'aria-label': meta.label ? `${meta.label}：${note.tag}` : note.tag,
      },
      {
        click: (ev) => {
          if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.qh-trait-actions')) {
            return;
          }
          onToggleSelect?.(item, note, row);
        },
        keydown: (ev) => {
          if (ev.key !== 'Enter' && ev.key !== ' ') return;
          if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.qh-trait-actions')) {
            return;
          }
          ev.preventDefault?.();
          onToggleSelect?.(item, note, row);
        },
      },
    );

    const topBar = el('div', 'qh-note-row-top');
    const leftMeta = el('div', 'qh-note-row-badges', [
      el('span', 'qh-note-check', isSelected ? '✓' : '', { 'aria-hidden': 'true' }),
      el('span', 'qh-note-tag', note.tag),
      note.status === '已准备' && note.used ? el('span', 'qh-note-used-pill', '已用') : null,
      isUnread ? el('span', 'qh-note-unread-dot', null, { title: '新线索 / 状态更新', 'aria-label': '未读' }) : null,
    ]);
    if (meta.label) {
      const rightMeta = el('div', 'qh-note-row-right', [
        el('span', `qh-note-status ${meta.cls}`, meta.label),
      ]);
      topBar.append(leftMeta, rightMeta);
    } else {
      topBar.append(leftMeta);
    }

    const detailWrap = el('div', 'qh-note-detail');

    if (note.status === '已推翻' && (note.oldClaim || note.refuteReason)) {
      const refutedBody = el('div', 'qh-note-body qh-note-body--refuted', [
        note.oldClaim ? el('del', 'qh-note-old-claim', note.oldClaim) : null,
        note.oldClaim && note.refuteReason ? el('span', 'qh-note-arrow', ' → ') : null,
        note.refuteReason ? el('span', 'qh-note-refute-reason', note.refuteReason) : null,
      ]);
      detailWrap.append(refutedBody);
    } else if (note.content) {
      detailWrap.append(el('div', 'qh-note-body', note.content));
    }

    const detailFoot = el('div', 'qh-note-detail-foot');
    if (note.source) {
      detailFoot.append(el('span', 'qh-note-source-foot', `来自 · ${note.source}`));
    }
    if (editMode && !note.preset) {
      const acts = el('div', 'qh-trait-actions');
      if (confirming) {
        acts.append(
          el(
            'button',
            'qh-trait-btn is-confirm',
            '确认删除',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onDeleteNote?.(questKey, note.key);
              },
            },
          ),
          el(
            'button',
            'qh-trait-btn is-cancel',
            '取消',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onToggleConfirmDelete?.('');
              },
            },
          ),
        );
      } else {
        acts.append(
          el(
            'button',
            'qh-trait-btn is-delete',
            '删除',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onToggleConfirmDelete?.(noteUid);
              },
            },
          ),
        );
      }
      detailFoot.append(acts);
    }
    if (detailFoot.children.length > 0) {
      detailWrap.append(detailFoot);
    }

    row.append(topBar, detailWrap);
    if (cols) {
      cols[idx % 2].append(row);
    } else {
      board.append(row);
    }
  });

  if (cols) {
    board.append(cols[0], cols[1]);
  }

  pane.append(board);
  return pane;
}

/**
 * 渲染底部固定行动笔记操作栏（挂载在 .qh-page-right 或 .qh-mobile-scroll 直接子节点上，避免被卡片 overflow:hidden 截断）。
 * 未勾选条目时默认隐身，勾选 >= 1 条后自动浮现；提供 _sync() 原地更新，勾选或切换动作无需整页重绘。
 */
export function renderNotesStickyBar({
  compact = false,
  visible = false,
  selectedNotes = [],
  actionKind = 'verify',
  onSelectAction,
  onAppend,
  onCopy,
  onClear,
} = {}) {
  const bar = el('div', 'qh-notes-sticky-bar' + (compact ? ' is-compact' : ''));
  const activeWrap = el('div', 'qh-notes-sticky-active');

  const modeRow = el('div', 'qh-notes-mode-row');
  const modeBtns = new Map();
  NOTE_ACTION_MODES.forEach((m) => {
    const btn = el(
      'button',
      'qh-notes-mode-btn',
      m.label,
      { type: 'button', 'data-note-action': m.id, 'aria-pressed': 'false' },
      { click: () => onSelectAction?.(m.id) },
    );
    modeBtns.set(m.id, btn);
    modeRow.append(btn);
  });

  const previewEl = el('div', 'qh-notes-preview');
  const btnRow = el('div', 'qh-notes-action-btns');

  const appendBtn = el(
    'button',
    `qh-btn qh-btn--sm ${compact ? 'qh-btn--paper' : 'qh-btn--teal'} qh-notes-append-btn`,
    '追加到输入框',
    { type: 'button', title: '安全追加到聊天输入框末尾，不会自动发送' },
    { click: () => onAppend?.() },
  );
  const copyBtn = el(
    'button',
    `qh-btn qh-btn--sm ${compact ? 'qh-btn--teal' : 'qh-btn--paper'} qh-notes-copy-btn`,
    '复制这句',
    { type: 'button', title: '复制组合后的句式到剪贴板' },
    { click: () => onCopy?.() },
  );
  const clearBtn = el(
    'button',
    'qh-btn qh-btn--sm qh-btn--ghost-ink qh-notes-clear-btn',
    '清空',
    { type: 'button' },
    { click: () => onClear?.() },
  );

  // 移动端以「复制这句」作为首要出口，PC 端以「追加到输入框」作为首要出口
  if (compact) {
    btnRow.append(copyBtn, appendBtn, clearBtn);
  } else {
    btnRow.append(appendBtn, copyBtn, clearBtn);
  }

  activeWrap.append(modeRow, previewEl, btnRow);
  bar.append(activeWrap);

  const sync = (nextSelected, nextAction, nextVisible) => {
    const list = Array.isArray(nextSelected) ? nextSelected : [];
    const hasSel = list.length > 0;
    const show = Boolean(nextVisible) && hasSel;
    bar.hidden = !show;
    if (!show) return;
    const kind = nextAction || defaultNoteActionKind(list);
    modeBtns.forEach((btn, id) => {
      const active = id === kind;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const textPreview = buildNoteActionText(kind, list.map((n) => n.tag));
    previewEl.textContent = textPreview;
    clearBtn.textContent = `清空 (${list.length})`;
  };

  bar._sync = sync;
  sync(selectedNotes, actionKind, visible);
  return bar;
}

export function renderPrefsResetModal({ onConfirm } = {}) {
  return el(
    'div',
    'qh-prefs-reset-dialog',
    [
      el('div', 'qh-prefs-reset-head', [
        el('span', 'qh-prefs-reset-badge', '重要更新提醒'),
        el('h2', 'qh-prefs-reset-title', '委托定制规则已升级，原有偏好已重置'),
      ]),
      el('div', 'qh-prefs-reset-body', [
        el(
          'p',
          'qh-prefs-reset-lead',
          '为避免旧版配置与新版生成规则冲突，你原有的默认偏好、自定义命名方案及当前存档的旧偏好已自动恢复为默认均衡。',
        ),
        el('div', 'qh-prefs-reset-points', [
          el(
            'div',
            'qh-prefs-reset-point',
            `微词条现已划分为「演出」与「博弈」两类，剧情任务优先采用 1 演出 + 1 博弈搭配，最低保留调整为总计 ≥ ${MIN_ENABLED_MICROS} 个（演出 ≥ ${MIN_ENABLED_PERFORMANCE_MICROS}、博弈 ≥ ${MIN_ENABLED_TACTICAL_MICROS}）。`,
          ),
          el(
            'div',
            'qh-prefs-reset-point',
            '如需个性化定制，可随时点击委托板右上角的「委托定制」按新分类重新配置。',
          ),
        ]),
      ]),
      el('div', 'qh-prefs-reset-actions', [
        el(
          'button',
          'qh-btn qh-btn--teal qh-prefs-reset-confirm',
          '我知道了',
          { type: 'button', 'aria-label': '我知道了，关闭升级提醒弹窗' },
          { click: () => onConfirm?.() },
        ),
      ]),
    ],
    { role: 'alertdialog', 'aria-modal': 'true', 'aria-label': '委托定制规则升级提醒' },
  );
}

