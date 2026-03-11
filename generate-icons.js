/**
 * Génération d'icônes pour AccessLens.
 * Usage : node generate-icons.js
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function isLetterA(x, y, size) {
  const cx = size / 2;
  const cy = size / 2;
  const s = size / 16;
  const rx = (x - cx) / s;
  const ry = (y - cy) / s;

  // Left leg
  if (ry >= -4 && ry <= 4) {
    if (Math.abs(rx - (-1 + (ry + 4) * (-0.8 / 8))) < 0.9) return true;
  }
  // Right leg
  if (ry >= -4 && ry <= 4) {
    if (Math.abs(rx - (1 - (ry + 4) * (-0.8 / 8))) < 0.9) return true;
  }
  // Top
  if (ry >= -4 && ry <= -2.5 && Math.abs(rx) < 1.2) return true;
  // Crossbar
  if (ry >= 0 && ry <= 1.2 && Math.abs(rx) < 2.2) return true;

  return false;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, "ascii");
  const crcData = Buffer.concat([typeBuffer, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcData), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function createPNG(size) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.writeUInt8(8, 8);   // bit depth
  ihdr.writeUInt8(2, 9);   // RGB
  const ihdrChunk = makeChunk("IHDR", ihdr);

  const rowSize = 1 + size * 3;
  const rawData = Buffer.alloc(rowSize * size);

  for (let y = 0; y < size; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0;

    for (let x = 0; x < size; x++) {
      const px = rowOffset + 1 + x * 3;
      const cx = (x + 0.5 - size / 2) / (size / 2);
      const cy = (y + 0.5 - size / 2) / (size / 2);
      const dist = Math.sqrt(cx * cx + cy * cy);

      if (dist <= 0.88) {
        rawData[px] = 0x3b;
        rawData[px + 1] = 0x82;
        rawData[px + 2] = 0xf6;
        if (isLetterA(x, y, size)) {
          rawData[px] = 0xff;
          rawData[px + 1] = 0xff;
          rawData[px + 2] = 0xff;
        }
      } else if (dist <= 1.0) {
        rawData[px] = 0x25;
        rawData[px + 1] = 0x63;
        rawData[px + 2] = 0xeb;
      } else {
        rawData[px] = 0x0f;
        rawData[px + 1] = 0x17;
        rawData[px + 2] = 0x2a;
      }
    }
  }

  const compressed = zlib.deflateSync(rawData);
  const idatChunk = makeChunk("IDAT", compressed);
  const iendChunk = makeChunk("IEND", Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const iconsDir = path.join(__dirname, "icons");
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir);

[16, 48, 128].forEach((size) => {
  const png = createPNG(size);
  fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), png);
  console.log(`✓ icons/icon${size}.png (${png.length} octets)`);
});

console.log("Icônes générées !");
