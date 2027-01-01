import { api } from '../shared/browser.js';
import { isShiftedShortcut } from '../shared/keys.js';
import { call } from '../shared/messages.js';
import { pageKey } from '../shared/storage.js';
import { applyTheme } from '../shared/theme.js';
import { buildItems, sortByLastUsed } from '../switcher/model.js';
import { favicon } from '../switcher/tile.js';
import { createCard, fillCard, titleOf } from './card.js';

// Cards further away than this are hidden, and large pictures are only loaded
// for the closest ones.
const VISIBLE_RANGE = 5;
const SHOT_RANGE = 3;

// Modes are the same as in switcher/index.js.
const MODES = ['overlay', 'screen', 'window'];
const params = new URLSearchParams(location.search);
const mode = MODES.includes(params.get('mode')) ? params.get('mode') : 'overlay';
const originTabId = Number(params.get('tab')) || null;
const originWindowId = Number(params.get('win')) || null;
document.documentElement.classList.add(`mode-${mode}`);

const stage = document.getElementById('stage');
const caption = document.getElementById('caption');

const state = {
  settings: null,
  shortcut: '',
  items: [],
  index: 0,
  thumbs: {},
  // Large pictures by page, and the pages that have one.
  shots: {},
  withShots: new Set(),
  ready: false,
  // What happened before the tabs were loaded.
  earlySteps: 0,
  earlyRelease: false,
  done: false
};

const cards = new Map();

// Rendering

function layout() {
  state.items.forEach((item, i) => {
    const card = cards.get(item.key);
    const offset = i - state.index;
    const distance = Math.abs(offset);
    card.style.setProperty('--side', Math.sign(offset));
    card.style.setProperty('--distance', Math.min(distance, VISIBLE_RANGE + 1));
    card.style.zIndex = String(state.items.length - distance);
    card.classList.toggle('is-far', distance > VISIBLE_RANGE);
    card.setAttribute('aria-selected', String(offset === 0));
  });

  const item = state.items[state.index];
  caption.hidden = !item;
  if (!item) {
    stage.removeAttribute('aria-activedescendant');
    return;
  }
  stage.setAttribute('aria-activedescendant', `card-${item.key}`);
  const title = document.createElement('span');
  title.className = 'caption-title';
  title.textContent = titleOf(item);
  caption.replaceChildren(favicon(item.primary, 'fav'), title);
}

function renderCards() {
  const keys = new Set(state.items.map((item) => item.key));
  for (const [key, card] of cards) {
    if (keys.has(key)) continue;
    card.remove();
    cards.delete(key);
  }
  for (const item of state.items) {
    if (!cards.has(item.key)) {
      const card = createCard(item);
      cards.set(item.key, card);
      stage.append(card);
    }
    fillCard(cards.get(item.key), item, state);
  }
  layout();
}

async function loadShots(items) {
  const urls = items
    .flatMap((item) => item.tabs.map((t) => t.url))
    .filter((url) => state.withShots.has(pageKey(url)) && !(pageKey(url) in state.shots));
  if (!urls.length) return;
  // Marked first, so each picture is only asked for once.
  for (const url of urls) state.shots[pageKey(url)] = null;
  Object.assign(state.shots, await call('deck:shots', { urls }).catch(() => ({})));
  for (const item of items) {
    const card = cards.get(item.key);
    if (card) fillCard(card, item, state);
  }
}

// The selected card first, then the ones around it.
async function loadNearbyShots() {
  const { items, index } = state;
  await loadShots(items.slice(index, index + 1));
  await loadShots(items.slice(Math.max(0, index - SHOT_RANGE), index + SHOT_RANGE + 1));
}

function select(index) {
  state.index = index;
  layout();
  loadNearbyShots();
}

function step(by) {
  if (!state.ready) {
    state.earlySteps += by;
    return;
  }
  const count = state.items.length;
  if (count) select((((state.index + by) % count) + count) % count);
}

