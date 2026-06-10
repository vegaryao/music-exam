const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { orgCode, classCode, name } = event;
    if (!orgCode || !classCode || !name) return { code: 400, message: '机构、班级编码和名称不能为空' };

    // 校验机构存在
    const orgRes = await db.collection('orgs').where({ orgCode }).limit(1).get();
    if (!orgRes.data.length) return { code: 400, message: '机构不存在' };

    // 校验班级编码唯一（同机构下）
    const exist = await db.collection('classes').where({ orgCode, classCode }).limit(1).get();
    if (exist.data.length) return { code: 400, message: '该机构下班级编码已存在' };

    await db.collection('classes').add({
      data: {
        orgCode,
        classCode,
        name,
        orgName: orgRes.data[0].name,
        createTime: db.serverDate(),
      },
    });

    return { code: 0, message: '创建成功' };
  } catch (err) {
    console.error('[admin-web-create-class]', err);
    return { code: 500, message: '创建班级失败' };
  }
};
