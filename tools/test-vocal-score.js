/**
 * 视唱评分回归测试 v2.0
 *
 * 读取 data/vocal-golden/manifest.json，逐项执行评分管线并断言分数区间。
 * 支持两种 WAV 来源：
 *   - generate: 合成正弦波（perfect / offkey / silent）
 *   - wavFile:  预录制真人 WAV（放入 data/vocal-golden/）
 *
 * 用法：node tools/test-vocal-score.js
 * 可选：node tools/test-vocal-score.js --verbose  显示逐音明细
 */

const fs = require('fs');
const path = require('path');

const { parseWav } = require('../cloudfunctions/vocal-score/lib/wav');
const { estimateF0 } = require('../cloudfunctions/vocal-score/lib/yin');
const { segmentNotes, pitchToMidi } = require('../cloudfunctions/vocal-score/lib/note-segment');
const { dtwAlign } = require('../cloudfunctions/vocal-score/lib/dtw');
const { calculateScore } = require('../cloudfunctions/vocal-score/lib/scorer');

const SAMPLE_RATE = 44100;
const MANIFEST_PATH = path.join(__dirname, '..', 'data', 'vocal-golden', 'manifest.json');
const GOLDEN_DIR = path.join(__dirname, '..', 'data', 'vocal-golden');

const verbose = process.argv.includes('--verbose');

// ---------- WAV 生成 ----------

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

function generatePerfectWav(spec, sampleRate) {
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
        const freq = 440 * Math.pow(2, (pitchToMidi(note.pitch) - 69) / 12);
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
        const freq = baseFreq * Math.pow(2, centShift / 1200);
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

// ---------- 评分管线 ----------

function scoreWav(wavBuffer, scoreSpec) {
  const { samples, sampleRate } = parseWav(wavBuffer);
  const yinFrames = estimateF0(samples, sampleRate);
  const userNotes = segmentNotes(yinFrames);

  if (userNotes.length < 2) {
    return {
      pitchScore: 0, rhythmScore: 0, overallScore: 0, grade: 'D',
      coverage: 0, summary: '检测到的音符太少', noteDetails: [], scoringVersion: '2.0',
    };
  }

  const refNotes = scoreSpecToMs(scoreSpec);
  const { path } = dtwAlign(refNotes, userNotes);
  return calculateScore(refNotes, userNotes, path, scoreSpec.scoring || {});
}

// ---------- 测试执行 ----------

function getWavBuffer(testCase) {
  if (testCase.wavFile) {
    const wavPath = path.join(GOLDEN_DIR, testCase.wavFile);
    if (!fs.existsSync(wavPath)) {
      console.error(`  ⚠️ WAV 文件不存在: ${testCase.wavFile}（跳过）`);
      return null;
    }
    return fs.readFileSync(wavPath);
  }

  if (testCase.generate === 'perfect') {
    return generatePerfectWav(testCase.scoreSpec, SAMPLE_RATE);
  }
  if (testCase.generate === 'offkey') {
    return generateOffKeyWav(testCase.scoreSpec, SAMPLE_RATE, testCase.centShift || 200);
  }
  if (testCase.generate === 'silent') {
    const numSamples = SAMPLE_RATE; // 1 秒静音
    const buf = Buffer.alloc(44 + numSamples * 2);
    writeWavHeader(buf, numSamples, SAMPLE_RATE);
    return buf;
  }

  console.error(`  ⚠️ 未知生成方式: ${testCase.generate}（跳过）`);
  return null;
}

function runTests() {
  console.log('=== 视唱评分回归测试 v2.0 ===\n');

  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error(`❌ manifest 不存在: ${MANIFEST_PATH}`);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
  console.log(`加载 ${manifest.length} 个测试用例\n`);

  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for (const testCase of manifest) {
    const { id, description, expected } = testCase;
    console.log(`[${id}] ${description}`);

    const wavBuffer = getWavBuffer(testCase);
    if (!wavBuffer) {
      skipped++;
      continue;
    }

    try {
      const result = scoreWav(wavBuffer, testCase.scoreSpec);
      const { overallScore, pitchScore, rhythmScore, grade, coverage } = result;

      console.log(`  音准: ${pitchScore}, 节奏: ${rhythmScore}, 综合: ${overallScore}, 等级: ${grade}, 完整度: ${coverage}%`);

      if (verbose && result.noteDetails.length > 0) {
        for (const note of result.noteDetails) {
          if (note.missed) {
            console.log(`    [${note.index}] ${note.refPitch} → 未唱`);
          } else if (note.extra) {
            console.log(`    [多余] ${note.detectedPitch}`);
          } else {
            const onsetStr = note.onsetMs != null ? `起音${note.onsetMs}ms` : '';
            const durStr = note.durMs != null ? `时值差${note.durMs}ms` : '';
            console.log(`    [${note.index}] ${note.refPitch} → ${note.detectedPitch} 音差${note.pitchCents}音分 ${onsetStr} ${durStr}`);
          }
        }
      }

      if (result.summary) {
        console.log(`  总结: ${result.summary}`);
      }

      // 断言
      let caseOk = true;

      if (expected.overallScore) {
        const [lo, hi] = expected.overallScore;
        if (overallScore < lo || overallScore > hi) {
          console.log(`  ❌ 综合分 ${overallScore} 不在期望区间 [${lo}, ${hi}]`);
          caseOk = false;
        }
      }

      if (expected.grade && !expected.grade.includes(grade)) {
        console.log(`  ❌ 等级 ${grade} 不在期望列表 [${expected.grade.join(', ')}]`);
        caseOk = false;
      }

      if (expected.pitchScore) {
        const [lo, hi] = expected.pitchScore;
        if (pitchScore < lo || pitchScore > hi) {
          console.log(`  ❌ 音准分 ${pitchScore} 不在期望区间 [${lo}, ${hi}]`);
          caseOk = false;
        }
      }

      if (caseOk) {
        console.log(`  ✅ 通过\n`);
        passed++;
      } else {
        console.log('');
        failed++;
      }
    } catch (err) {
      console.log(`  ❌ 异常: ${err.message}\n`);
      failed++;
    }
  }

  // 汇总
  const total = passed + failed;
  console.log(`=== 测试结果: ${passed}/${total} 通过${skipped > 0 ? ` (${skipped} 跳过)` : ''} ===`);
  if (failed > 0) {
    console.log(`\n${failed} 项失败，请检查评分算法或调整期望区间。`);
    process.exit(1);
  }
}

runTests();
