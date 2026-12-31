import { api } from './browser.js';

export const ACCENTS = [
  { id: 'navy', label: 'Navy', color: '#061059' },
  { id: 'forest', label: 'Forest', color: '#14532d' },
  { id: 'teal', label: 'Teal', color: '#0e4a5a' },
  { id: 'plum', label: 'Plum', color: '#4c1d6b' },
  { id: 'wine', label: 'Wine', color: '#6b1f2a' },
  { id: 'graphite', label: 'Graphite', color: '#30343f' }
];

export const MODES = [
  { id: 'system', label: 'Match system' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' }
];

export const DEFAULT_THEME = Object.freeze({ mode: 'system', accent: ACCENTS[0].color });

const DARK_BG = '#18191d';

function parse(hex) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex ?? '');
  return m ? m.slice(1).map((h) => parseInt(h, 16)) : null;
}

function toHex(rgb) {
  return `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
}

// Mixes `amount` (0 to 1) of color b into color a.
function mix(a, b, amount) {
  const x = parse(a);
  const y = parse(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * amount));
}

function luminance(hex) {
  const [r, g, b] = parse(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function readableOn(hex) {
  return luminance(hex) > 0.36 ? '#0c0d10' : '#ffffff';
}

export function normalizeTheme(theme) {
  return {
    mode: MODES.some((m) => m.id === theme?.mode) ? theme.mode : DEFAULT_THEME.mode,
    accent: parse(theme?.accent) ? theme.accent.toLowerCase() : DEFAULT_THEME.accent
  };
}

export function themeVariables(theme) {
  const { accent } = normalizeTheme(theme);
  const faceLight = accent;
  const faceDark = luminance(accent) < 0.05 ? mix(accent, '#ffffff', 0.18) : accent;
  return {
    '--button-face': `light-dark(${faceLight}, ${faceDark})`,
    '--button-edge': `light-dark(${mix(faceLight, '#000000', 0.6)}, ${mix(faceDark, '#000000', 0.6)})`,
    '--button-text': `light-dark(${readableOn(faceLight)}, ${readableOn(faceDark)})`,
    '--focus': `light-dark(${luminance(accent) > 0.5 ? mix(accent, '#000000', 0.45) : accent}, ${mix(accent, '#ffffff', 0.62)})`,
    '--selected': `light-dark(${mix(accent, '#ffffff', 0.88)}, ${mix(accent, DARK_BG, 0.72)})`
  };
}

// systemScheme: 'light' or 'dark' to use for "Match system" when the page
// can't detect it itself, as inside the overlay frame.
export function applyTheme(theme, { systemScheme } = {}) {
  const normalized = normalizeTheme(theme);
  const mode = normalized.mode === 'system' ? systemScheme : normalized.mode;
  if (mode === 'light' || mode === 'dark') document.body.dataset.theme = mode;
  else delete document.body.dataset.theme;
  for (const [name, value] of Object.entries(themeVariables(normalized))) {
    document.documentElement.style.setProperty(name, value);
  }
}

// Applies the saved theme and keeps the page in sync when it changes.
export async function useTheme() {
  const { settings } = await api.storage.sync.get('settings');
  applyTheme(settings?.theme);
  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.settings) applyTheme(changes.settings.newValue?.theme);
  });
}
