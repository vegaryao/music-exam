const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { orgCode, name, contact, phone } = event;
    if (!orgCode) return { code: 400, message: '机构编码不能为空' };

    const exist = await db.collection('orgs').where({ orgCode }).limit(1).get();
    if (!exist.data.length) return { code: 404, message: '机构不存在' };

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (contact !== undefined) updateData.contact = contact;
    if (phone !== undefined) updateData.phone = phone;

    if (Object.keys(updateData).length === 0) return { code: 400, message: '无更新字段' };

    await db.collection('orgs').doc(exist.data[0]._id).update({ data: updateData });
    return { code: 0, message: '更新成功' };
  } catch (err) {
    console.error('[admin-web-update-org]', err);
    return { code: 500, message: '更新机构失败' };
  }
};
