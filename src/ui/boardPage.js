// 委托板主视图渲染（PC 双页手记 / Mobile 随身便签本）。

import {
  el,
  renderNoteCallout,
  createCrestIcon,
  createWaxSealSvg,
  renderReceiptsStrip,
} from '../panelViews.js';
import { formatQuestRankLabel, questDisplayGroup } from '../state.js';
import { dismissReceipt, toggleQuestIntent } from '../actions.js';
import { readNotesSeen, countUnreadNotes } from '../notesSeen.js';
import * as host from '../host.js';
import {
  ui,
  ps,
  render,
  cancelOpen,
  run,
  questCatClass,
  questKeyOf,
} from './panelStore.js';
import {
  recordQuestNotesSeen,
  syncNoteSelectionForItem,
  rememberViewedClueQuest,
  executeIgnoreQuest,
  executeAbandonQuest,
  renderHiddenChainsDrawer,
  renderCardQuickActions,
  buildCardPriorityBadges,
} from './boardActions.js';
import { buildFocusAndRescanControls, canOpenNotesSubView, renderQuestDossier } from './boardDossier.js';
import { renderStoryBanner } from './storyBanner.js';
import { formatQuestDeadline, defaultNoteActionKind, renderNotesStickyBar } from '../panelViews.js';
import { effectiveChatCount, progressChatCount } from '../state.js';
import { REWARD_DISPLAY_MODES } from '../rewardDisplay.js';
import { jumpToDiary, chatArray } from './panelStore.js';
import { ensureNotesSeenSnapshot, handleNoteAppendAction, handleNoteCopyAction } from './boardActions.js';