// Actions

async function dismiss() {
  state.done = true;
  if (mode !== 'overlay') {
    window.close();
    return;
  }
  if (originTabId) await call('switcher:dismiss', { tabId: originTabId }).catch(() => {});
}

async function activate(item) {
  if (state.done) return;
  state.done = true;
  const tab = item?.primary;
  if (tab && tab.id !== originTabId) {
    await call('switcher:activate', { tabId: tab.id, windowId: tab.windowId }).catch(() => {});
  }
  await dismiss();
}

function release() {
  if (!state.ready) state.earlyRelease = true;
  else if (state.settings.deck.release) activate(state.items[state.index]);
}

// Keys and events

const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

function onKeyDown(event) {
  if (event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    dismiss();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (state.ready) activate(state.items[state.index]);
  } else if (STEPS[event.key]) {
    event.preventDefault();
    step(STEPS[event.key]);
  } else if (isShiftedShortcut(event, state.shortcut)) {
    event.preventDefault();
    step(-1);
  }
}

function onKeyUp(event) {
  if (!['Alt', 'Control', 'Meta'].includes(event.key)) return;
  // Keeps the browser from moving focus to its menu.
  event.preventDefault();
  if (!event.altKey && !event.ctrlKey && !event.metaKey) release();
}

let lastWheelAt = 0;
function onWheel(event) {
  event.preventDefault();
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (!delta || event.timeStamp - lastWheelAt < 120) return;
  lastWheelAt = event.timeStamp;
  step(Math.sign(delta));
}

let refreshTimer = null;
function refresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (state.ready && !state.done) loadTabs().catch(() => {});
  }, 80);
}

function onMessage(message, _sender, sendResponse) {
  if (message?.type === 'tabdeck:refresh') refresh();
  if (message?.type !== 'tabdeck:deck') return;
  if (message.tabId !== (mode === 'overlay' ? originTabId : null)) return;
  if (message.action === 'step') step(1);
  else release();
  sendResponse(true);
}

function bindEvents() {
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('click', (event) => {
    const card = event.target.closest('.card');
    if (card) activate(state.items.find((item) => item.key === card.dataset.key));
    else dismiss();
  });
  api.runtime.onMessage.addListener(onMessage);
  if (mode !== 'overlay') {
    window.addEventListener('blur', () =>
      setTimeout(() => {
        if (!document.hasFocus()) window.close();
      }, 150)
    );
  }
}

async function loadTabs() {
  const data = await call('deck:data', { originWindowId, mode });
  const selectedKey = state.items[state.index]?.key;
  state.settings = data.settings;
  state.shortcut = data.shortcut;
  state.thumbs = data.thumbs;
  state.withShots = new Set(data.withShots);
  state.items = sortByLastUsed(buildItems(data.tabs, data.store), originTabId);
  const kept = state.items.findIndex((item) => item.key === selectedKey);
  state.index = kept >= 0 ? kept : Math.max(0, Math.min(state.index, state.items.length - 1));
  renderCards();
  loadNearbyShots();
}

async function init() {
  bindEvents();
  window.focus();
  stage.focus();
  // Like Alt+Tab, start on the tab used before this one.
  state.index = 1;
  await loadTabs();
  const { theme, deck } = state.settings;
  applyTheme(theme, { systemScheme: params.get('scheme'), hasPage: mode === 'overlay' });
  stage.classList.add(deck.style === 'flat' ? 'is-flat' : 'is-tilted');
  stage.style.setProperty('--card-size', deck.size);

  const missed = await call('deck:missed').catch(() => ({ steps: 0, released: false }));
  state.ready = true;
  const steps = missed.steps + state.earlySteps;
  if (steps) step(steps);
  if ((missed.released || state.earlyRelease) && state.settings.deck.release) {
    activate(state.items[state.index]);
    return;
  }
  document.body.classList.add('is-ready');
}

init().catch(dismiss);
