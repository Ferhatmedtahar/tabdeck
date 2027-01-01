import { api, previewsEnabled } from '../shared/browser.js';
import { forgetTab, openedKey, seenKey, setSession } from '../shared/storage.js';
import { resetDeck, stepDeck } from './deck.js';
import { probeOverlay, showOverlay } from './overlay.js';
import { captureOpenWindows, grab, scheduleCapture, storePicture } from './previews.js';
import { listenForSwitcher, notifySwitcher } from './switcher-api.js';
import { forgetPopupWindow, getPopup, openPageWindow, pageUrl } from './window.js';

// Each shortcut opens its own page.
const PAGES = { 'open-switcher': 'switcher', 'open-deck': 'deck' };

async function markSeen(tabId, windowId) {
  await setSession({ [seenKey(tabId)]: Date.now() });
  scheduleCapture(windowId);
}

async function closeOverlay(tabId) {
  await api.tabs.sendMessage(tabId, { type: 'tabdeck:close' }).catch(() => {});
}

// Pressing the shortcut again moves the deck to the next tab and closes the
// switcher. Returns false when the other page is open and was closed instead.
async function pressAgain(page, openPage, { tabId, close }) {
  if (page === 'deck' && openPage === 'deck') {
    await stepDeck(tabId);
    return true;
  }
  await close();
  return page === openPage;
}

async function openPage(page, tab) {
  const popup = await getPopup();
  if (popup) {
    const close = () => api.windows.remove(popup.id).catch(() => {});
    if (await pressAgain(page, popup.page, { tabId: null, close })) return;
    tab = popup.tabId ? await api.tabs.get(popup.tabId).catch(() => null) : null;
  }

  if (!tab) [tab] = await api.tabs.query({ active: true, lastFocusedWindow: true });
  if (page === 'deck') resetDeck();
  if (!tab) return openPageWindow(page);

  let open;
  try {
    const [probe] = await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: probeOverlay,
      args: [page === 'deck']
    });
    open = probe?.result ?? null;
  } catch {
    // Browser pages and web stores block content scripts.
    return openPageWindow(page, tab);
  }
  if (open && (await pressAgain(page, open, { tabId: tab.id, close: () => closeOverlay(tab.id) }))) return;

  // Grab the page before the overlay covers it. The deck skips this, because
  // it has to be on screen before the keys are let go.
  const grabbing = page === 'switcher' && !open && (await previewsEnabled());
  const dataUrl = grabbing ? await grab(tab.windowId).catch(() => null) : null;
  try {
    await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: [pageUrl(page, { mode: 'overlay', tab: tab.id, win: tab.windowId }), page]
    });
  } catch {
    return openPageWindow(page, tab);
  }
  if (dataUrl) storePicture(tab, dataUrl).catch(() => {});
}

// One at a time, so a quick second press finds the page the first one opened.
let queue = Promise.resolve();

api.commands.onCommand.addListener((command, tab) => {
  const page = PAGES[command];
  if (!page) return;
  queue = queue.then(() => openPage(page, tab)).catch(() => openPageWindow(page).catch(() => {}));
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
  captureOpenWindows().catch(() => {});
});

// Previews were just turned on.
api.permissions.onAdded.addListener(() => {
  captureOpenWindows().catch(() => {});
});
