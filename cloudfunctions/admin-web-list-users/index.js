const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { role, orgCode, classCode } = event;
    const query = {};
    if (role) query.role = role;
    if (orgCode) query.orgCode = orgCode;
    if (classCode) query.classCode = classCode;

    const res = await db.collection('users').where(query).orderBy('createTime', 'desc').limit(500).get();

    return { code: 0, data: res.data };
  } catch (err) {
    console.error('[admin-web-list-users]', err);
    return { code: 500, message: '获取用户列表失败' };
  }
};
