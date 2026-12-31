const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const HOUR = 3600e3;
const DAY = 24 * HOUR;

export function timeAgo(ts, now = Date.now()) {
  if (!ts) return '';
  const diff = Math.max(0, now - ts);
  if (diff < 60e3) return 'just now';
  if (diff < HOUR) return rtf.format(-Math.round(diff / 60e3), 'minute');
  if (diff < DAY) return rtf.format(-Math.round(diff / HOUR), 'hour');
  return rtf.format(-Math.round(diff / DAY), 'day');
}

function startOfToday(now) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export const DATE_FILTERS = [
  { value: 'any', label: 'Any time' },
  { group: 'Last viewed', value: 'viewed-hour', label: 'In the last hour' },
  { group: 'Last viewed', value: 'viewed-today', label: 'Today' },
  { group: 'Last viewed', value: 'viewed-week', label: 'In the last 7 days' },
  { group: 'Last viewed', value: 'viewed-older', label: 'More than 7 days ago' },
  { group: 'Opened', value: 'opened-today', label: 'Opened today' },
  { group: 'Opened', value: 'opened-week', label: 'Opened in the last 7 days' }
];

export function matchesDate(filter, { viewedAt, openedAt }, now = Date.now()) {
  switch (filter) {
    case 'viewed-hour': return !!viewedAt && now - viewedAt < HOUR;
    case 'viewed-today': return !!viewedAt && viewedAt >= startOfToday(now);
    case 'viewed-week': return !!viewedAt && now - viewedAt < 7 * DAY;
    case 'viewed-older': return !viewedAt || now - viewedAt >= 7 * DAY;
    case 'opened-today': return !!openedAt && openedAt >= startOfToday(now);
    case 'opened-week': return !!openedAt && now - openedAt < 7 * DAY;
    default: return true;
  }
}
