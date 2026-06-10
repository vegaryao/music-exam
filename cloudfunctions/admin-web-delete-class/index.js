const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { classCode, orgCode } = event;
    if (!classCode) return { code: 400, message: '班级编码不能为空' };

    const query = { classCode };
    if (orgCode) query.orgCode = orgCode;

    const clsRes = await db.collection('classes').where(query).limit(1).get();
    if (!clsRes.data.length) return { code: 404, message: '班级不存在' };
    const cls = clsRes.data[0];

    // 检查班级下是否有用户
    const userCount = await db.collection('users').where({ classCode: cls.classCode }).count();
    if (userCount.total > 0) return { code: 400, message: '该班级下还有用户，请先移除用户' };

    await db.collection('classes').doc(cls._id).remove();
    return { code: 0, message: '删除成功' };
  } catch (err) {
    console.error('[admin-web-delete-class]', err);
    return { code: 500, message: '删除班级失败' };
  }
};
