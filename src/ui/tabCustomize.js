// 「委托定制」二级页渲染与偏好方案/导入导出胶水控制。

import { setQuestFocus, setQuestGenPrefs, setQuestStance, requestQuestRescan, cancelQuestRescan } from '../actions.js';
import { effectiveChatCount, progressChatCount } from '../state.js';
import * as host from '../host.js';
import {
  QUEST_CUSTOM_PRESETS_LIMIT,
  defaultQuestGenPrefs,
  deleteCustomQuestPreset,
  dismissQuestPrefsResetNotice,
  exportQuestPrefsBundle,
  hasChatPrefsSeeded,
  isDefaultQuestGenPrefs,
  isMatchingQuestPrefs,
  markChatPrefsSeeded,
  normalizeQuestGenPrefs,
  parseImportedQuestPrefs,
  readCustomQuestPresets,
  readStoredQuestPrefs,
  serializeQuestGenPrefs,
  summarizeQuestGenPrefs,
  upsertCustomQuestPreset,
  validateQuestGenPrefs,
  writeCustomQuestPresets,
  writeStoredQuestPrefs,
} from '../questPrefs.js';
import { renderQuestCustomizeView } from '../panelViews.js';
import {
  ui,
  ps,
  render,
  copyTextToClipboard,
  clearCustomPresetPanelUi,
  downloadJsonTextFile,
  resetTransientFocusUi,
  exitCustDetailToLevel2,
  toast,
  run,
} from './panelStore.js';
import { chatArray, lastFloor, currentGeoData, currentEventHooks } from './panelStore.js';

