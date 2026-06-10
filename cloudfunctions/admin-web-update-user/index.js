const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { userId, realName, orgCode, classCode } = event;
    if (!userId) return { code: 400, message: '用户ID不能为空' };

    const exist = await db.collection('users').doc(userId).get();
    if (!exist.data) return { code: 404, message: '用户不存在' };

    const updateData = {};
    if (realName !== undefined) updateData.realName = realName;
    if (orgCode !== undefined) updateData.orgCode = orgCode;
    if (classCode !== undefined) updateData.classCode = classCode;

    if (Object.keys(updateData).length === 0) return { code: 400, message: '无更新字段' };

    await db.collection('users').doc(userId).update({ data: updateData });
    return { code: 0, message: '更新成功' };
  } catch (err) {
    console.error('[admin-web-update-user]', err);
    return { code: 500, message: '更新用户失败' };
  }
};
