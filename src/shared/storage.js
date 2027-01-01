import { api } from './browser.js';

// Small previews for the grid are kept per page address in local storage, so
// they survive a browser restart. Only the most recent ones are kept. The large
// ones for the deck are in shots.js.
const MAX_THUMBS = 120;
const THUMB_INDEX_KEY = 'thumbIndex';

export const seenKey = (tabId) => `seen:${tabId}`;
export const openedKey = (tabId) => `opened:${tabId}`;
export const POPUP_WINDOW_KEY = 'popupWindowId';

export function pageKey(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    u.hash = '';
    return u.href;
  } catch {
    return null;
  }
}

export const thumbKey = (url) => `thumb:${pageKey(url)}`;

export async function setSession(items) {
  try {
    await api.storage.session.set(items);
  } catch {
    // Session storage is full or unavailable; dates just stay unknown.
  }
}

export function forgetTab(tabId) {
  return api.storage.session.remove([seenKey(tabId), openedKey(tabId)]).catch(() => {});
}

export async function saveThumb(url, dataUrl) {
  const page = pageKey(url);
  if (!page) return;
  const { [THUMB_INDEX_KEY]: index = [] } = await api.storage.local.get(THUMB_INDEX_KEY);
  const next = [page, ...index.filter((p) => p !== page)];
  const dropped = next.splice(MAX_THUMBS);
  try {
    await api.storage.local.set({ [thumbKey(page)]: dataUrl, [THUMB_INDEX_KEY]: next });
    if (dropped.length) await api.storage.local.remove(dropped.map((p) => thumbKey(p)));
  } catch {
    // Storage is full; drop the oldest half and skip this picture.
    const keep = next.slice(0, Math.floor(next.length / 2));
    await api.storage.local.remove(next.slice(keep.length).map((p) => thumbKey(p))).catch(() => {});
    await api.storage.local.set({ [THUMB_INDEX_KEY]: keep }).catch(() => {});
  }
}

export async function loadThumbs(urls) {
  const keys = [...new Set(urls.map(pageKey).filter(Boolean))].map((p) => thumbKey(p));
  if (!keys.length) return {};
  return api.storage.local.get(keys);
}

export async function clearThumbs() {
  const all = await api.storage.local.get(null);
  await api.storage.local.remove(Object.keys(all).filter((key) => /^(thumb|shot)/.test(key)));
}
