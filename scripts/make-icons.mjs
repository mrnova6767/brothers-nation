// Draws the Brothers Nation app icons (blue tile, white + red star, "BN", red stripe)
// as PNG files with no extra packages.  Run:  node scripts/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'site', 'icons');
const BLUE = [0x1e, 0x3f, 0xe0], RED = [0xff, 0x2e, 0x43], WHITE = [255, 255, 255];

// All shapes are described on a 256x256 design grid, like drawIcon() in the old app.
function starPoly(cx, cy, r) {
  const pts = [];
  for (let n = 0; n < 10; n++) {
    const a = -Math.PI / 2 + n * Math.PI / 5, rr = n % 2 ? r * 0.45 : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return pts;
}
function inPoly(p, x, y) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const bigStar = starPoly(128, 108, 78), smallStar = starPoly(128, 112, 40);
const near = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

// Letters, 20 wide x 26 tall, drawn from simple shapes.
function letterB(x, y) {
  if (x < 0 || y < 0 || y > 26 || x > 20) return false;
  const edge = 13.5;
  const bowl = cy => x <= edge || near(x, y, edge, cy, 6.5);
  const hole = cy => x >= 6 && Math.abs(y - cy) <= 2.75 && (x <= edge || near(x, y, edge, cy, 2.75));
  if (!(y <= 13 ? bowl(6.5) : bowl(19.5))) return false;
  return !(hole(7.75) || hole(18.25));
}
function letterN(x, y) {
  if (x < 0 || y < 0 || y > 26 || x > 20) return false;
  if (x <= 6 || x >= 14) return true;
  const d = x - (y / 26) * 14;
  return d >= 0 && d <= 6.5;
}

function colorAt(x, y, mode) {
  const maskable = mode === 'maskable';
  // maskable icons are full-bleed with the art shrunk into the safe middle
  if (maskable) { x = (x - 128) / 0.74 + 128; y = (y - 128) / 0.74 + 128 + 6; }
  else if (mode !== 'square') {
    const r = 56, cx = Math.min(Math.max(x, r), 256 - r), cy = Math.min(Math.max(y, r), 256 - r);
    if (!near(x, y, cx, cy, r)) return null; // outside the rounded tile: transparent
  }
  if (letterB(x - 105, y - 174) || letterN(x - 131, y - 174)) return WHITE;
  if (inPoly(smallStar, x, y)) return RED;
  if (inPoly(bigStar, x, y)) return WHITE;
  if (!maskable && y >= 214 && y < 232) return RED;
  return BLUE;
}

function crcTable() {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
}
const CRC = crcTable();
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let c = 0xffffffff;
  for (const b of body) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return Buffer.concat([len, body, crc]);
}

function png(size, { maskable = false, opaque = false } = {}) {
  const SS = 4, raw = Buffer.alloc(size * (size * 4 + 1));
  for (let py = 0; py < size; py++) {
    const row = py * (size * 4 + 1);
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = colorAt((px + (sx + 0.5) / SS) * 256 / size, (py + (sy + 0.5) / SS) * 256 / size, maskable ? 'maskable' : opaque ? 'square' : 'round');
        if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
      }
      const o = row + 1 + px * 4;
      if (a) { raw[o] = r / a; raw[o + 1] = g / a; raw[o + 2] = b / a; raw[o + 3] = a * 255 / (SS * SS); }
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'icon-192.png'), png(192));
writeFileSync(path.join(OUT, 'icon-512.png'), png(512));
writeFileSync(path.join(OUT, 'icon-maskable-512.png'), png(512, { maskable: true }));
writeFileSync(path.join(OUT, 'apple-touch-icon.png'), png(180, { opaque: true }));

// Windows .ico (for the desktop shortcut): a 256px PNG inside a small ICO wrapper.
const p256 = png(256), ico = Buffer.alloc(22);
ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);          // type: icon, one image
ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12);        // planes, bits per pixel (width/height bytes 0 = 256)
ico.writeUInt32LE(p256.length, 14); ico.writeUInt32LE(22, 18);
writeFileSync(path.join(OUT, 'brothers-nation.ico'), Buffer.concat([ico, p256]));
console.log('Icons written to site/icons');
