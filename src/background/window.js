import { api } from '../shared/browser.js';
import { POPUP_WINDOW_KEY, setSession } from '../shared/storage.js';

const SMALL = { width: 980, height: 680 };

// page: 'switcher' or 'deck'.
export function pageUrl(page, params) {
  return api.runtime.getURL(`${page}/index.html?${new URLSearchParams(params)}`);
}

// The open window as { id, page, tabId }, where tabId is the tab it was opened from.
export async function getPopup() {
  const { [POPUP_WINDOW_KEY]: popup } = await api.storage.session.get(POPUP_WINDOW_KEY);
  if (!popup) return null;
  try {
    await api.windows.get(popup.id);
    return popup;
  } catch {
    return null;
  }
}

async function centeredSmall(tab) {
  const options = { type: 'popup', ...SMALL };
  const parent = tab ? await api.windows.get(tab.windowId).catch(() => null) : null;
  if (parent?.width && parent?.height) {
    options.left = Math.max(0, Math.round(parent.left + (parent.width - SMALL.width) / 2));
    options.top = Math.max(0, Math.round(parent.top + (parent.height - SMALL.height) / 2));
  }
  return options;
}

// Pages like the new tab page or browser settings don't let extensions draw on
// them. There the page opens as a full-screen window, which has no title
// bar or browser controls. If full screen isn't allowed, a small window opens.
export async function openPageWindow(page, tab) {
  const params = tab ? { tab: tab.id, win: tab.windowId } : {};
  let win;
  try {
    win = await api.windows.create({
      url: pageUrl(page, { ...params, mode: 'screen' }),
      type: 'popup',
      state: 'fullscreen'
    });
  } catch {
    win = await api.windows.create({
      url: pageUrl(page, { ...params, mode: 'window' }),
      ...(await centeredSmall(tab))
    });
  }
  await setSession({ [POPUP_WINDOW_KEY]: { id: win.id, page, tabId: tab?.id ?? null } });
}

export async function forgetPopupWindow(windowId) {
  const { [POPUP_WINDOW_KEY]: popup } = await api.storage.session.get(POPUP_WINDOW_KEY);
  if (popup?.id === windowId) await api.storage.session.remove(POPUP_WINDOW_KEY);
}
