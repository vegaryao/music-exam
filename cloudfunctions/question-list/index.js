const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  const { topicId, page = 1, pageSize = 20 } = event;
  const skip = (page - 1) * pageSize;
  const where = { status: 'published' };
  if (topicId) where.topicId = topicId;

  const coll = db.collection('questions');
  const { data } = await coll
    .where(where)
    .field({
      id: true,
      type: true,
      topicId: true,
      stem: true,
      options: true,
      score: true
    })
    .skip(skip)
    .limit(pageSize)
    .get();

  const { total } = await coll.where(where).count();
  return { code: 0, data: { list: data, total } };
};
