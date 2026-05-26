const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

// 开发阶段硬编码兜底（数据库为空时）
const TEST_ORG = { _id: 'org_demo', orgCode: 'DEMO001', name: '测试机构' };
const TEST_CLASS = { _id: 'class_demo', classCode: 'CLASS01', name: '测试班', orgCode: 'DEMO001' };

exports.main = async (event) => {
  try {
    const { orgCode, classCode, realName } = event;
    const { OPENID } = cloud.getWXContext();

    if (!orgCode || !classCode) {
      return { code: 400, message: '请输入机构码和班级码' };
    }

    // 1. 校验机构码
    let org;
    try {
      const orgRes = await db.collection('orgs').where({ orgCode }).limit(1).get();
      org = orgRes.data.length ? orgRes.data[0] : (TEST_ORG.orgCode === orgCode ? TEST_ORG : null);
    } catch (_) {
      org = TEST_ORG.orgCode === orgCode ? TEST_ORG : null;
    }
    if (!org) return { code: 400, message: '机构码无效' };

    // 2. 校验班级码（同机构下）
    let cls;
    try {
      const classRes = await db.collection('classes')
        .where({ classCode, orgCode: org.orgCode })
        .limit(1)
        .get();
      cls = classRes.data.length ? classRes.data[0] : (TEST_CLASS.classCode === classCode && TEST_CLASS.orgCode === org.orgCode ? TEST_CLASS : null);
    } catch (_) {
      cls = TEST_CLASS.classCode === classCode && TEST_CLASS.orgCode === org.orgCode ? TEST_CLASS : null;
    }
    if (!cls) return { code: 400, message: '班级码无效' };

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
      await db.collection('users').add({
        data: { ...userData, createdAt: db.serverDate() },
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
