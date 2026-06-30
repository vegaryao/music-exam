const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { classCode } = event;
    if (!classCode) return { code: 400, message: '缺少 classCode' };

    const { data } = await db.collection('assignments')
      .where({ classCode })
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();

    const paperIds = [...new Set(data.map((a) => a.paperId))];
    const paperMap = {};
    if (paperIds.length) {
      try {
        const { data: papers } = await db.collection('papers')
          .where({ id: db.command.in(paperIds) })
          .field({ id: true, title: true, subject: true })
          .get();
        papers.forEach((p) => { paperMap[p.id] = p; });
      } catch (_) {}
    }

    const list = data.map((a) => ({
      _id: a._id,
      classCode: a.classCode,
      paperId: a.paperId,
      title: a.title || (paperMap[a.paperId] && paperMap[a.paperId].title) || '',
      subject: (paperMap[a.paperId] && paperMap[a.paperId].subject) || 'theory',
      dueAt: a.dueAt || null,
      dueAtText: a.dueAt ? new Date(a.dueAt).toLocaleDateString('zh-CN') : '无截止',
      createdBy: a.createdBy || '',
      createdAt: a.createdAt,
    }));

    return { code: 0, data: list };
  } catch (err) {
    console.error('[admin-web-list-assignments]', err);
    return { code: 500, message: '查询失败' };
  }
};
