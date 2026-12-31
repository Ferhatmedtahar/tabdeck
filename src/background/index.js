import { api } from '../shared/browser.js';
import { forgetTab, openedKey, seenKey, setSession } from '../shared/storage.js';
import { grab, scheduleCapture, storeThumb } from './previews.js';
import { toggleOverlay } from './overlay.js';
import {
  closePopupWindow,
  forgetPopupWindow,
  getPopupWindowId,
  openActionPopup,
  openPopupWindow,
  switcherUrl
} from './window.js';

const COMMAND = 'open-switcher';

async function markSeen(tabId, windowId) {
  await setSession({ [seenKey(tabId)]: Date.now() });
  scheduleCapture(windowId);
}

async function openSwitcher(tab) {
  const popupWindowId = await getPopupWindowId();
  if (popupWindowId) {
    await closePopupWindow(popupWindowId);
    if (!tab || tab.windowId === popupWindowId) return;
  }

  if (!tab) [tab] = await api.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) return openPopupWindow();

  // Grab the page before the overlay covers it. The shortcut grants activeTab.
  const dataUrl = await grab(tab.windowId).catch(() => null);

  let state;
  try {
    const [injection] = await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: toggleOverlay,
      args: [switcherUrl({ mode: 'overlay', tab: tab.id, win: tab.windowId })]
    });
    state = injection?.result;
  } catch {
    // Browser pages and web stores block content scripts. Show the switcher
    // under the toolbar button instead, or in a small window if that fails.
    if (!(await openActionPopup(tab))) await openPopupWindow(tab);
    return;
  }

  // When the shortcut closed the overlay, the grab shows the overlay, so skip it.
  if (dataUrl && state !== 'closed') storeThumb(tab, dataUrl).catch(() => {});
}

api.commands.onCommand.addListener((command, tab) => {
  if (command === COMMAND) openSwitcher(tab).catch(() => openPopupWindow());
});

api.tabs.onActivated.addListener(({ tabId, windowId }) => {
  markSeen(tabId, windowId);
});

api.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete' && tab.active) scheduleCapture(tab.windowId);
});

api.tabs.onCreated.addListener((tab) => {
  setSession({ [openedKey(tab.id)]: Date.now() });
});

api.tabs.onRemoved.addListener((tabId) => {
  forgetTab(tabId);
});

api.tabs.onReplaced?.addListener((_addedId, removedId) => {
  forgetTab(removedId);
});

api.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === api.windows.WINDOW_ID_NONE) return;
  const [tab] = await api.tabs.query({ active: true, windowId }).catch(() => []);
  if (tab) markSeen(tab.id, windowId);
});

api.windows.onRemoved.addListener((windowId) => {
  forgetPopupWindow(windowId);
});

api.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') api.runtime.openOptionsPage();
});
