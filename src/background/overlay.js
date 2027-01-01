// Runs in the page as a content script through scripting.executeScript,
// so it must stay self-contained: no imports and no outside variables.

// Returns the page that is open ('switcher' or 'deck'), or null. With watchKeys
// it also reports when Alt, Ctrl or Cmd is let go, because a quick tap can end
// before the deck has loaded and can listen for itself.
export function probeOverlay(watchKeys) {
  const ext = globalThis.browser ?? globalThis.chrome;
  const open = globalThis.__tabdeckPage ?? null;
  if (watchKeys && open !== 'deck') {
    globalThis.__tabdeckStopKeys?.();
    const onKeyUp = (event) => {
      if (!['Alt', 'Control', 'Meta'].includes(event.key)) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      globalThis.__tabdeckStopKeys?.();
      ext.runtime.sendMessage({ type: 'deck:released' }).catch(() => {});
    };
    window.addEventListener('keyup', onKeyUp, true);
    globalThis.__tabdeckStopKeys = () => {
      window.removeEventListener('keyup', onKeyUp, true);
      globalThis.__tabdeckStopKeys = undefined;
    };
  }
  return open;
}

export function showOverlay(url, page) {
  const ext = globalThis.browser ?? globalThis.chrome;
  if (typeof globalThis.__tabdeckClose === 'function') return 'open';

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const frame = document.createElement('iframe');
  const scheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  frame.src = `${url}&scheme=${scheme}`;
  frame.title = page === 'deck' ? 'tabdeck deck' : 'tabdeck tab switcher';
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
    globalThis.__tabdeckPage = undefined;
    if (page === 'deck') globalThis.__tabdeckStopKeys?.();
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
  globalThis.__tabdeckPage = page;
  (document.body ?? document.documentElement).appendChild(host);
  // The deck gets focus once it has loaded. Until then the page keeps it, so
  // letting go of the keys is noticed here.
  if (page !== 'deck') frame.focus();
  return 'opened';
}
