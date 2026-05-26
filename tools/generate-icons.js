/**
 * 生成 TabBar 图标（纯色占位图，40x40 PNG）
 * 后续可替换为设计师提供的图标
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// CRC32 查表法
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([len, Buffer.from(type, 'ascii'), data, crcBuf]);
}

function createPNG(width, height, pixels) {
  // PNG signature
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;  // bit depth
  ihdrData[9] = 6;  // RGBA
  [10, 11, 12].forEach((i) => (ihdrData[i] = 0));

  // Raw pixel data with filter byte per row
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter none
    const rowOff = y * (width * 4 + 1) + 1;
    for (let x = 0; x < width; x++) {
      const off = rowOff + x * 4;
      raw[off] = pixels[y * width + x][0];
      raw[off + 1] = pixels[y * width + x][1];
      raw[off + 2] = pixels[y * width + x][2];
      raw[off + 3] = pixels[y * width + x][3];
    }
  }

  return Buffer.concat([
    sig,
    createChunk('IHDR', ihdrData),
    createChunk('IDAT', zlib.deflateSync(raw)),
    createChunk('IEND', Buffer.alloc(0)),
  ]);
}

// 画一个简单形状到像素数组
function makePixels(w, h, drawFn) {
  const pixels = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      pixels.push(drawFn(x, y, w, h));
    }
  }
  return pixels;
}

const SIZE = 40;
const OUT = path.join(__dirname, '..', 'miniprogram', 'images');

// 颜色定义
const GREEN = [0x1a, 0x5f, 0x4a, 0xff];
const GRAY = [0x99, 0x99, 0x99, 0xff];
const CLEAR = [0, 0, 0, 0];

// ---------- 首页（房子）----------
const homePixels = makePixels(SIZE, SIZE, (x, y, w, h) => {
  // 屋顶: 三角形 (8,18)-(20,2)-(32,18)
  const cx = w / 2;
  const roofTop = 3, roofBase = 18;
  // 墙体
  const wallLeft = 10, wallRight = 30, wallTop = roofBase, wallBottom = 34;
  // 门
  const doorLeft = 16, doorRight = 24, doorTop = 22, doorBottom = 34;

  if (x >= wallLeft && x <= wallRight && y >= wallTop && y <= wallBottom) {
    // 门
    if (x >= doorLeft && x <= doorRight && y >= doorTop && y <= doorBottom) return CLEAR;
    return GRAY;
  }
  // 屋顶三角形
  const dx = Math.abs(x - cx);
  const roofY = roofTop + (dx * (roofBase - roofTop)) / (w / 2 - 4);
  if (y >= roofY && y <= roofBase && dx <= w / 2 - 3) return GRAY;
  return CLEAR;
});

// ---------- 练习（书页/笔）----------
const practicePixels = makePixels(SIZE, SIZE, (x, y, w, h) => {
  // 矩形代表书页
  const left = 4, right = 26, top = 6, bottom = 34;
  // 折页线
  if (x === (left + right) / 2 && y >= top && y <= bottom) return CLEAR;
  if (x >= left && x <= right && y >= top && y <= bottom) return GRAY;
  // 笔（斜线）
  const dx = x - 30, dy = y - 8;
  if (Math.abs(dx + dy) < 2 && x >= 26 && x <= 38 && y >= 4 && y <= 16) return GRAY;
  return CLEAR;
});

// ---------- 我的（人形）----------
const profilePixels = makePixels(SIZE, SIZE, (x, y, w, h) => {
  const cx = w / 2, cy = h / 2;
  // 头（圆）
  const headR = 8, headCY = 10;
  const dHead = Math.sqrt((x - cx) ** 2 + (y - headCY) ** 2);
  if (dHead <= headR) return GRAY;
  // 身体（半圆底矩形）
  const bodyTop = headCY + headR, bodyBottom = 34, bodyHalfW = 10;
  if (x >= cx - bodyHalfW && x <= cx + bodyHalfW && y >= bodyTop && y <= bodyBottom) {
    return GRAY;
  }
  return CLEAR;
});

// 选中态用主题绿，未选中用灰
const icons = [
  { name: 'home', pixels: homePixels },
  { name: 'home-active', pixels: homePixels.map((p) => (p[3] ? GREEN : p)) },
  { name: 'practice', pixels: practicePixels },
  { name: 'practice-active', pixels: practicePixels.map((p) => (p[3] ? GREEN : p)) },
  { name: 'profile', pixels: profilePixels },
  { name: 'profile-active', pixels: profilePixels.map((p) => (p[3] ? GREEN : p)) },
];

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

icons.forEach(({ name, pixels }) => {
  const buf = createPNG(SIZE, SIZE, pixels);
  fs.writeFileSync(path.join(OUT, `${name}.png`), buf);
  console.log(`  ✓ images/${name}.png (${buf.length} bytes)`);
});

console.log('\nTabBar 图标生成完成。');
