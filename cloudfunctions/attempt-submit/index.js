const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const MEMBERSHIP_ENABLED = false; // 改为 true 启用会员制

function checkAnswer(question, userAnswer) {
  const correct = [...(question.answer || [])].sort().join(',');
  const given = [...(userAnswer || [])].sort().join(',');
  return correct === given;
}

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

    // 3. 配额检查（会员制启用后生效，按实际作答题目数扣减）
    const { OPENID } = cloud.getWXContext();
    const check = await checkMembership(db, OPENID, qids.length);
    if (!check.allowed) {
      return { code: 403, message: check.reason };
    }

    // 4. 逐题判分（按客户端传来的顺序）
    let score = 0;
    let totalScore = 0;
    const details = [];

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

    // 5. 存储作答记录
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

    if (check.decrement) {
      await db.collection('users').where({ openid: OPENID }).update({
        data: { trialQuestions: check.remaining, updatedAt: db.serverDate() },
      });
    }

    return {
      code: 0,
      data: { score, totalScore, details },
    };
  } catch (err) {
    console.error('[attempt-submit]', err);
    return { code: 500, message: '提交异常' };
  }
};
