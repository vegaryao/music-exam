/**
 * DTW（Dynamic Time Warping）对齐模块
 *
 * 将用户 Note 序列与标准 scoreSpec Note 序列做时间对齐，
 * 找出每个标准音对应的最佳用户音匹配。
 *
 * 距离度量结合音高差（音分）和时间差（ms），
 * 通过归一化权重平衡两项。权重可通过 options 配置。
 */

/**
 * DTW 对齐，返回最优路径
 *
 * @param {Array} refNotes    标准 Note 列表（来自 scoreSpec），含 pitchMidi, startMs, endMs
 * @param {Array} userNotes   用户 Note 列表，含 pitchMidi, startMs, endMs
 * @param {object} options    可选参数 { pitchWeight, timeWeight }
 * @returns {{ path: Array<[number,number]>, totalCost: number }}
 */
function dtwAlign(refNotes, userNotes, options = {}) {
  const n = refNotes.length;
  const m = userNotes.length;

  if (n === 0 || m === 0) {
    return { path: [], totalCost: Infinity };
  }

  const pitchWeight = options.dtwPitchWeight || 1.0;
  const timeWeight = options.dtwTimeWeight || 0.5;

  // 构建累积代价矩阵
  const dtw = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
  dtw[0][0] = 0;

  // 不允许跳过首尾：第一个/最后一个标准音必须匹配第一个/最后一个用户音
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = noteDistance(refNotes[i - 1], userNotes[j - 1], pitchWeight, timeWeight);
      const prev = Math.min(
        dtw[i - 1][j],     // 插入（用户多一个音）
        dtw[i][j - 1],     // 删除（用户少一个音）
        dtw[i - 1][j - 1]  // 匹配
      );
      dtw[i][j] = cost + prev;
    }
  }

  // 回溯最优路径
  const path = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    path.unshift([i - 1, j - 1]);
    const cost = noteDistance(refNotes[i - 1], userNotes[j - 1], pitchWeight, timeWeight);
    if (i > 0 && j > 0 && dtw[i][j] === cost + dtw[i - 1][j - 1]) {
      i--; j--;
    } else if (j > 0 && dtw[i][j] === cost + dtw[i][j - 1]) {
      j--;
    } else {
      i--;
    }
  }

  return { path, totalCost: dtw[n][m] };
}

/**
 * 两个 Note 之间的距离度量
 * 结合音高差（音分归一化）和时间差（毫秒归一化）
 */
function noteDistance(refNote, userNote, pitchWeight = 1.0, timeWeight = 0.5) {
  // 音高差（音分）= 100 × |MIDI差值|
  const pitchCents = Math.abs(100 * (userNote.pitchMidi - refNote.pitchMidi));

  // 时间差（ms）
  const timeDiff = Math.abs(userNote.startMs - refNote.startMs);

  // 八度错误惩罚：如果音高差接近 1200 音分（±200），大幅增加代价
  const centsModOctave = pitchCents % 1200;
  const isOctaveError = centsModOctave > 1000 || (centsModOctave < 200 && pitchCents > 1000);

  // 归一化：音分 / 100 * pitchWeight，时间 / 200ms * timeWeight
  let cost = pitchWeight * (pitchCents / 100) + timeWeight * (timeDiff / 200);

  if (isOctaveError) {
    cost += 10; // 八度错误的额外惩罚
  }

  return cost;
}

module.exports = { dtwAlign };
