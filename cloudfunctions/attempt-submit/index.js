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

    // 1. 获取试卷元数据
    const paperRes = await db.collection('papers').where({ id: paperId }).limit(1).get();
    const paper = paperRes.data.length ? paperRes.data[0] : { title: '未知试卷' };

    // 2. 用客户端实际答题的题目 ID 加载题目（支持随机抽题）
    const qids = [...new Set((answers || []).map((a) => a.questionId))];
    const { data: questions } = qids.length
      ? await db.collection('questions').where({ id: _.in(qids) }).get()
      : { data: [] };

    const qMap = {};
    questions.forEach((q) => { qMap[q.id] = q; });

    // 3. 逐题判分（按客户端传来的顺序）
    let score = 0;
    let totalScore = 0;
    const details = [];
    const { OPENID } = cloud.getWXContext();

    qids.forEach((qid) => {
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

    // 4. 存储作答记录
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
