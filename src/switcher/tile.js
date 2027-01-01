import { timeAgo } from '../shared/time.js';
import { thumbKey } from '../shared/storage.js';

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

export function favicon(tab, className) {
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

export function svgIcon(d, size = 14) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}

const CLOSE_PATH = 'M3 3l8 8M11 3l-8 8';
export const CHEVRON_PATH = 'M4 5.5l3 3 3-3';
export const CHECK_PATH = 'M3 7.5l2.5 2.5L11 4.5';

function detailsOf(item, isCurrent) {
  const hosts = [...new Set(item.tabs.map((t) => hostOf(t.url)).filter(Boolean))];
  const details = [];
  if (item.isSplit) details.push('Split view');
  details.push(hosts.join(' + '));
  if (isCurrent) details.push('Current tab');
  else if (item.viewedAt) details.push(timeAgo(item.viewedAt));
  if (item.tabs.some((t) => t.pinned)) details.push('Pinned');
  if (item.tabs.some((t) => t.audible)) details.push('Playing audio');
  return details.filter(Boolean);
}

function previewOf(tab, thumbs) {
  const pane = document.createElement('div');
  pane.className = 'pane';
  const shot = thumbs[thumbKey(tab.url)];
  if (shot) {
    const img = document.createElement('img');
    img.className = 'shot';
    img.alt = '';
    img.decoding = 'async';
    img.src = shot;
    pane.append(img);
  } else {
    pane.append(favicon(tab, 'fav-large'));
  }
  return pane;
}

function closeButton(onClose) {
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'tile-close';
  close.tabIndex = -1;
  close.title = 'Close';
  close.setAttribute('aria-hidden', 'true');
  close.append(svgIcon(CLOSE_PATH));
  close.addEventListener('click', (event) => {
    event.stopPropagation();
    onClose();
  });
  return close;
}

// One item: a card with a preview, or a single row when compact is set.
// A split view shows both of its tabs side by side.
export function buildTile(item, { thumbs, compact, isCurrent, onClose }) {
  const tile = document.createElement('div');
  tile.className = compact ? 'tile is-row' : 'tile';
  tile.id = `item-${item.key}`;
  tile.dataset.key = item.key;
  tile.setAttribute('role', 'option');
  tile.setAttribute('aria-selected', 'false');

  const titles = item.tabs.map((t) => t.title || t.url || 'Untitled');
  const details = detailsOf(item, isCurrent);

  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = titles.join('  |  ');
  const sub = document.createElement('span');
  sub.className = 'sub';
  sub.textContent = details.join(' · ');
  const text = document.createElement('div');
  text.className = 'text';
  text.append(title, sub);

  const icons = document.createElement('div');
  icons.className = 'favs';
  for (const tab of item.tabs) icons.append(favicon(tab, 'fav'));

  const info = document.createElement('div');
  info.className = 'info';
  info.append(icons, text);

  if (!compact) {
    const preview = document.createElement('div');
    preview.className = item.isSplit ? 'thumb is-split' : 'thumb';
    for (const tab of item.tabs) preview.append(previewOf(tab, thumbs));
    tile.append(preview);
  }
  tile.append(info, closeButton(onClose));
  tile.setAttribute('aria-label', [titles.join(' and '), ...details].join(', '));
  return tile;
}
