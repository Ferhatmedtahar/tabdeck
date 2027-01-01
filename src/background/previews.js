import { api, previewsEnabled } from '../shared/browser.js';
import { saveShot, toDataUrl } from '../shared/shots.js';
import { saveThumb } from '../shared/storage.js';
import { probeOverlay } from './overlay.js';

// The grid uses small pictures. The deck shows them large, so those keep the
// full size of the page on most screens.
const THUMB = { width: 440, quality: 0.72, type: 'image/jpeg' };
const SHOT = { width: 1920, quality: 0.86, type: 'image/webp' };
const CAPTURE_DELAY = 400;
const MIN_CAPTURE_GAP = 600;

let captureTimer = null;
let lastCaptureAt = 0;

async function shrink(bitmap, { width: maxWidth, quality, type }) {
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas.convertToBlob({ type, quality });
}

export async function grab(windowId) {
  lastCaptureAt = Date.now();
  return api.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 95 });
}

export async function storePicture(tab, dataUrl) {
  if (tab.incognito) return;
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  try {
    await saveShot(tab.url, await shrink(bitmap, SHOT)).catch(() => {});
    await saveThumb(tab.url, await toDataUrl(await shrink(bitmap, THUMB)));
  } finally {
    bitmap.close?.();
  }
}

// True while the switcher or the deck covers the tab.
async function isCovered(tabId) {
  const [probe] = await api.scripting
    .executeScript({ target: { tabId }, func: probeOverlay, args: [false] })
    .catch(() => []);
  return Boolean(probe?.result);
}

async function captureActive(windowId) {
  const [tab] = await api.tabs.query({ active: true, windowId });
  if (!tab || tab.status !== 'complete' || tab.discarded || tab.incognito) return;
  if (tab.url?.startsWith(api.runtime.getURL(''))) return;
  if (await isCovered(tab.id)) return;
  const dataUrl = await grab(windowId);
  await storePicture(tab, dataUrl);
}

export function scheduleCapture(windowId) {
  clearTimeout(captureTimer);
  const wait = Math.max(CAPTURE_DELAY, MIN_CAPTURE_GAP - (Date.now() - lastCaptureAt));
  captureTimer = setTimeout(async () => {
    if (!(await previewsEnabled())) return;
    captureActive(windowId).catch(() => {});
  }, wait);
}

// Takes a picture of the tab in front in every window, so the deck doesn't
// start empty. Other tabs get theirs when they are visited.
export async function captureOpenWindows() {
  if (!(await previewsEnabled())) return;
  const windows = await api.windows.getAll({ windowTypes: ['normal'] });
  for (const { id } of windows) {
    await captureActive(id).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, MIN_CAPTURE_GAP));
  }
}
