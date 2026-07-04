const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

/**
 * 教师端：查询班级视唱录音 + autoScore
 *
 * 入参：{ classCode }
 * 返回：班级学生视唱 attempts 列表（含 totalMs）
 */
exports.main = async (event) => {
  try {
    const { classCode } = event;
    if (!classCode) return { code: 400, message: '缺少 classCode' };

    // admin-web 前端传入 uid → CloudBase 原生上下文 → 微信 OPENID 三级回退
    let uid = event.uid;
    if (!uid) {
      try {
        const ctx = cloud.getCloudbaseContext();
        if (ctx && ctx.uid) uid = ctx.uid;
      } catch (_) {}
    }
    if (!uid) {
      uid = cloud.getWXContext().OPENID;
    }
    if (!uid) return { code: 401, message: '未登录' };

    const { data: users } = await db.collection('users').where({
      $or: [{ openid: uid }, { cloudbaseUid: uid }],
    }).limit(1).get();
    if (!users.length) return { code: 403, message: '未授权' };
    const user = users[0];
    if (!['teacher', 'admin'].includes(user.role)) return { code: 403, message: '仅限教师' };

    // 获取班级学生列表
    const { data: students } = await db.collection('users')
      .where({ classCode, role: 'student' })
      .field({ openid: true, realName: true })
      .limit(100)
      .get();

    const openids = students.map((s) => s.openid);
    const nameMap = {};
    students.forEach((s) => { nameMap[s.openid] = s.realName || '未命名'; });

    if (!openids.length) {
      return { code: 0, data: { students: [], attempts: [] } };
    }

    // 分批查询视唱 attempts（_.in 单批上限 100，留安全余量）
    const BATCH_SIZE = 80;
    let allAttempts = [];
    for (let i = 0; i < openids.length; i += BATCH_SIZE) {
      const batch = openids.slice(i, i + BATCH_SIZE);
      const { data } = await db.collection('attempts')
        .where({
          openid: _.in(batch),
          subject: 'sight_singing',
        })
        .orderBy('createdAt', 'desc')
        .limit(200)
        .get();
      allAttempts = allAttempts.concat(data);
    }

    // 关联题目信息
    const questionIds = [...new Set(allAttempts.map((a) => a.questionId))];
    const qMap = {};
    if (questionIds.length) {
      const { data: questions } = await db.collection('questions')
        .where({ id: _.in(questionIds) })
        .field({
          id: true, stem: true, topicId: true,
          'scoreSpec.keySignature': true, 'scoreSpec.timeSignature': true,
          'scoreSpec.tempo': true, 'scoreSpec.notes': true,
        })
        .get();
      questions.forEach((q) => { qMap[q.id] = q; });
    }

    const list = allAttempts.map((a) => {
      const q = qMap[a.questionId];
      const totalMs = computeTotalMs(q && q.scoreSpec);
      return {
        _id: a._id,
        studentName: nameMap[a.openid] || '未知',
        questionId: a.questionId,
        questionStem: (q && q.stem) || '',
        recordFileId: a.recordFileId,
        durationMs: a.durationMs || 0,
        totalMs,
        autoScore: a.autoScore || null,
        createdAt: a.createdAt,
      };
    });

    return { code: 0, data: { students, attempts: list } };

  } catch (err) {
    console.error('[vocal-review-list]', err);
    return { code: 500, message: '查询失败' };
  }
};

/**
 * 根据 scoreSpec 计算参考总时长（ms）
 * X/8 拍参考速度折半，与 vocal-score 云函数逻辑一致
 */
function computeTotalMs(scoreSpec) {
  if (!scoreSpec || !scoreSpec.notes || !scoreSpec.notes.length) return 45000;
  const { tempo, notes, timeSignature } = scoreSpec;
  const [, denom] = (timeSignature || '4/4').split('/').map(Number);
  const refTempo = denom === 8 ? Math.round(tempo / 2) : tempo;
  const beatMs = 60000 / refTempo;
  const last = notes[notes.length - 1];
  const endMs = Math.round((last.startBeat + last.durationBeats) * beatMs);
  return endMs + 1000;
}
