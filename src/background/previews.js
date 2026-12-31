import { api, previewsEnabled } from '../shared/browser.js';
import { setSession, thumbKey } from '../shared/storage.js';

const THUMB_WIDTH = 480;
const CAPTURE_DELAY = 400;
const MIN_CAPTURE_GAP = 600;

let captureTimer = null;
let lastCaptureAt = 0;

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function shrink(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, THUMB_WIDTH / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 });
  return `data:image/jpeg;base64,${toBase64(await out.arrayBuffer())}`;
}

export async function grab(windowId) {
  lastCaptureAt = Date.now();
  return api.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 80 });
}

export async function storeThumb(tabId, dataUrl) {
  const thumb = await shrink(dataUrl);
  await setSession({ [thumbKey(tabId)]: thumb });
}

async function captureActive(windowId) {
  const [tab] = await api.tabs.query({ active: true, windowId });
  if (!tab || tab.status !== 'complete' || tab.discarded) return;
  if (tab.url?.startsWith(api.runtime.getURL(''))) return;
  const dataUrl = await grab(windowId);
  await storeThumb(tab.id, dataUrl);
}

export function scheduleCapture(windowId) {
  clearTimeout(captureTimer);
  const wait = Math.max(CAPTURE_DELAY, MIN_CAPTURE_GAP - (Date.now() - lastCaptureAt));
  captureTimer = setTimeout(async () => {
    if (!(await previewsEnabled())) return;
    captureActive(windowId).catch(() => {});
  }, wait);
}
