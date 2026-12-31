import { api, previewsEnabled } from '../shared/browser.js';
import { loadSettings } from '../shared/settings.js';
import { loadThumbs } from '../shared/storage.js';

const COLLAPSED_KEY = 'collapsedWindows';

const handlers = {
  async 'switcher:data'({ originWindowId, mode }, sender) {
    const selfWindowId = mode === 'overlay' ? null : sender.tab?.windowId ?? null;
    const settings = await loadSettings();
    const query = settings.scope === 'window' && originWindowId ? { windowId: originWindowId } : {};
    const [allTabs, store, previews] = await Promise.all([
      api.tabs.query(query),
      api.storage.session.get(null),
      previewsEnabled()
    ]);
    const tabs = allTabs.filter((t) => t.windowId !== selfWindowId);
    const thumbs = previews ? await loadThumbs(tabs.map((t) => t.url)) : {};
    return { tabs, store, previews, settings, thumbs, collapsed: store[COLLAPSED_KEY] ?? [] };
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

// Tells an open switcher to reload its list when tabs change.
let refreshTimer = null;
export function notifySwitcher() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    api.runtime.sendMessage({ type: 'tabdeck:refresh' }).catch(() => {});
  }, 150);
}
