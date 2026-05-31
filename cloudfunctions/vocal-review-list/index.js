const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

/**
 * 教师端：查询班级视唱录音 + autoScore
 *
 * 入参：{ classCode }
 * 返回：班级学生视唱 attempts 列表
 */
exports.main = async (event) => {
  try {
    const { classCode } = event;
    if (!classCode) return { code: 400, message: '缺少 classCode' };

    const { OPENID } = cloud.getWXContext();

    // 验证教师身份
    const { data: users } = await db.collection('users').where({ openid: OPENID }).limit(1).get();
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

    // 查询视唱 attempts
    const { data: attempts } = await db.collection('attempts')
      .where({
        openid: _.in(openids),
        subject: 'sight_singing',
      })
      .orderBy('createdAt', 'desc')
      .limit(200)
      .get();

    // 关联题目信息（标题、topicId）
    const questionIds = [...new Set(attempts.map((a) => a.questionId))];
    const qMap = {};
    if (questionIds.length) {
      const { data: questions } = await db.collection('questions')
        .where({ id: _.in(questionIds) })
        .field({ id: true, stem: true, topicId: true, 'scoreSpec.keySignature': true, 'scoreSpec.timeSignature': true })
        .get();
      questions.forEach((q) => { qMap[q.id] = q; });
    }

    const list = attempts.map((a) => ({
      _id: a._id,
      studentName: nameMap[a.openid] || '未知',
      questionId: a.questionId,
      questionStem: (qMap[a.questionId] && qMap[a.questionId].stem) || '',
      recordFileId: a.recordFileId,
      durationMs: a.durationMs || 0,
      autoScore: a.autoScore || null,
      createdAt: a.createdAt,
    }));

    return { code: 0, data: { students, attempts: list } };

  } catch (err) {
    console.error('[vocal-review-list]', err);
    return { code: 500, message: '查询失败' };
  }
};
