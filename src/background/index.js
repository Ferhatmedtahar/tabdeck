import { api } from '../shared/browser.js';
import { forgetTab, openedKey, seenKey, setSession } from '../shared/storage.js';
import { grab, scheduleCapture, storeThumb } from './previews.js';
import { isOverlayOpen, showOverlay } from './overlay.js';
import { listenForSwitcher, notifySwitcher } from './switcher-api.js';
import { forgetPopupWindow, getPopupWindowId, openSwitcherWindow, switcherUrl } from './window.js';

const COMMAND = 'open-switcher';

async function markSeen(tabId, windowId) {
  await setSession({ [seenKey(tabId)]: Date.now() });
  scheduleCapture(windowId);
}

function cycle(tabId = null) {
  return api.runtime.sendMessage({ type: 'tabdeck:cycle', tabId }).catch(() => {});
}

async function openSwitcher(tab) {
  // Pressing the shortcut again while the switcher is open moves to the next tab.
  if (await getPopupWindowId()) return cycle();

  if (!tab) [tab] = await api.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) return openSwitcherWindow();

  let open;
  try {
    const [probe] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: isOverlayOpen });
    open = probe?.result === true;
  } catch {
    // Browser pages and web stores block content scripts.
    return openSwitcherWindow(tab);
  }
  if (open) return cycle(tab.id);

  // Grab the page before the overlay covers it. The shortcut grants activeTab.
  const dataUrl = await grab(tab.windowId).catch(() => null);
  try {
    await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: [switcherUrl({ mode: 'overlay', tab: tab.id, win: tab.windowId })]
    });
  } catch {
    return openSwitcherWindow(tab);
  }
  if (dataUrl) storeThumb(tab, dataUrl).catch(() => {});
}

api.commands.onCommand.addListener((command, tab) => {
  if (command === COMMAND) openSwitcher(tab).catch(() => openSwitcherWindow());
});

listenForSwitcher();

api.tabs.onActivated.addListener(({ tabId, windowId }) => {
  markSeen(tabId, windowId);
});

api.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete' && tab.active) scheduleCapture(tab.windowId);
  if (info.title || info.favIconUrl || info.status === 'complete' || 'splitViewId' in info) notifySwitcher();
});

api.tabs.onCreated.addListener((tab) => {
  setSession({ [openedKey(tab.id)]: Date.now() });
  notifySwitcher();
});

api.tabs.onRemoved.addListener((tabId) => {
  forgetTab(tabId);
  notifySwitcher();
});

api.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some((key) => key.startsWith('thumb:'))) notifySwitcher();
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
