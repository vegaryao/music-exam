const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  try {
    const { OPENID } = cloud.getWXContext();

    // 先尝试通过 CloudBase UID 匹配已有用户（管理后台创建的账号）
    let cloudbaseUid = '';
    try {
      const ctx = cloud.getCloudbaseContext();
      if (ctx && ctx.uid) cloudbaseUid = ctx.uid;
    } catch (_) {}

    if (cloudbaseUid) {
      const { data: byCbuid } = await db.collection('users')
        .where({ cloudbaseUid })
        .limit(1)
        .get();
      if (byCbuid.length) {
        const user = byCbuid[0];
        // 回填 openid，完成 WeChat ↔ CloudBase 账号关联
        if (!user.openid || user.openid !== OPENID) {
          await db.collection('users').doc(user._id).update({
            data: { openid: OPENID, updatedAt: db.serverDate() },
          });
        }
        return {
          code: 0,
          data: {
            user: {
              _id: user._id,
              openid: OPENID,
              role: user.role || 'student',
              orgCode: user.orgCode || '',
              classCode: user.classCode || '',
              realName: user.realName || '',
              memberType: user.memberType || 'none',
              memberExpireAt: user.memberExpireAt || null,
              trialQuestions: user.trialQuestions ?? 0,
            },
            needBind: false,
          },
        };
      }
    }

    const { data } = await db.collection('users')
      .where({ openid: OPENID })
      .limit(1)
      .get();

    if (data.length) {
      const user = data[0];
      return {
        code: 0,
        data: {
          user: {
            _id: user._id,
            openid: user.openid,
            role: user.role || 'student',
            orgCode: user.orgCode || '',
            classCode: user.classCode || '',
            realName: user.realName || '',
            memberType: user.memberType || 'none',
            memberExpireAt: user.memberExpireAt || null,
            trialQuestions: user.trialQuestions ?? 0,
          },
          needBind: false,
        },
      };
    }

    // 新用户：自动创建记录，分配默认机构/班级
    let orgCode = '';
    let classCode = '';

    try {
      const orgRes = await db.collection('orgs').where({ orgCode: 'DEMO001' }).limit(1).get();
      if (orgRes.data.length) {
        orgCode = orgRes.data[0].orgCode;
        const classRes = await db.collection('classes')
          .where({ orgCode })
          .limit(1)
          .get();
        if (classRes.data.length) {
          classCode = classRes.data[0].classCode;
        }
      }
    } catch (_) { /* 查不到就算了 */ }

    const newUser = {
      openid: OPENID,
      orgCode,
      classCode,
      role: 'student',
      realName: '微信用户',
      memberType: 'trial',
      trialQuestions: 50,
      memberExpireAt: null,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    };

    const addRes = await db.collection('users').add({ data: newUser });

    return {
      code: 0,
      data: {
        user: {
          _id: addRes._id,
          openid: OPENID,
          role: 'student',
          orgCode,
          classCode,
          realName: '微信用户',
          memberType: 'trial',
          memberExpireAt: null,
          trialQuestions: 50,
        },
        needBind: false,
      },
    };
  } catch (err) {
    console.error('[auth-login]', err);
    return { code: 500, message: '登录异常，请重试' };
  }
};
