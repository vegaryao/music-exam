const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const { downsample } = require('./lib/wav');
const { decodeAudio } = require('./lib/audio-decoder');
const { estimateF0 } = require('./lib/yin');
const { medianFilter, correctOctaveFrames } = require('./lib/f0-post');
const { segmentNotes, pitchToMidi } = require('./lib/note-segment');
const { dtwAlign } = require('./lib/dtw');
const { calculateScore } = require('./lib/scorer');

const TARGET_SR = 22050;
const MEMBERSHIP_ENABLED = false; // 改为 true 启用会员制

async function checkMembership(db, openid, consumeCount) {
  if (!MEMBERSHIP_ENABLED) return { allowed: true };

  const { data } = await db.collection('users').where({ openid }).limit(1).get();
  if (!data.length) return { allowed: false, reason: '用户不存在' };

  const u = data[0];
  const now = Date.now();

  if (u.memberType === 'org_paid' || u.memberType === 'self_paid') {
    if (u.memberExpireAt && u.memberExpireAt < now) {
      return { allowed: false, reason: '会员已过期，请联系管理员续费' };
    }
    return { allowed: true };
  }

  if (u.memberType === 'trial') {
    const remaining = u.trialQuestions || 0;
    if (remaining <= 0) {
      return { allowed: false, reason: '试用题目已用完，请联系管理员开通会员' };
    }
    return { allowed: true, decrement: consumeCount, remaining: remaining - consumeCount };
  }

  return { allowed: false, reason: '未开通会员，请联系管理员' };
}

exports.main = async (event) => {
  const { questionId, fileId, durationMs, practiceTempo } = event;
  if (!questionId || !fileId) {
    return { code: 400, message: '缺少 questionId 或 fileId' };
  }

  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;
  const t0 = Date.now();

  // 分步 try-catch 定位报错步骤
  const steps = {};
  let samples, sampleRate, dsSamples, dsRate, yinFrames, userNotes, refNotes, autoScore, contour;

  try {
    // 1. 获取题目
    const qRes = await db.collection('questions').where({ id: questionId }).limit(1).get();
    if (!qRes.data.length) return { code: 404, message: '题目不存在' };
    const question = qRes.data[0];
    const scoreSpec = question.scoreSpec;
    if (!scoreSpec || !scoreSpec.notes || !scoreSpec.notes.length) {
      return { code: 400, message: '题目缺少 scoreSpec.notes' };
    }
    steps.q = 'ok';

    // 2. 下载录音
    const downloadRes = await cloud.downloadFile({ fileID: fileId });
    const wavBuffer = downloadRes.fileContent;
    steps.dl = { size: wavBuffer.length, ms: Date.now() - t0 };

    // 3. 解码音频
    const decoded = await decodeAudio(wavBuffer);
    samples = decoded.samples;
    sampleRate = decoded.sampleRate;
    steps.decode = { sr: sampleRate, len: samples.length, ms: Date.now() - t0 };

    // 4. 下采样
    const dsFactor = Math.max(1, Math.floor(sampleRate / TARGET_SR));
    dsSamples = downsample(samples, dsFactor);
    dsRate = sampleRate / dsFactor;
    steps.ds = { factor: dsFactor, sr: dsRate, len: dsSamples.length, ms: Date.now() - t0 };

    // 5. YIN 基频估计
    yinFrames = estimateF0(dsSamples, dsRate);
    steps.yin = { frames: yinFrames.length, voiced: yinFrames.filter((f) => f.voiced).length, ms: Date.now() - t0 };

    // 5.5 F0 后处理：中值滤波 + 帧级八度纠错
    const filteredFrames = medianFilter(yinFrames, 5);
    const correctedFrames = correctOctaveFrames(filteredFrames, 8);
    const octaveFixes = correctedFrames.filter((f) => f.octaveFixed).length;
    const medianFixes = correctedFrames.filter((f) => f.medianFiltered).length;
    steps.f0post = { medianFixes, octaveFixes, ms: Date.now() - t0 };

    // 6. Note 切分
    userNotes = segmentNotes(correctedFrames);
    steps.seg = { notes: userNotes.length, ms: Date.now() - t0 };

    if (userNotes.length < 2) {
      console.log('[vocal-score] 检测音符太少, 步骤:', JSON.stringify(steps));
      return {
        code: 0,
        data: {
          autoScore: {
            pitchScore: 0, rhythmScore: 0, overallScore: 0, grade: 'D',
            summary: '检测到的音符太少，请确保完整演唱旋律',
            noteDetails: [], contour: { reference: [], user: [] },
          },
        },
      };
    }

    // 7. 标准 Note 序列（X/8 拍参考速度折半，用户音符等比缩放）
    const displayTempo = practiceTempo || scoreSpec.tempo;
    const [, denom] = (scoreSpec.timeSignature || '4/4').split('/').map(Number);
    const refTempo = denom === 8 ? Math.round(displayTempo / 2) : displayTempo;
    const effectiveScoreSpec = { ...scoreSpec, tempo: refTempo };
    refNotes = scoreSpecToMs(effectiveScoreSpec);

    // X/8 拍：用户音符时间等比缩放到参考坐标系，保持 DTW/评分正确
    const tempoScale = displayTempo / refTempo;
    if (tempoScale !== 1) {
      userNotes = userNotes.map(n => ({
        ...n,
        startMs: Math.round(n.startMs * tempoScale),
        endMs: Math.round(n.endMs * tempoScale),
        durationMs: Math.round((n.durationMs || 0) * tempoScale),
      }));
    }
    steps.ref = { notes: refNotes.length, ms: Date.now() - t0 };

    // 7.5 八度纠偏：检测用户音高是否整体低于标准一个八度
    userNotes = correctOctave(userNotes, refNotes);

    // 8. DTW 对齐（传入评分配置中的 DTW 参数）
    const scoring = scoreSpec.scoring || {};
    const { path } = dtwAlign(refNotes, userNotes, {
      dtwPitchWeight: scoring.dtwPitchWeight,
      dtwTimeWeight: scoring.dtwTimeWeight,
    });
    steps.dtw = { pathLen: path.length, ms: Date.now() - t0 };

    // 9. 评分
    autoScore = calculateScore(refNotes, userNotes, path, scoring);
    steps.score = { overall: autoScore.overallScore, grade: autoScore.grade, ms: Date.now() - t0 };

    // 10. 音高曲线（使用后处理后的帧）
    contour = buildContour(correctedFrames, refNotes);
    autoScore.contour = contour;
    steps.contour = { userPts: contour.user.length, refPts: contour.reference.length, ms: Date.now() - t0 };

    // 11. 配额检查（会员制启用后生效）
    const check = await checkMembership(db, openid, 1);
    if (!check.allowed) {
      return { code: 403, message: check.reason };
    }

    // 12. 写入 attempts
    await db.collection('attempts').add({
      data: {
        openid,
        questionId,
        subject: 'sight_singing',
        type: 'sight_singing',
        recordFileId: fileId,
        durationMs: durationMs || 0,
        autoScore,
        createdAt: db.serverDate(),
      },
    });
    steps.db = 'ok';

    if (check.decrement) {
      await db.collection('users').where({ openid }).update({
        data: { trialQuestions: check.remaining, updatedAt: db.serverDate() },
      });
    }

    console.log('[vocal-score] 全部完成, 步骤:', JSON.stringify(steps));
    return { code: 0, data: { autoScore } };

  } catch (err) {
    console.error('[vocal-score] 步骤:', JSON.stringify(steps), '错误:', err.message);
    return { code: 500, message: `评分异常(${JSON.stringify(steps)}): ${err.message}` };
  }
};

