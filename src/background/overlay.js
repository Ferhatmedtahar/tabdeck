// Runs in the page as a content script through scripting.executeScript,
// so it must stay self-contained: no imports and no outside variables.
export function isOverlayOpen() {
  return typeof globalThis.__tabdeckClose === 'function';
}

export function showOverlay(url) {
  const ext = globalThis.browser ?? globalThis.chrome;
  if (typeof globalThis.__tabdeckClose === 'function') return 'open';

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const frame = document.createElement('iframe');
  const scheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  frame.src = `${url}&scheme=${scheme}`;
  frame.title = 'tabdeck tab switcher';
  frame.style.cssText =
    'all:initial;position:fixed;inset:0;width:100vw;height:100vh;border:0;margin:0;padding:0;' +
    'background:transparent;color-scheme:light;z-index:2147483647;';
  // The frame and the page inside it must use the same color scheme, or the
  // browser paints the frame opaque. Both are pinned to light; the switcher
  // still follows dark mode through its own body.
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
