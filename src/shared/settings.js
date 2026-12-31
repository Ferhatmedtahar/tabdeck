import { api } from './browser.js';

export const DEFAULTS = Object.freeze({
  scope: 'all',
  keys: Object.freeze({ close: 'Alt+W', reload: 'Alt+R', newTab: 'Alt+T' })
});

export const ACTIONS = [
  { id: 'close', label: 'Close tab' },
  { id: 'reload', label: 'Reload tab' },
  { id: 'newTab', label: 'New tab in background' }
];

export async function loadSettings() {
  const { settings } = await api.storage.sync.get('settings');
  return {
    scope: settings?.scope === 'window' ? 'window' : DEFAULTS.scope,
    keys: { ...DEFAULTS.keys, ...(settings?.keys ?? {}) }
  };
}

export async function saveSettings(settings) {
  await api.storage.sync.set({ settings });
}

export async function resetSettings() {
  await api.storage.sync.remove('settings');
  return loadSettings();
}
