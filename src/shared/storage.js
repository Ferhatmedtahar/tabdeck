import { api } from './browser.js';

export const thumbKey = (tabId) => `thumb:${tabId}`;
export const seenKey = (tabId) => `seen:${tabId}`;
export const openedKey = (tabId) => `opened:${tabId}`;
export const POPUP_WINDOW_KEY = 'popupWindowId';

export async function setSession(items) {
  try {
    await api.storage.session.set(items);
  } catch {
    // Session storage is full or unavailable; previews just stay stale.
  }
}

export function forgetTab(tabId) {
  return api.storage.session.remove([thumbKey(tabId), seenKey(tabId), openedKey(tabId)]).catch(() => {});
}

export async function clearThumbs() {
  const all = await api.storage.session.get(null);
  await api.storage.session.remove(Object.keys(all).filter((key) => key.startsWith('thumb:')));
}
