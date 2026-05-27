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
    const { paperId, answers, durationSeconds } = event;
    if (!paperId) return { code: 400, message: '缺少 paperId' };

    // 1. 获取试卷与题目
    const paperRes = await db.collection('papers').where({ id: paperId }).limit(1).get();
    if (!paperRes.data.length) return { code: 404, message: '试卷不存在' };

    const paper = paperRes.data[0];
    const { data: questions } = await db.collection('questions')
      .where({ id: _.in(paper.questionIds || []) })
      .get();

    const qMap = {};
    questions.forEach((q) => { qMap[q.id] = q; });

    // 2. 逐题判分
    let score = 0;
    let totalScore = 0;
    const details = [];
    const { OPENID } = cloud.getWXContext();

    (paper.questionIds || []).forEach((qid) => {
      const q = qMap[qid];
      if (!q) return;

      const ua = (answers || []).find((a) => a.questionId === qid);
      const userAnswer = ua ? ua.userAnswer : [];
      const correct = checkAnswer(q, userAnswer);
      const qScore = q.score || 2;
      totalScore += qScore;
      if (correct) score += qScore;

      details.push({
        questionId: qid,
        userAnswer,
        correct,
        correctAnswer: q.answer,
        score: correct ? qScore : 0,
        maxScore: qScore,
        stem: q.stem,
        options: q.options,
        type: q.type,
        analysis: q.analysis || '',
      });

      // 错题写入（先查重避免重复）
      if (!correct) {
        db.collection('wrong_book')
          .where({ openid: OPENID, questionId: qid })
          .limit(1)
          .get()
          .then((res) => {
            if (!res.data.length) {
              return db.collection('wrong_book').add({
                data: { openid: OPENID, questionId: qid, createdAt: db.serverDate() },
              });
            }
          })
          .catch(() => {});
      }
    });

    // 3. 存储作答记录
    await db.collection('attempts').add({
      data: {
        openid: OPENID,
        paperId,
        score,
        totalScore,
        answers,
        durationSeconds: durationSeconds || 0,
        details,
        createdAt: db.serverDate(),
      },
    });

    return {
      code: 0,
      data: { score, totalScore, details },
    };
  } catch (err) {
    console.error('[attempt-submit]', err);
    return { code: 500, message: '提交异常' };
  }
};
