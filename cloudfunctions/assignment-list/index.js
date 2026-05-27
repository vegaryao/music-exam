const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  const { OPENID } = cloud.getWXContext();
  const userRes = await db.collection('users').where({ openid: OPENID }).limit(1).get();
  if (!userRes.data.length || !userRes.data[0].classCode) {
    return { code: 0, data: [] };
  }
  const classCode = userRes.data[0].classCode;
  const now = new Date();
  const { data } = await db
    .collection('assignments')
    .where({ classCode })
    .orderBy('dueAt', 'asc')
    .limit(20)
    .get();

  const list = data
    .filter((a) => !a.dueAt || new Date(a.dueAt) > now)
    .map((a) => ({
      ...a,
      dueAtText: a.dueAt ? new Date(a.dueAt).toLocaleDateString() : ''
    }));

  return { code: 0, data: list };
};
