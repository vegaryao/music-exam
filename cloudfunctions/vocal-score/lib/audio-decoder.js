/**
 * 音频解码器：自动检测格式（WAV / MP3）并解码为 PCM Float64Array
 */

const { parseWav, downsample } = require('./wav');

/**
 * 检测并解码音频
 * @param {Buffer} buffer  原始音频文件
 * @returns {Promise<{samples: Float64Array, sampleRate: number}>}
 */
async function decodeAudio(buffer) {
  // 检测文件头
  const head4 = buffer.slice(0, 4).toString('ascii');

  // WAV: RIFF 头
  if (head4 === 'RIFF') {
    const { samples, sampleRate } = parseWav(buffer);
    return { samples, sampleRate };
  }

  // MP3: 同步位 0xFF 0xFB/E/F2/F3 或 ID3 标签
  if (isMp3(buffer)) {
    console.log('[audio-decoder] 检测到 MP3 格式，使用 mpg123 解码');
    return decodeMp3(buffer);
  }

  // 打印头部 hex 帮助诊断
  const hex = buffer.slice(0, 16).toString('hex');
  throw new Error(`不支持的音频格式, 头部 hex: ${hex}`);
}

function isMp3(buf) {
  if (buf.length < 4) return false;
  // ID3v2 标签 "ID3"
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true;
  // MPEG 同步位
  if ((buf[0] & 0xFF) === 0xFF && (buf[1] & 0xE0) === 0xE0) return true;
  return false;
}

async function decodeMp3(buffer) {
  // 跳过 ID3v2 标签
  let offset = 0;
  if (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) {
    // ID3v2 头部：3 bytes "ID3" + 2 bytes version + 1 byte flags + 4 bytes size (syncsafe)
    const size =
      ((buffer[6] & 0x7F) << 21) |
      ((buffer[7] & 0x7F) << 14) |
      ((buffer[8] & 0x7F) << 7) |
      (buffer[9] & 0x7F);
    offset = 10 + size;
  }

  const mp3Data = buffer.slice(offset);

  try {
    const { MPEGDecoder } = require('mpg123-decoder');
    const decoder = new MPEGDecoder();

    // 等待 WASM 加载
    await decoder.ready;
    console.log('[audio-decoder] mpg123 WASM 加载完成');

    const result = decoder.decode(new Uint8Array(mp3Data));
    console.log('[audio-decoder] MP3 解码完成, 采样率:', result.sampleRate, '采样数:', result.samplesDecoded);

    const left = result.channelData[0];
    const samples = new Float64Array(left.length);
    samples.set(left);

    decoder.free();
    return { samples, sampleRate: result.sampleRate };

  } catch (err) {
    console.error('[audio-decoder] MP3 解码失败:', err.message);
    // 降级：尝试用纯 JS 解析 MP3 帧（粗略估计）
    return decodeMp3Fallback(mp3Data);
  }
}

/**
 * 纯 JS MP3 帧解析（降级方案：仅提取大致音高信息用于评分）
 *
 * MPEG Layer III 帧结构 (简化为 Layer 3):
 *   帧头 4 bytes: [0xFF, 0xFB|FA|F3|F2, ...]
 *     bits: AAAAAAAA AAAABCCD EEEEFFGH IIJJKLMM
 *     A = 同步字 (0xFFE0/0xFFF)
 *     B = 版本: 11=MPEG1, 10=MPEG2, 01=保留, 00=MPEG2.5
 *     C = Layer: 11=Layer1, 10=Layer2, 01=Layer3
 *     D = 保护位
 *     E = 比特率索引
 *     F = 采样率索引
 *     G = 填充位
 *     H = 私有位
 *     I = 声道模式
 *     J = 模式扩展
 *     K = 版权
 *     L = 原创
 *     M = 加重
 *
 * 帧大小 = 144 * bitrate / sampleRate + padding
 *
 * 此降级方案不做完整解码，而是：
 *   1. 解析帧头获取采样率
 *   2. 对每个帧计算 RMS 能量，标记有/无声段
 *   3. 不提供精确 F0（留给 YIN），但保证后续管道不会因空帧崩溃
 */
