const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

function checkAnswer(question, userAnswer) {
  const correct = [...(question.answer || [])].sort().join(',');
  const given = [...(userAnswer || [])].sort().join(',');
  return correct === given;
}

exports.main = async (event) => {
  try {
    const { questionId, userAnswer } = event;
    if (!questionId) return { code: 400, message: '缺少 questionId' };

    const { data } = await db.collection('questions').where({ id: questionId }).limit(1).get();
    if (!data.length) return { code: 404, message: '题目不存在' };

    const q = data[0];
    const ok = checkAnswer(q, userAnswer);
    const { OPENID } = cloud.getWXContext();

    // 错题本：答错时写入，答对时移除
    try {
      const exist = await db.collection('wrong_book')
        .where({ openid: OPENID, questionId })
        .limit(1)
        .get();

      if (!ok && !exist.data.length) {
        await db.collection('wrong_book').add({
          data: { openid: OPENID, questionId, createdAt: db.serverDate() },
        });
      } else if (ok && exist.data.length) {
        await db.collection('wrong_book').doc(exist.data[0]._id).remove();
      }
    } catch (_err) {
      // 错题写入失败不影响判分返回
    }

    return {
      code: 0,
      data: { correct: ok, correctAnswer: q.answer, analysis: q.analysis || '' },
    };
  } catch (err) {
    console.error('[practice-submit]', err);
    return { code: 500, message: '判分异常' };
  }
};