export function renderCustomizeSubPage(stateNow, qb, { curChatId, compact }) {
  let view = null;
      const storedPrefs = readStoredQuestPrefs(host.readStorage);
      const boardPrefs = qb.hasCustomPrefs ? qb.genPrefs : defaultQuestGenPrefs();
      const draftPrefs = ui.prefsDraft || (qb.hasCustomPrefs
        ? qb.genPrefs
        : (!hasChatPrefsSeeded(host.readStorage, curChatId) && !isDefaultQuestGenPrefs(storedPrefs)
          ? storedPrefs
          : boardPrefs));
      const hasUnsavedPrefs = JSON.stringify(serializeQuestGenPrefs(draftPrefs))
        !== JSON.stringify(serializeQuestGenPrefs(boardPrefs));
      const customPresets = readCustomQuestPresets(host.readStorage);
      const copyExportPayload = async (payload, silentPrefix = '') => {
        const copied = (await host.copyToClipboard?.(payload)) || (await copyTextToClipboard(payload));
        if (copied) {
          toast(silentPrefix || '已复制配置代码到剪贴板', 'ok');
        } else {
          toast('已生成配置代码（请手动全选复制或点击下载 .json 文件）', 'info');
        }
      };
      const applyCustomImport = (rawText) => {
        const res = parseImportedQuestPrefs(rawText);
        if (!res.ok) {
          ui.custIoError = res.error;
          render();
          return;
        }
        let listNow = readCustomQuestPresets(host.readStorage);
        if (res.kind === 'single') {
          const up = upsertCustomQuestPreset(listNow, { name: res.name, prefs: res.prefs });
          if (up.ok) writeCustomQuestPresets(host.writeStorage, up.list);
          ui.prefsDraft = normalizeQuestGenPrefs(res.prefs);
          clearCustomPresetPanelUi();
          render({ skipInputRestore: true });
          if (up.ok) {
            toast(`已导入并应用方案「${res.name}」（点击保存风格偏好后写入当前存档）`, 'ok');
          } else {
            toast(`已直接应用配置到当前草稿（${up.error}）`, 'warn');
          }
          return;
        }
        const existingNames = new Set(listNow.map((p) => p.name));
        let remainingSlots = Math.max(0, QUEST_CUSTOM_PRESETS_LIMIT - listNow.length);
        const planned = [];
        let skippedCount = 0;
        for (const item of res.presets) {
          if (existingNames.has(item.name)) {
            planned.push(item);
          } else if (remainingSlots > 0) {
            planned.push(item);
            existingNames.add(item.name);
            remainingSlots -= 1;
          } else {
            skippedCount += 1;
          }
        }
        let addedOrUpdated = 0;
        for (let i = planned.length - 1; i >= 0; i -= 1) {
          const item = planned[i];
          const up = upsertCustomQuestPreset(listNow, { name: item.name, prefs: item.prefs });
          if (up.ok) {
            listNow = up.list;
            addedOrUpdated += 1;
          }
        }
        if (addedOrUpdated > 0) writeCustomQuestPresets(host.writeStorage, listNow);
        if (res.presets[0]) ui.prefsDraft = normalizeQuestGenPrefs(res.presets[0].prefs);
        clearCustomPresetPanelUi();
        render({ skipInputRestore: true });
        if (skippedCount > 0 && addedOrUpdated === 0) {
          toast(`已应用首套配置到草稿；自定义方案已达 ${QUEST_CUSTOM_PRESETS_LIMIT} 套上限，未能存入方案库`, 'warn');
        } else if (skippedCount > 0) {
          toast(`已导入前 ${addedOrUpdated} 套方案并应用「${res.presets[0]?.name || '首套'}」（末 ${skippedCount} 套因达 ${QUEST_CUSTOM_PRESETS_LIMIT} 上限未存入）`, 'warn');
        } else {
          toast(`已导入 ${addedOrUpdated} 套命名方案并应用「${res.presets[0]?.name || '首套'}」`, 'ok');
        }
      };

      return renderQuestCustomizeView({
        focus: qb.focus || { text: '', mode: 'long', active: false },
        focusDraftText: ui.focusDraftText,
        focusDraftMode: ui.focusDraftMode,
        stance: qb.stance || 'auto',
        rescanState: {
          nullCore: qb.nullCore,
          noLocation: qb.noLocation,
          isQuietSpace: qb.isQuietSpace,
          rescanPending: qb.rescanPending,
          rescanInFlight: qb.rescanInFlight,
          rescanCooldownToday: qb.rescanCooldownToday,
          rescanPendingWildExplore: qb.rescanPendingWildExplore,
          wildFreeExplore: qb.wildFreeExplore,
          rescanFp: qb.rescanFp,
          fp: stateNow.fp,
        },
        savedPrefs: boardPrefs,
        draftPrefs,
        prefsDetailOpen: ui.prefsDetailOpen,
        hasUnsavedPrefs,
        compact,
        customPresets,
        custPresetPanel: ui.custPresetPanel,
        custPresetNameDraft: ui.custPresetNameDraft,
        custRenamingId: ui.custRenamingId,
        custExportMode: ui.custExportMode,
        custIoText: ui.custIoText,
        custIoError: ui.custIoError,
        custConfirmDeleteId: ui.custConfirmDeleteId,
        onBack: () => {
          ui.boardSubPage = '';
          ui.focusDraftText = null;
          ui.focusDraftMode = null;
          ui.prefsDraft = null;
          ui.prefsDetailOpen = false;
          clearCustomPresetPanelUi();
          ps.focusComposing = false;
          render({ resetScroll: true });
        },
        onBackDetail: () => {
          exitCustDetailToLevel2({ restoreFocus: true });
        },
        onStanceChange: (nextStance) => void run(
          '已更新当前存档行动立场',
          (s) => setQuestStance(s, nextStance),
          { redraw: true },
        ),
        onRescanFromCustomize: (textVal, modeVal) => {
          if (ps.focusComposing) return;
          ui.confirmDeleteTrait = '';
          const curChatId = host.readChatId?.() || '';
          const storedPrefs = readStoredQuestPrefs(host.readStorage);
          const shouldSeed = Boolean(
            !qb.hasCustomPrefs
            && curChatId
            && !hasChatPrefsSeeded(host.readStorage, curChatId)
            && !isDefaultQuestGenPrefs(storedPrefs),
          );
          const curFocus = qb.focus || { text: '', mode: 'long', active: false };
          const savedTxt = curFocus.active ? curFocus.text : '';
          const savedMode = curFocus.active && curFocus.mode === 'once' ? 'once' : 'long';
          const draftTxt = String(textVal ?? '').trim();
          const draftMode = modeVal === 'once' ? 'once' : 'long';
          const hadFocusDraft = draftTxt !== savedTxt.trim() || (!!draftTxt && draftMode !== savedMode);
          void run(
            '已预约重扫',
            (s) => {
              const liveChat = chatArray();
              const res = requestQuestRescan(s, lastFloor(), effectiveChatCount(liveChat), {
                nullCore: qb.nullCore,
                chat: liveChat,
                progressCount: progressChatCount(liveChat),
                geoData: currentGeoData(),
                customQuietZones: ui.customQuietZones,
                eventHooks: currentEventHooks(),
                focusText: textVal,
                focusMode: draftMode,
                ...(shouldSeed ? { genPrefs: storedPrefs } : {}),
              });
              if (res && !res.error && hadFocusDraft && res.done) {
                return { ...res, done: `${res.done}（已同步${draftTxt ? '保存' : '清空'}关注方向）` };
              }
              return res;
            },
            {
              redraw: true,
              after: () => {
                ui.focusDraftText = null;
                ui.focusDraftMode = null;
                ps.focusComposing = false;
                if (shouldSeed && curChatId) markChatPrefsSeeded(host.writeStorage, curChatId);
              },
            },
          );
        },
        onCancelRescanFromCustomize: () => {
          ui.confirmDeleteTrait = '';
          void run(
            '已取消预约重扫',
            (s) => {
              const liveChat = chatArray();
              return cancelQuestRescan(s, lastFloor(), effectiveChatCount(liveChat), {
                nullCore: qb.nullCore,
                chat: liveChat,
                progressCount: progressChatCount(liveChat),
              });
            },
            { redraw: true },
          );
        },
        onFocusDraftChange: (val) => {
          ui.focusDraftText = val;
        },
        onFocusModeChange: (mode) => {
          ui.focusDraftMode = mode;
          render();
        },
        onFocusCompose: (composing, val, opts = {}) => {
          ps.focusComposing = composing;
          if (!composing) {
            if (val !== undefined) ui.focusDraftText = val;
            if (opts?.blurOnly) return;
            if (ps.pendingDeferredRefresh) {
              ps.pendingDeferredRefresh = false;
              render();
            }
          }
        },
        onFocusSave: (textVal, modeVal) => {
          if (ps.focusComposing) return;
          void run(
            '已更新关注方向',
            (s) => {
              const liveChat = chatArray();
              return setQuestFocus(s, textVal, {
                mode: modeVal,
                chatCount: effectiveChatCount(liveChat),
                progressCount: progressChatCount(liveChat),
                chat: liveChat,
                floor: lastFloor(),
              });
            },
            {
              redraw: true,
              after: () => {
                ui.focusDraftText = null;
                ui.focusDraftMode = null;
                ps.focusComposing = false;
              },
            },
          );
        },
        onFocusClear: () => {
          const curFocus = qb.focus || { text: '', active: false };
          if (!curFocus.text && !curFocus.active) {
            ui.focusDraftText = '';
            render();
            return;
          }
          void run(
            '已清空关注方向',
            (s) => setQuestFocus(s, ''),
            {
              redraw: true,
              after: () => {
                ui.focusDraftText = null;
                ui.focusDraftMode = null;
                ps.focusComposing = false;
              },
            },
          );
        },
        onCancelFocusEsc: () => {
          if (ui.prefsDraft) {
            ui.focusDraftText = null;
            ui.focusDraftMode = null;
            ps.focusComposing = false;
            render();
            return;
          }
          resetTransientFocusUi({ focusToggle: true });
        },
        onUpdateDraftPrefs: (nextPrefs) => {
          ui.prefsDraft = normalizeQuestGenPrefs(nextPrefs);
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') ui.custIoText = '';
          render();
        },
        onApplyPreset: (presetPrefs) => {
          ui.prefsDraft = normalizeQuestGenPrefs(presetPrefs);
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') ui.custIoText = '';
          render();
        },
        onToggleDetail: () => {
          ui.prefsDetailOpen = !ui.prefsDetailOpen;
          clearCustomPresetPanelUi();
          render({ resetScroll: true });
        },
        onOpenCustomPanel: (panelMode, opts = {}) => {
          ui.custPresetPanel = panelMode || '';
          ui.custRenamingId = opts.renamingId || '';
          ui.custPresetNameDraft = typeof opts.name === 'string' ? opts.name : '';
          ui.custExportMode = 'single';
          ui.custIoText = '';
          ui.custIoError = '';
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') {
            const matchedCp = customPresets.find((cp) => cp && isMatchingQuestPrefs(draftPrefs, cp.prefs));
            const fallbackName = opts.name || matchedCp?.name || summarizeQuestGenPrefs(draftPrefs) || '自定义委托方案';
            const payload = exportQuestPrefsBundle({
              mode: 'single',
              name: fallbackName,
              prefs: draftPrefs,
              presets: customPresets,
            });
            ui.custIoText = payload;
            if (validateQuestGenPrefs(draftPrefs).ok) {
              void copyExportPayload(payload, '已生成导出配置并复制到剪贴板');
            }
          }
          render();
          if (!host.isCoarsePointer?.() && ps.root) {
            if (ui.custPresetPanel === 'save') {
              const inp = ps.root.querySelector('.qh-cust-name-input');
              if (inp) host.safeFocus(inp);
            } else if (ui.custPresetPanel === 'import') {
              const ta = ps.root.querySelector('.qh-cust-io-textarea');
              if (ta) host.safeFocus(ta);
            }
          }
        },
        onCustomNameDraftChange: (val) => {
          ui.custPresetNameDraft = val;
        },
        onCustomPresetSave: (nameVal, renamingId) => {
          const listNow = readCustomQuestPresets(host.readStorage);
          const targetPrefs = renamingId
            ? (listNow.find((p) => p.id === renamingId)?.prefs || draftPrefs)
            : draftPrefs;
          const res = upsertCustomQuestPreset(listNow, { id: renamingId, name: nameVal, prefs: targetPrefs });
          if (!res.ok) {
            ui.custIoError = res.error;
            render();
            return;
          }
          writeCustomQuestPresets(host.writeStorage, res.list);
          clearCustomPresetPanelUi();
          render({ skipInputRestore: true });
          if (renamingId) toast(`已重命名方案为「${res.preset.name}」`, 'ok');
          else toast(res.mode === 'updated' ? `已覆盖更新方案「${res.preset.name}」` : `已保存命名方案「${res.preset.name}」`, 'ok');
        },
        onCustomPresetApply: (cp) => {
          if (!cp || !cp.prefs) return;
          ui.prefsDraft = normalizeQuestGenPrefs(cp.prefs);
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') {
            ui.custExportMode = 'single';
            ui.custIoText = exportQuestPrefsBundle({
              mode: 'single',
              name: cp.name,
              prefs: ui.prefsDraft,
              presets: readCustomQuestPresets(host.readStorage),
            });
          }
          render();
          toast(`已切换草稿至「${cp.name}」（点击保存风格偏好后生效）`, 'ok');
        },
        onCustomPresetDeleteRequest: (id) => {
          ui.custConfirmDeleteId = id || '';
          render();
        },
        onCustomPresetDeleteConfirm: (id) => {
          const cur = readCustomQuestPresets(host.readStorage);
          const target = cur.find((p) => p.id === id);
          const nextList = deleteCustomQuestPreset(cur, id);
          writeCustomQuestPresets(host.writeStorage, nextList);
          ui.custConfirmDeleteId = '';
          if (ui.custRenamingId === id) {
            clearCustomPresetPanelUi();
          } else if (ui.custPresetPanel === 'export') {
            if (nextList.length === 0) ui.custExportMode = 'single';
            ui.custIoText = '';
          }
          render();
          toast(target ? `已删除方案「${target.name}」` : '已删除命名方案', 'ok');
        },
        onCustomExportModeChange: (mode) => {
          ui.custExportMode = mode === 'all' ? 'all' : 'single';
          ui.custConfirmDeleteId = '';
          const listNow = readCustomQuestPresets(host.readStorage);
          const matchedCp = listNow.find((cp) => cp && isMatchingQuestPrefs(draftPrefs, cp.prefs));
          ui.custIoText = exportQuestPrefsBundle({
            mode: ui.custExportMode,
            name: matchedCp?.name || summarizeQuestGenPrefs(draftPrefs) || '自定义委托方案',
            prefs: draftPrefs,
            presets: listNow,
          });
          render();
        },
        onCustomExportCopy: (payload) => {
          void copyExportPayload(payload);
        },
        onCustomExportDownload: (payload, nameLabel) => {
          const safeBase = String(nameLabel || '委托方案').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 24) || '委托方案';
          if (downloadJsonTextFile(`命定任务助手-${safeBase}.json`, payload)) {
            toast(`已导出命定任务助手-${safeBase}.json`, 'ok');
          } else {
            void copyExportPayload(payload, '当前环境不支持直接下载文件，已改复制到剪贴板');
          }
        },
        onCustomIoTextChange: (val) => {
          ui.custIoText = val;
        },
        onCustomImportSubmit: (rawText) => {
          applyCustomImport(rawText);
        },
        onCustomImportFile: (file) => {
          if (!file) return;
          if (typeof file.size === 'number' && file.size > 512 * 1024) {
            ui.custIoError = '文件超过 512 KB，请确认选择的是委托定制导出文件';
            render();
            return;
          }
          const expectedEpoch = ps.chatEpoch;
          const readPromise = typeof file.text === 'function'
            ? file.text()
            : new Promise((resolve, reject) => {
              if (typeof FileReader !== 'function') {
                reject(new Error('当前环境不支持读取文件'));
                return;
              }
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
              reader.readAsText(file);
            });
          void readPromise.then((txt) => {
            if (
              ps.chatEpoch !== expectedEpoch
              || !ps.root?.classList.contains('qh-open')
              || ui.activeTab !== 'board'
              || ui.boardSubPage !== 'customize'
              || ui.custPresetPanel !== 'import'
            ) {
              return;
            }
            ui.custIoText = txt;
            applyCustomImport(txt);
          }).catch(() => {
            if (
              ps.chatEpoch !== expectedEpoch
              || !ps.root?.classList.contains('qh-open')
              || ui.activeTab !== 'board'
              || ui.boardSubPage !== 'customize'
              || ui.custPresetPanel !== 'import'
            ) {
              return;
            }
            ui.custIoError = '文件读取失败，请改用复制粘贴导入';
            render();
          });
        },
        onSavePrefs: (prefsToSave) => void run(
          '已保存风格偏好',
          (s) => setQuestGenPrefs(s, prefsToSave),
          {
            redraw: true,
            after: () => {
              const normSaved = normalizeQuestGenPrefs(prefsToSave);
              writeStoredQuestPrefs(host.writeStorage, normSaved);
              if (curChatId) markChatPrefsSeeded(host.writeStorage, curChatId);
              dismissQuestPrefsResetNotice(host.writeStorage);
              ui.prefsResetDismissed = true;
              ui.prefsDraft = null;
              ui.custConfirmDeleteId = '';
            },
          },
        ),
        onResetPrefs: () => {
          const def = defaultQuestGenPrefs();
          void run(
            '已恢复全部均衡风格偏好',
            (s) => setQuestGenPrefs(s, def),
            {
              redraw: true,
              after: () => {
                writeStoredQuestPrefs(host.writeStorage, def);
                if (curChatId) markChatPrefsSeeded(host.writeStorage, curChatId);
                dismissQuestPrefsResetNotice(host.writeStorage);
                ui.prefsResetDismissed = true;
                ui.prefsDraft = null;
                ui.custConfirmDeleteId = '';
                if (ui.custPresetPanel === 'export') ui.custIoText = '';
              },
            },
          );
        },
      });
}
