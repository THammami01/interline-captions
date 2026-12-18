// Draws the toolbar icon (a blue tile with two caption lines) as PNGs in
// public/icon, where WXT picks them up. No dependencies: run with
// `node scripts/generate-icons.mjs`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = new URL('../public/icon/', import.meta.url);

const BLUE = [0x23, 0x46, 0xdd];
const WHITE = [0xff, 0xff, 0xff];

// Shapes in a 0..1 square, painted in order.
const SHAPES = [
  { x: 0, y: 0, w: 1, h: 1, r: 0.22, color: BLUE, alpha: 1 },
  { x: 0.2, y: 0.4, w: 0.6, h: 0.12, r: 0.03, color: WHITE, alpha: 1 }, // original line
  { x: 0.2, y: 0.6, w: 0.42, h: 0.12, r: 0.03, color: WHITE, alpha: 0.6 }, // translation
];

function insideRoundedRect(px, py, { x, y, w, h, r }) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function render(size) {
  const SAMPLES = 8; // per axis, for smooth edges
  const rgba = new Float64Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (const shape of SHAPES) {
        let hits = 0;
        for (let sy = 0; sy < SAMPLES; sy++) {
          for (let sx = 0; sx < SAMPLES; sx++) {
            const u = (px + (sx + 0.5) / SAMPLES) / size;
            const v = (py + (sy + 0.5) / SAMPLES) / size;
            if (insideRoundedRect(u, v, shape)) hits++;
          }
        }
        const coverage = (hits / SAMPLES ** 2) * shape.alpha;
        if (coverage === 0) continue;
        // "Over" compositing in premultiplied space.
        r = shape.color[0] * coverage + r * (1 - coverage);
        g = shape.color[1] * coverage + g * (1 - coverage);
        b = shape.color[2] * coverage + b * (1 - coverage);
        a = coverage + a * (1 - coverage);
      }
      const i = (py * size + px) * 4;
      rgba.set(a > 0 ? [r / a, g / a, b / a, a * 255] : [0, 0, 0, 0], i);
    }
  }
  return rgba;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA, no interlace
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    rows[y * (size * 4 + 1)] = 0; // no filter
    for (let i = 0; i < size * 4; i++) rows[y * (size * 4 + 1) + 1 + i] = Math.round(rgba[y * size * 4 + i]);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  writeFileSync(new URL(`${size}.png`, OUT_DIR), png(size, render(size)));
  console.log(`icon/${size}.png`);
}
