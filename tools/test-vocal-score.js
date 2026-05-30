/**
 * 视唱评分回归测试
 *
 * 本地离线测试评分管线（不依赖云环境）：
 *   生成金标 WAV → YIN → Note 切分 → DTW → 评分
 *
 * 用法：node tools/test-vocal-score.js
 *
 * 验收标准：
 * - 准唱样本 overallScore >= 90
 * - 跑调样本 overallScore < 60
 * - 重复评分结果稳定（误差 <= 2 分）
 */

const fs = require('fs');
const path = require('path');

// 直接引用 lib（无云环境依赖）
const { parseWav } = require('../cloudfunctions/vocal-score/lib/wav');
const { estimateF0 } = require('../cloudfunctions/vocal-score/lib/yin');
const { segmentNotes, pitchToMidi } = require('../cloudfunctions/vocal-score/lib/note-segment');
const { dtwAlign } = require('../cloudfunctions/vocal-score/lib/dtw');
const { calculateScore } = require('../cloudfunctions/vocal-score/lib/scorer');

const SAMPLE_RATE = 44100;

// ---------- 测试用例 ----------

/** 简单 G 大调旋律 scoreSpec（与 VOC-GD-0001 一致） */
const testScoreSpec = {
  tempo: 80,
  timeSignature: '4/4',
  notes: [
    { pitch: 'G4', startBeat: 0, durationBeats: 1 },
    { pitch: 'A4', startBeat: 1, durationBeats: 1 },
    { pitch: 'B4', startBeat: 2, durationBeats: 1 },
    { pitch: 'C5', startBeat: 3, durationBeats: 1 },
    { pitch: 'D5', startBeat: 4, durationBeats: 2 },
    { pitch: 'B4', startBeat: 6, durationBeats: 1 },
    { pitch: 'G4', startBeat: 7, durationBeats: 1 },
  ],
  scoring: { pitchToleranceCents: 50, rhythmToleranceMs: 150 },
};

// ---------- 工具函数 ----------

/** 将 scoreSpec.notes 转为带 ms 的 refNotes */
function scoreSpecToMs(spec) {
  const beatMs = (60000 / spec.tempo) * (4 / parseInt(spec.timeSignature.split('/')[1]));
  return spec.notes.map((n) => ({
    pitch: n.pitch,
    pitchMidi: pitchToMidi(n.pitch),
    startMs: Math.round(n.startBeat * beatMs),
    endMs: Math.round((n.startBeat + n.durationBeats) * beatMs),
    durationBeats: n.durationBeats,
  }));
}

/** 生成标准旋律的正弦波 WAV（模拟完全准唱） */
function generatePerfectWav(spec, sampleRate) {
  const beatMs = (60000 / spec.tempo) * (4 / parseInt(spec.timeSignature.split('/')[1]));
  const totalMs = spec.notes.reduce((max, n) =>
    Math.max(max, (n.startBeat + n.durationBeats) * beatMs), 0) + 500;
  const numSamples = Math.floor(totalMs / 1000 * sampleRate);
  const buf = Buffer.alloc(44 + numSamples * 2);

  // WAV header
  writeWavHeader(buf, numSamples, sampleRate);

  // 逐音生成正弦波
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate * 1000; // ms
    let sample = 0;

    for (const note of spec.notes) {
      const nStart = note.startBeat * beatMs;
      const nEnd = (note.startBeat + note.durationBeats) * beatMs;
      if (t >= nStart && t < nEnd) {
        const freq = 440 * Math.pow(2, (pitchToMidi(note.pitch) - 69) / 12);
        const fadeIn = Math.min(1, (t - nStart) / 15);      // 15ms attack
        const fadeOut = Math.min(1, (nEnd - t) / 30);       // 30ms release
        sample = 0.8 * fadeIn * fadeOut * Math.sin(2 * Math.PI * freq * t / 1000);
        break;
      }
    }
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  return buf;
}

