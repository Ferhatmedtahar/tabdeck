import { api, previewsEnabled } from './lib/api.js';
import { loadSettings } from './lib/settings.js';
import { comboFromEvent, formatCombo } from './lib/keys.js';
import { DATE_FILTERS, matchesDate, timeAgo } from './lib/time.js';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') === 'window' ? 'window' : 'overlay';
const originTabId = Number(params.get('tab')) || null;
const originWindowId = Number(params.get('win')) || null;
document.documentElement.classList.add(`mode-${mode}`);

const els = {
  search: document.getElementById('search'),
  date: document.getElementById('date'),
  grid: document.getElementById('grid'),
  empty: document.getElementById('empty'),
  hints: document.getElementById('hints'),
  notice: document.getElementById('notice'),
  status: document.getElementById('status'),
  newTab: document.getElementById('new-tab'),
  settingsBtn: document.getElementById('settings'),
  backdrop: document.getElementById('backdrop')
};

const state = {
  settings: null,
  tabs: [],
  visible: [],
  selectedId: null,
  store: {},
  selfWindowId: null
};

const GLOBE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#6b7080" stroke-width="1.6">' +
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21M12 3C9.5 5.7 8.2 8.7 8.2 12S9.5 18.3 12 21"/></svg>'
  );

function announce(text) {
  els.status.textContent = '';
  requestAnimationFrame(() => {
    els.status.textContent = text;
  });
}

function hostOf(url) {
  try {
    const u = new URL(url);
    return u.host || u.protocol.replace(':', '');
  } catch {
    return '';
  }
}

function viewedAt(tab) {
  return state.store[`seen:${tab.id}`] ?? tab.lastAccessed ?? 0;
}

function openedAt(tab) {
  return state.store[`opened:${tab.id}`] ?? 0;
}

function safeFavicon(url) {
  return url && /^(https?:|data:image\/)/.test(url) ? url : GLOBE;
}

function favicon(tab, className) {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  img.decoding = 'async';
  img.src = safeFavicon(tab.favIconUrl);
  img.addEventListener('error', () => {
    img.src = GLOBE;
  }, { once: true });
  return img;
}

function closeIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M3 3l8 8M11 3l-8 8');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}

function buildTile(tab) {
  const tile = document.createElement('div');
  tile.className = 'tile';
  tile.id = `tab-${tab.id}`;
  tile.dataset.id = tab.id;
  tile.setAttribute('role', 'option');
  tile.setAttribute('aria-selected', 'false');

  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  const shot = state.store[`thumb:${tab.id}`];
  if (shot) {
    const img = document.createElement('img');
    img.className = 'shot';
    img.alt = '';
    img.decoding = 'async';
    img.src = shot;
    thumb.append(img);
  } else {
    thumb.append(favicon(tab, 'fav-large'));
  }

  const row = document.createElement('div');
  row.className = 'row';
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = tab.title || tab.url || 'Untitled';
  row.append(favicon(tab, 'fav'), title);

  const details = [hostOf(tab.url)];
  if (tab.id === originTabId) details.push('Current tab');
  else if (viewedAt(tab)) details.push(timeAgo(viewedAt(tab)));
  if (tab.pinned) details.push('Pinned');
  if (tab.audible) details.push('Playing audio');
  const sub = document.createElement('div');
  sub.className = 'sub';
  sub.textContent = details.filter(Boolean).join(' · ');

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'tile-close';
  close.tabIndex = -1;
  close.title = 'Close tab';
  close.setAttribute('aria-hidden', 'true');
  close.append(closeIcon());
  close.addEventListener('click', (event) => {
    event.stopPropagation();
    closeTab(tab.id);
  });

  tile.setAttribute('aria-label', [tab.title || 'Untitled', ...details].filter(Boolean).join(', '));
  tile.append(thumb, row, sub, close);
  return tile;
}

