const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { orgCode } = event;
    const query = {};
    if (orgCode) query.orgCode = orgCode;

    const res = await db.collection('classes').where(query).orderBy('classCode', 'asc').limit(200).get();

    // 补全机构名称
    const orgCodes = [...new Set(res.data.map(c => c.orgCode))];
    const orgMap = {};
    if (orgCodes.length) {
      // 逐个查询机构名称（云数据库 $in 查询有限制）
      for (const code of orgCodes) {
        const orgRes = await db.collection('orgs').where({ orgCode: code }).limit(1).get();
        if (orgRes.data.length) orgMap[code] = orgRes.data[0].name;
      }
    }

    const data = res.data.map(c => ({ ...c, orgName: orgMap[c.orgCode] || c.orgCode }));

    return { code: 0, data };
  } catch (err) {
    console.error('[admin-web-list-classes]', err);
    return { code: 500, message: '获取班级列表失败' };
  }
};
