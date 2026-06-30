const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  try {
    const { data } = await db.collection('papers')
      .field({ id: true, title: true, subject: true })
      .limit(100)
      .get();

    return {
      code: 0,
      data: data.map((p) => ({
        paperId: p.id,
        title: p.title || p.id,
        subject: p.subject || 'theory',
      })),
    };
  } catch (err) {
    console.error('[admin-web-list-papers]', err);
    return { code: 500, message: '查询失败' };
  }
};
