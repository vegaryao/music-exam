/**
 * YIN 基频估计算法（纯 JS 实现）
 *
 * 参考：De Cheveigné, A., & Kawahara, H. (2002).
 *      "YIN, a fundamental frequency estimator for speech and music."
 *
 * 输入：PCM 采样（Float64Array，归一化到 [-1,1]）、采样率
 * 输出：{ f0: Hz, voiced: boolean, confidence: 0-1 } 逐帧
 */

const DEFAULT_FRAME_SIZE = 2048;   // ~46ms @ 44100Hz
const DEFAULT_HOP_SIZE = 512;      // ~11.6ms @ 44100Hz
const YIN_THRESHOLD = 0.15;        // 浊音判定阈值
const MIN_F0 = 60;                 // ~B2（低于考纲最低音 B3，但给余量）
const MAX_F0 = 800;                // ~G5（高于考纲最高音 E5）

/**
 * 主入口：对整段音频做逐帧 YIN 估计
 * @param {Float64Array} samples  归一化音频采样
 * @param {number} sampleRate     采样率
 * @param {object}  opts          可选参数
 * @returns {Array<{f0: number, voiced: boolean, time: number}>}
 */
function estimateF0(samples, sampleRate, opts = {}) {
  const frameSize = opts.frameSize || DEFAULT_FRAME_SIZE;
  const hopSize = opts.hopSize || DEFAULT_HOP_SIZE;
  const threshold = opts.threshold || YIN_THRESHOLD;
  const minPeriod = Math.floor(sampleRate / MAX_F0);
  const maxPeriod = Math.floor(sampleRate / MIN_F0);

  const numFrames = Math.floor((samples.length - frameSize) / hopSize) + 1;
  const frames = [];

  for (let i = 0; i < numFrames; i++) {
    const offset = i * hopSize;
    const frame = samples.slice(offset, offset + frameSize);
    const result = yinFrame(frame, sampleRate, minPeriod, maxPeriod, threshold);
    frames.push({
      f0: result.f0,
      voiced: result.voiced,
      confidence: result.confidence,
      time: offset / sampleRate,
    });
  }

  return frames;
}

/**
 * 单帧 YIN 计算
 */
function yinFrame(frame, sampleRate, minPeriod, maxPeriod, threshold) {
  const N = frame.length;
  const maxTau = Math.min(maxPeriod, Math.floor(N / 2));

  // Step 1: 计算差分函数 d(τ) = Σ (x_j - x_{j+τ})²
  const d = new Float64Array(maxTau + 1);
  d[0] = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let j = 0; j < N - tau; j++) {
      const diff = frame[j] - frame[j + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }

  // Step 2: 累积均值归一化差分
  // d'(τ) = d(τ) / [(1/τ) Σ_{j=1..τ} d(j)]
  const dPrime = new Float64Array(maxTau + 1);
  dPrime[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += d[tau];
    dPrime[tau] = d[tau] * tau / runningSum;
  }

  // Step 3: 找第一个低于阈值的谷值（绝对阈值）
  let tauEst = -1;
  for (let tau = minPeriod; tau <= maxTau; tau++) {
    if (dPrime[tau] < threshold) {
      // 在局部找更低的谷
      let minTau = tau;
      while (tau + 1 <= maxTau && dPrime[tau + 1] < dPrime[tau]) {
        tau++;
        minTau = tau;
      }
      tauEst = minTau;
      break;
    }
  }

  if (tauEst < 0) {
    // 未找到低于阈值的谷 → 清音帧
    return { f0: 0, voiced: false, confidence: 0 };
  }

  // Step 4: 抛物线插值精确定位
  const tau0 = tauEst;
  const d0 = dPrime[tau0];
  const dm1 = tau0 > 0 ? dPrime[tau0 - 1] : d0 * 2;
  const dp1 = tau0 < maxTau ? dPrime[tau0 + 1] : d0 * 2;

  const denom = dm1 + dp1 - 2 * d0;
  const betterTau = denom !== 0 ? tau0 + (dm1 - dp1) / (2 * denom) : tau0;

  const f0 = sampleRate / betterTau;

  // 检查是否在有效范围内
  if (f0 < MIN_F0 || f0 > MAX_F0) {
    return { f0: 0, voiced: false, confidence: 0 };
  }

  // 置信度：1 - d'(τ_est) / threshold
  const confidence = Math.min(1, Math.max(0, 1 - d0 / threshold));

  return { f0, voiced: true, confidence };
}

/**
 * 计算 RMS 能量（用于辅助清/浊音判断）
 */
function frameRms(frame) {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    sum += frame[i] * frame[i];
  }
  return Math.sqrt(sum / frame.length);
}

module.exports = { estimateF0, frameRms };
