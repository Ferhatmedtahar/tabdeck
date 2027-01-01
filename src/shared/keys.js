import { isMac } from './browser.js';

const MODIFIER_CODES = new Set([
  'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ShiftLeft', 'ShiftRight',
  'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'CapsLock', 'Fn'
]);

const CODE_NAMES = {
  Space: 'Space', Enter: 'Enter', Escape: 'Escape', Tab: 'Tab', Backspace: 'Backspace',
  Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Comma: 'Comma', Period: 'Period', Slash: 'Slash', Minus: 'Minus', Equal: 'Equal',
  BracketLeft: 'BracketLeft', BracketRight: 'BracketRight', Semicolon: 'Semicolon',
  Quote: 'Quote', Backquote: 'Backquote', Backslash: 'Backslash'
};

const LABELS = {
  Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\'
};

function keyFromEvent(event) {
  const { code } = event;
  if (!code || MODIFIER_CODES.has(code)) return null;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return code.slice(6);
  if (/^F\d{1,2}$/.test(code)) return code;
  return CODE_NAMES[code] ?? null;
}

export function comboFromEvent(event) {
  const key = keyFromEvent(event);
  if (!key) return null;
  const parts = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Meta');
  parts.push(key);
  return parts.join('+');
}

export function comboLabels(combo) {
  if (!combo) return [];
  return combo.split('+').map((part) => {
    if (isMac && part === 'Alt') return 'Option';
    if (part === 'Meta') return isMac ? 'Cmd' : 'Super';
    return LABELS[part] ?? part;
  });
}

export function formatCombo(combo) {
  return combo ? comboLabels(combo).join('+') : 'Not set';
}

// Labels for a shortcut as the browser reports it: "Alt+Q", or "⌥Q" on macOS.
export function shortcutLabels(shortcut) {
  if (!shortcut) return [];
  return shortcut.includes('+') ? shortcut.split('+') : [...shortcut];
}

// True when the event is the given browser shortcut with Shift added.
export function isShiftedShortcut(event, shortcut) {
  const parts = shortcutLabels(shortcut);
  const key = keyFromEvent(event);
  if (!key || !event.shiftKey || !parts.length) return false;
  if (parts.some((p) => p === 'Shift' || p === '⇧')) return false;
  const last = parts.at(-1);
  return last === key || last === LABELS[key];
}

const RESERVED = new Set(['Enter', 'Escape', 'Tab', 'Up', 'Down', 'Left', 'Right', 'Ctrl+Tab', 'Ctrl+Shift+Tab']);

export function validateActionCombo(combo) {
  if (!combo) return 'Press a key together with Ctrl, Alt or Cmd.';
  if (RESERVED.has(combo)) return 'That key is used to move around the switcher.';
  const parts = combo.split('+');
  const key = parts.at(-1);
  const hasCommandModifier = parts.some((p) => p === 'Ctrl' || p === 'Alt' || p === 'Meta');
  if (!hasCommandModifier && !/^F\d{1,2}$/.test(key) && key !== 'Delete') {
    return 'Add Ctrl, Alt or Cmd so the key still types in the search box.';
  }
  return null;
}

export function toFirefoxShortcut(combo) {
  const parts = combo.split('+');
  const key = parts.pop();
  const mods = parts.map((p) => {
    if (p === 'Ctrl') return isMac ? 'MacCtrl' : 'Ctrl';
    if (p === 'Meta') return isMac ? 'Command' : null;
    return p;
  });
  if (mods.includes(null)) return null;
  const keyName = { Up: 'Up', Down: 'Down', Left: 'Left', Right: 'Right' }[key] ?? key;
  return [...mods, keyName].join('+');
}
