const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const { parseWav } = require('./lib/wav');
const { estimateF0 } = require('./lib/yin');
const { segmentNotes, pitchToMidi } = require('./lib/note-segment');
const { dtwAlign } = require('./lib/dtw');
const { calculateScore } = require('./lib/scorer');

/**
 * 视唱自动评分云函数
 *
 * 入参：{ questionId, fileId, durationMs }
 * 返回：{ code: 0, data: { autoScore } }
 *
 * 流水线：
 *   下载 WAV → 解析 PCM → YIN 基频 → Note 切分
 *   → 标准 Notes 时间换算 → DTW 对齐 → 分项分 + 等级
 *   → 写入 attempts 集合 → 返回 autoScore
 */
exports.main = async (event) => {
  const { questionId, fileId, durationMs } = event;
  if (!questionId || !fileId) {
    return { code: 400, message: '缺少 questionId 或 fileId' };
  }

  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  try {
    // 1. 获取题目（含 scoreSpec）
    const qRes = await db.collection('questions').where({ id: questionId }).limit(1).get();
    if (!qRes.data.length) {
      return { code: 404, message: '题目不存在' };
    }
    const question = qRes.data[0];
    const scoreSpec = question.scoreSpec;
    if (!scoreSpec || !scoreSpec.notes || !scoreSpec.notes.length) {
      return { code: 400, message: '题目缺少 scoreSpec.notes' };
    }

    // 2. 下载录音 WAV
    const downloadRes = await cloud.downloadFile({ fileID: fileId });
    const wavBuffer = downloadRes.fileContent;

    // 3. 解析 WAV → PCM
    const { samples, sampleRate } = parseWav(wavBuffer);

    // 4. YIN 基频估计
    const yinFrames = estimateF0(samples, sampleRate);

    // 5. Note 切分
    const userNotes = segmentNotes(yinFrames);

    if (userNotes.length < 2) {
      return {
        code: 0,
        data: {
          autoScore: {
            pitchScore: 0,
            rhythmScore: 0,
            overallScore: 0,
            grade: 'D',
            summary: '检测到的音符太少，请确保完整演唱旋律',
            noteDetails: [],
            contour: { reference: [], user: [] },
          },
        },
      };
    }

    // 6. 标准 Note 序列时间换算
    const refNotes = scoreSpecToMs(scoreSpec);

    // 7. DTW 对齐
    const { path } = dtwAlign(refNotes, userNotes);

    // 8. 评分
    const scoring = scoreSpec.scoring || {};
    const autoScore = calculateScore(refNotes, userNotes, path, scoring);

    // 9. 生成音高曲线（用于前端绘制）
    const contour = buildContour(yinFrames, refNotes);

    autoScore.contour = contour;

    // 10. 写入 attempts 集合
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

    return { code: 0, data: { autoScore } };

  } catch (err) {
    console.error('[vocal-score]', err);
    return { code: 500, message: `评分异常: ${err.message}` };
  }
};

/**
 * 将 scoreSpec.notes 转换为带毫秒时间的标准 Note 序列
 */
function scoreSpecToMs(scoreSpec) {
  const { tempo, timeSignature, notes } = scoreSpec;
  const [num, denom] = (timeSignature || '4/4').split('/').map(Number);
  // startMs = startBeat × (60000 / tempo) × (4 / denom)
  const beatMs = (60000 / tempo) * (4 / denom);

  return notes.map((n) => ({
    pitch: n.pitch,
    pitchMidi: pitchToMidi(n.pitch),
    startMs: Math.round(n.startBeat * beatMs),
    endMs: Math.round((n.startBeat + n.durationBeats) * beatMs),
    durationBeats: n.durationBeats,
  }));
}

/**
 * 构建音高曲线（前端 canvas 绘制用）
 */
function buildContour(yinFrames, refNotes) {
  // 用户曲线：每隔 50ms 取一个点
  const user = [];
  for (const frame of yinFrames) {
    if (frame.voiced && frame.f0 > 0) {
      const midi = 69 + 12 * Math.log2(frame.f0 / 440);
      user.push({
        t: Math.round(frame.time * 1000),
        midi: Math.round(midi * 10) / 10,
      });
    }
  }

  // 标准曲线：从 refNotes 展开为逐时间点
  const reference = [];
  for (const note of refNotes) {
    reference.push({ t: note.startMs, midi: note.pitchMidi });
    reference.push({ t: note.endMs, midi: note.pitchMidi });
  }

  return { reference, user };
}
