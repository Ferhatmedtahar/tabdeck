export const api = globalThis.browser ?? globalThis.chrome;

export const isFirefox = navigator.userAgent.includes('Firefox/');
export const isEdge = navigator.userAgent.includes('Edg/');
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export const PREVIEW_ORIGINS = { origins: ['<all_urls>'] };

export async function previewsEnabled() {
  try {
    return await api.permissions.contains(PREVIEW_ORIGINS);
  } catch {
    return false;
  }
}
