import { api } from '../shared/browser.js';
import { keycaps } from '../shared/keycaps.js';
import { comboFromEvent, comboLabels } from '../shared/keys.js';
import { attachLiquid } from '../shared/liquid.js';
import { call } from '../shared/messages.js';
import { applyTheme } from '../shared/theme.js';
import { DATE_FILTERS } from '../shared/time.js';
import { createDropdown } from './dropdown.js';
import { buildItems, filterItems, groupByWindow } from './model.js';
import { nextTile } from './navigation.js';
import { buildTile, CHEVRON_PATH, svgIcon } from './tile.js';

// overlay: drawn over a web page. screen: a frameless full-screen window for
// pages that block the overlay. window: a small window if full screen fails.
const MODES = ['overlay', 'screen', 'window'];
const params = new URLSearchParams(location.search);
const mode = MODES.includes(params.get('mode')) ? params.get('mode') : 'overlay';
const originTabId = Number(params.get('tab')) || null;
const originWindowId = Number(params.get('win')) || null;
// The page's light or dark preference, passed in because a framed page can't
// always see it.
const pageScheme = params.get('scheme');
document.documentElement.classList.add(`mode-${mode}`);

const els = {
  search: document.getElementById('search'),
  date: document.getElementById('date'),
  dateList: document.getElementById('date-list'),
  grid: document.getElementById('grid'),
  empty: document.getElementById('empty'),
  hints: document.getElementById('hints'),
  status: document.getElementById('status'),
  newTab: document.getElementById('new-tab'),
  settingsBtn: document.getElementById('settings'),
  backdrop: document.getElementById('backdrop')
};

const state = {
  settings: null,
  previews: false,
  store: {},
  thumbs: {},
  items: [],
  visible: [],
  collapsed: new Set(),
  selectedKey: null
};

let dateMenu = null;

// The highlight behind the selected tile.
const cursor = document.createElement('div');
cursor.className = 'cursor';
cursor.hidden = true;

function announce(text) {
  els.status.textContent = '';
  requestAnimationFrame(() => {
    els.status.textContent = text;
  });
}

function isFiltering() {
  return els.search.value.trim() !== '' || dateMenu.value !== 'any';
}

function itemByKey(key) {
  return state.items.find((item) => item.key === key) ?? null;
}

function tiles() {
  return [...els.grid.querySelectorAll('.tile')];
}

// Rendering

function buildSection(group, showHeader) {
  const collapsed = showHeader && !isFiltering() && state.collapsed.has(group.windowId);
  const section = document.createElement('section');
  section.className = 'section';
  section.setAttribute('role', 'group');

  if (showHeader) {
    const labelId = `window-${group.windowId}`;
    section.setAttribute('aria-labelledby', labelId);

    const head = document.createElement('div');
    head.className = 'section-head';
    head.dataset.window = group.windowId;
    head.title = collapsed ? 'Show tabs' : 'Hide tabs';

    const toggle = document.createElement('span');
    toggle.className = collapsed ? 'chevron is-collapsed' : 'chevron';
    toggle.setAttribute('aria-hidden', 'true');
    toggle.append(svgIcon(CHEVRON_PATH));

    const label = document.createElement('span');
    label.className = 'section-title';
    label.id = labelId;
    label.textContent = group.label;

    const count = document.createElement('span');
    count.className = 'section-count';
    count.textContent = collapsed ? `${group.count}, hidden` : group.count;

    head.append(toggle, label, count);
    section.append(head);
  }

  if (!collapsed) {
    const grid = document.createElement('div');
    grid.className = state.previews ? 'tiles' : 'tiles is-list';
    for (const item of group.items) {
      grid.append(
        buildTile(item, {
          thumbs: state.thumbs,
          compact: !state.previews,
          isCurrent: item.tabs.some((t) => t.id === originTabId),
          onClose: () => closeItem(item.key)
        })
      );
    }
    section.append(grid);
  }
  return section;
}

function render() {
  const groups = groupByWindow(state.visible, { originWindowId, originTabId });
  const showHeaders = groups.length > 1;
  const fragment = document.createDocumentFragment();
  for (const group of groups) fragment.append(buildSection(group, showHeaders));
  els.grid.replaceChildren(cursor, fragment);

  const all = tiles();
  els.empty.hidden = state.visible.length > 0;
  if (!all.some((tile) => tile.dataset.key === state.selectedKey)) {
    // Start on the tab used before this one.
    const start = isFiltering() ? all[0] : (all[1] ?? all[0]);
    state.selectedKey = start?.dataset.key ?? null;
  }
  select(state.selectedKey);
}

