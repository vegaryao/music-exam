const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

/**
 * 班级统计概览（教师端）
 * 入参: { classId, assignmentId? }
 */
exports.main = async (event) => {
  try {
    const { classId, assignmentId } = event;
    if (!classId) return { code: 400, message: '缺少 classId' };

    // 学生总数
    const { total: studentCount } = await db.collection('users')
      .where({ classId, role: 'student' })
      .count();

    // 提交统计
    let submittedCount = 0;
    let attempts = [];

    const whereAttempt = { classId };
    if (assignmentId) whereAttempt.paperId = assignmentId;

    try {
      const { data } = await db.collection('attempts')
        .where({ paperId: assignmentId || _.exists(true) })
        .get();
      attempts = data;
      submittedCount = data.length;
    } catch (_err) {
      // 集合可能为空
    }

    // 考点正确率（简化：从 attempts 细节汇总）
    const topicAccuracy = {};
    const topicCount = {};

    attempts.forEach((a) => {
      (a.details || []).forEach((d) => {
        // 从 question 表可关联 topicId，此处简化
        const tid = d.topicId || 'unknown';
        if (!topicCount[tid]) { topicCount[tid] = 0; topicAccuracy[tid] = 0; }
        topicCount[tid]++;
        if (d.correct) topicAccuracy[tid]++;
      });
    });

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
