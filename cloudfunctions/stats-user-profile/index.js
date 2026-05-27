const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async () => {
  const { OPENID } = cloud.getWXContext();

  // 1. 错题统计：按考点分组
  const { data: wrongEntries } = await db.collection('wrong_book')
    .where({ openid: OPENID })
    .field({ questionId: true })
    .get();

  const wrongIds = [...new Set(wrongEntries.map((e) => e.questionId))];

  let weakTopics = [];
  if (wrongIds.length) {
    const { data: wrongQuestions } = await db.collection('questions')
      .where({ id: _.in(wrongIds) })
      .field({ topicId: true })
      .get();

    const topicCount = {};
    wrongQuestions.forEach((q) => {
      topicCount[q.topicId] = (topicCount[q.topicId] || 0) + 1;
    });

    weakTopics = Object.entries(topicCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([topicId, count]) => ({ topicId, count }));
  }

  // 2. 作答统计
  const { total: totalAttempts } = await db.collection('attempts')
    .where({ openid: OPENID })
    .count();

  const { data: attempts } = await db.collection('attempts')
    .where({ openid: OPENID })
    .field({ score: true, totalScore: true, durationSeconds: true })
    .get();

  const totalScore = attempts.reduce((s, a) => s + (a.score || 0), 0);
  const totalMaxScore = attempts.reduce((s, a) => s + (a.totalScore || 0), 0);
  const totalDuration = attempts.reduce((s, a) => s + (a.durationSeconds || 0), 0);
  const accuracy = totalMaxScore > 0 ? Math.round((totalScore / totalMaxScore) * 100) : 0;

  // 3. 练习题目数（通过 wrong_book 去重推算，含已移除的）
  let totalQuestions = 0;
  try {
    const { total: wrongTotal } = await db.collection('wrong_book')
      .where({ openid: OPENID })
      .count();
    // 粗略估计：答题次数 = 模考答题 + 练习答题，用总分反推
    totalQuestions = totalMaxScore > 0 ? Math.round(totalMaxScore / 2) : 0;
  } catch (_) {
    totalQuestions = 0;
  }

  return {
    code: 0,
    data: {
      totalAttempts,
      totalQuestions,
      totalScore,
      totalMaxScore,
      accuracy,
      totalDuration,
      wrongCount: wrongIds.length,
      weakTopics,
    },
  };
};
