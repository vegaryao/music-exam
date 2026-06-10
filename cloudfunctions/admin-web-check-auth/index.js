const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    let uid = event.uid;
    const username = event.username;
    // CloudBase 原生上下文
    if (!uid) {
      try {
        const ctx = cloud.getCloudbaseContext();
        if (ctx && ctx.uid) uid = ctx.uid;
      } catch { /* 旧版 SDK */ }
    }
    // WXContext
    if (!uid) {
      uid = cloud.getWXContext().OPENID;
    }

    // 方式A: UID 直接匹配
    if (uid) {
      const userRes = await db.collection('users').where({
        $or: [{ openid: uid }, { cloudbaseUid: uid }],
        role: 'admin',
      }).limit(1).get();
      if (userRes.data.length) {
        const user = userRes.data[0];
        return { code: 0, data: { _id: user._id, realName: user.realName || '管理员', role: user.role, orgCode: user.orgCode || '' } };
      }
    }

    // 方式B: 用户名匹配 + 自动回填 cloudbaseUid
    if (username && uid) {
      const userByName = await db.collection('users').where({
        username,
        role: 'admin',
      }).limit(1).get();
      if (userByName.data.length) {
        const user = userByName.data[0];
        // 自动回填 cloudbaseUid，下次可直接 UID 匹配
        if (!user.cloudbaseUid || user.cloudbaseUid !== uid) {
          await db.collection('users').doc(user._id).update({
            data: { cloudbaseUid: uid },
          });
        }
        return { code: 0, data: { _id: user._id, realName: user.realName || '管理员', role: user.role, orgCode: user.orgCode || '' } };
      }
    }

    return { code: 403, message: `无管理员权限, uid=${uid || '(无)'}, username=${username || '(无)'}` };
  } catch (err) {
    console.error('[admin-web-check-auth]', err);
    return { code: 500, message: '认证检查失败' };
  }
};
