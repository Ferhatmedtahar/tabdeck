import { pageKey } from './storage.js';

// Large pictures for the deck. They live in IndexedDB instead of extension
// storage, because full-size pictures would quickly fill its 10 MB limit.
const STORE = 'shots';
const MAX_SHOTS = 120;

let opening = null;

function done(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDb() {
  if (!opening) {
    const request = indexedDB.open('tabdeck', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'page' }).createIndex('savedAt', 'savedAt');
    };
    opening = done(request);
    opening.catch(() => {
      opening = null;
    });
  }
  return opening;
}

async function store(access) {
  return (await openDb()).transaction(STORE, access).objectStore(STORE);
}

export async function toDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}

export async function saveShot(url, blob) {
  const page = pageKey(url);
  if (!page) return;
  const shots = await store('readwrite');
  await done(shots.put({ page, blob, savedAt: Date.now() }));
  const extra = (await done(shots.count())) - MAX_SHOTS;
  if (extra <= 0) return;
  const oldest = await done(shots.index('savedAt').getAllKeys(null, extra));
  for (const key of oldest) shots.delete(key);
}

// Which of these pages have a large picture.
export async function pagesWithShots(urls) {
  const saved = new Set(await done((await store('readonly')).getAllKeys()));
  return [...new Set(urls.map(pageKey))].filter((page) => saved.has(page));
}

// Pictures as { page: data URL }.
export async function loadShots(urls) {
  const pages = [...new Set(urls.map(pageKey).filter(Boolean))];
  const shots = await store('readonly');
  const records = await Promise.all(pages.map((page) => done(shots.get(page))));
  const entries = records.filter(Boolean).map(async ({ page, blob }) => [page, await toDataUrl(blob)]);
  return Object.fromEntries(await Promise.all(entries));
}

export async function clearShots() {
  await done((await store('readwrite')).clear());
}
