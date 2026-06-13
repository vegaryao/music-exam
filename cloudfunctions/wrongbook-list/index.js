const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

/**
 * 错题本列表：返回用户所有错题（含题干和选项）
 */
exports.main = async (event) => {
  try {
    const { page = 1, pageSize = 20 } = event;
    const { OPENID } = cloud.getWXContext();

    const coll = db.collection('wrong_book');
    const { data: entries } = await coll
      .where({ openid: OPENID })
      .orderBy('createdAt', 'desc')
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .get();

    if (!entries.length) {
      return { code: 0, data: { list: [], total: 0 } };
    }

    // 批量查找对应题目
    const qids = entries.map((e) => e.questionId);
    const { data: questions } = await db.collection('questions')
      .where({ id: _.in(qids) })
      .field({ id: true, type: true, topicId: true, subject: true, stem: true, options: true, answer: true, analysis: true, score: true, imageUrl: true, audioUrl: true })
      .get();

    const qMap = {};
    questions.forEach((q) => { qMap[q.id] = q; });

    // 按 questionId 去重，保留最新记录，删除旧重复
    const seen = {};
    const deduped = [];
    const toDelete = [];
    entries.forEach((e) => {
      if (!qMap[e.questionId]) return;
      if (seen[e.questionId]) {
        toDelete.push(e._id);
      } else {
        seen[e.questionId] = true;
        deduped.push({ _id: e._id, ...qMap[e.questionId], wrongAt: e.createdAt });
      }
    });

    // 后台清理重复记录
    toDelete.forEach((_id) => {
      coll.doc(_id).remove().catch(() => {});
    });

    const list = deduped;
    const { total } = await coll.where({ openid: OPENID }).count();

    return { code: 0, data: { list, total } };
  } catch (err) {
    console.error('[wrongbook-list]', err);
    return { code: 500, message: '查询失败' };
  }
};
