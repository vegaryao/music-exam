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

    // 获取班级学生 openid 列表
    const { data: students } = await db.collection('users')
      .where({ classCode, role: 'student' })
      .field({ openid: true })
      .limit(200)
      .get();

    const openids = students.map((s) => s.openid);

    let submittedCount = 0;
    const topicAccuracy = {};
    const topicCount = {};

    if (openids.length > 0) {
      // 分批查询 attempts（_.in 单批上限 100）
      const BATCH_SIZE = 80;
      for (let i = 0; i < openids.length; i += BATCH_SIZE) {
        const batch = openids.slice(i, i + BATCH_SIZE);
        const { data: attempts } = await db.collection('attempts')
          .where({ openid: _.in(batch) })
          .limit(500)
          .get();

        submittedCount += attempts.length;

        attempts.forEach((a) => {
          // 乐理答题：details 数组含 topicId + correct
          if (a.details && a.details.length) {
            a.details.forEach((d) => {
              const tid = d.topicId || 'unknown';
              if (!topicCount[tid]) { topicCount[tid] = 0; topicAccuracy[tid] = 0; }
              topicCount[tid]++;
              if (d.correct) topicAccuracy[tid]++;
            });
          }
        });
      }
    }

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