function applyFilters() {
  state.visible = filterItems(state.items, { query: els.search.value, dateFilter: dateMenu.value });
  render();
}

// Moves the highlight to a tile. It jumps when it was hidden and glides otherwise.
function moveCursor(tile) {
  if (!tile) {
    cursor.hidden = true;
    return;
  }
  const jump = cursor.hidden;
  cursor.hidden = false;
  if (jump) cursor.style.transition = 'none';
  // Offsets, unlike positions on screen, are right while the panel zooms in.
  cursor.style.transform = `translate(${tile.offsetLeft}px, ${tile.offsetTop}px)`;
  cursor.style.width = `${tile.offsetWidth}px`;
  cursor.style.height = `${tile.offsetHeight}px`;
  if (jump) {
    cursor.getBoundingClientRect();
    cursor.style.transition = '';
  }
}

function scrollToTile(tile) {
  const { motion } = document.documentElement.dataset;
  const still = motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  tile.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
}

function select(key, { scroll = true } = {}) {
  state.selectedKey = key;
  for (const el of els.grid.querySelectorAll('[aria-selected="true"]')) el.setAttribute('aria-selected', 'false');
  const tile = key ? document.getElementById(`item-${key}`) : null;
  moveCursor(tile);
  if (!tile) {
    els.search.removeAttribute('aria-activedescendant');
    return;
  }
  tile.setAttribute('aria-selected', 'true');
  els.search.setAttribute('aria-activedescendant', tile.id);
  if (scroll) scrollToTile(tile);
}

function move(direction, steps = 1) {
  const all = tiles();
  let tile = all.find((t) => t.dataset.key === state.selectedKey) ?? null;
  for (let i = 0; i < steps; i++) tile = nextTile(all, tile, direction);
  if (tile) select(tile.dataset.key);
}

async function toggleWindow(windowId) {
  if (state.collapsed.has(windowId)) state.collapsed.delete(windowId);
  else state.collapsed.add(windowId);
  await call('switcher:collapsed', { collapsed: [...state.collapsed] }).catch(() => {});
  render();
}

// Actions

async function dismiss() {
  if (mode !== 'overlay') {
    window.close();
    return;
  }
  if (originTabId) await call('switcher:dismiss', { tabId: originTabId }).catch(() => {});
}

async function activate(item) {
  if (!item) return;
  const tab = item.primary;
  if (tab.id !== originTabId) {
    await call('switcher:activate', { tabId: tab.id, windowId: tab.windowId });
  }
  await dismiss();
}

async function closeItem(key) {
  const item = itemByKey(key);
  if (!item) return;
  if (state.selectedKey === key) {
    const all = tiles();
    const index = all.findIndex((t) => t.dataset.key === key);
    state.selectedKey = (all[index + 1] ?? all[index - 1])?.dataset.key ?? null;
  }
  state.items = state.items.filter((i) => i.key !== key);
  applyFilters();
  announce(`Closed ${item.primary.title || 'tab'}`);
  await call('switcher:close-tabs', { tabIds: item.tabs.map((t) => t.id) }).catch(() => {});
}

async function reloadItem(item) {
  if (!item) return;
  await call('switcher:reload-tabs', { tabIds: item.tabs.map((t) => t.id) }).catch(() => {});
  announce(`Reloading ${item.primary.title || 'tab'}`);
}

async function openBackgroundTab() {
  await call('switcher:new-tab', { windowId: originWindowId }).catch(() => {});
  announce('Opened a new tab in the background');
  els.search.focus();
}

// Keys and events

function renderHints() {
  const keys = state.settings?.keys ?? {};
  const parts = [
    [['Enter'], 'switch'],
    [comboLabels(keys.close), 'close tab'],
    [comboLabels(keys.reload), 'reload'],
    [comboLabels(keys.newTab), 'new tab'],
    [['Esc'], 'close']
  ];
  els.hints.replaceChildren();
  for (const [labels, text] of parts) {
    const hint = document.createElement('span');
    hint.className = 'hint';
    hint.append(keycaps(labels, { small: true }), ` ${text}`);
    els.hints.append(hint);
  }
}

