const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { role, orgCode, classCode, keyword } = event;
    const query = {};
    if (role) query.role = role;
    if (orgCode) query.orgCode = orgCode;
    if (classCode) query.classCode = classCode;

    // 姓名模糊搜索（也支持搜 openid）
    if (keyword) {
      query.$or = [
        { realName: db.RegExp({ regexp: keyword, options: 'i' }) },
        { openid: db.RegExp({ regexp: keyword, options: 'i' }) },
      ];
    }

    const res = await db.collection('users').where(query).orderBy('createTime', 'desc').limit(500).get();

    return {
      code: 0,
      data: res.data.map(u => ({
        _id: u._id,
        username: u.username,
        openid: u.openid || '',
        cloudbaseUid: u.cloudbaseUid || '',
        realName: u.realName,
        role: u.role,
        orgCode: u.orgCode,
        classCode: u.classCode,
        createTime: u.createTime,
        memberType: u.memberType || 'none',
        memberExpireAt: u.memberExpireAt || null,
        trialQuestions: u.trialQuestions ?? 0,
      })),
    };
  } catch (err) {
    console.error('[admin-web-list-users]', err);
    return { code: 500, message: '获取用户列表失败' };
  }
};