function scoreSpecToMs(scoreSpec) {
  const { tempo, notes } = scoreSpec;
  const beatMs = 60000 / tempo;

  return notes.map((n) => ({
    pitch: n.pitch,
    pitchMidi: pitchToMidi(n.pitch),
    startMs: Math.round(n.startBeat * beatMs),
    endMs: Math.round((n.startBeat + n.durationBeats) * beatMs),
    durationBeats: n.durationBeats,
  }));
}

function buildContour(yinFrames, refNotes) {
  const user = [];
  for (let i = 0; i < yinFrames.length; i += 2) {
    const frame = yinFrames[i];
    if (frame.voiced && frame.f0 > 0) {
      const midi = 69 + 12 * Math.log2(frame.f0 / 440);
      user.push({
        t: Math.round(frame.time * 1000),
        midi: Math.round(midi * 10) / 10,
      });
    }
  }

  const reference = [];
  for (const note of refNotes) {
    reference.push({ t: note.startMs, midi: note.pitchMidi });
    reference.push({ t: note.endMs, midi: note.pitchMidi });
  }

  return { reference, user };
}

/**
 * 八度纠偏：检测用户音高是否整体偏移一个八度（常见于男声）
 * 通过比较用户音符与最近时间标准音符的音分差来判断
 */
function correctOctave(userNotes, refNotes) {
  if (!userNotes.length || !refNotes.length) return userNotes;

  // 收集时间上相近的 (ref, user) 音高差
  const diffs = [];
  for (const userNote of userNotes) {
    // 找到时间最近的标准音符
    let bestRef = null;
    let bestDist = Infinity;
    for (const refNote of refNotes) {
      const dist = Math.abs(userNote.startMs - refNote.startMs);
      if (dist < bestDist) {
        bestDist = dist;
        bestRef = refNote;
      }
    }
    if (bestRef && bestDist < 2000) {
      diffs.push(userNote.pitchMidi - bestRef.pitchMidi);
    }
  }

  if (diffs.length < 3) return userNotes;

  // 取中位数偏差
  const sorted = diffs.slice().sort((a, b) => a - b);
  const medianCents = 100 * sorted[Math.floor(sorted.length / 2)];

  // 如果中位数偏差在 -15 到 -9 半音之间 → 整体低八度，统一上移
  if (medianCents < -900 && medianCents > -1500) {
    console.log('[vocal-score] 检测到八度偏低, 中位差:', Math.round(medianCents), '音分, 自动上移八度');
    return userNotes.map((n) => ({ ...n, pitchMidi: n.pitchMidi + 12 }));
  }

  // 如果中位数偏差在 +9 到 +15 半音之间 → 整体高八度（不太常见，也处理）
  if (medianCents > 900 && medianCents < 1500) {
    console.log('[vocal-score] 检测到八度偏高, 中位差:', Math.round(medianCents), '音分, 自动下移八度');
    return userNotes.map((n) => ({ ...n, pitchMidi: n.pitchMidi - 12 }));
  }

  return userNotes;
}
