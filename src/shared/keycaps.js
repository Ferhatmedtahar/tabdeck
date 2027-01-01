// Draws a shortcut as keyboard keys: [Alt] + [W]
export function keycaps(labels, { small = false } = {}) {
  const fragment = document.createDocumentFragment();
  labels.forEach((label, i) => {
    if (i) {
      const plus = document.createElement('span');
      plus.className = 'keycap-plus';
      plus.setAttribute('aria-hidden', 'true');
      plus.textContent = '+';
      fragment.append(plus);
    }
    const key = document.createElement('kbd');
    key.className = small ? 'keycap is-small' : 'keycap';
    key.textContent = label;
    fragment.append(key);
  });
  return fragment;
}

// A field that records a key combination when focused and shows it as keys.
// onRecord(event) returns an error message, or null when the keys were saved.
// empty: what it says while it has no keys.
export function createRecorder({ id, labelId, describedBy, labels, empty = 'Not set', onRecord }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  button.className = 'key-recorder';
  if (describedBy) button.setAttribute('aria-describedby', describedBy);

  let current = labels;
  const keysEl = document.createElement('span');
  keysEl.className = 'key-recorder-keys';
  const hint = document.createElement('span');
  hint.className = 'key-recorder-hint';
  button.append(keysEl, hint);

  function show(next = current) {
    current = next;
    keysEl.replaceChildren(current.length ? keycaps(current) : document.createTextNode(empty));
    const name = labelId ? document.getElementById(labelId)?.textContent : '';
    button.setAttribute('aria-label', `${name}: ${current.join(' + ') || 'not set'}. Press to change.`);
  }

  button.addEventListener('focus', () => {
    button.classList.add('is-recording');
    hint.textContent = 'Press keys';
  });
  button.addEventListener('blur', () => {
    button.classList.remove('is-recording');
    hint.textContent = '';
    show();
  });
  button.addEventListener('keydown', async (event) => {
    if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) return;
    event.preventDefault();
    if (event.key === 'Escape') {
      button.blur();
      return;
    }
    await onRecord(event, show);
  });

  show();
  return button;
}
