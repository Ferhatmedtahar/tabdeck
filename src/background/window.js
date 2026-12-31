import { api } from '../shared/browser.js';
import { POPUP_WINDOW_KEY, setSession } from '../shared/storage.js';

const SMALL = { width: 980, height: 680 };

export function switcherUrl(params) {
  return api.runtime.getURL(`switcher/index.html?${new URLSearchParams(params)}`);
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
// them. There the switcher opens as a full-screen window, which has no title
// bar or browser controls. If full screen isn't allowed, a small window opens.
export async function openSwitcherWindow(tab) {
  const params = tab ? { tab: tab.id, win: tab.windowId } : {};
  let win;
  try {
    win = await api.windows.create({
      url: switcherUrl({ ...params, mode: 'screen' }),
      type: 'popup',
      state: 'fullscreen'
    });
  } catch {
    win = await api.windows.create({ url: switcherUrl({ ...params, mode: 'window' }), ...(await centeredSmall(tab)) });
  }
  await setSession({ [POPUP_WINDOW_KEY]: win.id });
}

export async function forgetPopupWindow(windowId) {
  const { [POPUP_WINDOW_KEY]: id } = await api.storage.session.get(POPUP_WINDOW_KEY);
  if (id === windowId) await api.storage.session.remove(POPUP_WINDOW_KEY);
}
