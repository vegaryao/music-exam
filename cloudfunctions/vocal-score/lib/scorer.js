/**
 * 评分计算模块
 *
 * 根据 DTW 对齐结果，计算：
 * - pitchScore（音准分，0-100）
 * - rhythmScore（节奏分，0-100）
 * - overallScore（综合分 = 0.6×音准 + 0.4×节奏）
 * - grade（S/A/B/C/D）
 * - noteDetails（逐音明细）
 * - summary（评审总结文字）
 */

/**
 * 主评分函数
 *
 * @param {Array} refNotes    标准 Note 列表（来自 scoreSpec）
 * @param {Array} userNotes   用户 Note 列表
 * @param {Array} alignPath   DTW 对齐路径 [[refIdx, userIdx], ...]
 * @param {object} scoring    评分容差参数 { pitchToleranceCents, rhythmToleranceMs }
 * @returns {object} autoScore 完整评分结果
 */
function calculateScore(refNotes, userNotes, alignPath, scoring = {}) {
  const pitchTol = scoring.pitchToleranceCents || 50;
  const rhythmTol = scoring.rhythmToleranceMs || 120;

  if (!alignPath || alignPath.length === 0) {
    return emptyScore('未能对齐用户演唱与标准旋律');
  }

  const noteDetails = [];
  let totalPitchPoints = 0;
  let totalRhythmPoints = 0;
  let totalWeight = 0;
  const issues = [];

  // 收集对齐对
  const seenRefs = new Set();

  for (const [refIdx, userIdx] of alignPath) {
    if (seenRefs.has(refIdx)) continue; // 跳过重复匹配
    seenRefs.add(refIdx);

    const ref = refNotes[refIdx];
    const user = userNotes[userIdx];

    // 音高偏差（音分）= 100 × MIDI差值（MIDI已是对数域）
    const pitchCents = Math.round(100 * (user.pitchMidi - ref.pitchMidi));

    // 节奏偏差：比较用户实际时长与标准时长（用比率避免整体速度差异导致全线扣分）
    const userDur = (user.endMs - user.startMs) || 0;
    const refDur = (ref.endMs - ref.startMs) || 1;
    const durRatio = refDur > 0 ? userDur / refDur : 1;
    // 将比率偏差转为等效时长偏差（ms），便于沿用现有评分公式
    const rhythmMs = refDur > 0 ? Math.round(Math.abs(durRatio - 1) * refDur) : 0;

    // 时值权重（时值越长越重要）
    const weight = ref.durationBeats || 1;

    // 音准分
    let pitchPoints;
    const absCents = Math.abs(pitchCents);
    if (absCents <= pitchTol) {
      pitchPoints = 100;
    } else {
      // 超出容差后每音分扣 2 分，最低 0
      pitchPoints = Math.max(0, 100 - 2 * (absCents - pitchTol));
    }

    // 节奏分
    let rhythmPoints;
    const absMs = Math.abs(rhythmMs);
    if (absMs <= rhythmTol) {
      rhythmPoints = 100;
    } else {
      // 超出容差后每 10ms 扣 1 分，最低 0
      rhythmPoints = Math.max(0, 100 - 0.1 * (absMs - rhythmTol));
    }

    // 检测问题
    if (absCents > pitchTol) {
      const dir = pitchCents > 0 ? '偏高' : '偏低';
      if (absCents > 100) issues.push(`第${refIdx + 1}音${dir}(${Math.abs(pitchCents)}音分)`);
    }
    if (rhythmMs > rhythmTol * 1.5) {
      const dir = durRatio > 1 ? '偏长' : '偏短';
      issues.push(`第${refIdx + 1}音时值${dir}(${rhythmMs}ms)`);
    }

    const detectedPitch = midiToPitch(user.pitchMidi);

    noteDetails.push({
      index: refIdx,
      refPitch: ref.pitch,
      refMidi: Math.round(ref.pitchMidi * 10) / 10,
      detectedPitch,
      detectedMidi: Math.round(user.pitchMidi * 10) / 10,
      pitchCents,
      rhythmMs,
      pitchPoints: Math.round(pitchPoints),
      rhythmPoints: Math.round(rhythmPoints),
    });

    totalPitchPoints += pitchPoints * weight;
    totalRhythmPoints += rhythmPoints * weight;
    totalWeight += weight;
  }

  // 加权平均
  const pitchScore = totalWeight > 0 ? Math.round(totalPitchPoints / totalWeight) : 0;
  const rhythmScore = totalWeight > 0 ? Math.round(totalRhythmPoints / totalWeight) : 0;

  // 综合分
  const overallScore = Math.round(0.6 * pitchScore + 0.4 * rhythmScore);

  // 等级
  const grade = scoreToGrade(overallScore);

  // 总结文字
  const summary = buildSummary(overallScore, grade, pitchScore, rhythmScore, issues);

  return {
    pitchScore,
    rhythmScore,
    overallScore,
    grade,
    summary,
    noteDetails: noteDetails.sort((a, b) => a.index - b.index),
  };
}

/**
 * 综合分 → 等级
 */
function scoreToGrade(score) {
  if (score >= 95) return 'S';
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

/**
 * 构建评审总结
 */
function buildSummary(overallScore, grade, pitchScore, rhythmScore, issues) {
  const gradeText = { S: '优秀', A: '良好', B: '合格', C: '需加强', D: '需继续练习' };
  let text = `综合评定 ${gradeText[grade]}。音准 ${pitchScore} 分，节奏 ${rhythmScore} 分。`;

  if (issues.length > 0) {
    const top = issues.slice(0, 5);
    text += `主要问题：${top.join('；')}`;
    if (issues.length > 5) text += `等 ${issues.length} 处偏差`;
    text += '。';
  } else if (overallScore >= 90) {
    text += '演唱准确度高，非常棒！';
  }

  return text;
}

function emptyScore(reason) {
  return {
    pitchScore: 0,
    rhythmScore: 0,
    overallScore: 0,
    grade: 'D',
    summary: reason,
    noteDetails: [],
  };
}

/**
 * MIDI 值 → 音名
 */
function midiToPitch(midiNum) {
  const noteNames = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const rounded = Math.round(midiNum);
  const octave = Math.floor(rounded / 12) - 1;
  const name = noteNames[((rounded % 12) + 12) % 12];
  return `${name}${octave}`;
}

module.exports = { calculateScore };
