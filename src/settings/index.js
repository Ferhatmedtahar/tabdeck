import { api, isEdge, isFirefox, PREVIEW_ORIGINS, previewsEnabled } from '../shared/browser.js';
import { comboFromEvent, formatCombo, toFirefoxShortcut, validateActionCombo } from '../shared/keys.js';
import { ACTIONS, loadSettings, resetSettings, saveSettings } from '../shared/settings.js';
import { clearThumbs } from '../shared/storage.js';
import { ACCENTS, applyTheme, MODES, useTheme } from '../shared/theme.js';

const COMMAND = 'open-switcher';
const isOptionsPage = new URLSearchParams(location.search).get('page') === 'options';
document.documentElement.classList.toggle('is-options', isOptionsPage);

const $ = (id) => document.getElementById(id);
const statusEl = $('status');
let settings = null;

function say(text) {
  statusEl.textContent = text;
}

// Shortcut that opens the switcher

async function currentShortcut() {
  const commands = await api.commands.getAll();
  return commands.find((c) => c.name === COMMAND)?.shortcut || '';
}

async function renderShortcut() {
  const shortcut = await currentShortcut();
  $('shortcut-current').textContent = shortcut || 'Not set';
}

function setupShortcut() {
  const change = $('shortcut-change');
  if (!isFirefox || typeof api.commands.update !== 'function') {
    change.addEventListener('click', () => {
      const url = isEdge ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts';
      api.tabs.create({ url });
    });
    return;
  }

  change.hidden = true;
  $('shortcut-firefox').hidden = false;
  $('shortcut-reset').hidden = false;
  const input = $('shortcut-input');
  const error = $('shortcut-error');

  const showError = (message) => {
    error.textContent = message;
    error.hidden = !message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  };

  input.addEventListener('keydown', async (event) => {
    if (event.key === 'Tab') return;
    event.preventDefault();
    if (event.key === 'Escape') {
      input.blur();
      return;
    }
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
    try {
      await api.commands.update({ name: COMMAND, shortcut });
      showError('');
      input.value = formatCombo(combo);
      say('Shortcut saved.');
      renderShortcut();
    } catch {
      showError('Firefox did not accept that shortcut. Try another one.');
    }
  });

  $('shortcut-reset').addEventListener('click', async () => {
    await api.commands.reset(COMMAND);
    input.value = '';
    showError('');
    say('Shortcut reset.');
    renderShortcut();
  });
}

// Keys inside the switcher

function renderKeys() {
  const container = $('keys');
  container.replaceChildren();
  for (const action of ACTIONS) {
    const field = document.createElement('div');
    field.className = 'field';

    const label = document.createElement('label');
    label.className = 'label';
    label.htmlFor = `key-${action.id}`;
    label.textContent = action.label;

    const input = document.createElement('input');
    input.id = `key-${action.id}`;
    input.className = 'input recorder';
    input.type = 'text';
    input.readOnly = true;
    input.value = formatCombo(settings.keys[action.id]);

    const error = document.createElement('p');
    error.className = 'error';
    error.id = `key-${action.id}-error`;
    error.hidden = true;
    input.setAttribute('aria-describedby', `keys-help ${error.id}`);

    const showError = (message) => {
      error.textContent = message;
      error.hidden = !message;
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    };

    input.addEventListener('focus', () => input.classList.add('is-recording'));
    input.addEventListener('blur', () => {
      input.classList.remove('is-recording');
      input.value = formatCombo(settings.keys[action.id]);
    });
    input.addEventListener('keydown', async (event) => {
      if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) return;
      event.preventDefault();
      if (event.key === 'Escape') {
        input.blur();
        return;
      }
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
      input.value = formatCombo(combo);
      showError('');
      say(`${action.label} is now ${formatCombo(combo)}.`);
    });

    field.append(label, input, error);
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

function renderTheme() {
  const modes = $('theme-modes');
  modes.replaceChildren(
    ...MODES.map((m) => {
      const label = document.createElement('label');
      label.append(
        radio('theme-mode', m.id, settings.theme.mode === m.id, () =>
          saveTheme({ mode: m.id }, `Appearance set to ${m.label.toLowerCase()}.`)
        ),
        m.label
      );
      return label;
    })
  );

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
}

function setupTheme() {
  $('theme-custom').addEventListener('change', (event) => {
    saveTheme({ accent: event.target.value }, 'Custom color saved.');
  });
}

// Options

function renderScope() {
  for (const radio of document.querySelectorAll('input[name="scope"]')) {
    radio.checked = radio.value === settings.scope;
    radio.onchange = async () => {
      settings.scope = radio.value;
      await saveSettings(settings);
      say(radio.value === 'all' ? 'Showing tabs from all windows.' : 'Showing tabs from the current window only.');
    };
  }
}

async function renderPreviews() {
  const on = await previewsEnabled();
  $('previews-state').textContent = on
    ? 'On. A small picture of a page is saved when you visit it, so it is there next time. Up to 120 pictures stay on this computer, never for private windows, and they are deleted when you turn previews off.'
    : 'Off. Tabs show as a simple list with their icon and title. Turning previews on asks for permission to see the pages you visit.';
  $('previews-toggle').textContent = on ? 'Turn previews off' : 'Turn previews on';
}

function setupPreviews() {
  $('previews-toggle').addEventListener('click', async () => {
    const on = await previewsEnabled();
    if (on) {
      await api.permissions.remove(PREVIEW_ORIGINS);
      await clearThumbs();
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

async function init() {
  await useTheme();
  settings = await loadSettings();
  setupTheme();
  renderTheme();
  setupShortcut();
  renderShortcut();
  renderKeys();
  renderScope();
  setupPreviews();
  renderPreviews();

  $('reset').addEventListener('click', async () => {
    settings = await resetSettings();
    applyTheme(settings.theme);
    renderTheme();
    renderKeys();
    renderScope();
    say('Settings are back to the defaults.');
  });
}

init();
