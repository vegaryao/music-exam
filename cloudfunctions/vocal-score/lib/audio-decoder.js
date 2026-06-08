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
    throw new Error(`MP3 解码失败且无降级方案: ${err.message}`);
  }
}

module.exports = { decodeAudio };
