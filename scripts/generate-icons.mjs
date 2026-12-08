import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// Pure-Node RGBA -> PNG encoder (no native binary dependencies)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0; // filter type 0
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function drawIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.72 : 0.88; // 14% safe-zone padding on maskable
  const radius = size * 0.29 * scale;
  const ringThick = size * 0.048 * scale;
  const cornerR = maskable ? 0 : size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Rounded rect alpha
      let alpha = 1;
      if (cornerR > 0) {
        const dx = Math.max(cornerR - x, x - (size - 1 - cornerR), 0);
        const dy = Math.max(cornerR - y, y - (size - 1 - cornerR), 0);
        const d = Math.hypot(dx, dy);
        if (d > cornerR + 0.5) alpha = 0;
        else if (d > cornerR - 0.5) alpha = cornerR + 0.5 - d;
      }

      const tBg = (x + y) / (2 * size);
      let r = lerp(30, 15, tBg);
      let g = lerp(27, 23, tBg);
      let b = lerp(75, 42, tBg);

      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Subtle background ring
      const ringDist = Math.abs(dist - radius);
      if (ringDist < ringThick / 2 + 1) {
        const w = Math.max(0, Math.min(1, ringThick / 2 + 0.5 - ringDist));
        r = lerp(r, 255, w * 0.14);
        g = lerp(g, 255, w * 0.14);
        b = lerp(b, 255, w * 0.14);

        // Progress arc (270 degrees from top)
        let angle = Math.atan2(dy, dx) + Math.PI / 2;
        if (angle < 0) angle += Math.PI * 2;
        if (angle <= Math.PI * 1.55) {
          const arcT = angle / (Math.PI * 1.55);
          const ar = arcT < 0.55 ? lerp(245, 251, arcT / 0.55) : lerp(251, 56, (arcT - 0.55) / 0.45);
          const ag = arcT < 0.55 ? lerp(158, 113, arcT / 0.55) : lerp(113, 189, (arcT - 0.55) / 0.45);
          const ab = arcT < 0.55 ? lerp(11, 133, arcT / 0.55) : lerp(133, 248, (arcT - 0.55) / 0.45);
          r = lerp(r, ar, w);
          g = lerp(g, ag, w);
          b = lerp(b, ab, w);
        }
      }

      // Clock hands
      const handThick = size * 0.042 * scale;
      const d1 = distToSegment(x, y, cx, cy, cx, cy - radius * 0.58);
      const d2 = distToSegment(x, y, cx, cy, cx + radius * 0.4, cy + radius * 0.24);
      const dHand = Math.min(d1, d2);
      if (dHand < handThick / 2 + 1) {
        const w = Math.max(0, Math.min(1, handThick / 2 + 0.5 - dHand));
        r = lerp(r, 248, w);
        g = lerp(g, 250, w);
        b = lerp(b, 252, w);
      }

      // Center dot
      const dotR = size * 0.03 * scale;
      if (dist < dotR + 1) {
        const w = Math.max(0, Math.min(1, dotR + 0.5 - dist));
        r = lerp(r, 245, w);
        g = lerp(g, 158, w);
        b = lerp(b, 11, w);
      }

      buf[idx] = Math.round(r);
      buf[idx + 1] = Math.round(g);
      buf[idx + 2] = Math.round(b);
      buf[idx + 3] = Math.round(alpha * 255);
    }
  }

  return encodePng(size, size, buf);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), drawIcon(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), drawIcon(512, false));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), drawIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawIcon(180, true));
console.log('Generated FocusNest PWA PNG icons in public/');
