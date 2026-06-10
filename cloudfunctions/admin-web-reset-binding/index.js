const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { userId } = event;
    if (!userId) return { code: 400, message: '用户ID不能为空' };

    const exist = await db.collection('users').doc(userId).get();
    if (!exist.data) return { code: 404, message: '用户不存在' };
    if (exist.data.role !== 'student') return { code: 400, message: '只能重置学生绑定' };

    await db.collection('users').doc(userId).update({
      data: {
        orgCode: '',
        classCode: '',
        updatedAt: db.serverDate(),
      },
    });

    return { code: 0, message: '绑定已重置' };
  } catch (err) {
    console.error('[admin-web-reset-binding]', err);
    return { code: 500, message: '重置绑定失败' };
  }
};
