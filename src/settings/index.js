import { api, isEdge, isFirefox, PREVIEW_ORIGINS, previewsEnabled } from '../shared/browser.js';
import { keycaps, createRecorder } from '../shared/keycaps.js';
import {
  comboFromEvent,
  comboLabels,
  formatCombo,
  shortcutLabels,
  toFirefoxShortcut,
  validateActionCombo
} from '../shared/keys.js';
import { ACTIONS, loadSettings, resetSettings, saveSettings } from '../shared/settings.js';
import { attachLiquid } from '../shared/liquid.js';
import { clearShots } from '../shared/shots.js';
import { clearThumbs } from '../shared/storage.js';
import {
  ACCENTS,
  applyTheme,
  BACKDROPS,
  GRADIENTS,
  LOOKS,
  MODES,
  MOTIONS,
  PANELS,
  RANGES,
  useTheme
} from '../shared/theme.js';

// Each shortcut and the prefix of its element ids.
const COMMANDS = [
  { name: 'open-switcher', id: 'shortcut', label: 'Switcher' },
  { name: 'open-deck', id: 'deck-shortcut', label: 'Deck' }
];
const isOptionsPage = new URLSearchParams(location.search).get('page') === 'options';
document.documentElement.classList.toggle('is-options', isOptionsPage);

const $ = (id) => document.getElementById(id);
const statusEl = $('status');
let settings = null;

let statusTimer = null;
function say(text) {
  statusEl.textContent = text;
  statusEl.classList.add('is-shown');
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => statusEl.classList.remove('is-shown'), 2400);
}

// Tabs, in small windows

function setupTabs() {
  const tabs = [...document.querySelectorAll('[data-tab]')];
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      for (const other of tabs) other.toggleAttribute('aria-current', false);
      tab.setAttribute('aria-current', 'true');
      for (const card of document.querySelectorAll('[data-card]')) {
        card.classList.toggle('is-current', card.dataset.card === tab.dataset.tab);
      }
      window.scrollTo(0, 0);
    });
  }
}

// Shortcuts that open the switcher and the deck

async function currentShortcut(name) {
  const commands = await api.commands.getAll();
  return commands.find((c) => c.name === name)?.shortcut || '';
}

async function renderShortcut(command) {
  const labels = shortcutLabels(await currentShortcut(command.name));
  const el = $(`${command.id}-current`);
  el.replaceChildren(labels.length ? keycaps(labels) : document.createTextNode('Not set'));
}

function setupShortcut(command) {
  const change = $(`${command.id}-change`);
  if (!isFirefox || typeof api.commands.update !== 'function') {
    change.addEventListener('click', () => {
      const url = isEdge ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts';
      api.tabs.create({ url });
    });
    return;
  }

  change.hidden = true;
  $(`${command.id}-firefox`).hidden = false;
  $(`${command.id}-reset`).hidden = false;
  const error = $(`${command.id}-error`);
  let recorder = null;

  const showError = (message) => {
    error.textContent = message;
    error.hidden = !message;
    recorder.setAttribute('aria-invalid', message ? 'true' : 'false');
  };

  recorder = createRecorder({
    id: `${command.id}-input`,
    labelId: `${command.id}-input-label`,
    describedBy: `${command.id}-help ${command.id}-error`,
    labels: [],
    empty: 'Click, then press keys',
    async onRecord(event, show) {
      const combo = comboFromEvent(event);
      if (!combo) return;
      const parts = combo.split('+');
      if (!parts.some((p) => p === 'Ctrl' || p === 'Alt' || p === 'Meta')) {
        showError('Use Ctrl or Alt with a letter or number.');
        return;
      }
      const shortcut = toFirefoxShortcut(combo);
      if (!shortcut) {
        showError('Firefox does not allow that key here.');
        return;
      }
      const other = COMMANDS.find((c) => c !== command);
      if ((await currentShortcut(other.name)) === shortcut) {
        showError(`${formatCombo(combo)} already opens the ${other.label.toLowerCase()}.`);
        return;
      }
      try {
        await api.commands.update({ name: command.name, shortcut });
        showError('');
        show(comboLabels(combo));
        say(`${command.label} shortcut saved.`);
        renderShortcut(command);
      } catch {
        showError('Firefox did not accept that shortcut. Try another one.');
      }
    }
  });
  $(`${command.id}-slot`).replaceChildren(recorder);

  $(`${command.id}-reset`).addEventListener('click', async () => {
    await api.commands.reset(command.name);
    showError('');
    say(`${command.label} shortcut reset.`);
    renderShortcut(command);
  });
}

// Keys inside the switcher

