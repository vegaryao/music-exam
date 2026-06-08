/**
 * 评分计算模块 v2.0
 *
 * 根据 DTW 对齐结果，计算：
 * - pitchScore（音准分，0-100）
 * - rhythmScore（节奏分 = 起音50% + 时值50%）
 * - overallScore（综合分 = 0.6×音准 + 0.4×节奏）
 * - grade（S/A/B/C/D）
 * - noteDetails（逐音明细，含漏音标记）
 * - summary（评审总结文字）
 *
 * v2.0 变更：
 * - 节奏分拆为起音偏差 + 时值偏差双指标
 * - 全局 tempo 校正避免整体拖慢全线扣分
 * - 漏音/多音 coverage 扣分
 */

/**
 * 估计用户整体演唱速度与标准速度的比率
 * 取对齐对时值比率的中位数，避免个别音符偏差干扰
 */
function estimateTempoScale(refNotes, userNotes, alignPath) {
  const ratios = [];
  const seenRefs = new Set();

  for (const [refIdx, userIdx] of alignPath) {
    if (seenRefs.has(refIdx)) continue;
    seenRefs.add(refIdx);

    const ref = refNotes[refIdx];
    const user = userNotes[userIdx];
    const refDur = (ref.endMs - ref.startMs) || 1;
    const userDur = (user.endMs - user.startMs) || 0;

    if (refDur > 100 && userDur > 100) {
      ratios.push(userDur / refDur);
    }
  }

  if (ratios.length < 3) return 1.0;

  const sorted = ratios.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * 单项容差评分：偏差在容差内得满分，超出后线性扣分到底
 */
function scoreDimension(deviation, tolerance, penaltyPerUnit) {
  if (deviation <= tolerance) return 100;
  return Math.max(0, 100 - penaltyPerUnit * (deviation - tolerance));
}

/**
 * 主评分函数
 *
 * @param {Array} refNotes    标准 Note 列表（来自 scoreSpec）
 * @param {Array} userNotes   用户 Note 列表
 * @param {Array} alignPath   DTW 对齐路径 [[refIdx, userIdx], ...]
 * @param {object} scoring    评分容差参数
 * @returns {object} autoScore 完整评分结果
 */
function calculateScore(refNotes, userNotes, alignPath, scoring = {}) {
  // 容差参数
  const pitchTol = scoring.pitchToleranceCents || 35;
  const onsetTol = scoring.rhythmOnsetToleranceMs || 200;
  const durTol = scoring.rhythmDurToleranceMs || 350;

  // 评分权重
  const onsetWeight = scoring.rhythmOnsetWeight || 0.5;    // 节奏内起音 vs 时值权重
  const pitchWeight = scoring.pitchWeight || 0.65;          // 综合分中音准权重
  const rhythmWeight = scoring.rhythmWeight || 0.35;        // 综合分中节奏权重
  const coveragePenalty = scoring.coveragePenalty !== undefined ? scoring.coveragePenalty : true;

  if (!alignPath || alignPath.length === 0) {
    return emptyScore('未能对齐用户演唱与标准旋律');
  }

  // 全局 tempo 校正
  const tempoScale = estimateTempoScale(refNotes, userNotes, alignPath);

  const noteDetails = [];
  let totalPitchPoints = 0;
  let totalRhythmPoints = 0;
  let totalWeight = 0;
  const issues = [];
  const seenRefs = new Set();

  for (const [refIdx, userIdx] of alignPath) {
    if (seenRefs.has(refIdx)) continue;
    seenRefs.add(refIdx);

    const ref = refNotes[refIdx];
    const user = userNotes[userIdx];

    // 音高偏差（音分）
    const pitchCents = Math.round(100 * (user.pitchMidi - ref.pitchMidi));

    // 起音偏差（经 tempo 校正）
    const rawOnsetMs = Math.abs(user.startMs - ref.startMs);
    const onsetMs = tempoScale > 0 ? Math.round(rawOnsetMs / tempoScale) : rawOnsetMs;

    // 时值偏差（绝对值）
    const userDur = (user.endMs - user.startMs) || 0;
    const refDur = (ref.endMs - ref.startMs) || 1;
    const durMs = Math.round(Math.abs(userDur - refDur));

    const weight = ref.durationBeats || 1;

    // 音准分：超出容差每音分扣 2 分
    const pitchPoints = scoreDimension(Math.abs(pitchCents), pitchTol, 2);

    // 节奏分：起音 + 时值加权
    const onsetPoints = scoreDimension(onsetMs, onsetTol, 0.33);
    const durPoints = scoreDimension(durMs, durTol, 0.33);
    const rhythmPoints = Math.round(onsetWeight * onsetPoints + (1 - onsetWeight) * durPoints);

    // 检测问题
    if (Math.abs(pitchCents) > pitchTol) {
      const dir = pitchCents > 0 ? '偏高' : '偏低';
      if (Math.abs(pitchCents) > 100) {
        issues.push(`第${refIdx + 1}音${dir}(${Math.abs(pitchCents)}音分)`);
      }
    }
    if (onsetMs > onsetTol * 1.5) {
      const dir = user.startMs > ref.startMs ? '偏晚' : '抢拍';
      issues.push(`第${refIdx + 1}音${dir}(${onsetMs}ms)`);
    }
    if (durMs > durTol * 1.5) {
      const dir = userDur > refDur ? '偏长' : '偏短';
      issues.push(`第${refIdx + 1}音时值${dir}(${durMs}ms)`);
    }

    noteDetails.push({
      index: refIdx,
      refPitch: ref.pitch,
      refMidi: Math.round(ref.pitchMidi * 10) / 10,
      refStartMs: ref.startMs,
      refEndMs: ref.endMs,
      detectedPitch: midiToPitch(user.pitchMidi),
      detectedMidi: Math.round(user.pitchMidi * 10) / 10,
      userStartMs: user.startMs,
      userEndMs: user.endMs,
      pitchCents,
      onsetMs,
      durMs,
      pitchPoints: Math.round(pitchPoints),
      rhythmPoints: Math.round(rhythmPoints),
    });

    totalPitchPoints += pitchPoints * weight;
    totalRhythmPoints += rhythmPoints * weight;
    totalWeight += weight;
  }

  // 覆盖率
  const coverage = refNotes.length > 0 ? seenRefs.size / refNotes.length : 0;

  // 标记未匹配的标准音（漏音）
  for (let i = 0; i < refNotes.length; i++) {
    if (!seenRefs.has(i)) {
      noteDetails.push({
        index: i,
        refPitch: refNotes[i].pitch,
        refMidi: Math.round(refNotes[i].pitchMidi * 10) / 10,
        refStartMs: refNotes[i].startMs,
        refEndMs: refNotes[i].endMs,
        detectedPitch: '(未唱)',
        detectedMidi: null,
        userStartMs: null,
        userEndMs: null,
        pitchCents: null,
        onsetMs: null,
        durMs: null,
        pitchPoints: 0,
        rhythmPoints: 0,
        missed: true,
      });
    }
  }

  // 标记多余的用户音（未匹配到标准音）
  const matchedUserIdx = new Set(alignPath.map(([, u]) => u));
  for (let i = 0; i < userNotes.length; i++) {
    if (!matchedUserIdx.has(i)) {
      noteDetails.push({
        index: -1,
        refPitch: '(多余音)',
        refMidi: null,
        detectedPitch: midiToPitch(userNotes[i].pitchMidi),
        detectedMidi: Math.round(userNotes[i].pitchMidi * 10) / 10,
        pitchCents: null,
        onsetMs: userNotes[i].startMs,
        durMs: null,
        pitchPoints: 0,
        rhythmPoints: 0,
        extra: true,
      });
    }
  }

  // 加权平均 × 覆盖率
  let rawPitchScore = totalWeight > 0 ? Math.round(totalPitchPoints / totalWeight) : 0;
  let rawRhythmScore = totalWeight > 0 ? Math.round(totalRhythmPoints / totalWeight) : 0;

  let pitchScore, rhythmScore;
  if (coveragePenalty) {
    pitchScore = Math.round(rawPitchScore * coverage);
    rhythmScore = Math.round(rawRhythmScore * coverage);
  } else {
    pitchScore = rawPitchScore;
    rhythmScore = rawRhythmScore;
  }

  // 综合分（可配权重）
  const overallScore = Math.round(pitchWeight * pitchScore + rhythmWeight * rhythmScore);

  // 等级
  const grade = scoreToGrade(overallScore);

  // 总结
  const summary = buildSummary(overallScore, grade, pitchScore, rhythmScore, coverage, issues);

  const result = {
    pitchScore,
    rhythmScore,
    overallScore,
    grade,
    coverage: Math.round(coverage * 100),
    summary,
    noteDetails: noteDetails.sort((a, b) => {
      if (a.extra && !b.extra) return 1;
      if (!a.extra && b.extra) return -1;
      return a.index - b.index;
    }),
    scoringVersion: '2.0',
  };

  return result;
}

function scoreToGrade(score) {
  if (score >= 95) return 'S';
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

function buildSummary(overallScore, grade, pitchScore, rhythmScore, coverage, issues) {
  const gradeText = { S: '优秀', A: '良好', B: '合格', C: '需加强', D: '需继续练习' };
  let text = `综合评定 ${gradeText[grade]}。音准 ${pitchScore} 分，节奏 ${rhythmScore} 分`;

  if (coverage < 1) {
    const missed = Math.round((1 - coverage) * 100);
    text += `，完整度 ${Math.round(coverage * 100)}%（漏唱约 ${missed}%）`;
  }
  text += '。';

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
    coverage: 0,
    summary: reason,
    noteDetails: [],
    scoringVersion: '2.0',
  };
}

function midiToPitch(midiNum) {
  const noteNames = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const rounded = Math.round(midiNum);
  const octave = Math.floor(rounded / 12) - 1;
  const name = noteNames[((rounded % 12) + 12) % 12];
  return `${name}${octave}`;
}

module.exports = { calculateScore };
