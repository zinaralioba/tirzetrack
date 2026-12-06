import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.72 : 0.88;
  const cx = size / 2;
  const cy = size / 2;
  const cornerR = maskable ? 0 : size * 0.21875;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      let alpha = 255;
      if (cornerR > 0) {
        const dx = Math.max(cornerR - x, x - (size - 1 - cornerR), 0);
        const dy = Math.max(cornerR - y, y - (size - 1 - cornerR), 0);
        const dist = Math.hypot(dx, dy);
        if (dist > cornerR + 0.5) alpha = 0;
        else if (dist > cornerR - 0.5) alpha = Math.round(255 * (cornerR + 0.5 - dist));
      }

      if (alpha === 0) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
        continue;
      }

      const t = (x + y) / (2 * (size - 1));
      let r = Math.round(229 + (184 - 229) * t);
      let g = Math.round(56 + (50 - 56) * t);
      let b = Math.round(107 + (118 - 107) * t);

      const nx = (x - cx) / ((size / 2) * scale);
      const ny = (y - cy) / ((size / 2) * scale);

      const circleDist = Math.hypot(nx, ny - 0.22);
      const inBottomCircle = circleDist <= 0.52;
      let inTopCone = false;
      if (ny >= -0.68 && ny <= 0.22) {
        const frac = (ny - -0.68) / (0.22 - -0.68);
        const halfW = 0.52 * Math.pow(frac, 0.85);
        inTopCone = Math.abs(nx) <= halfW;
      }

      if (inBottomCircle || inTopCone) {
        r = 255;
        g = 255;
        b = 255;

        const inVert = Math.abs(nx) <= 0.085 && ny >= -0.14 && ny <= 0.54;
        const inHoriz = Math.abs(ny - 0.20) <= 0.085 && Math.abs(nx) <= 0.28;
        if (inVert || inHoriz) {
          r = 229;
          g = 56;
          b = 107;
        }
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = alpha;
    }
  }

  return encodePNG(size, size, rgba);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), renderIcon(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), renderIcon(512, false));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), renderIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderIcon(180, true));
console.log('Generated 4 PNG icons in', outDir);
