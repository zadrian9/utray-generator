import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '..', 'public');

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

function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const pad = Math.round(size * 0.14);
  const stroke = Math.max(2, Math.round(size * 0.05));

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Default dark slate background #0b0f17
      let r = 11, g = 15, b = 23;
      const inOuter = x >= pad && x < size - pad && y >= pad && y < size - pad;
      const onBorder =
        inOuter &&
        (x < pad + stroke || x >= size - pad - stroke || y < pad + stroke || y >= size - pad - stroke);

      // U-channel interior highlight
      const uPad = Math.round(size * 0.28);
      const inU = x >= uPad && x < size - uPad && y >= uPad && y < size - uPad;
      const onUBorder =
        inU && (x < uPad + stroke || x >= size - uPad - stroke || y >= size - uPad - stroke);

      if (onBorder) {
        r = 56; g = 189; b = 248; // #38bdf8
      } else if (onUBorder) {
        r = 245; g = 158; b = 11; // #f59e0b
      } else if (inOuter) {
        r = 30; g = 41; b = 59; // #1e293b
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(publicDir, { recursive: true });
for (const size of [192, 512]) {
  const out = path.join(publicDir, `pwa-${size}x${size}.png`);
  if (!fs.existsSync(out)) {
    fs.writeFileSync(out, renderIconPng(size));
    console.log(`[generate-icons] Created public/pwa-${size}x${size}.png`);
  }
}
