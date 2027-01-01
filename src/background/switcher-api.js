import { api, previewsEnabled } from '../shared/browser.js';
import { loadSettings } from '../shared/settings.js';
import { loadShots, pagesWithShots } from '../shared/shots.js';
import { loadThumbs } from '../shared/storage.js';
import { releaseDeck, takeMissed } from './deck.js';

const COLLAPSED_KEY = 'collapsedWindows';

async function collectTabs({ scope, originWindowId, mode }, sender) {
  const selfWindowId = mode === 'overlay' ? null : sender.tab?.windowId ?? null;
  const query = scope === 'window' && originWindowId ? { windowId: originWindowId } : {};
  const [allTabs, store, previews] = await Promise.all([
    api.tabs.query(query),
    api.storage.session.get(null),
    previewsEnabled()
  ]);
  const tabs = allTabs.filter((t) => t.windowId !== selfWindowId);
  const thumbs = previews ? await loadThumbs(tabs.map((t) => t.url)) : {};
  return { tabs, store, previews, thumbs };
}

const handlers = {
  async 'switcher:data'({ originWindowId, mode }, sender) {
    const settings = await loadSettings();
    const data = await collectTabs({ scope: settings.scope, originWindowId, mode }, sender);
    return { ...data, settings, collapsed: data.store[COLLAPSED_KEY] ?? [] };
  },

  async 'deck:data'({ originWindowId, mode }, sender) {
    const settings = await loadSettings();
    const [data, commands] = await Promise.all([
      collectTabs({ scope: settings.deck.scope, originWindowId, mode }, sender),
      api.commands.getAll()
    ]);
    const shortcut = commands.find((c) => c.name === 'open-deck')?.shortcut ?? '';
    const urls = data.tabs.map((t) => t.url);
    const withShots = data.previews ? await pagesWithShots(urls).catch(() => []) : [];
    return { ...data, settings, shortcut, withShots };
  },

  async 'deck:shots'({ urls }) {
    return (await previewsEnabled()) ? loadShots(urls) : {};
  },

  // Keys pressed or let go before the deck was ready.
  async 'deck:missed'() {
    return takeMissed();
  },

  async 'deck:released'(_message, sender) {
    await releaseDeck(sender.tab?.id ?? null);
  },

  async 'switcher:activate'({ tabId, windowId }) {
    await api.tabs.update(tabId, { active: true });
    await api.windows.update(windowId, { focused: true });
  },

  async 'switcher:close-tabs'({ tabIds }) {
    await api.tabs.remove(tabIds);
  },

  async 'switcher:reload-tabs'({ tabIds }) {
    await Promise.all(tabIds.map((id) => api.tabs.reload(id).catch(() => {})));
  },

  async 'switcher:new-tab'({ windowId }) {
    await api.tabs.create(windowId ? { active: false, windowId } : { active: false });
  },

  async 'switcher:dismiss'({ tabId }) {
    await api.tabs.sendMessage(tabId, { type: 'tabdeck:close' }).catch(() => {});
  },

  async 'switcher:options'() {
    await api.runtime.openOptionsPage();
  },

  async 'switcher:collapsed'({ collapsed }) {
    await api.storage.session.set({ [COLLAPSED_KEY]: collapsed });
  }
};

export function listenForSwitcher() {
  api.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const handler = handlers[message?.type];
    if (!handler) return false;
    handler(message, sender).then(
      (result) => sendResponse({ result }),
      (error) => sendResponse({ error: String(error?.message ?? error) })
    );
    return true;
  });
}

// Tells an open switcher or deck to reload its list when tabs change.
let refreshTimer = null;
export function notifySwitcher() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    api.runtime.sendMessage({ type: 'tabdeck:refresh' }).catch(() => {});
  }, 150);
}
