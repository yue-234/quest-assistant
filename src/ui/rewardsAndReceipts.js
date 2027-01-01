// 待阅结案回执卡片与委托预期收益三态盲盒 / 金字塔展示。

import { REWARD_DISPLAY_MODES, REWARD_SCALES, classifyRewardSlot, cleanRewardDisplayText } from '../rewardDisplay.js';
import { formatQuestRankLabel } from '../state.js';
import {
  el,
  createPaperclipSvg,
  createWaxSealSvg,
  createPerfectMedalSvg,
  createEnvelopeBgSvg,
  inferEnvelopeIconKind,
  createEnvelopeMiniIconSvg,
  outcomeMeta,
} from './domPrimitives.js';

/** 渲染「待阅结案回执」区域；无回执时返回 null。 */
export function renderReceiptsStrip(receipts, { onDismiss, onJumpDiary, mysteryRewards = false, rewardScale = REWARD_SCALES.STANDARD } = {}) {
  const list = Array.isArray(receipts) ? receipts : [];
  if (list.length === 0) return null;

  const unreadCount = list.filter((r) => !r.read).length;
  const slot = el('section', 'qh-receipts-slot', [
    el('div', 'qh-receipts-head', [
      el('div', 'qh-receipts-title-wrap', [
        el('span', 'qh-receipts-wax', '印'),
        el('span', 'qh-receipts-title', '待阅结案回执'),
        el('span', 'qh-receipts-count', `${list.length} 份`),
        unreadCount > 0 ? el('span', 'qh-receipts-new', `${unreadCount} 新`) : null,
      ]),
      el('span', 'qh-receipts-hint', '下回合自动归档'),
    ]),
  ]);

  const cards = el('div', 'qh-receipts-list');
  list.forEach((r) => {
    const meta = outcomeMeta(r.outcome, r.outcomeLabel);
    const rewards = Array.isArray(r.rewards) ? r.rewards : [];
    const claimedCnt = rewards.filter((rw) => rw.claimed || rw.state === 'claimed').length;
    const lostCnt = rewards.filter((rw) => (!rw.claimed && rw.lost) || rw.state === 'lost').length;
    const hasDiary = typeof r.diaryIndex === 'number' && r.diaryIndex >= 0;

    const isStoryOrLocalSeal = !r.isEventChainReceipt
      && !r.isFormalId
      && r.category !== '支线任务'
      && (r.category === '本地主线' || r.category === '剧情任务');
    const card = el(
      'article',
      `qh-receipt-card ${meta.cls}${!r.read ? ' is-unread' : ''}${isStoryOrLocalSeal ? ' is-chronicle-seal' : ''}`,
    );
    const receiptCatLabel = r.isEventChainReceipt
      ? '事件链'
      : (r.isFormalId ? '原版任务' : r.category);
    const showReceiptRank = Boolean(r.rank && r.rank !== '事件链' && r.rank !== '原版');
    const top = el('div', 'qh-receipt-top', [
      el('span', `qh-wax-stamp ${meta.cls}`, `${meta.glyph} ${meta.label}`),
      receiptCatLabel ? el('span', 'qh-receipt-tag', receiptCatLabel) : null,
      showReceiptRank ? el('span', 'qh-receipt-tag', formatQuestRankLabel(r.rank, { spaced: true })) : null,
      r.closedDay ? el('span', 'qh-receipt-day', r.closedDay) : null,
    ]);
    card.append(top);

    card.append(el('div', 'qh-receipt-name', r.displayTitle || r.title || '未命名委托'));
    if (r.reason) {
      card.append(el('p', 'qh-receipt-reason', r.reason));
    }
    if (isStoryOrLocalSeal) {
      const sealNote = r.outcome === 'done'
        ? (hasDiary ? '此段始末已封蜡入册，风物与见闻自有留痕。' : '此案已封蜡落定，当地风声渐平。')
        : (r.outcome === 'degraded'
          ? '虽已了结，仍有缺憾留于旧痕之中。'
          : '此事未果，旧痕与教训留待日后。');
      card.append(el('p', 'qh-receipt-seal-note', sealNote));
    }

    if (rewards.length > 0) {
      const rwRow = el('div', 'qh-receipt-rewards');
      rewards.forEach((rw) => {
        const isClaimed = !!rw.claimed || rw.state === 'claimed';
        const isLost = !isClaimed && (!!rw.lost || rw.state === 'lost');
        const mark = isClaimed ? '✓' : (isLost ? '✕' : '□');
        const cls = isClaimed ? 'is-claimed' : (isLost ? 'is-lost' : 'is-open');
        const cleanTxt = cleanRewardDisplayText(rw.text);
        let displayTxt = cleanTxt || `收益 ${rw.slot || ''}`;
        if (mysteryRewards && !isClaimed) {
          const info = classifyRewardSlot(rw.text, {
            slot: rw.slot,
            category: r.category,
            rank: r.rank,
            totalSlots: rewards.length,
            rewardScale,
            fromFormalOnly: Boolean(r.isFormalId || r.isEventChainReceipt),
          });
          const lostSuffix = r.outcome === 'degraded' ? '已错失' : '未获得';
          displayTxt = isLost ? `${info.fullLabel}（${lostSuffix}）` : `${info.fullLabel} ?`;
        }
        rwRow.append(
          el('span', `qh-receipt-rw ${cls}`, [
            el('span', 'qh-receipt-rw-mark', mark),
            el('span', 'qh-receipt-rw-txt', displayTxt),
          ]),
        );
      });
      card.append(rwRow);
    } else if (claimedCnt > 0 || lostCnt > 0) {
      card.append(
        el('div', 'qh-receipt-rw-summary', `收益结算：兑现 ${claimedCnt} · 错失 ${lostCnt}`),
      );
    } else if (!r.isEventChainReceipt && !r.isFormalId) {
      const freeCloseText = r.outcome === 'failed' || r.outcome === 'abandoned'
        ? '自由探索结案 · 未取得核心收获'
        : '自由探索结案 · 实际收获已随剧情入包';
      card.append(el('div', 'qh-receipt-rw-summary is-opportunity', freeCloseText));
    }

    const actions = el('div', 'qh-receipt-actions');
    if (hasDiary && typeof onJumpDiary === 'function') {
      actions.append(
        el(
          'button',
          'qh-link-btn qh-receipt-diary-btn',
          '翻阅手记日记 ↗',
          { type: 'button' },
          { click: () => onJumpDiary(r.diaryIndex) },
        ),
      );
    }
    if (typeof onDismiss === 'function') {
      actions.append(
        el(
          'button',
          'qh-btn qh-btn--xs qh-btn--paper qh-receipt-dismiss',
          '收起',
          { type: 'button', title: '确认已阅并立即移出待阅区' },
          { click: () => onDismiss(r.id) },
        ),
      );
    }
    card.append(actions);
    cards.append(card);
  });

  slot.append(cards);
  return slot;
}

