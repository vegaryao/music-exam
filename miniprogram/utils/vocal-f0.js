/**
 * 实时 F0 检测（简化自相关法，适合录音回调实时运行）
 *
 * 输入：ArrayBuffer（PCM 16-bit 单声道帧）
 * 输出：{ f0: Hz, midi: number, voiced: boolean } | null
 */

const SAMPLE_RATE = 44100;
const MIN_F0 = 60;   // B2
const MAX_F0 = 800;  // G5 以上

/**
 * 从 ArrayBuffer 帧检测基频
 * @param {ArrayBuffer} frameBuffer PCM 采样数据
 * @returns {{f0: number, midi: number, voiced: boolean}|null}
 */
function detectF0(frameBuffer) {
  const samples = new Int16Array(frameBuffer);
  const N = samples.length;
  if (N < 512) return null;

  // 计算 RMS 能量判断是否有声音
  let rms = 0;
  for (let i = 0; i < N; i++) rms += (samples[i] / 32768) ** 2;
  rms = Math.sqrt(rms / N);

  if (rms < 0.005) {
    return { f0: 0, midi: 0, voiced: false };
  }

  // 自相关法
  const minLag = Math.floor(SAMPLE_RATE / MAX_F0); // ~55
  const maxLag = Math.floor(SAMPLE_RATE / MIN_F0); // ~735

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    // 只算前半部分以节省计算量
    const limit = N - lag;
    for (let i = 0; i < limit; i++) {
      sum += (samples[i] / 32768) * (samples[i + lag] / 32768);
    }
    const corr = sum / limit;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  if (bestCorr < 0.1 || bestLag < 0) {
    return { f0: 0, midi: 0, voiced: false };
  }

  const f0 = SAMPLE_RATE / bestLag;
  if (f0 < MIN_F0 || f0 > MAX_F0) {
    return { f0: 0, midi: 0, voiced: false };
  }

  const midi = 69 + 12 * Math.log2(f0 / 440);

  return { f0: Math.round(f0 * 10) / 10, midi: Math.round(midi * 10) / 10, voiced: true };
}

module.exports = { detectF0 };
