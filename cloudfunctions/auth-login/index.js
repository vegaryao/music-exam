const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  try {
    const { OPENID } = cloud.getWXContext();

    const { data } = await db.collection('users')
      .where({ openid: OPENID })
      .limit(1)
      .get();

    if (!data.length) {
      return { code: 0, data: { user: null, needBind: true } };
    }

    const user = data[0];
    return {
      code: 0,
      data: {
        user: {
          _id: user._id,
          openid: user.openid,
          role: user.role || 'student',
          orgCode: user.orgCode || '',
          classCode: user.classCode || '',
          realName: user.realName || '',
          memberType: user.memberType || 'none',
          memberExpireAt: user.memberExpireAt || null,
          trialQuestions: user.trialQuestions ?? 0,
        },
        needBind: !user.classCode,
      },
    };
  } catch (err) {
    console.error('[auth-login]', err);
    return { code: 500, message: '登录异常，请重试' };
  }
};
