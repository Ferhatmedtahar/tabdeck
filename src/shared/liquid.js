import { isFirefox } from './browser.js';

// Bends what is behind a glass panel along its edges, like a thick piece of
// glass. CSS reads the filter from --liquid-filter (see styles/look.css).
// Firefox can't use SVG filters on a backdrop, so there the glass only blurs.
const SVG = 'http://www.w3.org/2000/svg';
const EDGE = 30;
const STRENGTH = 34;
// The map is smooth, so a smaller one stretched to size looks the same.
const MAP_SCALE = 0.5;

let count = 0;

function svg(name, attributes) {
  const el = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
}

// A picture whose red and green say how far to shift each pixel sideways and
// up or down. Mid gray means no shift.
function displacementMap(width, height, radius) {
  const w = Math.max(1, Math.round(width * MAP_SCALE));
  const h = Math.max(1, Math.round(height * MAP_SCALE));
  const edge = Math.min(EDGE, width / 3, height / 3) * MAP_SCALE;
  const r = Math.max(edge, Math.min(radius, width / 2, height / 2) * MAP_SCALE);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d');
  const image = context.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Distance to the edge of a rounded rectangle, and the direction to it.
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      let nx = 0;
      let ny = 0;
      let inside;
      if (qx > 0 && qy > 0) {
        const length = Math.hypot(qx, qy);
        nx = qx / length;
        ny = qy / length;
        inside = r - length;
      } else if (qx > qy) {
        nx = 1;
        inside = r - qx;
      } else {
        ny = 1;
        inside = r - qy;
      }
      const bend = Math.min(1, Math.max(0, 1 - inside / edge)) ** 2;
      const i = (y * w + x) * 4;
      image.data[i] = 128 - Math.sign(px) * nx * bend * 127;
      image.data[i + 1] = 128 - Math.sign(py) * ny * bend * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export function attachLiquid(element) {
  if (isFirefox) return;
  const id = `liquid-${++count}`;
  const filter = svg('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' });
  const map = svg('feImage', { result: 'map', x: 0, y: 0, preserveAspectRatio: 'none' });
  filter.append(
    map,
    svg('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'map',
      scale: STRENGTH * 2,
      xChannelSelector: 'R',
      yChannelSelector: 'G'
    })
  );
  const holder = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
  holder.style.position = 'absolute';
  holder.append(filter);
  document.body.append(holder);

  let last = '';
  const update = () => {
    if (document.documentElement.dataset.panel !== 'liquid') return;
    const { offsetWidth: width, offsetHeight: height } = element;
    const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
    const key = `${width}x${height}r${radius}`;
    if (!width || !height || key === last) return;
    last = key;
    for (const el of [filter, map]) {
      el.setAttribute('width', width);
      el.setAttribute('height', height);
    }
    map.setAttribute('href', displacementMap(width, height, radius));
    element.style.setProperty('--liquid-filter', `url(#${id})`);
  };
  new ResizeObserver(update).observe(element);
  // The theme can change while the panel keeps its size.
  new MutationObserver(update).observe(document.documentElement, { attributeFilter: ['data-panel', 'style'] });
  update();
}
