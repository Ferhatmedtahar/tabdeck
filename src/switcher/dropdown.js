import { CHECK_PATH, svgIcon } from './tile.js';

// A small accessible menu that replaces the browser's own <select>.
// options: [{ value, label, group? }]
export function createDropdown({ button, list, options, value, onChange }) {
  const valueEl = button.querySelector('.dropdown-value');
  let current = value;
  let active = value;

  const optionId = (v) => `${list.id}-${v}`;
  const isOpen = () => !list.hidden;

  function render() {
    list.replaceChildren();
    let group = null;
    for (const option of options) {
      if (option.group && option.group !== group?.dataset.name) {
        group = document.createElement('div');
        group.setAttribute('role', 'group');
        group.dataset.name = option.group;
        const label = document.createElement('div');
        label.className = 'dropdown-group';
        label.id = `${list.id}-group-${list.children.length}`;
        label.textContent = option.group;
        group.setAttribute('aria-labelledby', label.id);
        group.append(label);
        list.append(group);
      } else if (!option.group) {
        group = null;
      }

      const el = document.createElement('div');
      el.className = 'dropdown-option';
      el.id = optionId(option.value);
      el.dataset.value = option.value;
      el.setAttribute('role', 'option');
      el.setAttribute('aria-selected', String(option.value === current));
      const text = document.createElement('span');
      text.textContent = option.label;
      el.append(text, svgIcon(CHECK_PATH));
      (group ?? list).append(el);
    }
    valueEl.textContent = options.find((o) => o.value === current)?.label ?? '';
    setActive(active);
  }

  function setActive(v) {
    active = v;
    for (const el of list.querySelectorAll('.is-active')) el.classList.remove('is-active');
    const el = document.getElementById(optionId(v));
    if (!el) return;
    el.classList.add('is-active');
    list.setAttribute('aria-activedescendant', el.id);
    el.scrollIntoView({ block: 'nearest' });
  }

  function open() {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    setActive(current);
    list.focus();
  }

  function close({ focus = true } = {}) {
    if (!isOpen()) return;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  }

  function choose(v) {
    const changed = v !== current;
    current = v;
    render();
    close();
    if (changed) onChange(v);
  }

  function step(delta) {
    const values = options.map((o) => o.value);
    const index = values.indexOf(active);
    setActive(values[Math.min(values.length - 1, Math.max(0, index + delta))]);
  }

  button.addEventListener('click', () => (isOpen() ? close() : open()));
  button.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      open();
    }
  });

  list.addEventListener('keydown', (event) => {
    event.stopPropagation();
    const keys = {
      ArrowDown: () => step(1),
      ArrowUp: () => step(-1),
      Home: () => setActive(options[0].value),
      End: () => setActive(options.at(-1).value),
      Enter: () => choose(active),
      ' ': () => choose(active),
      Escape: () => close(),
      Tab: () => close()
    };
    if (keys[event.key]) {
      if (event.key !== 'Tab') event.preventDefault();
      keys[event.key]();
    }
  });

  list.addEventListener('mousemove', (event) => {
    const el = event.target.closest('.dropdown-option');
    if (el && el.dataset.value !== active) setActive(el.dataset.value);
  });
  list.addEventListener('click', (event) => {
    const el = event.target.closest('.dropdown-option');
    if (el) choose(el.dataset.value);
  });
  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !list.contains(event.target) && !button.contains(event.target)) close({ focus: false });
  });

  render();
  return {
    get value() {
      return current;
    }
  };
}
