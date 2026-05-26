const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 教师布置作业
 * 入参: { classId, paperId, title, dueAt }
 */
exports.main = async (event) => {
  try {
    const { classId, paperId, title, dueAt } = event;
    const { OPENID } = cloud.getWXContext();

    if (!classId || !paperId) {
      return { code: 400, message: '缺少 classId 或 paperId' };
    }

    // 鉴权
    const { data: users } = await db.collection('users').where({ openid: OPENID }).limit(1).get();
    if (!users.length) return { code: 403, message: '未授权' };

    const user = users[0];
    if (!['teacher', 'admin'].includes(user.role)) {
      return { code: 403, message: '仅限教师' };
    }

    // 查试卷标题
    let paperTitle = title || '作业';
    try {
      const paperRes = await db.collection('papers').where({ id: paperId }).limit(1).get();
      if (paperRes.data.length) paperTitle = paperRes.data[0].title;
    } catch (_) {}

    const { _id } = await db.collection('assignments').add({
      data: {
        classId,
        paperId,
        title: paperTitle,
        dueAt: dueAt ? new Date(dueAt) : null,
        createdBy: OPENID,
        createdAt: db.serverDate(),
      },
    });

    return { code: 0, data: { _id, title: paperTitle } };
  } catch (err) {
    console.error('[assignment-create]', err);
    return { code: 500, message: '布置失败' };
  }
};
