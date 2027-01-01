import { openedKey, seenKey } from '../shared/storage.js';
import { matchesDate } from '../shared/time.js';

const NO_SPLIT = -1;

export function viewedAt(tab, store) {
  return store[seenKey(tab.id)] ?? tab.lastAccessed ?? 0;
}

export function openedAt(tab, store) {
  return store[openedKey(tab.id)] ?? 0;
}

function inSplit(tab) {
  return typeof tab.splitViewId === 'number' && tab.splitViewId !== NO_SPLIT;
}

// Turns tabs into items: one per tab, or one per split view (two tabs side by side).
export function buildItems(tabs, store) {
  const items = [];
  const splits = new Map();
  for (const tab of tabs) {
    if (inSplit(tab)) {
      const key = `s${tab.splitViewId}`;
      if (!splits.has(key)) {
        const item = { key, tabs: [], windowId: tab.windowId, incognito: tab.incognito };
        splits.set(key, item);
        items.push(item);
      }
      splits.get(key).tabs.push(tab);
    } else {
      items.push({ key: `t${tab.id}`, tabs: [tab], windowId: tab.windowId, incognito: tab.incognito });
    }
  }
  for (const item of items) {
    item.tabs.sort((a, b) => a.index - b.index);
    item.isSplit = item.tabs.length > 1;
    item.viewedAt = Math.max(...item.tabs.map((t) => viewedAt(t, store)));
    item.openedAt = Math.max(...item.tabs.map((t) => openedAt(t, store)));
    // The tab to switch to: the one used last.
    item.primary = item.tabs.reduce((a, b) => (viewedAt(b, store) > viewedAt(a, store) ? b : a));
  }
  return items;
}

export function filterItems(items, { query, dateFilter }) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const now = Date.now();
  return items.filter((item) => {
    const haystack = item.tabs.map((t) => `${t.title ?? ''} ${t.url ?? ''}`).join(' ').toLowerCase();
    if (!terms.every((term) => haystack.includes(term))) return false;
    return matchesDate(dateFilter, item, now);
  });
}

// Most recently used first, with the tab the switcher was opened from at the front.
export function sortByLastUsed(items, originTabId) {
  const isOrigin = (item) => item.tabs.some((t) => t.id === originTabId);
  return [...items].sort((a, b) => {
    if (isOrigin(a)) return -1;
    if (isOrigin(b)) return 1;
    return b.viewedAt - a.viewedAt;
  });
}

// Groups items by window: the window the switcher was opened from comes first,
// then the others by when they were last used.
export function groupByWindow(items, { originWindowId, originTabId }) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.windowId)) {
      groups.set(item.windowId, { windowId: item.windowId, incognito: item.incognito, items: [], viewedAt: 0 });
    }
    const group = groups.get(item.windowId);
    group.items.push(item);
    group.viewedAt = Math.max(group.viewedAt, item.viewedAt);
  }

  const sorted = [...groups.values()].sort((a, b) => {
    if (a.windowId === originWindowId) return -1;
    if (b.windowId === originWindowId) return 1;
    return b.viewedAt - a.viewedAt;
  });

  let other = 1;
  for (const group of sorted) {
    group.items = sortByLastUsed(group.items, originTabId);
    const tabCount = group.items.reduce((n, item) => n + item.tabs.length, 0);
    group.count = `${tabCount} ${tabCount === 1 ? 'tab' : 'tabs'}`;
    if (group.windowId === originWindowId) group.label = 'This window';
    else group.label = `${group.incognito ? 'Private window' : 'Window'} ${++other}`;
  }
  return sorted;
}
