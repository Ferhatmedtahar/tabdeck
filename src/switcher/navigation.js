// Finds the tile to move to from `current` in the given direction, using the
// tiles' positions on screen so it works across sections and layouts.
export function nextTile(tiles, current, direction) {
  if (!tiles.length) return null;
  const index = tiles.indexOf(current);
  if (index === -1) return tiles[0];

  if (direction === 'left') return tiles[Math.max(0, index - 1)];
  if (direction === 'right') return tiles[Math.min(tiles.length - 1, index + 1)];

  const from = current.getBoundingClientRect();
  const centerX = from.left + from.width / 2;
  const down = direction === 'down';
  const candidates = tiles
    .map((tile) => ({ tile, rect: tile.getBoundingClientRect() }))
    .filter(({ rect }) => (down ? rect.top >= from.bottom - 1 : rect.bottom <= from.top + 1));
  if (!candidates.length) return current;

  const rowTop = down
    ? Math.min(...candidates.map(({ rect }) => rect.top))
    : Math.max(...candidates.map(({ rect }) => rect.top));
  const row = candidates.filter(({ rect }) => Math.abs(rect.top - rowTop) < 4);
  row.sort(
    (a, b) =>
      Math.abs(a.rect.left + a.rect.width / 2 - centerX) - Math.abs(b.rect.left + b.rect.width / 2 - centerX)
  );
  return row[0].tile;
}