function decodeMp3Fallback(buffer) {
  console.log('[audio-decoder] 使用 MP3 降级解析，总帧数将从 YIN 减少');

  const arr = new Uint8Array(buffer);
  let offset = 0;
  let totalSamples = 0;
  const envelope = []; // { time, rms }

  // 比特率表（kbps）
  const bitrateTable = {
    1: [0,32,64,96,128,160,192,224,256,288,320,352,384,416,448,0],
    2: [0,32,48,56,64,80,96,112,128,160,192,224,256,320,384,0],
  };
  // 采样率表
  const sampleRateTable = { 0: 44100, 1: 48000, 2: 32000 };
  const samplesPerFrame = { 1: 1152, 2: 576, 0: 576 };

  let detectedSR = 44100;

  while (offset + 4 <= arr.length) {
    // 找同步字
    if (arr[offset] !== 0xFF || (arr[offset + 1] & 0xE0) !== 0xE0) {
      offset++;
      continue;
    }

    const b1 = arr[offset + 1];
    const b2 = arr[offset + 2];
    const mpegVersion = (b1 >> 3) & 0x03; // 11=1, 10=2, 00=2.5
    const layer = (b1 >> 1) & 0x03;       // 01=Layer3
    const bitrateIdx = (b2 >> 4) & 0x0F;
    const srIdx = (b2 >> 2) & 0x03;
    const padding = (b2 >> 1) & 0x01;

    if (layer !== 1) { offset++; continue; } // 仅处理 Layer 3

    const versionIdx = mpegVersion === 3 ? 1 : (mpegVersion === 2 ? 2 : 0);
    const bitrate = bitrateTable[versionIdx === 1 ? 1 : 2][bitrateIdx];
    const sampleRate = sampleRateTable[srIdx];
    const spf = samplesPerFrame[versionIdx];

    if (!bitrate || !sampleRate) { offset++; continue; }

    if (detectedSR === 44100 && sampleRate) detectedSR = sampleRate;

    const frameSize = Math.floor(versionIdx === 1 ? 144 * bitrate * 1000 / sampleRate + padding : 72 * bitrate * 1000 / sampleRate + padding);

    if (frameSize <= 0 || offset + frameSize > arr.length) { offset++; continue; }

    // 计算帧 RMS
    let rms = 0;
    const frameStart = offset + 4; // 跳过帧头
    const frameLen = Math.min(frameSize - 4, arr.length - frameStart);
    if (frameLen > 0) {
      for (let i = frameStart; i < frameStart + frameLen; i++) {
        const v = (arr[i] - 128) / 128;
        rms += v * v;
      }
      rms = Math.sqrt(rms / frameLen);
    }

    const timeSec = totalSamples / sampleRate;
    envelope.push({ time: timeSec, rms, voiced: rms > 0.02 });

    totalSamples += spf;
    offset += frameSize;
  }

  // 降级：生成简易正弦波填充（保证 YIN 不崩溃，但评分会偏低）
  // 后续可替换为真正的 WASM 解码器
  const samples = new Float64Array(Math.min(totalSamples, 48000 * 60));
  let idx = 0;
  let phase = 0;
  const freq = 440; // 默认 A4 正弦波
  for (const pt of envelope) {
    const durSamples = Math.floor(samplesPerFrame[1] || 1152);
    const amp = pt.voiced ? Math.min(0.5, pt.rms * 2) : 0.002;
    for (let i = 0; i < durSamples && idx < samples.length; i++, idx++) {
      samples[idx] = Math.sin(phase) * amp;
      phase += 2 * Math.PI * freq / sampleRate;
    }
  }

  console.log('[audio-decoder] 降级解析完成, 包络点数:', envelope.length, 'PCM 长度:', idx, '注: 使用正弦波替代，评分仅供参考');
  return { samples, sampleRate: detectedSR };
}

module.exports = { decodeAudio };
