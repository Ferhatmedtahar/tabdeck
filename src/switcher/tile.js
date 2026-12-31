import { timeAgo } from '../shared/time.js';

const GLOBE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#6b7080" stroke-width="1.6">' +
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21M12 3C9.5 5.7 8.2 8.7 8.2 12S9.5 18.3 12 21"/></svg>'
  );

function hostOf(url) {
  try {
    const u = new URL(url);
    return u.host || u.protocol.replace(':', '');
  } catch {
    return '';
  }
}

function safeFavicon(url) {
  return url && /^(https?:|data:image\/)/.test(url) ? url : GLOBE;
}

function favicon(tab, className) {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  img.decoding = 'async';
  img.src = safeFavicon(tab.favIconUrl);
  img.addEventListener('error', () => {
    img.src = GLOBE;
  }, { once: true });
  return img;
}

function closeIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M3 3l8 8M11 3l-8 8');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}

export function buildTile(tab, { thumb, viewedAt, isCurrent, onClose }) {
  const tile = document.createElement('div');
  tile.className = 'tile';
  tile.id = `tab-${tab.id}`;
  tile.dataset.id = tab.id;
  tile.setAttribute('role', 'option');
  tile.setAttribute('aria-selected', 'false');

  const preview = document.createElement('div');
  preview.className = 'thumb';
  if (thumb) {
    const img = document.createElement('img');
    img.className = 'shot';
    img.alt = '';
    img.decoding = 'async';
    img.src = thumb;
    preview.append(img);
  } else {
    preview.append(favicon(tab, 'fav-large'));
  }

  const row = document.createElement('div');
  row.className = 'row';
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = tab.title || tab.url || 'Untitled';
  row.append(favicon(tab, 'fav'), title);

  const details = [hostOf(tab.url)];
  if (isCurrent) details.push('Current tab');
  else if (viewedAt) details.push(timeAgo(viewedAt));
  if (tab.pinned) details.push('Pinned');
  if (tab.audible) details.push('Playing audio');
  const sub = document.createElement('div');
  sub.className = 'sub';
  sub.textContent = details.filter(Boolean).join(' · ');

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'tile-close';
  close.tabIndex = -1;
  close.title = 'Close tab';
  close.setAttribute('aria-hidden', 'true');
  close.append(closeIcon());
  close.addEventListener('click', (event) => {
    event.stopPropagation();
    onClose(tab.id);
  });

  tile.setAttribute('aria-label', [tab.title || 'Untitled', ...details].filter(Boolean).join(', '));
  tile.append(preview, row, sub, close);
  return tile;
}
