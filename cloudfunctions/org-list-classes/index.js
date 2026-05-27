const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  try {
    const { OPENID } = cloud.getWXContext();

    const { data: users } = await db.collection('users').where({ openid: OPENID }).limit(1).get();
    if (!users.length) return { code: 403, message: '未授权' };

    const user = users[0];
    if (!['teacher', 'admin'].includes(user.role)) {
      return { code: 403, message: '仅限教师' };
    }

    const orgCode = user.orgCode || '';
    const classCode = user.classCode || '';

    if (!orgCode) {
      return { code: 0, data: { classes: [] } };
    }

    // 查同机构下所有班级
    const { data: classes } = await db.collection('classes')
      .where({ orgCode })
      .get();

    const enriched = [];
    for (const cls of classes) {
      const { total: studentCount } = await db.collection('users')
        .where({ classCode: cls.classCode, role: 'student' })
        .count();

      enriched.push({
        _id: cls._id,
        code: cls.classCode || '',
        name: cls.name || cls.classCode || '',
        orgCode: cls.orgCode || orgCode,
        studentCount,
      });
    }

    return { code: 0, data: { classes: enriched } };
  } catch (err) {
    console.error('[org-list-classes]', err);
    return { code: 500, message: '查询失败' };
  }
};
