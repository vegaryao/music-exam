#!/usr/bin/env node
/**
 * 根据 data/vocal/1.mid ~ N.mid 自动生成 metadata.json
 * 用法: node tools/gen-vocal-metadata.js [数量，默认 40]
 */
const fs = require('fs');
const path = require('path');
const { parseMIDI, toScoreSpec } = require('./midi-parser');

const ROOT = path.join(__dirname, '..');
const COUNT = parseInt(process.argv[2], 10) || 40;

function buildStem(n, key, meter, bars, tempo) {
  const keyLabel = key === 'C' ? 'C大调' : `${key}大调`;
  const groupMap = { C: 'C自然调', G: '一升调', F: '一降调' };
  const group = groupMap[key] || 'C自然调';
  return `视唱练习 ${n}（${group}·${keyLabel}，${meter}拍，${bars}小节，♩=${tempo}）`;
}

function buildAnalysis(key) {
  if (key === 'F') return 'F大调视唱，注意 Bb 降号音准，保持节奏稳定。';
  if (key === 'G') return 'G大调视唱，注意 F# 升号音准，保持节奏稳定。';
  return 'C大调视唱，注意音阶自然音准，保持节奏稳定。';
}

function getDifficulty(meter) {
  if (meter === '4/4') return 1;
  if (meter === '6/4' || meter === '6/8') return 2;
  if (meter === '7/4' || meter === '8/4') return 2;
  if (meter === '11/8') return 3;
  return 1;
}

const list = [];

for (let n = 1; n <= COUNT; n++) {
  const midiPath = path.join(ROOT, 'data/vocal', `${n}.mid`);
  const pngPath = path.join(ROOT, 'data/vocal', `${n}.png`);
  if (!fs.existsSync(midiPath)) {
    console.error(`缺少 MIDI: data/vocal/${n}.mid`);
    process.exit(1);
  }
  if (!fs.existsSync(pngPath)) {
    console.error(`缺少 PNG: data/vocal/${n}.png`);
    process.exit(1);
  }

  const buf = fs.readFileSync(midiPath);
  const scoreSpec = toScoreSpec(parseMIDI(buf));
  const key = scoreSpec.keySignature;
  const meter = scoreSpec.timeSignature;
  const tempo = scoreSpec.tempo;
  const beats = scoreSpec.notes.reduce(
    (a, x) => Math.max(a, x.startBeat + x.durationBeats),
    0
  );
  const beatsPerBar = parseInt(meter, 10) || 4;
  const bars = Math.ceil(beats / beatsPerBar);
  const topicIdMap = { G: 'vocal_key_1sharp', F: 'vocal_key_1flat', C: 'vocal_key_natural' };
  const topicId = topicIdMap[key] || 'vocal_key_natural';
  const maxRecordSeconds = bars >= 10 ? 75 : bars >= 9 ? 70 : 60;

  list.push({
    id: `VOC-GD-${String(100 + n).padStart(4, '0')}`,
    topicId,
    difficulty: getDifficulty(meter),
    stem: buildStem(n, key, meter, bars, tempo),
    midiFile: `data/vocal/${n}.mid`,
    imageFile: `data/vocal/${n}.png`,
    analysis: buildAnalysis(key),
    maxRecordSeconds,
    practiceRetries: 3,
    examMode: false,
    tempo,
  });

  console.log(`  ✓ ${n} → VOC-GD-${String(100 + n).padStart(4, '0')} ${key} ${meter} ${bars}小节`);
}

const out = path.join(ROOT, 'data/vocal/metadata.json');
fs.writeFileSync(out, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
console.log(`\n已写入 ${list.length} 题 → ${out}`);
