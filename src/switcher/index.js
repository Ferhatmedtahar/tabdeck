import { api, previewsEnabled } from '../shared/browser.js';
import { comboFromEvent, formatCombo } from '../shared/keys.js';
import { loadSettings } from '../shared/settings.js';
import { loadThumbs } from '../shared/storage.js';
import { useTheme } from '../shared/theme.js';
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
document.documentElement.classList.add(`mode-${mode}`);

const COLLAPSED_KEY = 'collapsedWindows';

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
  selfWindowId: null,
  store: {},
  thumbs: {},
  items: [],
  visible: [],
  collapsed: new Set(),
  selectedKey: null,
  // Set once the shortcut is pressed again while open: letting go of the
  // modifier key then switches, like Alt+Tab.
  cycling: false
};

let dateMenu = null;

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
  els.grid.replaceChildren(fragment);

  const all = tiles();
  els.empty.hidden = state.visible.length > 0;
  if (!all.some((tile) => tile.dataset.key === state.selectedKey)) {
    // Like Alt+Tab, start on the tab used before this one.
    const start = isFiltering() ? all[0] : (all[1] ?? all[0]);
    state.selectedKey = start?.dataset.key ?? null;
  }
  select(state.selectedKey);
}

function applyFilters() {
  state.visible = filterItems(state.items, { query: els.search.value, dateFilter: dateMenu.value });
  render();
}

function select(key, { scroll = true } = {}) {
  state.selectedKey = key;
  for (const el of els.grid.querySelectorAll('[aria-selected="true"]')) el.setAttribute('aria-selected', 'false');
  const tile = key ? document.getElementById(`item-${key}`) : null;
  if (!tile) {
    els.search.removeAttribute('aria-activedescendant');
    return;
  }
  tile.setAttribute('aria-selected', 'true');
  els.search.setAttribute('aria-activedescendant', tile.id);
  if (scroll) tile.scrollIntoView({ block: 'nearest' });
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
  await api.storage.session.set({ [COLLAPSED_KEY]: [...state.collapsed] }).catch(() => {});
  render();
}

// Actions

async function dismiss() {
  if (mode !== 'overlay') {
    window.close();
    return;
  }
  if (originTabId) await api.tabs.sendMessage(originTabId, { type: 'tabdeck:close' }).catch(() => {});
}

async function activate(item) {
  if (!item) return;
  const tab = item.primary;
  if (tab.id !== originTabId) {
    await api.tabs.update(tab.id, { active: true });
    await api.windows.update(tab.windowId, { focused: true });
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
  await api.tabs.remove(item.tabs.map((t) => t.id)).catch(() => {});
}

async function reloadItem(item) {
  if (!item) return;
  await Promise.all(item.tabs.map((t) => api.tabs.reload(t.id).catch(() => {})));
  announce(`Reloading ${item.primary.title || 'tab'}`);
}

async function openBackgroundTab() {
  const options = { active: false };
  if (originWindowId) options.windowId = originWindowId;
  await api.tabs.create(options);
  announce('Opened a new tab in the background');
  els.search.focus();
}

// Keys and events

function renderHints() {
  const { keys } = state.settings;
  const parts = [
    ['Enter', 'switch'],
    [formatCombo(keys.close), 'close tab'],
    [formatCombo(keys.reload), 'reload'],
    [formatCombo(keys.newTab), 'new tab'],
    ['Esc', 'close']
  ];
  els.hints.replaceChildren();
  parts.forEach(([key, label], i) => {
    if (i) els.hints.append(' · ');
    const kbd = document.createElement('kbd');
    kbd.textContent = key;
    els.hints.append(kbd, ` ${label}`);
  });
}

const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

function onKeyDown(event) {
  if (event.isComposing) return;
  const combo = comboFromEvent(event);
  const { keys } = state.settings;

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
  } else if (event.key === 'Enter' && event.target === els.search) {
    event.preventDefault();
    activate(itemByKey(state.selectedKey));
  }
}

function bindEvents() {
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', (event) => {
    const held = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
    if (state.cycling && !held) {
      state.cycling = false;
      activate(itemByKey(state.selectedKey));
    }
  });
  api.runtime.onMessage.addListener((message) => {
    if (message?.type !== 'tabdeck:cycle') return;
    if (mode === 'overlay' ? message.tabId === originTabId : message.tabId == null) cycle();
  });
  els.search.addEventListener('input', applyFilters);
  els.backdrop.addEventListener('click', dismiss);
  els.newTab.addEventListener('click', openBackgroundTab);
  els.settingsBtn.addEventListener('click', async () => {
    await api.runtime.openOptionsPage();
    dismiss();
  });

  els.grid.addEventListener('mousemove', (event) => {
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

  if (mode !== 'overlay') {
    window.addEventListener('blur', () =>
      setTimeout(() => {
        if (!document.hasFocus()) window.close();
      }, 150)
    );
  }

  let refreshTimer = null;
  const refresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(loadTabs, 120);
  };
  api.tabs.onCreated.addListener(refresh);
  api.tabs.onRemoved.addListener(refresh);
  api.tabs.onUpdated.addListener((id, info) => {
    if (info.title || info.favIconUrl || info.status === 'complete' || 'splitViewId' in info) refresh();
  });
  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((k) => k.startsWith('thumb:'))) refresh();
  });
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

// Quick switch: each extra press of the shortcut moves to the next tab in the
// window the switcher was opened from.
function cycle() {
  const all = tiles();
  const inWindow = all.filter((tile) => itemByKey(tile.dataset.key)?.windowId === originWindowId);
  const ring = inWindow.length ? inWindow : all;
  if (!ring.length) return;
  const index = ring.findIndex((tile) => tile.dataset.key === state.selectedKey);
  select(ring[(index + 1) % ring.length].dataset.key);
  state.cycling = true;
}

async function loadTabs() {
  const query = state.settings.scope === 'window' && originWindowId ? { windowId: originWindowId } : {};
  const [tabs, store] = await Promise.all([api.tabs.query(query), api.storage.session.get(null)]);
  const ownTabs = tabs.filter((t) => t.windowId !== state.selfWindowId);
  state.store = store;
  state.collapsed = new Set(store[COLLAPSED_KEY] ?? []);
  state.thumbs = state.previews ? await loadThumbs(ownTabs.map((t) => t.url)) : {};
  state.items = buildItems(ownTabs, store);
  applyFilters();
}

async function init() {
  await useTheme();
  setupDateMenu();
  state.settings = await loadSettings();
  if (mode !== 'overlay') state.selfWindowId = (await api.windows.getCurrent()).id;
  state.previews = await previewsEnabled();
  renderHints();
  bindEvents();
  await loadTabs();

  window.focus();
  els.search.focus();
}

init();