export function renderBoardView(state, qb, { regionDisplay, compact }) {
  // 处理来自外部悬浮导航条/线索气泡的直达定位请求
  if (ui.pendingOpenTarget) {
    const target = ui.pendingOpenTarget;
    ui.pendingOpenTarget = null;
    const tQKey = String(target.questKey || '').trim();
    const tNKey = String(target.notesKey || '').trim();
    let matched = null;
    if (tQKey) {
      matched = qb.items.find((it) => questKeyOf(it) === tQKey) || null;
    }
    if (!matched && tNKey) {
      matched = qb.items.find(
        (it) => (it.notesKey && it.notesKey === tNKey) || (it.stableNoteId && it.stableNoteId === tNKey),
      ) || null;
    }
    if (!matched && target.subTab === 'notes') {
      matched = qb.items.find((it) => it.noteCount > 0) || null;
    }
    if (matched) {
      const mKey = questKeyOf(matched);
      ui.questCategory = '全部';
      ui.selectedQuestKey = mKey;
      ui.mobileExpandedQuestKey = compact ? mKey : '';
      if (target.subTab === 'notes' && matched.noteCount > 0) {
        ui.questSubTab[mKey] = 'notes';
      } else if (target.subTab === 'detail') {
        ui.questSubTab[mKey] = 'detail';
      }
    }
  }

  if (
    (qb.counts.eventChain === 0 && ui.questCategory === '事件链')
    || (qb.counts.story === 0 && ui.questCategory === '剧情任务')
  ) {
    ui.questCategory = '全部';
  }
  const activeCategory = ['全部', '事件链', '剧情任务', '本地主线', '支线任务'].includes(ui.questCategory)
    ? ui.questCategory
    : '全部';
  const filtered = activeCategory === '全部'
    ? qb.items
    : qb.items.filter((it) => questDisplayGroup(it) === activeCategory);

  // 校验选中项
  let selectedItem = filtered.find((it) => questKeyOf(it) === ui.selectedQuestKey) || null;
  if (!selectedItem && filtered.length > 0) {
    selectedItem = filtered[0];
    ui.selectedQuestKey = questKeyOf(selectedItem);
  }
  if (compact) {
    if (ui.mobileExpandedQuestKey === '__none__') {
      ui.mobileExpandedQuestKey = '';
    }
    if (ui.mobileExpandedQuestKey && !filtered.some((it) => questKeyOf(it) === ui.mobileExpandedQuestKey)) {
      ui.mobileExpandedQuestKey = '';
    }
  }

  const regionBlock = buildFocusAndRescanControls(state, qb, regionDisplay);
  const storyBannerNode = renderStoryBanner(qb.storyArc, { bond: qb.bond, compact });
  const quietReasonLabel = (reason) => {
    if (reason === 'custom') return '已手动标记';
    if (reason === 'god_nation') return '个人神国';
    if (reason === 'special') return '额外/命定空间';
    if (reason === 'non_geo') return '非地理据点';
    if (reason === 'private') return '私密室内空间';
    if (reason === 'hook') return '事件链静默区';
    return '静默空间';
  };
  const notices = [];
  if (qb.rescanInFlight) {
    notices.push(
      renderNoteCallout('地区情报重扫正在随当前 AI 回复生成中，请等待本轮回复结束查看更新后的本地情报。'),
    );
  } else if (qb.rescanPending && (qb.isQuietSpace || qb.noLocation)) {
    notices.push(
      renderNoteCallout(
        qb.rescanPendingWildExplore
          ? '当前处于静默空间或尚未读取到世界地点，已预约的野外探索不会在下轮触发；可点击上方「取消探索预约」撤销，或推进一轮后自动清理。'
          : (qb.nullCore
            ? '当前处于静默空间或尚未读取到世界地点，已预约的地区情报重扫不会在下轮触发；可点击上方「取消预约重扫」恢复今日免费次数，直接推进一轮后也会自动恢复。'
            : `当前处于静默空间或尚未读取到世界地点，已预约的地区情报重扫不会在下轮触发；可点击上方「取消预约重扫」立即退还 ${qb.rescanFp} FP，直接推进一轮后也会自动退还。`),
        'warn',
      ),
    );
  } else if (qb.rescanPending) {
    notices.push(
      renderNoteCallout(
        qb.rescanPendingWildExplore
          ? '野外区域机遇探索已预约（免费）：下一回合将生成当前野外区域的无雇主机遇与线索，已接取与已锁定委托原样保留（发送下一条消息前可点击上方「取消探索预约」撤销）。'
          : '地区情报重扫已预约：下一回合将刷新所有未接取且未锁定的本地委托与未锁定剧情前兆，已接取与已锁定委托原样保留（发送下一条消息前可点击上方「取消预约重扫」撤销）。',
      ),
    );
  } else if (qb.noLocation) {
    notices.push(
      renderNoteCallout(
        '尚未读取到当前世界地点，推进首轮确定位置后将自动识别常规城镇、野外或特殊空间。',
      ),
    );
  } else if (qb.isQuietSpace && qb.quietFrozen) {
    notices.push(
      renderNoteCallout(
        `当前位于静默空间「${qb.regionName || qb.rawLocation}」（${quietReasonLabel(qb.quietSpaceReason)}），已暂留「${qb.boardRegionName}」情报板；不刷本地委托与旅途偶遇，离开后自动同步。`,
      ),
    );
  } else if (qb.isQuietSpace) {
    notices.push(
      renderNoteCallout(
        `当前位于静默空间「${qb.regionName || qb.rawLocation}」（${quietReasonLabel(qb.quietSpaceReason)}），不刷本地委托与旅途偶遇；抵达常规城镇或野外区域后启用任务情报板。`,
      ),
    );
  } else if (qb.wildFrozen) {
    notices.push(
      renderNoteCallout(
        `当前位于野外冒险区「${qb.regionName}」，已暂留「${qb.boardRegionName}」情报板；抵达城镇/营地后自动刷新，或可点击「探索本区机遇（免费）」获取本地机遇。`,
      ),
    );
  } else if (qb.isWildRegion && !qb.boardRegionName && !qb.boardRegionKey) {
    notices.push(
      renderNoteCallout(
        `当前位于野外冒险区「${qb.regionName}」，抵达城镇/营地后自动建立情报板，或可点击「探索本区机遇（免费）」获取本地机遇。`,
      ),
    );
  } else if (qb.regionChanged && qb.isIsolatedLoc) {
    notices.push(
      renderNoteCallout(
        `当前身处隔绝环境，暂缓自动同步「${qb.regionName}」情报，回到常规区域后自动刷新。`,
      ),
    );
  } else if (qb.regionChanged) {
    notices.push(
      renderNoteCallout(
        `已进入新区域「${qb.regionName}」（板上仍为「${qb.boardRegionName}」旧情报），下一回合将自动同步本地区任务。`,
        'warn',
      ),
    );
  }

  const filterBar = el('div', 'qh-quest-filter');
  const catOptions = [
    { value: '全部', text: `全部 ${qb.counts.total}` },
    ...(qb.counts.eventChain > 0 ? [{ value: '事件链', text: `事件链 ${qb.counts.eventChain}` }] : []),
    ...(qb.counts.story > 0 ? [{ value: '剧情任务', text: `剧情 ${qb.counts.story}` }] : []),
    { value: '本地主线', text: `主线 ${qb.counts.local}` },
    { value: '支线任务', text: `支线 ${qb.counts.side}` },
  ];
  catOptions.forEach((opt) => {
    filterBar.append(
      el(
        'button',
        'qh-quest-pill' + (activeCategory === opt.value ? ' is-active' : ''),
        opt.text,
        { type: 'button' },
        {
          click: () => {
            ui.questCategory = opt.value;
            ui.confirmDeleteTrait = '';
            ui.confirmIgnoreQuest = '';
            render();
          },
        },
      ),
    );
  });

  const receiptsNode = renderReceiptsStrip(qb.receipts, {
    mysteryRewards: ui.rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY,
    rewardScale: ui.rewardScale,
    onDismiss: (receiptId) => run(
      '已收起结案回执',
      (s) => {
        const liveChat = chatArray();
        return dismissReceipt(s, receiptId, {
          chat: liveChat,
          chatCount: effectiveChatCount(liveChat),
          progressCount: progressChatCount(liveChat),
        });
      },
      { redraw: false },
    ),
    onJumpDiary: (diaryIdx) => jumpToDiary(diaryIdx),
  });

  const rescanTip = qb.nullCore
    ? '也可以点击上方按钮每日免费重扫 1 次。'
    : `也可以点击上方按钮消耗 ${qb.rescanFp} FP 主动重扫。`;

  const buildEmptyQuestNote = () => {
    const emptyTitle = qb.counts.total > 0
      ? '该分类暂无委托'
      : (qb.noLocation
        ? '等待同步当前位置'
        : (qb.isQuietSpace
          ? '静默休整空间'
          : (qb.isWildRegion
            ? (qb.rescanPendingWildExplore ? '已预约探索本区机遇' : '暂未探索本区机遇')
            : '暂无地区委托')));
    const emptyDesc = qb.counts.total > 0
      ? '当前筛选分类下没有任务情报，可切回「全部」查看其余委托。'
      : (qb.noLocation
        ? '开局尚未写入世界地点，推进首轮确定实际位置后会自动按城镇、野外或静默空间同步。'
        : (qb.isQuietSpace
          ? '当前位于额外空间、神国或私密休整区，不刷新本地委托与旅途偶遇；离开进入常规城镇或野外后再按当地规则启用。'
          : (qb.isWildRegion
            ? (qb.rescanPendingWildExplore
              ? '推进下一回合后，将按当前野外生态为你探索 2~3 条非公开机遇（免费）。'
              : (qb.wildFreeExplore
                ? '当前位于野外冒险区，默认暂缓自动建板；抵达城镇/营地后自动建立情报板，或点击上方「探索本区机遇（免费）」立即探索本地机遇。'
                : `当前位于野外冒险区，默认暂缓自动补板；抵达城镇/营地后自动刷新，${rescanTip}`))
            : `推进下一回合后，手记会根据当前位置与剧情自动收录本地主线与支线委托；${rescanTip}`)));
    return el('div', 'qh-parchment-empty', [
      el('div', 'qh-parchment-empty-seal', '委'),
      el('div', 'qh-parchment-empty-title', emptyTitle),
      el('p', 'qh-parchment-empty-desc', emptyDesc),
    ]);
  };

  const seenSnapshot = ensureNotesSeenSnapshot();
  const buildStickyBarForItem = (activeItem) => {
    const activeHasNotes = Boolean(activeItem && Array.isArray(activeItem.notes) && activeItem.notes.length > 0);
    const activeQKey = activeItem ? questKeyOf(activeItem) : '';
    const activeSubTab = activeHasNotes && ui.questSubTab[activeQKey] === 'notes' ? 'notes' : 'detail';
    const selList = activeHasNotes ? syncNoteSelectionForItem(activeItem) : [];
    const stickyBar = renderNotesStickyBar({
      compact,
      visible: activeHasNotes && activeSubTab === 'notes',
      selectedNotes: selList,
      actionKind: ui.noteActionKind || defaultNoteActionKind(selList),
      onSelectAction: (kind) => {
        ui.noteActionKind = kind;
        stickyBar._sync(ui.noteSel, kind, true);
      },
      onAppend: () => { void handleNoteAppendAction(); },
      onCopy: () => { void handleNoteCopyAction(); },
      onClear: () => {
        ui.noteSel = [];
        ui.noteActionKind = '';
        if (ps.root) {
          ps.root.querySelectorAll('.qh-note-row.is-selected').forEach((node) => {
            node.classList.remove('is-selected');
            node.setAttribute('aria-checked', 'false');
            const chk = node.querySelector('.qh-note-check');
            if (chk) chk.textContent = '';
          });
        }
        stickyBar._sync([], 'verify', true);
      },
    });
    return stickyBar;
  };

  // Mobile 随身便签本布局：一级列表页 ⇄ 独立二级详情页（进入行动笔记时自动隐藏外层返回栏，杜绝双返回按钮堆叠）
  if (compact) {
    const mobileDetailItem = ui.mobileExpandedQuestKey
      ? filtered.find((it) => questKeyOf(it) === ui.mobileExpandedQuestKey) || null
      : null;

    if (mobileDetailItem) {
      const mobileStickyBar = buildStickyBarForItem(mobileDetailItem);
      const mobileQKey = questKeyOf(mobileDetailItem);
      const mobileInNotes = canOpenNotesSubView(mobileDetailItem, true) && ui.questSubTab[mobileQKey] === 'notes';
      const rightAction = mobileDetailItem.accepted || mobileDetailItem.fromFormalOnly
        ? el('span', 'qh-accepted-pill', '进行中')
        : el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper' + (mobileDetailItem.intent ? ' is-intent-on' : ''),
            mobileDetailItem.intent ? '★ 已锁定' : '☆ 锁定',
            { type: 'button', title: '锁定后换区或重扫不清除' },
            {
              click: () => run(
                mobileDetailItem.intent ? '已取消锁定' : '已锁定任务',
                (s) => toggleQuestIntent(s, mobileDetailItem.id, mobileDetailItem.title),
                { redraw: false },
              ),
            },
          );
      const detailBar = el('div', 'qh-mobile-detail-bar', [
        el(
          'button',
          'qh-mobile-back-btn',
          '← 返回委托列表',
          { type: 'button' },
          {
            click: () => {
              ui.mobileExpandedQuestKey = '';
              ui.questSubTab[mobileQKey] = 'detail';
              ui.confirmDeleteNote = '';
              ui.confirmIgnoreQuest = '';
              render({ resetScroll: true });
            },
          },
        ),
        rightAction,
      ]);
      detailBar.hidden = mobileInNotes;
      const detailScroll = el('div', 'qh-mobile-scroll qh-mobile-detail-scroll' + (mobileInNotes ? ' is-notes-mode' : ''));
      const exitMobileDetail = () => {
        ui.mobileExpandedQuestKey = '';
        ui.questSubTab[mobileQKey] = 'detail';
        ui.confirmDeleteNote = '';
        ui.confirmIgnoreQuest = '';
        render({ resetScroll: true });
      };
      detailScroll.append(
        renderQuestDossier(mobileDetailItem, {
          inPocket: false,
          compact: true,
          stickyBar: mobileStickyBar,
          siblingItems: filtered,
          onBackToList: exitMobileDetail,
          onSubTabChange: (nextTab) => {
            const isNotes = nextTab === 'notes';
            detailBar.hidden = isNotes;
            detailScroll.classList.toggle('is-notes-mode', isNotes);
          },
        }),
      );
      return el('div', 'qh-mobile-detail-page', [
        detailBar,
        detailScroll,
        mobileStickyBar,
      ]);
    }

    const mobileList = el('div', 'qh-pocket-list');
    if (filtered.length === 0) {
      mobileList.append(buildEmptyQuestNote());
    } else {
      filtered.forEach((item) => {
        const key = questKeyOf(item);
        const catCls = questCatClass(item);
        const notesKey = item.notesKey || item.stableNoteId || item.id || '';
        const unreadNoteCnt = item.noteCount > 0 ? countUnreadNotes(seenSnapshot, notesKey, item.notes) : 0;
        const card = el(
          'div',
          `qh-pocket-card ${catCls}${item.accepted ? ' is-accepted' : ''}${item.intent && !item.accepted ? ' is-intent' : ''}`,
        );

        const rightOps = item.accepted || item.fromFormalOnly
          ? el('span', 'qh-accepted-pill', '进行中')
          : renderCardQuickActions(item, key, filtered);

        const headerBtn = el(
          'div',
          'qh-pocket-card-head',
          [
            el('div', 'qh-pocket-head-top', [
              el('div', 'qh-index-tags', buildCardPriorityBadges(item, catCls, unreadNoteCnt, {
                onOpenNotes: () => {
                  rememberViewedClueQuest(item);
                  ui.mobileExpandedQuestKey = key;
                  ui.selectedQuestKey = key;
                  ui.questSubTab[key] = 'notes';
                  ui.confirmDeleteNote = '';
                  ui.confirmIgnoreQuest = '';
                  render({ resetScroll: true });
                },
              })),
              rightOps,
            ]),
            el('h3', 'qh-quest-title', item.displayTitle || item.title),
            (item.summary || item.location)
              ? el('div', 'qh-pocket-preview', item.summary || item.location)
              : null,
          ],
          { role: 'button', tabindex: '0' },
          {
            click: () => {
              rememberViewedClueQuest(item);
              ui.mobileExpandedQuestKey = key;
              ui.selectedQuestKey = key;
              ui.questSubTab[key] = 'detail';
              ui.confirmDeleteNote = '';
              ui.confirmIgnoreQuest = '';
              render({ resetScroll: true });
            },
            keydown: (ev) => {
              if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('button')) return;
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                rememberViewedClueQuest(item);
                ui.mobileExpandedQuestKey = key;
                ui.selectedQuestKey = key;
                ui.questSubTab[key] = 'detail';
                ui.confirmDeleteNote = '';
                ui.confirmIgnoreQuest = '';
                render({ resetScroll: true });
              }
            },
          },
        );

        card.append(headerBtn);
        mobileList.append(card);
      });
    }

    const hiddenChainsNode = renderHiddenChainsDrawer(qb.hiddenEventChains);

    return el('div', 'qh-mobile-scroll qh-pocket-board', [
      regionBlock,
      storyBannerNode,
      ...notices,
      filterBar,
      receiptsNode,
      mobileList,
      hiddenChainsNode,
    ]);
  }

  // PC 双页手记布局：左页目录 + 右页卷宗（切任务时原地切换左卡高亮并仅更新右页，避免整页推倒重绘与合成层异常）
  const rightPage = el('section', 'qh-page-sheet qh-page-right');
  const mountRightPage = (targetItem, { resetScroll = false } = {}) => {
    const targetQKey = targetItem ? questKeyOf(targetItem) : '';
    const inNotes = Boolean(targetItem && canOpenNotesSubView(targetItem, false) && ui.questSubTab[targetQKey] === 'notes');
    rightPage.className = 'qh-page-sheet qh-page-right'
      + (targetItem ? ' has-dossier' : '')
      + (inNotes ? ' is-notes-mode' : '');
    rightPage.innerHTML = '';
    const stickyBar = buildStickyBarForItem(targetItem);
    const contentNode = targetItem
      ? renderQuestDossier(targetItem, {
          inPocket: false,
          compact: false,
          stickyBar,
          siblingItems: filtered,
          onSubTabChange: (nextTab) => {
            rightPage.classList.toggle('is-notes-mode', nextTab === 'notes');
          },
        })
      : el('div', 'qh-parchment-empty qh-dossier-empty', [
          el('div', 'qh-parchment-empty-seal', '卷'),
          el('div', 'qh-parchment-empty-title', '右侧卷宗待展阅'),
          el('p', 'qh-parchment-empty-desc', '在左页点选任意一条委托情报，这里将展开完整线索、预期收益印章与行动操作。'),
        ]);
    // 底部固定行动笔记操作栏直接挂在 .qh-page-right 节点下，避免卡片 overflow:hidden 截断
    rightPage.append(contentNode, stickyBar);
    if (resetScroll) {
      rightPage.scrollTop = 0;
      const detailScrollEl = rightPage.querySelector('.qh-dossier-detail-scroll');
      if (detailScrollEl) detailScrollEl.scrollTop = 0;
      const notesScrollEl = rightPage.querySelector('.qh-notes-scroll');
      if (notesScrollEl) notesScrollEl.scrollTop = 0;
    }
  };

  const indexList = el('div', 'qh-quest-index');
  const rowEntries = [];
  const selectPcQuest = (targetItem) => {
    const nextKey = questKeyOf(targetItem);
    if (!nextKey) return;
    rememberViewedClueQuest(targetItem);
    const hadCardConfirm = ui.confirmIgnoreQuest.startsWith('card:');
    if (ui.selectedQuestKey === nextKey && !hadCardConfirm) return;
    cancelOpen();
    ui.selectedQuestKey = nextKey;
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    if (hadCardConfirm) {
      render({ resetScroll: false });
      return;
    }
    for (const entry of rowEntries) {
      const active = entry.key === nextKey;
      entry.row.classList.toggle('is-selected', active);
      entry.row.setAttribute('aria-current', active ? 'true' : 'false');
    }
    mountRightPage(targetItem, { resetScroll: true });
  };

  const openPcQuestNotes = (targetItem) => {
    const nextKey = questKeyOf(targetItem);
    if (!nextKey) return;
    rememberViewedClueQuest(targetItem);
    const hadCardConfirm = ui.confirmIgnoreQuest.startsWith('card:');
    ui.questSubTab[nextKey] = 'notes';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    if (hadCardConfirm) {
      ui.selectedQuestKey = nextKey;
      render({ resetScroll: false });
      return;
    }
    if (ui.selectedQuestKey === nextKey) {
      cancelOpen();
      mountRightPage(targetItem, { resetScroll: true });
      return;
    }
    selectPcQuest(targetItem);
  };

  if (filtered.length === 0) {
    indexList.append(buildEmptyQuestNote());
  } else {
    filtered.forEach((item) => {
      const key = questKeyOf(item);
      const catCls = questCatClass(item);
      const isSelected = selectedItem && questKeyOf(selectedItem) === key;
      const notesKey = item.notesKey || item.stableNoteId || item.id || '';
      const unreadNoteCnt = item.noteCount > 0 ? countUnreadNotes(seenSnapshot, notesKey, item.notes) : 0;
      const row = el(
        'div',
        `qh-index-item ${catCls}${isSelected ? ' is-selected' : ''}${item.accepted ? ' is-accepted' : ''}${item.intent && !item.accepted ? ' is-intent' : ''}${item.staleRegion ? ' is-stale' : ''}`,
        null,
        {
          role: 'button',
          tabindex: '0',
          'aria-current': isSelected ? 'true' : 'false',
        },
        {
          click: () => selectPcQuest(item),
          keydown: (ev) => {
            if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('button')) return;
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              selectPcQuest(item);
            }
          },
        },
      );
      rowEntries.push({ key, row });

      const rowTop = el('div', 'qh-index-top', [
        el('div', 'qh-index-tags', buildCardPriorityBadges(item, catCls, unreadNoteCnt, {
          onOpenNotes: () => openPcQuestNotes(item),
        })),
      ]);

      // 已接取任务不显示 ☆ / ✕，改显示高辨识度青金「进行中」角标；未接取保留快捷锁定与两步确认忽略按钮
      if (item.accepted || item.fromFormalOnly) {
        rowTop.append(el('span', 'qh-accepted-pill', '进行中'));
      } else {
        rowTop.append(renderCardQuickActions(item, key, filtered));
      }

      row.append(rowTop);
      row.append(el('div', 'qh-index-title', item.displayTitle || item.title));
      const subParts = [];
      if (item.location) subParts.push(item.location);
      const idxDlInfo = formatQuestDeadline(item);
      if (idxDlInfo) subParts.push(idxDlInfo.slipText);
      const preview = item.progress || item.summary || subParts.join(' · ');
      if (preview) {
        row.append(el('div', 'qh-index-preview', preview));
      }
      indexList.append(row);
    });
  }

  const hiddenChainsNode = renderHiddenChainsDrawer(qb.hiddenEventChains);

  const leftPage = el('section', 'qh-page-sheet qh-page-left', [
    regionBlock,
    storyBannerNode,
    ...notices,
    filterBar,
    receiptsNode,
    indexList,
    hiddenChainsNode,
  ]);

  mountRightPage(selectedItem, { resetScroll: false });

  return el('div', 'qh-spread qh-spread--board', [
    leftPage,
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    rightPage,
  ]);
}
