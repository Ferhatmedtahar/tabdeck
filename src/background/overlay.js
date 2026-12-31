// Runs in the page as a content script through scripting.executeScript,
// so it must stay self-contained: no imports and no outside variables.
export function toggleOverlay(url) {
  const ext = globalThis.browser ?? globalThis.chrome;
  if (typeof globalThis.__tabdeckClose === 'function') {
    globalThis.__tabdeckClose();
    return 'closed';
  }

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const frame = document.createElement('iframe');
  frame.src = url;
  frame.title = 'tabdeck tab switcher';
  frame.style.cssText =
    'all:initial;position:fixed;inset:0;width:100vw;height:100vh;border:0;margin:0;padding:0;' +
    'background:transparent;color-scheme:normal;z-index:2147483647;';
  shadow.appendChild(frame);

  const previousFocus = document.activeElement;
  const onMessage = (message) => {
    if (message?.type === 'tabdeck:close') close();
  };
  const onVisibility = () => {
    if (document.hidden) close();
  };
  function close() {
    host.remove();
    ext.runtime.onMessage.removeListener(onMessage);
    document.removeEventListener('visibilitychange', onVisibility);
    globalThis.__tabdeckClose = undefined;
    try {
      previousFocus?.focus?.({ preventScroll: true });
    } catch {
      // Element may be gone.
    }
  }

  ext.runtime.onMessage.addListener(onMessage);
  document.addEventListener('visibilitychange', onVisibility);
  frame.addEventListener('load', () => frame.focus());
  globalThis.__tabdeckClose = close;
  (document.body ?? document.documentElement).appendChild(host);
  frame.focus();
  return 'opened';
}
