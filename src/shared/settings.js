import { api } from './browser.js';
import { DEFAULT_THEME, normalizeTheme } from './theme.js';

export const DEFAULTS = Object.freeze({
  scope: 'all',
  theme: DEFAULT_THEME,
  // scope: 'window' or 'all'. release: switch when the keys are let go.
  // style: 'tilted' or 'flat' cards. size: card width in % of the window.
  deck: Object.freeze({ scope: 'window', release: true, style: 'tilted', size: 58 }),
  keys: Object.freeze({ close: 'Alt+W', reload: 'Alt+R', newTab: 'Alt+T' })
});

export const ACTIONS = [
  { id: 'close', label: 'Close tab' },
  { id: 'reload', label: 'Reload tab' },
  { id: 'newTab', label: 'New tab in background' }
];

function normalizeDeck(deck) {
  return {
    scope: deck?.scope === 'all' ? 'all' : DEFAULTS.deck.scope,
    release: typeof deck?.release === 'boolean' ? deck.release : DEFAULTS.deck.release,
    style: deck?.style === 'flat' ? 'flat' : DEFAULTS.deck.style,
    size: Number.isFinite(deck?.size) ? Math.min(75, Math.max(40, deck.size)) : DEFAULTS.deck.size
  };
}

export async function loadSettings() {
  const { settings } = await api.storage.sync.get('settings');
  return {
    scope: settings?.scope === 'window' ? 'window' : DEFAULTS.scope,
    theme: normalizeTheme(settings?.theme),
    deck: normalizeDeck(settings?.deck),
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
