const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 更新用户个人资料（realName）
 * 入参: { realName }
 */
exports.main = async (event) => {
  try {
    const { OPENID } = cloud.getWXContext();
    const { realName } = event;

    if (!realName || !realName.trim()) {
      return { code: 400, message: '姓名不能为空' };
    }

    const name = realName.trim().slice(0, 32);

    const { data } = await db.collection('users')
      .where({ openid: OPENID })
      .limit(1)
      .get();

    if (!data.length) {
      return { code: 404, message: '用户不存在' };
    }

    await db.collection('users').doc(data[0]._id).update({
      data: {
        realName: name,
        updatedAt: db.serverDate(),
      },
    });

    return { code: 0, data: { realName: name } };
  } catch (err) {
    console.error('[user-update-profile]', err);
    return { code: 500, message: '保存失败，请重试' };
  }
};