function applyFilters() {
  const terms = els.search.value.toLowerCase().split(/\s+/).filter(Boolean);
  const dateFilter = els.date.value;
  const now = Date.now();
  state.visible = state.tabs.filter((tab) => {
    const haystack = `${tab.title ?? ''} ${tab.url ?? ''}`.toLowerCase();
    if (!terms.every((t) => haystack.includes(t))) return false;
    return matchesDate(dateFilter, { viewedAt: viewedAt(tab), openedAt: openedAt(tab) }, now);
  });
  if (!state.visible.some((t) => t.id === state.selectedId)) {
    const fallback = terms.length || dateFilter !== 'any' ? state.visible[0] : state.visible[1] ?? state.visible[0];
    state.selectedId = fallback?.id ?? null;
  }
  render();
}

function render() {
  const fragment = document.createDocumentFragment();
  for (const tab of state.visible) fragment.append(buildTile(tab));
  els.grid.replaceChildren(fragment);
  els.empty.hidden = state.visible.length > 0;
  els.grid.hidden = state.visible.length === 0;
  select(state.selectedId);
}

function select(id, { scroll = true } = {}) {
  state.selectedId = id;
  for (const el of els.grid.querySelectorAll('[aria-selected="true"]')) el.setAttribute('aria-selected', 'false');
  const tile = id == null ? null : document.getElementById(`tab-${id}`);
  if (!tile) {
    els.search.removeAttribute('aria-activedescendant');
    return;
  }
  tile.setAttribute('aria-selected', 'true');
  els.search.setAttribute('aria-activedescendant', tile.id);
  if (scroll) tile.scrollIntoView({ block: 'nearest' });
}

function columns() {
  const tiles = els.grid.children;
  if (tiles.length < 2) return 1;
  const top = tiles[0].offsetTop;
  let count = 0;
  for (const tile of tiles) {
    if (tile.offsetTop !== top) break;
    count += 1;
  }
  return Math.max(1, count);
}

function move(delta) {
  if (!state.visible.length) return;
  const index = Math.max(0, state.visible.findIndex((t) => t.id === state.selectedId));
  const next = Math.min(state.visible.length - 1, Math.max(0, index + delta));
  select(state.visible[next].id);
}

function selectedTab() {
  return state.tabs.find((t) => t.id === state.selectedId) ?? null;
}

async function dismiss() {
  if (mode === 'window') {
    window.close();
    return;
  }
  if (originTabId) await api.tabs.sendMessage(originTabId, { type: 'tabdeck:close' }).catch(() => {});
}

async function activate(tab) {
  if (!tab) return;
  if (tab.id !== originTabId) {
    await api.tabs.update(tab.id, { active: true });
    await api.windows.update(tab.windowId, { focused: true });
  }
  await dismiss();
}

async function closeTab(id) {
  const index = state.visible.findIndex((t) => t.id === id);
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab) return;
  if (state.selectedId === id) {
    const next = state.visible[index + 1] ?? state.visible[index - 1];
    state.selectedId = next?.id ?? null;
  }
  state.tabs = state.tabs.filter((t) => t.id !== id);
  applyFilters();
  announce(`Closed ${tab.title || 'tab'}`);
  await api.tabs.remove(id).catch(() => {});
}

async function reloadTab(tab) {
  if (!tab) return;
  await api.tabs.reload(tab.id).catch(() => {});
  announce(`Reloading ${tab.title || 'tab'}`);
}

async function openBackgroundTab() {
  const options = { active: false };
  if (originWindowId) options.windowId = originWindowId;
  await api.tabs.create(options);
  announce('Opened a new tab in the background');
  els.search.focus();
}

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

