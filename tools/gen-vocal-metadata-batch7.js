#!/usr/bin/env node
/**
 * 根据桌面第7批 MIDI 文件 + 调号拍号文档生成 metadata.json
 * 用法: node tools/gen-vocal-metadata-batch7.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = 'c:/Users/vegaryao/Desktop/视唱题库/7';

// 从 _text.txt 解析的每道题信息（从docx提取）
const metadata = [
  { n: 320, key: 'F', meter: '4/4', bars: 8 },
  { n: 321, key: 'F', meter: '4/4', bars: 8 },
  { n: 322, key: 'F', meter: '4/4', bars: 8 },
  { n: 323, key: 'F', meter: '3/4', bars: 16 },
  { n: 324, key: 'F', meter: '3/4', bars: 16 },
  { n: 325, key: 'F', meter: '3/4', bars: 16 },
  { n: 326, key: 'F', meter: '2/4', bars: 16 },
  { n: 327, key: 'F', meter: '3/4', bars: 16 },
  { n: 328, key: 'F', meter: '3/4', bars: 16 },
  { n: 329, key: 'F', meter: '6/8', bars: 8 },
  { n: 330, key: 'F', meter: '6/8', bars: 10 },
  { n: 331, key: 'F', meter: '6/8', bars: 10 },
  { n: 332, key: 'F', meter: '3/8', bars: 16 },
  { n: 333, key: 'F', meter: '3/8', bars: 16 },
  { n: 334, key: 'F', meter: '3/8', bars: 16 },
  { n: 335, key: 'F', meter: '4/4', bars: 8 },
  { n: 336, key: 'F', meter: '4/4', bars: 8 },
  { n: 337, key: 'F', meter: '4/4', bars: 8 },
  { n: 338, key: 'F', meter: '3/4', bars: 16 },
  { n: 339, key: 'F', meter: '3/4', bars: 16 },
  { n: 340, key: 'F', meter: '3/4', bars: 16 },
  { n: 341, key: 'F', meter: '3/8', bars: 16 },
  { n: 342, key: 'F', meter: '3/8', bars: 16 },
  { n: 343, key: 'F', meter: '3/8', bars: 16 },
  { n: 344, key: 'F', meter: '2/4', bars: 16 },
  { n: 345, key: 'F', meter: '2/4', bars: 16 },
  { n: 346, key: 'F', meter: '2/4', bars: 16 },
  { n: 347, key: 'F', meter: '6/8', bars: 10 },
  { n: 348, key: 'F', meter: '6/8', bars: 8 },
  { n: 349, key: 'F', meter: '6/8', bars: 16 },
  { n: 350, key: 'G', meter: '4/4', bars: 8 },
  { n: 351, key: 'G', meter: '4/4', bars: 8 },
  { n: 352, key: 'G', meter: '4/4', bars: 8 },
  { n: 353, key: 'G', meter: '3/4', bars: 16 },
  { n: 354, key: 'G', meter: '3/4', bars: 16 },
  { n: 355, key: 'G', meter: '3/4', bars: 16 },
  { n: 356, key: 'G', meter: '2/4', bars: 16 },
  { n: 357, key: 'G', meter: '2/4', bars: 16 },
  { n: 358, key: 'G', meter: '2/4', bars: 16 },
  { n: 359, key: 'G', meter: '6/8', bars: 16 },
  { n: 360, key: 'G', meter: '6/8', bars: 10 },
  { n: 361, key: 'G', meter: '6/8', bars: 10 },
  { n: 362, key: 'G', meter: '3/8', bars: 16 },
  { n: 363, key: 'G', meter: '3/8', bars: 16 },
  { n: 364, key: 'G', meter: '3/8', bars: 16 },
  { n: 365, key: 'G', meter: '4/4', bars: 8 },
  { n: 366, key: 'G', meter: '4/4', bars: 8 },
  { n: 367, key: 'G', meter: '4/4', bars: 8 },
  { n: 368, key: 'G', meter: '3/4', bars: 16 },
  { n: 369, key: 'G', meter: '3/4', bars: 16 },
  { n: 370, key: 'G', meter: '3/4', bars: 16 },
  { n: 371, key: 'G', meter: '2/4', bars: 16 },
  { n: 372, key: 'G', meter: '2/4', bars: 16 },
  { n: 373, key: 'G', meter: '2/4', bars: 16 },
  { n: 374, key: 'G', meter: '6/8', bars: 16 },
  { n: 375, key: 'G', meter: '6/8', bars: 16 },
  { n: 376, key: 'G', meter: '6/8', bars: 10 },
  { n: 377, key: 'G', meter: '3/8', bars: 16 },
  { n: 378, key: 'G', meter: '3/8', bars: 16 },
  { n: 379, key: 'G', meter: '3/8', bars: 16 },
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

function getDifficulty(meter) {
  if (meter === '4/4') return 1;
  if (meter === '3/4' || meter === '2/4') return 2;
  if (meter === '6/8' || meter === '3/8') return 2;
  return 1;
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
  const maxRecordSeconds = m.bars >= 16 ? 75 : 60;

  list.push({
    id: `VOC-GD-${String(m.n).padStart(4, '0')}`,
    topicId,
    difficulty: getDifficulty(m.meter),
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

  console.log(`  ✓ ${m.n} → VOC-GD-${String(m.n).padStart(4, '0')} ${m.key}大调 ${m.meter} ${m.bars}小节`);
}

if (errors.length) {
  console.error('\n错误:');
  errors.forEach(e => console.error(`  ✗ ${e}`));
  process.exit(1);
}

const out = path.join(ROOT, 'data/vocal/metadata-batch7.json');
fs.writeFileSync(out, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
console.log(`\n已写入 ${list.length} 题 → ${out}`);
