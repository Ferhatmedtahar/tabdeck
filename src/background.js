import { api, previewsEnabled } from './lib/api.js';

const THUMB_WIDTH = 480;
const CAPTURE_DELAY = 400;
const MIN_CAPTURE_GAP = 600;
const POPUP_SIZE = { width: 980, height: 680 };

let captureTimer = null;
let lastCaptureAt = 0;

const thumbKey = (id) => `thumb:${id}`;
const seenKey = (id) => `seen:${id}`;
const openedKey = (id) => `opened:${id}`;

async function setSession(items) {
  try {
    await api.storage.session.set(items);
  } catch {
    // Session storage is full or unavailable; previews just stay stale.
  }
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function shrink(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, THUMB_WIDTH / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 });
  return `data:image/jpeg;base64,${toBase64(await out.arrayBuffer())}`;
}

async function grab(windowId) {
  lastCaptureAt = Date.now();
  return api.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 80 });
}

async function storeThumb(tabId, dataUrl) {
  const thumb = await shrink(dataUrl);
  await setSession({ [thumbKey(tabId)]: thumb });
}

async function captureActive(windowId) {
  const [tab] = await api.tabs.query({ active: true, windowId });
  if (!tab || tab.status !== 'complete' || tab.discarded) return;
  if (tab.url?.startsWith(api.runtime.getURL(''))) return;
  const dataUrl = await grab(windowId);
  await storeThumb(tab.id, dataUrl);
}

function scheduleCapture(windowId) {
  clearTimeout(captureTimer);
  const wait = Math.max(CAPTURE_DELAY, MIN_CAPTURE_GAP - (Date.now() - lastCaptureAt));
  captureTimer = setTimeout(async () => {
    if (!(await previewsEnabled())) return;
    captureActive(windowId).catch(() => {});
  }, wait);
}

async function markSeen(tabId, windowId) {
  await setSession({ [seenKey(tabId)]: Date.now() });
  scheduleCapture(windowId);
}

api.tabs.onActivated.addListener(({ tabId, windowId }) => {
  markSeen(tabId, windowId);
});

api.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete' && tab.active) scheduleCapture(tab.windowId);
});

api.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === api.windows.WINDOW_ID_NONE) return;
  const [tab] = await api.tabs.query({ active: true, windowId }).catch(() => []);
  if (tab) markSeen(tab.id, windowId);
});

api.tabs.onCreated.addListener((tab) => {
  setSession({ [openedKey(tab.id)]: Date.now() });
});

api.tabs.onRemoved.addListener((tabId) => {
  api.storage.session.remove([thumbKey(tabId), seenKey(tabId), openedKey(tabId)]).catch(() => {});
});

api.tabs.onReplaced?.addListener((addedId, removedId) => {
  api.storage.session.remove([thumbKey(removedId), seenKey(removedId), openedKey(removedId)]).catch(() => {});
});

api.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') api.runtime.openOptionsPage();
});

// Injected into the page as a content script. Must stay self-contained.
function toggleOverlay(url) {
  const ext = globalThis.browser ?? globalThis.chrome;
  if (typeof globalThis.__tabdeckClose === 'function') {
    globalThis.__tabdeckClose();
    return 'closed';
  }

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const frame = document.createElement('iframe');
  frame.src = url;
  frame.title = 'tabdeck tab switcher';
  frame.style.cssText =
    'all:initial;position:fixed;inset:0;width:100vw;height:100vh;border:0;margin:0;padding:0;' +
    'background:transparent;color-scheme:normal;z-index:2147483647;';
  shadow.appendChild(frame);

  const previousFocus = document.activeElement;
  const onMessage = (message) => {
    if (message?.type === 'tabdeck:close') close();
  };
  const onVisibility = () => {
    if (document.hidden) close();
  };
  function close() {
    host.remove();
    ext.runtime.onMessage.removeListener(onMessage);
    document.removeEventListener('visibilitychange', onVisibility);
    globalThis.__tabdeckClose = undefined;
    try {
      previousFocus?.focus?.({ preventScroll: true });
    } catch {
      // Element may be gone.
    }
  }

  ext.runtime.onMessage.addListener(onMessage);
  document.addEventListener('visibilitychange', onVisibility);
  frame.addEventListener('load', () => frame.focus());
  globalThis.__tabdeckClose = close;
  (document.body ?? document.documentElement).appendChild(host);
  frame.focus();
  return 'opened';
}

async function getPopupWindowId() {
  const { popupWindowId } = await api.storage.session.get('popupWindowId');
  if (!popupWindowId) return null;
  try {
    await api.windows.get(popupWindowId);
    return popupWindowId;
  } catch {
    return null;
  }
}

async function openPopupWindow(tab) {
  const params = new URLSearchParams({ mode: 'window' });
  if (tab) {
    params.set('tab', tab.id);
    params.set('win', tab.windowId);
  }
  const options = { url: api.runtime.getURL(`switcher.html?${params}`), type: 'popup', ...POPUP_SIZE };
  if (tab) {
    const parent = await api.windows.get(tab.windowId).catch(() => null);
    if (parent?.width && parent?.height) {
      options.left = Math.max(0, Math.round(parent.left + (parent.width - POPUP_SIZE.width) / 2));
      options.top = Math.max(0, Math.round(parent.top + (parent.height - POPUP_SIZE.height) / 2));
    }
  }
  const win = await api.windows.create(options);
  await setSession({ popupWindowId: win.id });
}

async function openSwitcher(tab) {
  const popupWindowId = await getPopupWindowId();
  if (popupWindowId) {
    await api.windows.remove(popupWindowId).catch(() => {});
    await api.storage.session.remove('popupWindowId');
    if (!tab || tab.windowId === popupWindowId) return;
  }

  if (!tab) [tab] = await api.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) return openPopupWindow();

  // Grab the page before the overlay covers it. The shortcut grants activeTab.
  const dataUrl = await grab(tab.windowId).catch(() => null);

  const url = api.runtime.getURL(`switcher.html?mode=overlay&tab=${tab.id}&win=${tab.windowId}`);
  let state = null;
  try {
    const [injection] = await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: toggleOverlay,
      args: [url]
    });
    state = injection?.result;
  } catch {
    await openPopupWindow(tab);
  }

  // When the shortcut closed the overlay, the grab shows the overlay, so skip it.
  if (dataUrl && state !== 'closed') storeThumb(tab.id, dataUrl).catch(() => {});
}

api.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-switcher') openSwitcher(tab).catch(() => openPopupWindow());
});

api.windows.onRemoved.addListener(async (windowId) => {
  const { popupWindowId } = await api.storage.session.get('popupWindowId');
  if (popupWindowId === windowId) api.storage.session.remove('popupWindowId');
});