function onKeyDown(event) {
  if (event.isComposing) return;
  const combo = comboFromEvent(event);
  const { keys } = state.settings;
  const onSelect = event.target === els.date;

  if (event.key === 'Escape') {
    event.preventDefault();
    dismiss();
    return;
  }
  if (combo === keys.close) {
    event.preventDefault();
    if (state.selectedId != null) closeTab(state.selectedId);
    return;
  }
  if (combo === keys.reload) {
    event.preventDefault();
    reloadTab(selectedTab());
    return;
  }
  if (combo === keys.newTab) {
    event.preventDefault();
    openBackgroundTab();
    return;
  }
  if (onSelect) return;

  switch (event.key) {
    case 'ArrowRight':
      event.preventDefault();
      move(1);
      break;
    case 'ArrowLeft':
      event.preventDefault();
      move(-1);
      break;
    case 'ArrowDown':
      event.preventDefault();
      move(columns());
      break;
    case 'ArrowUp':
      event.preventDefault();
      move(-columns());
      break;
    case 'PageDown':
      event.preventDefault();
      move(columns() * 3);
      break;
    case 'PageUp':
      event.preventDefault();
      move(-columns() * 3);
      break;
    case 'Enter':
      if (event.target === els.search || event.target === els.grid) {
        event.preventDefault();
        activate(selectedTab());
      }
      break;
  }
}

function bindEvents() {
  document.addEventListener('keydown', onKeyDown);
  els.search.addEventListener('input', applyFilters);
  els.date.addEventListener('change', applyFilters);
  els.backdrop.addEventListener('click', dismiss);
  els.newTab.addEventListener('click', openBackgroundTab);
  els.settingsBtn.addEventListener('click', async () => {
    await api.runtime.openOptionsPage();
    dismiss();
  });

  els.grid.addEventListener('mousemove', (event) => {
    const tile = event.target.closest('.tile');
    if (tile && Number(tile.dataset.id) !== state.selectedId) select(Number(tile.dataset.id), { scroll: false });
  });
  els.grid.addEventListener('click', (event) => {
    const tile = event.target.closest('.tile');
    if (tile) activate(state.tabs.find((t) => t.id === Number(tile.dataset.id)));
  });
  els.grid.addEventListener('auxclick', (event) => {
    const tile = event.target.closest('.tile');
    if (tile && event.button === 1) {
      event.preventDefault();
      closeTab(Number(tile.dataset.id));
    }
  });

  if (mode === 'window') {
    window.addEventListener('blur', () => setTimeout(() => {
      if (!document.hasFocus()) window.close();
    }, 150));
  }

  let refreshTimer = null;
  const refresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(loadTabs, 120);
  };
  api.tabs.onCreated.addListener(refresh);
  api.tabs.onRemoved.addListener(refresh);
  api.tabs.onUpdated.addListener((id, info) => {
    if (info.title || info.favIconUrl || info.status === 'complete') refresh();
  });
  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && Object.keys(changes).some((k) => k.startsWith('thumb:'))) refresh();
  });
}

function fillDateFilter() {
  let group = null;
  for (const option of DATE_FILTERS) {
    const el = new Option(option.label, option.value);
    if (option.group) {
      if (group?.label !== option.group) {
        group = document.createElement('optgroup');
        group.label = option.group;
        els.date.append(group);
      }
      group.append(el);
    } else {
      els.date.append(el);
    }
  }
  els.date.value = 'any';
}

async function loadTabs() {
  const query = state.settings.scope === 'window' && originWindowId ? { windowId: originWindowId } : {};
  const [tabs, store] = await Promise.all([api.tabs.query(query), api.storage.session.get(null)]);
  state.store = store;
  state.tabs = tabs
    .filter((t) => t.windowId !== state.selfWindowId)
    .sort((a, b) => {
      if (a.id === originTabId) return -1;
      if (b.id === originTabId) return 1;
      return viewedAt(b) - viewedAt(a);
    });
  applyFilters();
}

async function init() {
  fillDateFilter();
  state.settings = await loadSettings();
  if (mode === 'window') state.selfWindowId = (await api.windows.getCurrent()).id;
  renderHints();
  bindEvents();
  await loadTabs();

  if (!(await previewsEnabled())) {
    els.notice.textContent = 'Previews are off, so tabs show their icon. You can turn previews on in Settings.';
    els.notice.hidden = false;
  }

  window.focus();
  els.search.focus();
}

init();
