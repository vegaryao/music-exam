#!/usr/bin/env node
/**
 * 根据桌面第8批 MIDI 文件 + 调号拍号DOCX 生成 metadata.json
 * 用法: node tools/gen-vocal-metadata-batch8.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = 'c:/Users/vegaryao/Desktop/视唱题库/8';

// 从 调号拍号.docx 解析的每道题信息
const metadata = [
  { n: 380, key: 'F', meter: '4/4', bars: 8, difficulty: 3 },
  { n: 381, key: 'F', meter: '4/4', bars: 8, difficulty: 3 },
  { n: 382, key: 'F', meter: '4/4', bars: 8, difficulty: 3 },
  { n: 383, key: 'F', meter: '3/4', bars: 16, difficulty: 3 },
  { n: 384, key: 'F', meter: '3/4', bars: 16, difficulty: 4 },
  { n: 385, key: 'F', meter: '3/4', bars: 16, difficulty: 4 },
  { n: 386, key: 'F', meter: '2/4', bars: 16, difficulty: 3 },
  { n: 387, key: 'F', meter: '3/4', bars: 16, difficulty: 4 },
  { n: 388, key: 'F', meter: '3/4', bars: 16, difficulty: 3 },
  { n: 389, key: 'F', meter: '6/8', bars: 8, difficulty: 4 },
  { n: 390, key: 'F', meter: '6/8', bars: 10, difficulty: 4 },
  { n: 391, key: 'F', meter: '6/8', bars: 10, difficulty: 3 },
  { n: 392, key: 'F', meter: '3/8', bars: 16, difficulty: 3 },
  { n: 393, key: 'F', meter: '3/8', bars: 16, difficulty: 4 },
  { n: 394, key: 'F', meter: '3/8', bars: 16, difficulty: 4 },
  { n: 395, key: 'F', meter: '4/4', bars: 8, difficulty: 4 },
  { n: 396, key: 'F', meter: '4/4', bars: 8, difficulty: 3 },
  { n: 397, key: 'F', meter: '4/4', bars: 8, difficulty: 4 },
  { n: 398, key: 'F', meter: '3/4', bars: 16, difficulty: 4 },
  { n: 399, key: 'F', meter: '3/4', bars: 16, difficulty: 3 },
  { n: 400, key: 'F', meter: '3/4', bars: 16, difficulty: 4 },
  { n: 401, key: 'F', meter: '2/4', bars: 16, difficulty: 3 },
  { n: 402, key: 'F', meter: '2/4', bars: 16, difficulty: 4 },
  { n: 403, key: 'F', meter: '2/4', bars: 16, difficulty: 4 },
  { n: 404, key: 'F', meter: '6/8', bars: 16, difficulty: 4 },
  { n: 405, key: 'F', meter: '6/8', bars: 16, difficulty: 4 },
  { n: 406, key: 'F', meter: '6/8', bars: 16, difficulty: 4 },
  { n: 407, key: 'F', meter: '3/8', bars: 10, difficulty: 3 },
  { n: 408, key: 'F', meter: '3/8', bars: 8, difficulty: 4 },
  { n: 409, key: 'F', meter: '3/8', bars: 16, difficulty: 3 },
  { n: 410, key: 'C', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 411, key: 'C', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 412, key: 'C', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 413, key: 'C', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 414, key: 'C', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 415, key: 'C', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 416, key: 'C', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 417, key: 'C', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 418, key: 'C', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 419, key: 'C', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 420, key: 'C', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 421, key: 'C', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 422, key: 'C', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 423, key: 'C', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 424, key: 'C', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 425, key: 'C', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 426, key: 'C', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 427, key: 'C', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 428, key: 'C', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 429, key: 'C', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 430, key: 'C', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 431, key: 'C', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 432, key: 'C', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 433, key: 'C', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 434, key: 'C', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 435, key: 'C', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 436, key: 'C', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 437, key: 'F', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 438, key: 'F', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 439, key: 'F', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 440, key: 'F', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 441, key: 'F', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 442, key: 'F', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 443, key: 'F', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 444, key: 'F', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 445, key: 'F', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 446, key: 'F', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 447, key: 'F', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 448, key: 'F', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 449, key: 'F', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 450, key: 'F', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 451, key: 'F', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 452, key: 'F', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 453, key: 'F', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 454, key: 'F', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 455, key: 'F', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 456, key: 'F', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 457, key: 'F', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 458, key: 'F', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 459, key: 'F', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 460, key: 'F', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 461, key: 'F', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 462, key: 'F', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 463, key: 'F', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 464, key: 'F', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 465, key: 'F', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 466, key: 'F', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 467, key: 'G', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 468, key: 'G', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 469, key: 'G', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 470, key: 'G', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 471, key: 'G', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 472, key: 'G', meter: '2/4', bars: 16, difficulty: 1 },
  { n: 473, key: 'G', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 474, key: 'G', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 475, key: 'G', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 476, key: 'G', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 477, key: 'G', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 478, key: 'G', meter: '3/4', bars: 12, difficulty: 1 },
  { n: 479, key: 'G', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 480, key: 'G', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 481, key: 'G', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 482, key: 'G', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 483, key: 'G', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 484, key: 'G', meter: '4/4', bars: 8, difficulty: 1 },
  { n: 485, key: 'G', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 486, key: 'G', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 487, key: 'G', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 488, key: 'G', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 489, key: 'G', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 490, key: 'G', meter: '6/8', bars: 8, difficulty: 1 },
  { n: 491, key: 'G', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 492, key: 'G', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 493, key: 'G', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 494, key: 'G', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 495, key: 'G', meter: '3/8', bars: 16, difficulty: 1 },
  { n: 496, key: 'G', meter: '3/8', bars: 16, difficulty: 1 },
];

function buildStem(n, key, meter, bars) {
  const keyLabel = key === 'C' ? 'C大调' : key === 'F' ? 'F大调' : key === 'G' ? 'G大调' : `${key}大调`;
  const groupMap = { C: 'C自然调', G: '一升调', F: '一降调' };
  const group = groupMap[key] || 'C自然调';
  return `视唱练习 ${n}（${group}·${keyLabel}，${meter}拍，${bars}小节，♩=60）`;
}

function buildAnalysis(key) {
  if (key === 'F') return 'F大调视唱，注意 Bb 降号音准，保持节奏稳定。';
  if (key === 'G') return 'G大调视唱，注意 F# 升号音准，保持节奏稳定。';
  return 'C大调视唱，注意音阶自然音准，保持节奏稳定。';
}

const list = [];
const errors = [];

for (const m of metadata) {
  const midiPath = path.join(SRC, `${m.n}.mid`);
  const pngPath = path.join(SRC, `${m.n}.png`);

  if (!fs.existsSync(midiPath)) {
    errors.push(`缺少 MIDI: ${m.n}.mid`);
    continue;
  }
  if (!fs.existsSync(pngPath)) {
    errors.push(`缺少 PNG: ${m.n}.png`);
    continue;
  }

  const topicIdMap = { G: 'vocal_key_1sharp', F: 'vocal_key_1flat', C: 'vocal_key_c' };
  const topicId = topicIdMap[m.key] || 'vocal_key_c';
  const maxRecordSeconds = m.bars >= 16 ? 75 : m.bars >= 12 ? 70 : 60;

  list.push({
    id: `VOC-GD-${String(m.n).padStart(4, '0')}`,
    topicId,
    difficulty: m.difficulty,
    stem: buildStem(m.n, m.key, m.meter, m.bars),
    midiFile: path.relative(path.join(__dirname, '..'), midiPath).replace(/\\/g, '/'),
    imageFile: path.relative(path.join(__dirname, '..'), pngPath).replace(/\\/g, '/'),
    analysis: buildAnalysis(m.key),
    maxRecordSeconds,
    practiceRetries: 3,
    examMode: false,
    tempo: 60,
    key: m.key,
    meter: m.meter,
  });

  console.log(`  ✓ ${m.n} → VOC-GD-${String(m.n).padStart(4, '0')} ${m.key}大调 ${m.meter} ${m.bars}小节 难度${m.difficulty}`);
}

if (errors.length) {
  console.error('\n错误:');
  errors.forEach(e => console.error(`  ✗ ${e}`));
  process.exit(1);
}

const out = path.join(ROOT, 'data/vocal/metadata-batch8.json');
fs.writeFileSync(out, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
console.log(`\n已写入 ${list.length} 题 → ${out}`);