/** 生成跑调版 WAV（整体偏移 200 音分） */
function generateOffKeyWav(spec, sampleRate, centShift) {
  const beatMs = (60000 / spec.tempo) * (4 / parseInt(spec.timeSignature.split('/')[1]));
  const totalMs = spec.notes.reduce((max, n) =>
    Math.max(max, (n.startBeat + n.durationBeats) * beatMs), 0) + 500;
  const numSamples = Math.floor(totalMs / 1000 * sampleRate);
  const buf = Buffer.alloc(44 + numSamples * 2);
  writeWavHeader(buf, numSamples, sampleRate);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate * 1000;
    let sample = 0;
    for (const note of spec.notes) {
      const nStart = note.startBeat * beatMs;
      const nEnd = (note.startBeat + note.durationBeats) * beatMs;
      if (t >= nStart && t < nEnd) {
        const baseFreq = 440 * Math.pow(2, (pitchToMidi(note.pitch) - 69) / 12);
        const freq = baseFreq * Math.pow(2, centShift / 1200); // 偏移
        const fadeIn = Math.min(1, (t - nStart) / 15);
        const fadeOut = Math.min(1, (nEnd - t) / 30);
        sample = 0.8 * fadeIn * fadeOut * Math.sin(2 * Math.PI * freq * t / 1000);
        break;
      }
    }
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buf;
}

function writeWavHeader(buf, numSamples, sampleRate) {
  const dataSize = numSamples * 2;
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
}

/** 完整评分管线 */
function scoreWav(wavBuffer) {
  const { samples, sampleRate } = parseWav(wavBuffer);
  const yinFrames = estimateF0(samples, sampleRate);
  const userNotes = segmentNotes(yinFrames);
  const refNotes = scoreSpecToMs(testScoreSpec);
  const { path } = dtwAlign(refNotes, userNotes);
  return calculateScore(refNotes, userNotes, path, testScoreSpec.scoring);
}

// ---------- 测试执行 ----------

console.log('=== 视唱评分回归测试 ===\n');

let passed = 0;
let failed = 0;

function assert(label, condition, detail) {
  if (condition) {
    console.log(`  ✅ ${label}`);
    passed++;
  } else {
    console.log(`  ❌ ${label} — ${detail}`);
    failed++;
  }
}

// Test 1: 金标准唱 → 应得高分
console.log('[Test 1] 标准准唱样本（整体评分 >= 90）');
const perfectWav = generatePerfectWav(testScoreSpec, SAMPLE_RATE);
const perfectResult = scoreWav(perfectWav);
console.log(`  音准: ${perfectResult.pitchScore}, 节奏: ${perfectResult.rhythmScore}, 综合: ${perfectResult.overallScore}, 等级: ${perfectResult.grade}`);
assert('综合分 >= 90', perfectResult.overallScore >= 90, `实际 ${perfectResult.overallScore}`);
assert('等级为 S', perfectResult.grade === 'S', `实际 ${perfectResult.grade}`);

// Test 2: 跑调样本 → 应低分
console.log('\n[Test 2] 偏移 +200 音分跑调样本（整体评分 < 60）');
const offKeyWav = generateOffKeyWav(testScoreSpec, SAMPLE_RATE, 200);
const offKeyResult = scoreWav(offKeyWav);
console.log(`  音准: ${offKeyResult.pitchScore}, 节奏: ${offKeyResult.rhythmScore}, 综合: ${offKeyResult.overallScore}, 等级: ${offKeyResult.grade}`);
assert('综合分 < 60', offKeyResult.overallScore < 60, `实际 ${offKeyResult.overallScore}`);

// Test 3: 重复评分稳定性
console.log('\n[Test 3] 重复评分稳定性（误差 <= 2 分）');
const wav1 = generatePerfectWav(testScoreSpec, SAMPLE_RATE);
const wav2 = generatePerfectWav(testScoreSpec, SAMPLE_RATE);
const r1 = scoreWav(wav1);
const r2 = scoreWav(wav2);
const diff = Math.abs(r1.overallScore - r2.overallScore);
console.log(`  第1次: ${r1.overallScore}, 第2次: ${r2.overallScore}, 差异: ${diff}`);
assert('两次评分差距 <= 2', diff <= 2, `实际差异 ${diff}`);

// Test 4: 空录音 → D 等级
console.log('\n[Test 4] 静音（空录音）检测');
const silentWav = Buffer.alloc(44 + SAMPLE_RATE * 1000); // 空 WAV
writeWavHeader(silentWav, SAMPLE_RATE / 1000, SAMPLE_RATE);
const silentResult = scoreWav(silentWav);
console.log(`  综合: ${silentResult.overallScore}, 等级: ${silentResult.grade}`);
assert('空录音综合分 = 0', silentResult.overallScore === 0, `实际 ${silentResult.overallScore}`);

// 汇总
console.log(`\n=== 测试结果: ${passed}/${passed + failed} 通过 ===`);
if (failed > 0) {
  process.exit(1);
}
