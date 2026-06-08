/**
 * YIN 基频估计算法（优化版）
 *
 * 参考：De Cheveigné, A., & Kawahara, H. (2002).
 *
 * 优化策略：
 *   - 自适应帧/跳大小以匹配采样率
 *   - 早停：找到第一个有效谷值后立即返回
 *   - 小帧场景跳过不必要的 τ 范围
 */

const DEFAULT_FRAME_SIZE = 2048;
const DEFAULT_HOP_SIZE = 512;
const YIN_THRESHOLD = 0.15;
const MIN_F0 = 80;
const MAX_F0 = 800;

/**
 * 对整段音频做逐帧 F0 估计
 * @param {Float64Array} samples  归一化音频采样
 * @param {number} sampleRate     采样率
 * @param {object}  opts          可选参数 { frameSize, hopSize, threshold }
 * @returns {Array<{f0: number, voiced: boolean, time: number}>}
 */
function estimateF0(samples, sampleRate, opts = {}) {
  // 自适应帧长（~46ms），跳长 ~32ms（加宽以减少帧数，缓解云函数超时）
  const frameSize = opts.frameSize || roundToPowerOf2(sampleRate * 0.046);
  const hopSize = opts.hopSize || Math.floor(sampleRate * 0.023);
  const threshold = opts.threshold || YIN_THRESHOLD;
  const minPeriod = Math.floor(sampleRate / MAX_F0);
  const maxPeriod = Math.min(Math.floor(sampleRate / MIN_F0), Math.floor(frameSize / 2));

  const numFrames = Math.floor((samples.length - frameSize) / hopSize) + 1;
  if (numFrames <= 0) return [];

  const frames = [];

  for (let i = 0; i < numFrames; i++) {
    const offset = i * hopSize;
    if (offset + frameSize > samples.length) break;
    const result = yinFrame(samples, offset, frameSize, sampleRate, minPeriod, maxPeriod, threshold);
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
 * 单帧 YIN 计算（优化版：避免 slice 拷贝，直接在原数组上操作）
 */
function yinFrame(samples, offset, N, sampleRate, minPeriod, maxPeriod, threshold) {
  // 安全截断：确保不超出数组范围
  const totalLen = samples.length;
  if (offset >= totalLen) return { f0: 0, voiced: false, confidence: 0 };
  N = Math.min(N, totalLen - offset);
  if (N < 64) return { f0: 0, voiced: false, confidence: 0 };
  const maxTau = Math.min(maxPeriod, Math.floor(N / 2));

  // 先算 RMS 快速排除静音帧
  let rms = 0;
  for (let j = offset; j < offset + N; j++) {
    rms += samples[j] * samples[j];
  }
  rms = Math.sqrt(rms / N);
  if (rms < 0.003) {
    return { f0: 0, voiced: false, confidence: 0 };
  }

  // Step 1: 差分函数 d(τ) = Σ (x_j - x_{j+τ})²
  const d = new Float64Array(maxTau + 1);
  d[0] = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    const limit = offset + N - tau;
    for (let j = offset; j < limit; j++) {
      const diff = samples[j] - samples[j + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }

  // Step 2: 累积均值归一化
  let runningSum = 0;
  let bestTau = -1;
  let bestVal = Infinity;

  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += d[tau];
    const dPrime = runningSum > 0 ? d[tau] * tau / runningSum : 1;

    if (tau >= minPeriod && dPrime < threshold) {
      // 找局部最小值
      let localMin = tau;
      while (tau + 1 <= maxTau) {
        runningSum += d[tau + 1];
        const nextPrime = runningSum > 0 ? d[tau + 1] * (tau + 1) / runningSum : 1;
        if (nextPrime < dPrime) {
          tau++;
          localMin = tau;
        } else {
          break;
        }
      }
      bestTau = localMin;
      break;
    }
  }

  if (bestTau < 0) {
    return { f0: 0, voiced: false, confidence: 0 };
  }

  // Step 3: 抛物线插值
  const d0 = bestTau > 0 ? d[bestTau] : d[1];
  // Recalculate dPrime at bestTau for interpolation
  let sumD = 0;
  for (let t = 1; t <= bestTau; t++) sumD += d[t];
  const dpAt = sumD > 0 ? d[bestTau] * bestTau / sumD : 1;

  let sumDm1 = 0;
  for (let t = 1; t <= bestTau - 1; t++) sumDm1 += d[t];
  const dm1 = bestTau > 1 && sumDm1 > 0 ? d[bestTau - 1] * (bestTau - 1) / sumDm1 : dpAt * 2;

  let sumDp1 = 0;
  for (let t = 1; t <= bestTau + 1; t++) sumDp1 += d[t];
  const dp1 = bestTau < maxTau && sumDp1 > 0 ? d[bestTau + 1] * (bestTau + 1) / sumDp1 : dpAt * 2;

  const denom = dm1 + dp1 - 2 * dpAt;
  const betterTau = denom !== 0 ? bestTau + (dm1 - dp1) / (2 * denom) : bestTau;

  const f0 = sampleRate / betterTau;

  if (f0 < MIN_F0 || f0 > MAX_F0) {
    return { f0: 0, voiced: false, confidence: 0 };
  }

  const confidence = Math.min(1, Math.max(0, 1 - dpAt / threshold));

  return { f0, voiced: true, confidence };
}

function roundToPowerOf2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

module.exports = { estimateF0 };
