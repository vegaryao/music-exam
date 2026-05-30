/**
 * 生成标准音 a¹ = 440Hz 参考音频 WAV
 *
 * 用法：node tools/generate-vocal-audio.js
 * 输出：data/a1-440.wav（2 秒，16-bit PCM，44.1kHz 单声道）
 *
 * 在视唱练习开始前播放，帮助学生找到音高参考。
 * 本脚本生成纯正弦波；可替换为真实钢琴/音叉录音。
 */

const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 44100;
const FREQ = 440;        // a¹ = 440Hz
const DURATION_SEC = 2.0;
const AMPLITUDE = 0.8;   // 80% 音量，避免削波
const BITS_PER_SAMPLE = 16;

const numSamples = Math.floor(SAMPLE_RATE * DURATION_SEC);
const dataSize = numSamples * (BITS_PER_SAMPLE / 8);
const fileSize = 44 + dataSize;

const buf = Buffer.alloc(fileSize);

// RIFF header
buf.write('RIFF', 0);
buf.writeUInt32LE(fileSize - 8, 4);
buf.write('WAVE', 8);

// fmt chunk
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);          // chunk size
buf.writeUInt16LE(1, 20);           // PCM
buf.writeUInt16LE(1, 22);           // mono
buf.writeUInt32LE(SAMPLE_RATE, 24);
buf.writeUInt32LE(SAMPLE_RATE * (BITS_PER_SAMPLE / 8), 28);  // byte rate
buf.writeUInt16LE(BITS_PER_SAMPLE / 8, 32);  // block align
buf.writeUInt16LE(BITS_PER_SAMPLE, 34);

// data chunk
buf.write('data', 36);
buf.writeUInt32LE(dataSize, 40);

// 写入正弦波采样
for (let i = 0; i < numSamples; i++) {
  const t = i / SAMPLE_RATE;
  const fadeIn = Math.min(1, t / 0.02);          // 20ms fade-in 防爆音
  const fadeOut = Math.min(1, (DURATION_SEC - t) / 0.05); // 50ms fade-out
  const sample = AMPLITUDE * fadeIn * fadeOut * Math.sin(2 * Math.PI * FREQ * t);
  const intSample = Math.round(sample * 32767);
  buf.writeInt16LE(intSample, 44 + i * 2);
}

const outPath = path.join(__dirname, '..', 'data', 'a1-440.wav');
fs.writeFileSync(outPath, buf);
console.log(`标准音 a¹ WAV 已生成：${outPath}`);
console.log(`  频率: ${FREQ}Hz, 时长: ${DURATION_SEC}s, 采样率: ${SAMPLE_RATE}Hz`);
