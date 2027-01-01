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

// How the panel looks.
export const PANELS = [
  { id: 'solid', label: 'Solid' },
  { id: 'frosted', label: 'Frosted' },
  { id: 'liquid', label: 'Liquid glass' }
];

// What is behind it.
export const BACKDROPS = [
  { id: 'page', label: 'Page' },
  { id: 'blur', label: 'Blurred page' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'liquid', label: 'Liquid' }
];

export const GRADIENTS = [
  { id: 'aurora', label: 'Aurora', colors: ['#0f9b8e', '#3a7bd5', '#7f53ac'] },
  { id: 'sunset', label: 'Sunset', colors: ['#ff7e5f', '#feb47b', '#6a3093'] },
  { id: 'dusk', label: 'Dusk', colors: ['#141e30', '#4b3f72', '#c06c84'] },
  { id: 'ocean', label: 'Ocean', colors: ['#0f2027', '#2c5364', '#36d1dc'] },
  { id: 'meadow', label: 'Meadow', colors: ['#0b3d2e', '#2f7d5b', '#b5d99c'] },
  { id: 'candy', label: 'Candy', colors: ['#f857a6', '#ff9a8b', '#a18cd1'] },
  { id: 'peach', label: 'Peach', colors: ['#f6d365', '#fda085', '#e0637a'] },
  { id: 'slate', label: 'Slate', colors: ['#1c1e24', '#4a4f5c', '#9aa1b1'] }
];

export const MOTIONS = [
  { id: 'off', label: 'Off', speed: 0 },
  { id: 'fast', label: 'Fast', speed: 0.55 },
  { id: 'smooth', label: 'Smooth', speed: 1 },
  { id: 'slow', label: 'Slow', speed: 1.7 }
];

// Sliders: limits for the numbers in a theme.
export const RANGES = {
  opacity: { min: 10, max: 95 },
  blur: { min: 0, max: 40 },
  dim: { min: 0, max: 90 },
  angle: { min: 0, max: 360 },
  radius: { min: 0, max: 48 }
};

// The same as the "Liquid glass" look below.
export const DEFAULT_THEME = Object.freeze({
  mode: 'system',
  accent: ACCENTS[0].color,
  panel: 'liquid',
  backdrop: 'page',
  colors: GRADIENTS[0].colors,
  opacity: 42,
  blur: 6,
  dim: 25,
  angle: 135,
  radius: 28,
  motion: 'smooth'
});

// Ready-made looks. Each one sets part of the theme.
const gradient = (id) => GRADIENTS.find((g) => g.id === id).colors;
export const LOOKS = [
  { id: 'classic', label: 'Classic', theme: { panel: 'solid', backdrop: 'page', dim: 50 } },
  { id: 'frosted', label: 'Frosted', theme: { panel: 'frosted', backdrop: 'page', opacity: 62, blur: 24, dim: 30 } },
  { id: 'liquid', label: 'Liquid glass', theme: { panel: 'liquid', backdrop: 'page', opacity: 42, blur: 6, dim: 25 } },
  {
    id: 'aurora',
    label: 'Aurora',
    theme: { panel: 'liquid', backdrop: 'liquid', colors: gradient('aurora'), opacity: 40, blur: 10, dim: 15 }
  },
  {
    id: 'sunset',
    label: 'Sunset',
    theme: { panel: 'frosted', backdrop: 'gradient', colors: gradient('sunset'), opacity: 50, blur: 24, dim: 10 }
  },
  {
    id: 'midnight',
    label: 'Midnight',
    theme: { panel: 'frosted', backdrop: 'liquid', colors: gradient('dusk'), opacity: 55, blur: 24, dim: 35 }
  }
];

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
  const oneOf = (list, key) => (list.some((x) => x.id === theme?.[key]) ? theme[key] : DEFAULT_THEME[key]);
  const number = (key) => {
    const { min, max } = RANGES[key];
    return Number.isFinite(theme?.[key]) ? Math.min(max, Math.max(min, theme[key])) : DEFAULT_THEME[key];
  };
  const colors = Array.isArray(theme?.colors) && theme.colors.length === 3 && theme.colors.every(parse);
  return {
    mode: oneOf(MODES, 'mode'),
    accent: parse(theme?.accent) ? theme.accent.toLowerCase() : DEFAULT_THEME.accent,
    panel: oneOf(PANELS, 'panel'),
    backdrop: oneOf(BACKDROPS, 'backdrop'),
    colors: [...(colors ? theme.colors : DEFAULT_THEME.colors)],
    opacity: number('opacity'),
    blur: number('blur'),
    dim: number('dim'),
    angle: number('angle'),
    radius: number('radius'),
    motion: oneOf(MOTIONS, 'motion')
  };
}

export function themeVariables(theme) {
  const { accent, colors, opacity, blur, dim, angle, radius, motion } = normalizeTheme(theme);
  const faceLight = accent;
  const faceDark = luminance(accent) < 0.05 ? mix(accent, '#ffffff', 0.18) : accent;
  return {
    '--button-face': `light-dark(${faceLight}, ${faceDark})`,
    '--button-edge': `light-dark(${mix(faceLight, '#000000', 0.6)}, ${mix(faceDark, '#000000', 0.6)})`,
    '--button-text': `light-dark(${readableOn(faceLight)}, ${readableOn(faceDark)})`,
    '--focus': `light-dark(${luminance(accent) > 0.5 ? mix(accent, '#000000', 0.45) : accent}, ${mix(accent, '#ffffff', 0.62)})`,
    '--selected': `light-dark(${mix(accent, '#ffffff', 0.88)}, ${mix(accent, DARK_BG, 0.72)})`,
    '--look-1': colors[0],
    '--look-2': colors[1],
    '--look-3': colors[2],
    '--look-angle': `${angle}deg`,
    '--look-opacity': `${opacity}%`,
    '--look-blur': `${blur}px`,
    '--look-dim': String(dim / 100),
    '--radius-card': `${radius}px`,
    '--motion': String(MOTIONS.find((m) => m.id === motion).speed)
  };
}

// systemScheme: 'light' or 'dark' to use for "Match system" when the page
// can't detect it itself, as inside the overlay frame. hasPage: false when there
// is no page behind, as in full screen.
export function applyTheme(theme, { systemScheme, hasPage = true } = {}) {
  const normalized = normalizeTheme(theme);
  const mode = normalized.mode === 'system' ? systemScheme : normalized.mode;
  if (mode === 'light' || mode === 'dark') document.body.dataset.theme = mode;
  else delete document.body.dataset.theme;
  const { panel, motion } = normalized;
  let { backdrop } = normalized;
  // Glass needs something behind it to show.
  if (!hasPage && (backdrop === 'page' || backdrop === 'blur')) backdrop = panel === 'solid' ? 'plain' : 'gradient';
  Object.assign(document.documentElement.dataset, { panel, backdrop, motion });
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
