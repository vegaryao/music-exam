const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { classCode, orgCode, name } = event;
    if (!classCode) return { code: 400, message: '班级编码不能为空' };

    const query = { classCode };
    if (orgCode) query.orgCode = orgCode;

    const exist = await db.collection('classes').where(query).limit(1).get();
    if (!exist.data.length) return { code: 404, message: '班级不存在' };

    const updateData = {};
    if (name !== undefined) updateData.name = name;

    if (Object.keys(updateData).length === 0) return { code: 400, message: '无更新字段' };

    await db.collection('classes').doc(exist.data[0]._id).update({ data: updateData });
    return { code: 0, message: '更新成功' };
  } catch (err) {
    console.error('[admin-web-update-class]', err);
    return { code: 500, message: '更新班级失败' };
  }
};
