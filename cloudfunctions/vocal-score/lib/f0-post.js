/**
 * F0 后处理：中值滤波 + 帧级八度纠错
 *
 * 中值滤波：滑动窗口取中位数，去除野点。
 * 帧级八度纠错：检测单帧 2×/0.5× 跳变并修正（YIN 倍周期误锁），
 *   基于本地前后帧中位音高判断，无需参考音轨。
 */

const MIN_F0 = 80;
const MAX_F0 = 800;

/**
 * 中值滤波：对 F0 序列做滑动窗口中值平滑
 * @param {Array} frames    YIN 帧序列 [{f0, voiced, time, confidence}]
 * @param {number} windowSize  窗口大小（默认 5，即前后各 2 帧）
 * @returns {Array} 新帧数组（不修改原数组）
 */
function medianFilter(frames, windowSize = 5) {
  if (!frames || frames.length < 3) return frames;
  const half = Math.floor(windowSize / 2);
  const result = new Array(frames.length);

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!frame.voiced || frame.f0 <= 0) {
      result[i] = { ...frame };
      continue;
    }

    // 取窗口内所有浊音帧的 F0
    const windowF0s = [];
    for (let j = i - half; j <= i + half; j++) {
      if (j < 0 || j >= frames.length) continue;
      const f = frames[j];
      if (f.voiced && f.f0 > 0) windowF0s.push(f.f0);
    }

    if (windowF0s.length === 0) {
      result[i] = { ...frame };
      continue;
    }

    // 中位数
    windowF0s.sort((a, b) => a - b);
    const median = windowF0s[Math.floor(windowF0s.length / 2)];

    // 如果当前帧偏离中位数超过半个八度，替换
    const ratio = frame.f0 / median;
    if (ratio > 1.5 || ratio < 0.67) {
      result[i] = { ...frame, f0: median, medianFiltered: true };
    } else {
      result[i] = { ...frame };
    }
  }

  return result;
}

/**
 * 帧级八度纠错：检测 2×/0.5× 跳变并修正
 *
 * 对每帧计算本地邻域（前后最多 N 个浊音帧）的中位 F0，
 * 若当前帧 ±12 半音后更靠近邻域中位，则自动纠正。
 *
 * @param {Array} frames  F0 帧序列（已做中值滤波更佳）
 * @param {number} lookRange  前后搜索范围（帧数，默认 8）
 * @returns {Array} 新帧数组
 */
function correctOctaveFrames(frames, lookRange = 8) {
  if (!frames || frames.length < 3) return frames;
  const result = new Array(frames.length);

  // 预计算所有浊音帧的 MIDI 值
  const midiValues = new Array(frames.length);
  for (let i = 0; i < frames.length; i++) {
    if (frames[i].voiced && frames[i].f0 > 0) {
      midiValues[i] = f0ToMidi(frames[i].f0);
    } else {
      midiValues[i] = null;
    }
  }

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!frame.voiced || frame.f0 <= 0) {
      result[i] = { ...frame };
      continue;
    }

    const midi = midiValues[i];
    if (midi === null) {
      result[i] = { ...frame };
      continue;
    }

    // 收集邻域浊音帧的 MIDI
    const contextMid = [];
    for (let j = i - lookRange; j <= i + lookRange; j++) {
      if (j < 0 || j >= frames.length || j === i) continue;
      if (midiValues[j] !== null) contextMid.push(midiValues[j]);
    }

    if (contextMid.length < 3) {
      result[i] = { ...frame };
      continue;
    }

    // 邻域中位 MIDI
    contextMid.sort((a, b) => a - b);
    const medianMidi = contextMid[Math.floor(contextMid.length / 2)];

    // 计算三种情况的偏差
    const diff0 = Math.abs(midi - medianMidi);
    const diffUp = Math.abs(midi + 12 - medianMidi);    // 当前偏低八度
    const diffDown = Math.abs(midi - 12 - medianMidi);  // 当前偏高八度

    // 需要半音差 < 4 才算"纠正后合理"
    if (diffUp < diff0 && diffUp < diffDown && diffUp < 4) {
      const newF0 = frame.f0 * 2;
      if (newF0 >= MIN_F0 && newF0 <= MAX_F0) {
        result[i] = { ...frame, f0: newF0, octaveFixed: 'up' };
        continue;
      }
    }

    if (diffDown < diff0 && diffDown < diffUp && diffDown < 4) {
      const newF0 = frame.f0 * 0.5;
      if (newF0 >= MIN_F0 && newF0 <= MAX_F0) {
        result[i] = { ...frame, f0: newF0, octaveFixed: 'down' };
        continue;
      }
    }

    result[i] = { ...frame };
  }

  return result;
}

function f0ToMidi(f0) {
  return 69 + 12 * Math.log2(f0 / 440);
}

module.exports = { medianFilter, correctOctaveFrames };
