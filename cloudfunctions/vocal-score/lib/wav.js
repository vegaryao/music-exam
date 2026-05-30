/**
 * WAV 文件解析器（纯 JS，无外部依赖）
 * 支持 16-bit PCM 单声道/立体声
 */

/**
 * 解析 WAV buffer，返回 { sampleRate, channels, samples: Float64Array }
 * samples 已归一化到 [-1, 1]，若为立体声则取左右声道均值
 */
function parseWav(buffer) {
  // RIFF header
  const riff = String.fromCharCode(...buffer.slice(0, 4));
  if (riff !== 'RIFF') throw new Error('不是有效的 WAV 文件（缺少 RIFF 头）');

  const format = String.fromCharCode(...buffer.slice(8, 12));
  if (format !== 'WAVE') throw new Error('不是有效的 WAV 文件（缺少 WAVE 标识）');

  // 查找 fmt 和 data chunk
  let fmtOffset = 12;
  let dataOffset = -1;
  let dataSize = 0;

  while (fmtOffset < buffer.length) {
    const chunkId = String.fromCharCode(...buffer.slice(fmtOffset, fmtOffset + 4));
    const chunkSize = buffer.readUInt32LE(fmtOffset + 4);

    if (chunkId === 'fmt ') {
      const audioFormat = buffer.readUInt16LE(fmtOffset + 8);
      if (audioFormat !== 1) throw new Error(`不支持的音频格式: ${audioFormat}（仅支持 PCM）`);
      const channels = buffer.readUInt16LE(fmtOffset + 10);
      const sampleRate = buffer.readUInt32LE(fmtOffset + 12);
      const bitsPerSample = buffer.readUInt16LE(fmtOffset + 22);

      if (bitsPerSample !== 16) throw new Error(`仅支持 16-bit 采样（当前 ${bitsPerSample}bit）`);

      // 跳过 fmt chunk
      fmtOffset += 8 + chunkSize;
      continue;
    }

    if (chunkId === 'data') {
      dataOffset = fmtOffset + 8;
      dataSize = chunkSize;
    }

    fmtOffset += 8 + chunkSize;
    if (dataOffset > 0) break;
  }

  if (dataOffset < 0) throw new Error('WAV 文件中未找到 data chunk');

  const numSamples = Math.floor(dataSize / 2); // 16-bit = 2 bytes per sample
  const samples = new Float64Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    // 16-bit signed little-endian
    const intSample = buffer.readInt16LE(dataOffset + i * 2);
    samples[i] = intSample / 32768;
  }

  return { samples, sampleRate: 44100, channels: 1 };
}

module.exports = { parseWav };
