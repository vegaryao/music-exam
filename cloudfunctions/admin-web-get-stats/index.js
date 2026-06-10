const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  try {
    const [orgsRes, classesRes, usersRes] = await Promise.all([
      db.collection('orgs').count(),
      db.collection('classes').count(),
      db.collection('users').count(),
    ]);

    const users = await db.collection('users').limit(1000).get();
    const teacherCount = users.data.filter(u => u.role === 'teacher').length;
    const studentCount = users.data.filter(u => u.role === 'student').length;

    return {
      code: 0,
      data: {
        orgCount: orgsRes.total,
        classCount: classesRes.total,
        teacherCount,
        studentCount,
      },
    };
  } catch (err) {
    console.error('[admin-web-get-stats]', err);
    return { code: 500, message: '获取统计数据失败' };
  }
};
