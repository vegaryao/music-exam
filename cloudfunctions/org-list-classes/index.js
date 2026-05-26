const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 教师获取所辖班级列表
 */
exports.main = async () => {
  try {
    const { OPENID } = cloud.getWXContext();

    const { data: users } = await db.collection('users').where({ openid: OPENID }).limit(1).get();
    if (!users.length) return { code: 403, message: '未授权' };

    const user = users[0];
    if (!['teacher', 'admin'].includes(user.role)) {
      return { code: 403, message: '仅限教师' };
    }

    const classIds = user.classIds || (user.classId ? [user.classId] : []);
    const orgId = user.orgId || '';

    if (!classIds.length) {
      return { code: 0, data: { classes: [] } };
    }

    // 查班级信息
    const { data: classes } = await db.collection('classes')
      .where({ _id: db.command.in(classIds) })
      .get();

    // 统计每班学生总数
    const enriched = [];
    for (const cls of classes) {
      const { total: studentCount } = await db.collection('users')
        .where({ classId: cls._id, role: 'student' })
        .count();

      enriched.push({
        _id: cls._id,
        code: cls.code || '',
        name: cls.name || cls.code || '',
        orgId: cls.orgId || orgId,
        studentCount,
      });
    }

    return { code: 0, data: { classes: enriched } };
  } catch (err) {
    console.error('[org-list-classes]', err);
    return { code: 500, message: '查询失败' };
  }
};
