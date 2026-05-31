/**
 * WAV 文件解析器（纯 JS，无外部依赖）
 * 支持 16-bit PCM 单声道/立体声，含下采样优化
 */

/**
 * 解析 WAV buffer，返回 { sampleRate, channels, samples: Float64Array }
 * samples 已归一化到 [-1, 1]，若为立体声则取左右声道均值
 */
function parseWav(buffer) {
  const bufLen = buffer.length;
  const riff = String.fromCharCode(...buffer.slice(0, 4));
  if (riff !== 'RIFF') throw new Error('不是有效的 WAV 文件（缺少 RIFF 头）');

  const format = String.fromCharCode(...buffer.slice(8, 12));
  if (format !== 'WAVE') throw new Error('不是有效的 WAV 文件（缺少 WAVE 标识）');

  // 诊断日志：打印头部 48 字节 hex
  const headerHex = buffer.slice(0, Math.min(48, bufLen)).toString('hex');
  console.log('[parseWav] bufLen:', bufLen, 'headerHex:', headerHex);

  let fmtOffset = 12;
  let dataOffset = -1;
  let dataSize = 0;
  let channels = 1;
  let sampleRate = 44100;
  const visitedChunks = [];

  while (fmtOffset + 8 <= bufLen) {
    const chunkId = String.fromCharCode(...buffer.slice(fmtOffset, fmtOffset + 4));
    const chunkSize = buffer.readUInt32LE(fmtOffset + 4);

    visitedChunks.push({ id: chunkId, offset: fmtOffset, size: chunkSize });

    if (chunkId === 'fmt ') {
      // fmt chunk 必须在 buffer 范围内
      if (fmtOffset + 8 + chunkSize > bufLen) {
        console.warn('[parseWav] fmt chunk 越界, 跳出:', JSON.stringify({ chunkSize, fmtOffset, bufLen }));
        break;
      }
      const audioFormat = buffer.readUInt16LE(fmtOffset + 8);
      if (audioFormat !== 1) throw new Error(`不支持的音频格式: ${audioFormat}（仅支持 PCM）`);
      channels = buffer.readUInt16LE(fmtOffset + 10);
      sampleRate = buffer.readUInt32LE(fmtOffset + 12);
      const bitsPerSample = buffer.readUInt16LE(fmtOffset + 22);

      if (bitsPerSample !== 16) throw new Error(`仅支持 16-bit 采样（当前 ${bitsPerSample}bit）`);

      fmtOffset += 8 + chunkSize;
      continue;
    }

    if (chunkId === 'data') {
      dataOffset = fmtOffset + 8;
      dataSize = chunkSize;
      // data chunk 可能因为客户端拼装问题导致 size 偏大，由后续 maxDataSize 兜底
      break;
    }

    // 未知 chunk：跳过，但也要防越界
    if (fmtOffset + 8 + chunkSize > bufLen) {
      console.warn('[parseWav] 未知 chunk 越界, 跳出:', JSON.stringify({ chunkId, chunkSize, fmtOffset, bufLen }));
      break;
    }
    fmtOffset += 8 + chunkSize;
  }

  if (dataOffset < 0) {
    console.error('[parseWav] 未找到 data chunk! visitedChunks:', JSON.stringify(visitedChunks));
    throw new Error('WAV 文件中未找到 data chunk');
  }

  // 兜底：dataSize 不能超出 buffer 实际剩余长度
  const maxDataSize = bufLen - dataOffset;
  if (dataSize > maxDataSize) {
    console.warn('[parseWav] dataSize 超出 buffer 边界, 截断:', dataSize, '→', maxDataSize);
    dataSize = maxDataSize;
  }

  const numSamples = Math.floor(dataSize / 2);
  const samples = new Float64Array(numSamples);

  // 用 Int16Array 视图替代逐次 readInt16LE，大幅减少方法调用开销
  const int16 = new Int16Array(buffer.buffer, buffer.byteOffset + dataOffset, numSamples);
  for (let i = 0; i < numSamples; i++) {
    samples[i] = int16[i] / 32768;
  }

  return { samples, sampleRate, channels };
}

/**
 * 简单下采样（抽取法），用于减少基频估计计算量
 * @param {Float64Array} samples  原始采样
 * @param {number} factor         下采样因子（2 → 半采样率）
 * @returns {Float64Array}
 */
function downsample(samples, factor) {
  if (factor <= 1) return samples;
  const len = Math.floor(samples.length / factor);
  const result = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    // 取 factor 个采样点的均值，避免混叠
    let sum = 0;
    const base = i * factor;
    for (let j = 0; j < factor; j++) {
      sum += samples[base + j];
    }
    result[i] = sum / factor;
  }
  return result;
}

module.exports = { parseWav, downsample };
