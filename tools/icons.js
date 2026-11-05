#!/usr/bin/env node
// Writes the app icons in icons/ (KEV-398): icon.svg plus PNGs at 180 (apple-touch-icon), 192 and 512.
// Dependency-free: the mark is the header's brand glyph (a seam line, a notch and a dashed stitch
// line), drawn as rectangles and rasterised here with 4x4 supersampling, then PNG-encoded with zlib.
// The art is full-bleed with the mark inside the central 60%, so it works as a maskable icon too.
//   node tools/icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'icons');
const BG = [0x0f, 0x76, 0x6e];   // --accent
const FG = [0xff, 0xff, 0xff];   // --accent-ink

// The brand glyph in its 24-unit box (index.html's header svg), as [x, y, w, h] rectangles.
const glyph = [[3, 6, 18, 2], [11, 7, 2, 5]];
for (let x = 3; x < 21; x += 5.2) glyph.push([x, 14.2, Math.min(3, 21 - x), 1.6]);
// Placed in a 100-unit icon: scale 3 about the glyph's centre (12, 10.9) → the icon's centre.
const S = 3, OX = 50 - 12 * S, OY = 50 - 10.9 * S;
const rects = glyph.map(([x, y, w, h]) => [OX + x * S, OY + y * S, w * S, h * S]);

function svg() {
  const r = (v) => +v.toFixed(2);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    `<rect width="100" height="100" fill="#0f766e"/><g fill="#fff">` +
    rects.map(([x, y, w, h]) => `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"/>`).join('') +
    '</g></svg>\n';
}

function raster(size) {
  const SS = 4, k = 100 / size, px = Buffer.alloc(size * size * 3);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let hit = 0;
    for (let sj = 0; sj < SS; sj++) for (let si = 0; si < SS; si++) {
      const x = (i + (si + 0.5) / SS) * k, y = (j + (sj + 0.5) / SS) * k;
      if (rects.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh)) hit++;
    }
    const a = hit / (SS * SS), o = (j * size + i) * 3;
    for (let c = 0; c < 3; c++) px[o + c] = Math.round(BG[c] + (FG[c] - BG[c]) * a);
  }
  return png(size, px);
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), data]);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;   // 8-bit RGB
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let j = 0; j < size; j++) rgb.copy(rows, j * (size * 3 + 1) + 1, j * size * 3, (j + 1) * size * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'icon.svg'), svg());
for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  fs.writeFileSync(path.join(OUT, name), raster(size));
}
console.log('wrote icons/icon.svg, apple-touch-icon.png, icon-192.png, icon-512.png');
