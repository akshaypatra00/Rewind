import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 256;

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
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

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const v0x = cx - ax;
  const v0y = cy - ay;
  const v1x = bx - ax;
  const v1y = by - ay;
  const v2x = px - ax;
  const v2y = py - ay;

  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;

  const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
  const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
  const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
  return u >= 0 && v >= 0 && u + v <= 1;
}

function createPng256() {
  const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
  const cornerRadius = 52;

  for (let y = 0; y < SIZE; y += 1) {
    const rowOffset = y * (1 + SIZE * 4);
    raw[rowOffset] = 0; // filter type 0

    for (let x = 0; x < SIZE; x += 1) {
      const pxOffset = rowOffset + 1 + x * 4;

      // Rounded square mask
      const dx = Math.max(cornerRadius - x, 0, x - (SIZE - 1 - cornerRadius));
      const dy = Math.max(cornerRadius - y, 0, y - (SIZE - 1 - cornerRadius));
      const dist = Math.hypot(dx, dy);

      if (dist > cornerRadius) {
        raw[pxOffset] = 0;
        raw[pxOffset + 1] = 0;
        raw[pxOffset + 2] = 0;
        raw[pxOffset + 3] = 0;
        continue;
      }

      // Charcoal background with subtle indigo glow
      const cx = x - SIZE / 2;
      const cy = y - SIZE / 2;
      const radial = Math.max(0, 1 - Math.hypot(cx, cy) / 160);
      let r = Math.round(18 + radial * 24);
      let g = Math.round(18 + radial * 20);
      let b = Math.round(24 + radial * 46);
      const a = dist > cornerRadius - 1.5 ? Math.round((cornerRadius - dist) / 1.5 * 255) : 255;

      // Subtle indigo border ring
      if (dist > cornerRadius - 5) {
        r = 99;
        g = 102;
        b = 241;
      }

      // Double-rewind / play-backwards-plus-play motif in crisp white/indigo
      const inLeftTri = pointInTriangle(x, y, 64, 128, 122, 82, 122, 174);
      const inRightTri = pointInTriangle(x, y, 126, 128, 188, 82, 188, 174);

      if (inLeftTri) {
        r = 129;
        g = 140;
        b = 248;
      }
      if (inRightTri) {
        r = 244;
        g = 244;
        b = 245;
      }

      raw[pxOffset] = r;
      raw[pxOffset + 1] = g;
      raw[pxOffset + 2] = b;
      raw[pxOffset + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function wrapPngAsIco(pngBuffer) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(1, 4); // 1 image

  const entry = Buffer.alloc(16);
  entry[0] = 0; // 256px
  entry[1] = 0; // 256px
  entry[2] = 0; // palette
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12); // offset = 6 + 16

  return Buffer.concat([header, entry, pngBuffer]);
}

const resourcesDir = path.resolve(process.cwd(), 'resources');
fs.mkdirSync(resourcesDir, { recursive: true });
const png = createPng256();
const ico = wrapPngAsIco(png);
fs.writeFileSync(path.join(resourcesDir, 'icon.png'), png);
fs.writeFileSync(path.join(resourcesDir, 'icon.ico'), ico);
console.log('Generated resources/icon.png and resources/icon.ico');