/** 渲染单条风物/余波词条，支持墨水圆章、限时倒计时与修改模式两步删除。 */

/** 渲染单条任务的预期收益区（剧情 6 栏启用专属 1+2+3 圆满奖励金字塔；其余保持原网格）。 */
export function renderQuestRewardsBox(
  item,
  { rewardDisplayMode = REWARD_DISPLAY_MODES.MYSTERY, rewardScale = REWARD_SCALES.STANDARD, questEditRewards = false, onCycleSlot } = {},
) {
  const rewardItems = Array.isArray(item.rewardItems) && item.rewardItems.length > 0
    ? item.rewardItems
    : (Array.isArray(item.rewards) ? item.rewards : []).map((rw, idx) => ({ slot: idx + 1, text: rw, claimed: false, lost: false }));
  const totalSlots = rewardItems.length || item.expectedSlots;
  const claimedCount = typeof item.claimedCount === 'number'
    ? item.claimedCount
    : rewardItems.filter((r) => r.claimed).length;
  const lostCount = typeof item.lostCount === 'number'
    ? item.lostCount
    : rewardItems.filter((r) => !r.claimed && r.lost).length;
  const isEmptyChainRewards = rewardItems.length === 0 && !!item.isEventChain;
  const isEmptyFormalRewards = rewardItems.length === 0 && !item.isEventChain && !!item.fromFormalOnly;
  const isFreeExploreRewards = rewardItems.length === 0 && !item.isEventChain && !item.fromFormalOnly && item.isFreeExplore === true;
  const isNaturalSettleRewards = rewardItems.length === 0 && !item.isEventChain && !item.fromFormalOnly && !isFreeExploreRewards;
  const rewardTitle = isEmptyChainRewards
    ? '预期收益 · 随事件链揭晓'
    : (isEmptyFormalRewards
      ? '预期收益 · 随剧情揭晓'
      : (isFreeExploreRewards
        ? '机遇探索 · 自由收获'
        : (isNaturalSettleRewards
          ? '报酬与收获 · 随事态结算'
          : (claimedCount > 0 && lostCount > 0
            ? `预期收益 · 共 ${totalSlots} 栏（兑现 ${claimedCount} · 失效 ${lostCount}）`
            : (lostCount > 0
              ? `预期收益 · 已失效 ${lostCount} / ${totalSlots} 栏`
              : (claimedCount > 0
                ? `预期收益 · 已兑现 ${claimedCount} / ${totalSlots} 栏`
                : `预期收益 · ${totalSlots} 栏`))))));
  const canEditThisQuest = !!(questEditRewards && item.accepted && !item.fromFormalOnly && !item.isEventChain && rewardItems.length > 0);
  const useMystery = rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY && !canEditThisQuest;
  const rewardNote = item.isEventChain
    ? (rewardItems.length > 0 ? '事件链明面报酬 · 其余以实际推进为准' : '以事件链实际推进为准')
    : (item.fromFormalOnly
      ? (useMystery ? '来自原版任务列表 · 仅示品质' : '来自原版任务列表，只读展示')
      : (isFreeExploreRewards
        ? '无固定报酬 · 收获随现场探索取得'
        : (isNaturalSettleRewards
          ? '按委托约定与实际表现自然结算'
          : (canEditThisQuest
            ? (rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY
              ? '已临时展开明文：点击下方收益轮换（待获得 / 已兑现 ✓ / 已失效 ✕），可在「设置」关闭'
              : '修改模式：点击下方收益轮换（待获得 / 已兑现 ✓ / 已失效 ✕），可在「设置」关闭')
            : (questEditRewards
              ? '接取后可在修改模式中切换收益状态'
              : (useMystery ? '神秘预告 · 仅示品质 · 兑现揭晓' : '模糊预告 · 兑现打 ✓ · 错失标 ✕'))))));

  const rewardHeadRight = el('div', 'qh-rewards-head-right', [
    canEditThisQuest
      ? el('span', 'qh-sheet-badge is-edit', '修改模式')
      : el('span', 'qh-quest-rewards-note', rewardNote),
  ]);

  const rewardBox = el(
    'div',
    'qh-quest-rewards'
      + (canEditThisQuest ? ' is-editing' : '')
      + (useMystery ? ' is-mystery-box' : '')
      + (isNaturalSettleRewards ? ' is-compact-note' : ''),
  );
  if (isNaturalSettleRewards) {
    rewardBox.append(
      el('div', 'qh-quest-rewards-head is-compact', [
        el('span', 'qh-quest-rewards-title', rewardTitle),
        el('span', 'qh-quest-rewards-note', '明面报酬见摘要，其余随事态推进与表现自然结算'),
      ]),
    );
    return rewardBox;
  }
  rewardBox.append(
    el('div', 'qh-quest-rewards-head', [
      el('span', 'qh-quest-rewards-title', rewardTitle),
      rewardHeadRight,
    ]),
  );
  if (canEditThisQuest) {
    rewardBox.append(el('div', 'qh-quest-rewards-subnote', rewardNote));
  }

  if (rewardItems.length > 0) {
    const hasPerfectBanner = !item.fromFormalOnly
      && !item.isEventChain
      && ((item.category === '剧情任务' && rewardItems.length === 6)
        || (item.category === '本地主线' && rewardItems.length === 3));
    const renderMysterySlot = (rw, revealedList) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const info = classifyRewardSlot(rw.text, {
        slot: rw.slot,
        category: item.category,
        rank: item.rank,
        totalSlots: rewardItems.length,
        rewardScale,
        fromFormalOnly: Boolean(item.fromFormalOnly || item.isEventChain),
      });
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : ' is-open');
      const slotIdx = String(rw.slot).padStart(2, '0');
      const tip = isClaimed
        ? `已兑现（${info.fullLabel}）：${cleanTxt}`
        : (isLost ? `已错失 · ${info.fullLabel}` : `未知收益 · ${info.fullLabel}（兑现后揭晓）`);
      if (isClaimed) {
        revealedList.push({ slotIdx, info, text: cleanTxt });
      }
      const envStatus = isClaimed ? 'claimed' : (isLost ? 'lost' : 'open');
      const iconKind = inferEnvelopeIconKind(info, cleanTxt);
      return el(
        'div',
        `qh-mystery-slot is-tier-${info.tier}${stateCls}`,
        [
          createEnvelopeBgSvg(envStatus),
          envStatus === 'open' ? el('span', 'qh-env-seal-dot', null, { 'aria-hidden': 'true' }) : null,
          envStatus === 'claimed' ? el('span', 'qh-env-claimed-mark', '✓', { 'aria-hidden': 'true' }) : null,
          el('span', 'qh-mystery-idx', slotIdx),
          envStatus === 'lost' ? el('span', 'qh-env-lost-stamp', '已错失', { 'aria-hidden': 'true' }) : null,
          el('span', 'qh-mystery-tier', isClaimed ? `${info.label} · 已得` : info.label),
          createEnvelopeMiniIconSvg(iconKind),
        ],
        { title: tip, 'aria-label': tip, 'data-tier': info.tier },
      );
    };
    const renderPerfectMysteryBanner = (rw, revealedList) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const info = classifyRewardSlot(rw.text, {
        slot: rw.slot,
        category: item.category,
        rank: item.rank,
        totalSlots: rewardItems.length,
        rewardScale,
        fromFormalOnly: Boolean(item.fromFormalOnly || item.isEventChain),
      });
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : ' is-open');
      const slotIdx = String(rw.slot).padStart(2, '0');
      const desc = isClaimed
        ? `已圆满解锁：${cleanTxt}`
        : (isLost
          ? '本轮按普通完成或折损结算，圆满奖励已失效'
          : '达成明面与过程要求圆满结案解锁，普通完成该栏失效');
      const stateText = isClaimed ? '✓ 已兑现' : (isLost ? '✕ 已错失' : '待解锁');
      const tip = isClaimed
        ? `圆满奖励已兑现（${info.fullLabel}）：${cleanTxt}`
        : (isLost
          ? `圆满奖励已错失 · ${info.fullLabel}`
          : `圆满奖励 · ${info.fullLabel}（圆满结案解锁，普通完成该栏失效）`);
      if (isClaimed) {
        revealedList.push({ slotIdx, info, text: cleanTxt });
      }
      return el(
        'div',
        `qh-mystery-slot qh-reward-perfect-banner is-tier-${info.tier}${stateCls}`,
        [
          createPerfectMedalSvg(isClaimed ? '✓' : (isLost ? '✕' : '?')),
          el('div', 'qh-perfect-body', [
            el('div', 'qh-perfect-head', [
              el('span', 'qh-perfect-badge', '★ 圆满奖励'),
              el('span', 'qh-perfect-tier', isLost ? `${info.fullLabel} · 错失` : info.fullLabel),
            ]),
            el('div', 'qh-perfect-desc', desc),
          ]),
          el('span', `qh-perfect-state${stateCls}`, stateText),
        ],
        { title: tip, 'aria-label': tip, 'data-tier': info.tier, 'data-slot': String(rw.slot || 1) },
      );
    };
    const renderPlainChip = (rw, isPerfectBanner = false) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : '');
      const perfectTierInfo = isPerfectBanner
        ? classifyRewardSlot(rw.text, {
            slot: rw.slot,
            category: item.category,
            rank: item.rank,
            totalSlots: rewardItems.length,
            rewardScale,
            fromFormalOnly: Boolean(item.fromFormalOnly || item.isEventChain),
          })
        : null;
      const tierCls = perfectTierInfo ? ` is-tier-${perfectTierInfo.tier}` : '';
      const statusStamp = isClaimed
        ? el('span', 'qh-reward-stamp is-claimed', '✓')
        : (isLost ? el('span', 'qh-reward-stamp is-lost', '✕') : el('span', 'qh-reward-stamp is-open', '□'));
      const perfectSub = isClaimed
        ? '已圆满解锁兑现'
        : (isLost ? '普通完成或折损结算 · 该栏已失效' : '达成过程要求圆满结案解锁 · 普通完成该栏失效');
      const children = isPerfectBanner
        ? [
          statusStamp,
          el('div', 'qh-perfect-plain-body', [
            el('div', 'qh-perfect-plain-top', [
              el('span', 'qh-perfect-badge', '★ 圆满奖励'),
              el('span', 'qh-quest-reward-text', cleanTxt),
            ]),
            el('div', 'qh-perfect-plain-sub', perfectSub),
          ]),
        ]
        : [
          statusStamp,
          el('span', 'qh-quest-reward-idx', String(rw.slot).padStart(2, '0')),
          el('span', 'qh-quest-reward-text', cleanTxt),
        ];
      const baseCls = isPerfectBanner ? `qh-quest-reward-chip qh-reward-perfect-chip${tierCls}` : 'qh-quest-reward-chip';
      const extraAttrs = perfectTierInfo ? { 'data-tier': perfectTierInfo.tier } : null;
      if (canEditThisQuest) {
        const nextTitle = isClaimed
          ? '点击切换为已失效 ✕'
          : (isLost ? '点击恢复为待获得 □' : '点击标记为已兑现 ✓');
        return el(
          'button',
          `${baseCls} is-editable${stateCls}`,
          children,
          { type: 'button', title: nextTitle, ...(extraAttrs || {}) },
          {
            click: () => {
              if (typeof onCycleSlot === 'function') onCycleSlot(item.id, rw.slot, item.title);
            },
          },
        );
      }
      return el('div', `${baseCls}${stateCls}`, children, extraAttrs);
    };

    if (useMystery) {
      const revealedList = [];
      if (hasPerfectBanner) {
        // 顶部通栏圆满奖励 + 下方信封（6 栏保持 5 列等宽，3 栏下方 2 格沿用默认网格不拉伸）
        const lowerCls = rewardItems.length === 6
          ? 'qh-quest-reward-grid is-mystery is-cols-5'
          : 'qh-quest-reward-grid is-mystery';
        const pyramid = el('div', 'qh-reward-pyramid is-mystery', [
          renderPerfectMysteryBanner(rewardItems[0], revealedList),
          el('div', lowerCls, rewardItems.slice(1).map((rw) => renderMysterySlot(rw, revealedList))),
        ]);
        rewardBox.append(pyramid);
      } else {
        // 统一固定 5 列（PC 不足 5 格不拉伸；手机统一 3 列等宽）
        const mysteryGrid = el('div', 'qh-quest-reward-grid is-mystery');
        rewardItems.forEach((rw) => {
          mysteryGrid.append(renderMysterySlot(rw, revealedList));
        });
        rewardBox.append(mysteryGrid);
      }

      if (revealedList.length > 0) {
        const revBox = el('div', 'qh-mystery-revealed', [
          el('div', 'qh-mystery-revealed-head', `已揭晓战利品 · ${revealedList.length} 项`),
          el(
            'div',
            'qh-mystery-revealed-list',
            revealedList.map((entry) => el('div', `qh-mystery-revealed-item is-tier-${entry.info.tier}`, [
              el('span', 'qh-mystery-revealed-mark', '✓'),
              el('span', 'qh-mystery-revealed-idx', entry.slotIdx),
              el('span', 'qh-mystery-revealed-tag', entry.info.label),
              el('span', 'qh-mystery-revealed-text', entry.text),
            ])),
          ),
        ]);
        rewardBox.append(revBox);
      }
    } else if (hasPerfectBanner) {
      const plainRows = [
        renderPlainChip(rewardItems[0], true),
        el('div', 'qh-quest-reward-grid is-plain-mid', rewardItems.slice(1, 3).map((rw) => renderPlainChip(rw, false))),
      ];
      if (rewardItems.length > 3) {
        plainRows.push(
          el('div', 'qh-quest-reward-grid is-plain-base', rewardItems.slice(3, 6).map((rw) => renderPlainChip(rw, false))),
        );
      }
      const pyramid = el('div', 'qh-reward-pyramid is-plain', plainRows);
      rewardBox.append(pyramid);
    } else {
      const chips = el('div', 'qh-quest-reward-grid');
      rewardItems.forEach((rw) => {
        chips.append(renderPlainChip(rw, false));
      });
      rewardBox.append(chips);
    }
  } else if (isEmptyChainRewards) {
    rewardBox.append(
      el('div', 'qh-quest-reward-empty is-chain', '本任务承接自独立事件链，阶段报酬与最终收获以事件链实际推进为准。'),
    );
  } else if (isEmptyFormalRewards) {
    rewardBox.append(
      el('div', 'qh-quest-reward-empty', '以原版任务推进与实际发放为准。'),
    );
  } else if (isFreeExploreRewards) {
    rewardBox.append(
      el('div', 'qh-quest-reward-empty is-opportunity', '无固定报酬，收获随现场探索深度与抉择自行取得。'),
    );
  } else {
    rewardBox.append(el('div', 'qh-quest-reward-empty', '待情报核实'));
  }

  if (item.rewardClaimMethod) {
    rewardBox.append(
      el('div', 'qh-reward-claim-method', [
        el('span', 'qh-reward-claim-label', '领取方式'),
        el('span', 'qh-reward-claim-text', item.rewardClaimMethod),
      ]),
    );
  }

  return rewardBox;
}
