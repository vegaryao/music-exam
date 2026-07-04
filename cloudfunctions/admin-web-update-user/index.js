const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const VALID_MEMBER_TYPES = ['trial', 'none', 'org_paid', 'self_paid'];

exports.main = async (event) => {
  try {
    const { userId, realName, openid, orgCode, classCode, memberType, trialQuestions, memberExpireAt } = event;
    if (!userId) return { code: 400, message: '用户ID不能为空' };

    const exist = await db.collection('users').doc(userId).get();
    if (!exist.data) return { code: 404, message: '用户不存在' };

    const updateData = {};
    if (realName !== undefined) updateData.realName = realName;
    if (openid !== undefined) updateData.openid = openid;
    if (orgCode !== undefined) updateData.orgCode = orgCode;
    if (classCode !== undefined) updateData.classCode = classCode;

    // 会员管理：管理员手动修改
    if (memberType !== undefined) {
      if (!VALID_MEMBER_TYPES.includes(memberType)) {
        return { code: 400, message: '无效的会员类型' };
      }
      updateData.memberType = memberType;
    }
    if (trialQuestions !== undefined) {
      const n = Number(trialQuestions);
      if (!Number.isFinite(n) || n < 0) return { code: 400, message: '可用题数须为非负整数' };
      updateData.trialQuestions = n;
    }
    if (memberExpireAt !== undefined) {
      // 空字符串或 null 表示无到期限制
      updateData.memberExpireAt = memberExpireAt ? new Date(memberExpireAt).getTime() : null;
    }

    if (Object.keys(updateData).length === 0) return { code: 400, message: '无更新字段' };

    await db.collection('users').doc(userId).update({ data: updateData });
    return { code: 0, message: '更新成功' };
  } catch (err) {
    console.error('[admin-web-update-user]', err);
    return { code: 500, message: '更新用户失败' };
  }
};
