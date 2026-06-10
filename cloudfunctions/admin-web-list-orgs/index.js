const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  try {
    const res = await db.collection('orgs').orderBy('orgCode', 'asc').limit(200).get();
    return { code: 0, data: res.data };
  } catch (err) {
    console.error('[admin-web-list-orgs]', err);
    return { code: 500, message: '获取机构列表失败' };
  }
};
