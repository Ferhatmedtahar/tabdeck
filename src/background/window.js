import { api } from '../shared/browser.js';
import { POPUP_WINDOW_KEY, setSession } from '../shared/storage.js';

const SIZE = { width: 980, height: 680 };

const SETTINGS_POPUP = 'settings/index.html';

export function switcherPath(params) {
  return `switcher/index.html?${new URLSearchParams(params)}`;
}

export function switcherUrl(params) {
  return api.runtime.getURL(switcherPath(params));
}

// Opens the switcher as the toolbar button's popup, which has no window frame.
// The button goes back to showing settings right after.
export async function openActionPopup(tab) {
  if (typeof api.action?.openPopup !== 'function') return false;
  try {
    await api.action.setPopup({ popup: switcherPath({ mode: 'popup', tab: tab.id, win: tab.windowId }) });
    await api.action.openPopup({ windowId: tab.windowId });
    return true;
  } catch {
    return false;
  } finally {
    await api.action.setPopup({ popup: SETTINGS_POPUP }).catch(() => {});
  }
}

export async function getPopupWindowId() {
  const { [POPUP_WINDOW_KEY]: id } = await api.storage.session.get(POPUP_WINDOW_KEY);
  if (!id) return null;
  try {
    await api.windows.get(id);
    return id;
  } catch {
    return null;
  }
}

export async function closePopupWindow(id) {
  await api.windows.remove(id).catch(() => {});
  await api.storage.session.remove(POPUP_WINDOW_KEY);
}

export async function openPopupWindow(tab) {
  const params = { mode: 'window' };
  if (tab) Object.assign(params, { tab: tab.id, win: tab.windowId });
  const options = { url: switcherUrl(params), type: 'popup', ...SIZE };

  const parent = tab ? await api.windows.get(tab.windowId).catch(() => null) : null;
  if (parent?.width && parent?.height) {
    options.left = Math.max(0, Math.round(parent.left + (parent.width - SIZE.width) / 2));
    options.top = Math.max(0, Math.round(parent.top + (parent.height - SIZE.height) / 2));
  }

  const win = await api.windows.create(options);
  await setSession({ [POPUP_WINDOW_KEY]: win.id });
}

export async function forgetPopupWindow(windowId) {
  const { [POPUP_WINDOW_KEY]: id } = await api.storage.session.get(POPUP_WINDOW_KEY);
  if (id === windowId) await api.storage.session.remove(POPUP_WINDOW_KEY);
}
