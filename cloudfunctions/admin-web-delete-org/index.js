const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { orgCode } = event;
    if (!orgCode) return { code: 400, message: '机构编码不能为空' };

    const orgRes = await db.collection('orgs').where({ orgCode }).limit(1).get();
    if (!orgRes.data.length) return { code: 404, message: '机构不存在' };

    // 检查机构下是否有班级
    const classCount = await db.collection('classes').where({ orgCode }).count();
    if (classCount.total > 0) return { code: 400, message: '该机构下还有班级，请先删除班级' };

    // 检查机构下是否有用户
    const userCount = await db.collection('users').where({ orgCode }).count();
    if (userCount.total > 0) return { code: 400, message: '该机构下还有用户，请先移除用户' };

    await db.collection('orgs').doc(orgRes.data[0]._id).remove();
    return { code: 0, message: '删除成功' };
  } catch (err) {
    console.error('[admin-web-delete-org]', err);
    return { code: 500, message: '删除机构失败' };
  }
};
