const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { classCode, paperId: inputPaperId, questionIds, subject, title, dueAt } = event;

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

    if (!classCode) {
      return { code: 400, message: '缺少 classCode' };
    }

    let paperId = inputPaperId;
    let finalSubject = subject || '';

    // 选择题库题目模式：自动创建 paper
    if (!paperId && questionIds && questionIds.length) {
      const ts = Date.now();
      const suffix = Math.random().toString(36).slice(2, 6);
      paperId = `ASSIGN-${ts}-${suffix}`;
      finalSubject = subject || 'sight_singing';

      await db.collection('papers').add({
        data: {
          id: paperId,
          title: title || '自定义作业',
          subject: finalSubject,
          questionIds,
          durationMinutes: 0,
          totalScore: 0,
          updatedAt: db.serverDate(),
        },
      });
    }

    if (!paperId) {
      return { code: 400, message: '缺少 paperId 或 questionIds' };
    }

    const { data: users } = await db.collection('users').where({
      $or: [{ openid: uid }, { cloudbaseUid: uid }],
    }).limit(1).get();
    if (!users.length) return { code: 403, message: '未授权' };

    const user = users[0];
    if (!['teacher', 'admin'].includes(user.role)) {
      return { code: 403, message: '仅限教师' };
    }

    // 校验班级属于本机构
    const userOrgCode = user.orgCode || '';
    if (userOrgCode) {
      const { data: classes } = await db.collection('classes')
        .where({ classCode, orgCode: userOrgCode })
        .limit(1)
        .get();
      if (!classes.length) {
        return { code: 403, message: '无权操作该班级' };
      }
    }

    let paperTitle = title || '作业';
    try {
      const paperRes = await db.collection('papers').where({ id: paperId }).limit(1).get();
      if (paperRes.data.length) paperTitle = paperRes.data[0].title;
    } catch (_) {}

    const { _id } = await db.collection('assignments').add({
      data: {
        classCode,
        paperId,
        title: paperTitle,
        dueAt: dueAt ? new Date(dueAt) : null,
        createdBy: uid,
        createdAt: db.serverDate(),
      },
    });

    return { code: 0, data: { _id, title: paperTitle } };
  } catch (err) {
    console.error('[assignment-create]', err);
    return { code: 500, message: '布置失败' };
  }
};