function renderKeys() {
  const container = $('keys');
  container.replaceChildren();
  for (const action of ACTIONS) {
    const field = document.createElement('div');
    field.className = 'setting';

    const label = document.createElement('span');
    label.className = 'setting-label';
    label.id = `key-${action.id}-label`;
    label.textContent = action.label;

    const error = document.createElement('p');
    error.className = 'error';
    error.id = `key-${action.id}-error`;
    error.hidden = true;

    let recorder = null;
    const showError = (message) => {
      error.textContent = message;
      error.hidden = !message;
      recorder.setAttribute('aria-invalid', message ? 'true' : 'false');
    };

    recorder = createRecorder({
      id: `key-${action.id}`,
      labelId: label.id,
      describedBy: `keys-help ${error.id}`,
      labels: comboLabels(settings.keys[action.id]),
      async onRecord(event, show) {
        const combo = comboFromEvent(event);
        if (!combo) return;
        const problem = validateActionCombo(combo);
        if (problem) {
          showError(problem);
          return;
        }
        const taken = ACTIONS.find((a) => a.id !== action.id && settings.keys[a.id] === combo);
        if (taken) {
          showError(`${formatCombo(combo)} is already used for "${taken.label}".`);
          return;
        }
        settings.keys[action.id] = combo;
        await saveSettings(settings);
        show(comboLabels(combo));
        showError('');
        say(`${action.label} is now ${formatCombo(combo)}.`);
      }
    });

    field.append(label, recorder, error);
    container.append(field);
  }
}

// Theme

async function saveTheme(patch, message) {
  settings.theme = { ...settings.theme, ...patch };
  await saveSettings(settings);
  applyTheme(settings.theme);
  renderTheme();
  say(message);
}

function radio(name, value, checked, onChange) {
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  input.checked = checked;
  input.addEventListener('change', onChange);
  return input;
}

// A row of buttons that picks one value of the theme.
function renderSegments(id, options, key, name) {
  $(id).replaceChildren(
    ...options.map((option) => {
      const label = document.createElement('label');
      label.append(
        radio(id, option.id, settings.theme[key] === option.id, () =>
          saveTheme({ [key]: option.id }, `${name} set to ${option.label.toLowerCase()}.`)
        ),
        option.label
      );
      return label;
    })
  );
}

// Drawing the choices again would drop keyboard focus, so it is put back.
function renderTheme() {
  const { name, value } = document.activeElement ?? {};
  drawTheme();
  if (name) document.querySelector(`input[name="${name}"][value="${value}"]`)?.focus();
}

function drawTheme() {
  renderSegments('theme-modes', MODES, 'mode', 'Appearance');

  const accents = $('theme-accents');
  accents.replaceChildren(
    ...ACCENTS.map((a) => {
      const label = document.createElement('label');
      label.className = 'swatch';
      label.title = a.label;
      label.style.setProperty('--swatch', a.color);
      const input = radio('theme-accent', a.color, settings.theme.accent === a.color, () =>
        saveTheme({ accent: a.color }, `Color set to ${a.label.toLowerCase()}.`)
      );
      input.setAttribute('aria-label', a.label);
      label.append(input);
      return label;
    })
  );

  $('theme-custom').value = settings.theme.accent;
  renderLook();
}

// Look

const sliders = [];

// onInput shows the value while dragging, onChange saves it.
function setupSlider(id, { label, unit, min, max, read, onInput, onChange }) {
  const field = $(id);
  const name = document.createElement('label');
  name.className = 'setting-label';
  name.htmlFor = `${id}-input`;
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'range';
  input.id = `${id}-input`;
  input.min = min;
  input.max = max;
  const output = document.createElement('output');
  output.className = 'slider-value';
  output.htmlFor = input.id;
  const show = () => {
    output.textContent = `${input.value}${unit}`;
  };
  input.addEventListener('input', () => {
    show();
    onInput?.(Number(input.value));
  });
  input.addEventListener('change', () => onChange(Number(input.value)));
  field.append(name, input, output);
  sliders.push(() => {
    input.value = read();
    show();
  });
}

function setupLook() {
  const themeSlider = (key, label, unit) =>
    setupSlider(`look-${key}-field`, {
      label,
      unit,
      ...RANGES[key],
      read: () => settings.theme[key],
      onInput: (value) => applyTheme({ ...settings.theme, [key]: value }),
      onChange: (value) => saveTheme({ [key]: value }, 'Saved.')
    });
  themeSlider('opacity', 'Panel opacity', '%');
  themeSlider('blur', 'Blur', 'px');
  themeSlider('radius', 'Round corners', 'px');
  themeSlider('dim', 'Darken background', '%');
  themeSlider('angle', 'Direction', '°');
  setupSlider('deck-size-field', {
    label: 'Card size',
    unit: '%',
    min: 40,
    max: 75,
    read: () => settings.deck.size,
    onChange: async (value) => {
      settings.deck.size = value;
      await saveSettings(settings);
      say('Saved.');
    }
  });

  for (const input of document.querySelectorAll('[data-color]')) {
    const withColor = () => settings.theme.colors.map((c, i) => (i === Number(input.dataset.color) ? input.value : c));
    input.addEventListener('input', () => applyTheme({ ...settings.theme, colors: withColor() }));
    input.addEventListener('change', () => saveTheme({ colors: withColor() }, 'Colors saved.'));
  }
  attachLiquid($('preview-panel'));
}

