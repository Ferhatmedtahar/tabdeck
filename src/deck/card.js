import { pageKey, thumbKey } from '../shared/storage.js';
import { favicon } from '../switcher/tile.js';

export function titleOf(item) {
  return item.tabs.map((t) => t.title || t.url || 'Untitled').join('  |  ');
}

function image(src, className) {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  img.src = src;
  return img;
}

// sharp: show the picture as it is. Otherwise it only colors the card behind
// the tab's icon and title.
function buildPane({ tab, picture, sharp }) {
  const pane = document.createElement('div');
  pane.className = 'pane';
  if (picture) pane.append(image(picture, sharp ? 'shot' : 'shot is-soft'));
  if (!sharp) {
    const title = document.createElement('span');
    title.className = 'pane-title';
    title.textContent = tab.title || tab.url || 'Untitled';
    pane.append(favicon(tab, 'fav-large'), title);
  }
  return pane;
}

// The large picture when it is loaded. The small one looks fine for the moment
// until then, but not for tabs that have no large one.
function paneOf(tab, { shots, thumbs, withShots }) {
  const page = pageKey(tab.url);
  const thumb = thumbs[thumbKey(tab.url)] ?? null;
  if (shots[page]) return { tab, picture: shots[page], sharp: true };
  return { tab, picture: thumb, sharp: Boolean(thumb) && withShots.has(page) };
}

export function createCard(item) {
  const card = document.createElement('div');
  card.className = 'card';
  card.id = `card-${item.key}`;
  card.dataset.key = item.key;
  card.setAttribute('role', 'option');
  return card;
}

// Fills a card with its page, or both pages of a split view. Cards that would
// look the same are left alone.
export async function fillCard(card, item, pictures) {
  const panes = item.tabs.map((tab) => paneOf(tab, pictures));
  const signature = JSON.stringify(panes.map(({ tab, picture, sharp }) => [tab.title, tab.favIconUrl, picture, sharp]));
  if (card.signature === signature) return;
  const isFirst = !card.signature;
  card.signature = signature;
  card.setAttribute('aria-label', titleOf(item));
  const built = panes.map(buildPane);
  if (!isFirst) {
    // Ready the new picture before swapping, so nothing flickers mid-move.
    const images = built.flatMap((pane) => [...pane.querySelectorAll('.shot')]);
    await Promise.all(images.map((img) => img.decode().catch(() => {})));
    if (card.signature !== signature) return;
  }
  card.replaceChildren(...built);
}
