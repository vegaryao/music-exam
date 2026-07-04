const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  try {
    const { OPENID } = cloud.getWXContext();

    const userRes = await db.collection('users').where({
      $or: [{ openid: OPENID }, { openid: 'web_' + OPENID }],
    }).limit(1).get();

    if (!userRes.data.length || !userRes.data[0].classCode) {
      return { code: 0, data: [] };
    }
    const classCode = userRes.data[0].classCode;
    const now = new Date();

    let data = [];
    try {
      const res = await db
        .collection('assignments')
        .where({ classCode })
        .orderBy('createdAt', 'desc')
        .limit(20)
        .get();
      data = res.data;
    } catch (_) {
      // orderBy 可能因缺少索引失败，降级为无排序查询
      const res = await db
        .collection('assignments')
        .where({ classCode })
        .limit(20)
        .get();
      data = res.data;
    }

    // 关联试卷信息获取 subject
    const paperIds = [...new Set(data.map((a) => a.paperId))];
    const paperMap = {};
    if (paperIds.length) {
      try {
        const { data: papers } = await db.collection('papers')
          .where({ id: db.command.in(paperIds) })
          .field({ id: true, subject: true })
          .get();
        papers.forEach((p) => { paperMap[p.id] = p; });
      } catch (_) {}
    }

    const list = data
      .filter((a) => !a.dueAt || new Date(a.dueAt) > now)
      .map((a) => ({
        ...a,
        subject: (paperMap[a.paperId] && paperMap[a.paperId].subject) || 'theory',
        dueAtText: a.dueAt ? new Date(a.dueAt).toLocaleDateString() : '',
      }));

    return { code: 0, data: list };
  } catch (err) {
    console.error('[assignment-list]', err);
    return { code: 0, data: [] };
  }
};
