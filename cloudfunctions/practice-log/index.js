const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { OPENID } = cloud.getWXContext();
    const { subject, durationSeconds, score, totalScore, questionCount } = event;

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

    return { code: 0 };
  } catch (err) {
    console.error('[practice-log]', err);
    return { code: 500, message: '记录失败' };
  }
};
