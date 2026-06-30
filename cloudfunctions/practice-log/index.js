const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const MEMBERSHIP_ENABLED = false; // 改为 true 启用会员制

async function checkMembership(db, openid, consumeCount) {
  if (!MEMBERSHIP_ENABLED) return { allowed: true };

  const { data } = await db.collection('users').where({ openid }).limit(1).get();
  if (!data.length) return { allowed: false, reason: '用户不存在' };

  const u = data[0];
  const now = Date.now();

  if (u.memberType === 'org_paid' || u.memberType === 'self_paid') {
    if (u.memberExpireAt && u.memberExpireAt < now) {
      return { allowed: false, reason: '会员已过期，请联系管理员续费' };
    }
    return { allowed: true };
  }

  if (u.memberType === 'trial') {
    const remaining = u.trialQuestions || 0;
    if (remaining <= 0) {
      return { allowed: false, reason: '试用题目已用完，请联系管理员开通会员' };
    }
    return { allowed: true, decrement: consumeCount, remaining: remaining - consumeCount };
  }

  return { allowed: false, reason: '未开通会员，请联系管理员' };
}

exports.main = async (event) => {
  try {
    const { OPENID } = cloud.getWXContext();
    const { subject, durationSeconds, score, totalScore, questionCount } = event;

    const check = await checkMembership(db, OPENID, 1);
    if (!check.allowed) {
      return { code: 403, message: check.reason };
    }

    await db.collection('attempts').add({
      data: {
        openid: OPENID,
        subject: subject || 'theory',
        durationSeconds: Math.max(durationSeconds || 0, 0),
        score: score || 0,
        totalScore: totalScore || 0,
        questionCount: questionCount || 0,
        createdAt: db.serverDate(),
      },
    });

    if (check.decrement) {
      await db.collection('users').where({ openid: OPENID }).update({
        data: { trialQuestions: check.remaining, updatedAt: db.serverDate() },
      });
    }

    return { code: 0 };
  } catch (err) {
    console.error('[practice-log]', err);
    return { code: 500, message: '记录失败' };
  }
};
