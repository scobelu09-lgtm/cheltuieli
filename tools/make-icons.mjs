// Generează iconițele PNG ale aplicației (fără dependențe): un portofel alb pe fundal verde-albastru.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// Coordonate normalizate 0..1. `pad` micșorează desenul pentru iconița „maskable”.
function shade(u, v, pad) {
  const top = [20, 160, 144];
  const bottom = [11, 94, 88];
  let col = mix(top, bottom, v);
  const s = (t) => pad + t * (1 - 2 * pad);
  const white = [255, 255, 255];
  const teal = [15, 118, 110];
  // card din spate (puțin rotit vizual prin decalaj)
  if (inRoundRect(u, v, s(0.26), s(0.24), s(0.70), s(0.50), 0.04)) col = [167, 230, 220];
  // portofel
  if (inRoundRect(u, v, s(0.18), s(0.34), s(0.82), s(0.78), 0.07)) col = white;
  // clapetă
  if (inRoundRect(u, v, s(0.56), s(0.47), s(0.86), s(0.65), 0.05)) col = [214, 240, 236];
  if ((u - s(0.66)) ** 2 + (v - s(0.56)) ** 2 <= (0.035 * (1 - 2 * pad)) ** 2) col = teal;
  return col;
}

function render(size, pad = 0) {
  const SS = 4;
  return png(size, (x, y) => {
    let acc = [0, 0, 0];
    for (let i = 0; i < SS; i++) for (let j = 0; j < SS; j++) {
      const c = shade((x + (i + 0.5) / SS) / size, (y + (j + 0.5) / SS) / size, pad);
      acc = acc.map((v, k) => v + c[k]);
    }
    return acc.map((v) => Math.round(v / (SS * SS)));
  });
}

mkdirSync('icons', { recursive: true });
writeFileSync('icons/apple-touch-icon.png', render(180));
writeFileSync('icons/icon-192.png', render(192));
writeFileSync('icons/icon-512.png', render(512));
writeFileSync('icons/maskable-512.png', render(512, 0.1));
console.log('Iconițe generate în icons/');