function renderLook() {
  const { theme } = settings;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  $('looks').replaceChildren(
    ...LOOKS.map((look) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'look-button';
      button.textContent = look.label;
      const isCurrent = Object.entries(look.theme).every(([key, value]) => same(theme[key], value));
      button.setAttribute('aria-pressed', String(isCurrent));
      button.addEventListener('click', async () => {
        await saveTheme(look.theme, `Look set to ${look.label.toLowerCase()}.`);
        $('looks').children[LOOKS.indexOf(look)].focus();
      });
      return button;
    })
  );

  renderSegments('look-panels', PANELS, 'panel', 'Panel');
  renderSegments('look-backdrops', BACKDROPS, 'backdrop', 'Background');
  renderSegments('look-motions', MOTIONS, 'motion', 'Animations');

  $('look-gradients').replaceChildren(
    ...GRADIENTS.map((g) => {
      const label = document.createElement('label');
      label.className = 'swatch is-wide';
      label.title = g.label;
      label.style.setProperty('--swatch', `linear-gradient(135deg, ${g.colors.join(', ')})`);
      const input = radio('look-gradient', g.id, same(theme.colors, g.colors), () =>
        saveTheme({ colors: [...g.colors] }, `Colors set to ${g.label.toLowerCase()}.`)
      );
      input.setAttribute('aria-label', g.label);
      label.append(input);
      return label;
    })
  );
  for (const input of document.querySelectorAll('[data-color]')) {
    input.value = theme.colors[Number(input.dataset.color)];
  }

  // Only the controls that change something are shown.
  const isGlass = theme.panel !== 'solid';
  const usesColors = theme.backdrop === 'gradient' || theme.backdrop === 'liquid';
  $('look-opacity-field').hidden = !isGlass;
  $('look-blur-field').hidden = !isGlass && theme.backdrop !== 'blur';
  $('look-colors').hidden = !usesColors;
  for (const update of sliders) update();
}

function setupTheme() {
  $('theme-custom').addEventListener('change', (event) => {
    saveTheme({ accent: event.target.value }, 'Custom color saved.');
  });
}

// Options

function bindChoice(name, value, onChange) {
  for (const input of document.querySelectorAll(`input[name="${name}"]`)) {
    input.checked = input.value === value;
    input.onchange = async () => {
      onChange(input.value);
      await saveSettings(settings);
      say('Saved.');
    };
  }
}

function renderChoices() {
  const { deck } = settings;
  bindChoice('scope', settings.scope, (value) => {
    settings.scope = value;
  });
  bindChoice('deck-scope', deck.scope, (value) => {
    deck.scope = value;
  });
  bindChoice('deck-release', String(deck.release), (value) => {
    deck.release = value === 'true';
  });
  bindChoice('deck-style', deck.style, (value) => {
    deck.style = value;
  });
}

async function renderPreviews() {
  const on = await previewsEnabled();
  $('previews-state').textContent = on
    ? 'On. A picture of a page is saved when you visit it, for the switcher and the deck. Pictures of up to 120 pages stay on this computer, never for private windows, and they are deleted when you turn previews off.'
    : 'Off. Tabs show with their icon and title only. Turning previews on asks for permission to see the pages you visit.';
  $('previews-toggle').textContent = on ? 'Turn previews off' : 'Turn previews on';
}

function setupPreviews() {
  $('previews-toggle').addEventListener('click', async () => {
    const on = await previewsEnabled();
    if (on) {
      await api.permissions.remove(PREVIEW_ORIGINS);
      await Promise.all([clearThumbs(), clearShots().catch(() => {})]);
      say('Previews are off.');
    } else if (isFirefox && !isOptionsPage) {
      // Firefox closes the popup when its permission prompt opens, so ask from the full page.
      await api.runtime.openOptionsPage();
      window.close();
      return;
    } else {
      const granted = await api.permissions.request(PREVIEW_ORIGINS).catch(() => false);
      say(granted ? 'Previews are on. Each tab gets a picture the next time you open it.' : 'Previews stay off.');
    }
    renderPreviews();
  });
}

function renderSettings() {
  renderTheme();
  renderKeys();
  renderChoices();
}

async function init() {
  await useTheme();
  settings = await loadSettings();
  setupTabs();
  setupTheme();
  setupLook();
  renderTheme();
  for (const command of COMMANDS) {
    setupShortcut(command);
    renderShortcut(command);
  }
  renderKeys();
  renderChoices();
  setupPreviews();
  renderPreviews();

  $('open-page').hidden = isOptionsPage;
  $('open-page').addEventListener('click', async () => {
    await api.runtime.openOptionsPage();
    window.close();
  });

  $('reset').addEventListener('click', async () => {
    settings = await resetSettings();
    applyTheme(settings.theme);
    renderSettings();
    say('Settings are back to the defaults.');
  });

  // The popup and the full page can be open together. Each one picks up what the
  // other saves, so neither writes old settings back.
  api.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'sync' || !changes.settings) return;
    const latest = await loadSettings();
    if (JSON.stringify(latest) === JSON.stringify(settings)) return;
    settings = latest;
    renderSettings();
  });
}

init();
