const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { orgCode, name, contact, phone } = event;
    if (!orgCode || !name) return { code: 400, message: '机构编码和名称不能为空' };

    // 校验唯一
    const exist = await db.collection('orgs').where({ orgCode }).limit(1).get();
    if (exist.data.length) return { code: 400, message: '机构编码已存在' };

    const data = {
      orgCode,
      name,
      contact: contact || '',
      phone: phone || '',
      createTime: db.serverDate(),
    };

    await db.collection('orgs').add({ data });
    return { code: 0, message: '创建成功' };
  } catch (err) {
    console.error('[admin-web-create-org]', err);
    return { code: 500, message: '创建机构失败' };
  }
};