const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

function onKeyDown(event) {
  if (event.isComposing) return;
  const combo = comboFromEvent(event);
  const keys = state.settings?.keys ?? {};

  if (event.key === 'Escape') {
    event.preventDefault();
    dismiss();
    return;
  }
  if (combo === keys.close) {
    event.preventDefault();
    if (state.selectedKey) closeItem(state.selectedKey);
    return;
  }
  if (combo === keys.reload) {
    event.preventDefault();
    reloadItem(itemByKey(state.selectedKey));
    return;
  }
  if (combo === keys.newTab) {
    event.preventDefault();
    openBackgroundTab();
    return;
  }
  if (event.target.closest('.dropdown')) return;

  if (ARROWS[event.key]) {
    event.preventDefault();
    move(ARROWS[event.key]);
  } else if (event.key === 'PageDown' || event.key === 'PageUp') {
    event.preventDefault();
    move(event.key === 'PageDown' ? 'down' : 'up', 3);
  } else if (event.key === 'Enter' && (event.target === els.search || event.target === document.body)) {
    event.preventDefault();
    activate(itemByKey(state.selectedKey));
  } else if (event.target === document.body && !event.ctrlKey && !event.altKey && !event.metaKey) {
    // The key then types into the search box.
    els.search.focus();
  }
}

// Chrome doesn't let a frame take focus until the page hands it over.
function focusSearch() {
  if (document.activeElement === document.body) els.search.focus();
}

let refreshTimer = null;
function refresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(loadTabs, 80);
}

function bindEvents() {
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('focus', focusSearch);
  api.runtime.onMessage.addListener((message) => {
    if (message?.type === 'tabdeck:refresh') refresh();
  });
  els.search.addEventListener('input', applyFilters);
  els.backdrop.addEventListener('click', dismiss);
  els.newTab.addEventListener('click', openBackgroundTab);
  els.settingsBtn.addEventListener('click', async () => {
    await call('switcher:options').catch(() => {});
    dismiss();
  });

  // Scrolling under a still mouse also sends mousemove. Only real moves count,
  // or the keyboard selection would jump to the mouse.
  let mouse = null;
  els.grid.addEventListener('mousemove', (event) => {
    const moved = mouse && (mouse.x !== event.screenX || mouse.y !== event.screenY);
    mouse = { x: event.screenX, y: event.screenY };
    if (!moved) return;
    const tile = event.target.closest('.tile');
    if (tile && tile.dataset.key !== state.selectedKey) select(tile.dataset.key, { scroll: false });
  });
  els.grid.addEventListener('click', (event) => {
    const head = event.target.closest('.section-head');
    if (head) {
      toggleWindow(Number(head.dataset.window));
      els.search.focus();
      return;
    }
    const tile = event.target.closest('.tile');
    if (tile) activate(itemByKey(tile.dataset.key));
  });
  els.grid.addEventListener('auxclick', (event) => {
    const tile = event.target.closest('.tile');
    if (tile && event.button === 1) {
      event.preventDefault();
      closeItem(tile.dataset.key);
    }
  });

  new ResizeObserver(() => moveCursor(document.getElementById(`item-${state.selectedKey}`))).observe(els.grid);

  if (mode !== 'overlay') {
    window.addEventListener('blur', () =>
      setTimeout(() => {
        if (!document.hasFocus()) window.close();
      }, 150)
    );
  }
}

function setupDateMenu() {
  dateMenu = createDropdown({
    button: els.date,
    list: els.dateList,
    options: DATE_FILTERS,
    value: 'any',
    onChange: applyFilters
  });
}

async function loadTabs() {
  const data = await call('switcher:data', { originWindowId, mode });
  state.settings = data.settings;
  state.previews = data.previews;
  state.store = data.store;
  state.thumbs = data.thumbs;
  state.collapsed = new Set(data.collapsed);
  state.items = buildItems(data.tabs, data.store);
  applyFilters();
}

async function init() {
  setupDateMenu();
  bindEvents();
  window.focus();
  els.search.focus();
  await loadTabs();
  applyTheme(state.settings.theme, { systemScheme: pageScheme, hasPage: mode === 'overlay' });
  attachLiquid(document.getElementById('panel'));
  renderHints();
  document.body.classList.add('is-ready');
  focusSearch();
}

init().catch(dismiss);
