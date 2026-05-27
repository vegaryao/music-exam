const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  try {
    const { classCode } = event;
    if (!classCode) return { code: 400, message: '缺少 classCode' };

    // 学生总数
    const { total: studentCount } = await db.collection('users')
      .where({ classCode, role: 'student' })
      .count();

    // 提交统计（通过 attempts 关联）
    let submittedCount = 0;
    const topicAccuracy = {};
    const topicCount = {};

    try {
      const { data: attempts } = await db.collection('attempts')
        .limit(200)
        .get();

      // 筛选本班学生的 attempts（通过 openid 查 users）
      const { data: classUsers } = await db.collection('users')
        .where({ classCode, role: 'student' })
        .field({ openid: true })
        .get();
      const classOpenids = new Set(classUsers.map((u) => u.openid));

      const classAttempts = attempts.filter((a) => classOpenids.has(a.openid));
      submittedCount = classAttempts.length;

      classAttempts.forEach((a) => {
        (a.details || []).forEach((d) => {
          const tid = d.topicId || 'unknown';
          if (!topicCount[tid]) { topicCount[tid] = 0; topicAccuracy[tid] = 0; }
          topicCount[tid]++;
          if (d.correct) topicAccuracy[tid]++;
        });
      });
    } catch (_err) { /* attempts 可能为空 */ }

    const topicStats = Object.keys(topicCount).map((tid) => ({
      topicId: tid,
      rate: topicCount[tid] ? Math.round((topicAccuracy[tid] / topicCount[tid]) * 100) : 0,
      total: topicCount[tid],
    }));

    return {
      code: 0,
      data: { studentCount, submittedCount, topicAccuracy: topicStats },
    };
  } catch (err) {
    console.error('[stats-class-overview]', err);
    return { code: 500, message: '统计失败' };
  }
};
