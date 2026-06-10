const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { userId } = event;
    if (!userId) return { code: 400, message: '用户ID不能为空' };

    const exist = await db.collection('users').doc(userId).get();
    if (!exist.data) return { code: 404, message: '用户不存在' };
    const user = exist.data;

    // 不允许删除自己的账号
    const wxCtx = cloud.getWXContext();
    const selfUid = wxCtx.OPENID;
    if (user.openid === selfUid || user.cloudbaseUid === selfUid) {
      return { code: 400, message: '不能删除自己的账号' };
    }

    await db.collection('users').doc(userId).remove();
    return { code: 0, message: '删除成功（请在 CloudBase 控制台手动禁用认证账号）' };
  } catch (err) {
    console.error('[admin-web-delete-user]', err);
    return { code: 500, message: '删除用户失败' };
  }
};
