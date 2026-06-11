const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { orgCode, classCode, realName } = event;
    const { OPENID } = cloud.getWXContext();

    if (!orgCode || !classCode) {
      return { code: 400, message: '请输入机构码和班级码' };
    }
    if (!realName || !realName.trim()) {
      return { code: 400, message: '请输入你的名字' };
    }

    // 1. 校验机构码
    const orgRes = await db.collection('orgs').where({ orgCode }).limit(1).get();
    if (!orgRes.data.length) return { code: 400, message: '机构码无效' };
    const org = orgRes.data[0];

    // 2. 校验班级码（同机构下）
    const classRes = await db.collection('classes')
      .where({ classCode, orgCode: org.orgCode })
      .limit(1)
      .get();
    if (!classRes.data.length) return { code: 400, message: '班级码无效' };
    const cls = classRes.data[0];

    // 3. 创建或更新用户绑定
    const userData = {
      openid: OPENID,
      orgCode: org.orgCode,
      classCode: cls.classCode,
      role: 'student',
      realName: realName || '学生',
      updatedAt: db.serverDate(),
    };

    const exist = await db.collection('users').where({ openid: OPENID }).limit(1).get();

    if (exist.data.length) {
      await db.collection('users').doc(exist.data[0]._id).update({ data: userData });
    } else {
      // 新用户：默认试用会员
      await db.collection('users').add({
        data: {
          ...userData,
          memberType: 'trial',
          trialQuestions: 50,
          memberExpireAt: null,
          createdAt: db.serverDate(),
        },
      });
    }

    return {
      code: 0,
      data: {
        orgCode: org.orgCode,
        classCode: cls.classCode,
        orgName: org.name,
        className: cls.name,
        realName: userData.realName,
        role: userData.role,
      },
    };
  } catch (err) {
    console.error('[org-bind]', err);
    return { code: 500, message: '绑定失败，请重试' };
  }
};
