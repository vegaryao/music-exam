const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async () => {
  const { OPENID } = cloud.getWXContext();

  // ====== 乐理统计 ======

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

  // 2. 作答统计（乐理）
  const { total: totalAttempts } = await db.collection('attempts')
    .where({ openid: OPENID, subject: _.neq('sight_singing').or(_.exists(false)) })
    .count();

  const { data: attempts } = await db.collection('attempts')
    .where({ openid: OPENID, subject: _.neq('sight_singing').or(_.exists(false)) })
    .field({ score: true, totalScore: true, durationSeconds: true })
    .get();

  const totalScore = attempts.reduce((s, a) => s + (a.score || 0), 0);
  const totalMaxScore = attempts.reduce((s, a) => s + (a.totalScore || 0), 0);
  const totalDuration = attempts.reduce((s, a) => s + (a.durationSeconds || 0), 0);
  const accuracy = totalMaxScore > 0 ? Math.round((totalScore / totalMaxScore) * 100) : 0;

  let totalQuestions = 0;
  try {
    totalQuestions = totalMaxScore > 0 ? Math.round(totalMaxScore / 2) : 0;
  } catch (_) {
    totalQuestions = 0;
  }

  // ====== 视唱统计 ======

  let vocalStats = {
    totalAttempts: 0,
    avgPitchScore: 0,
    avgRhythmScore: 0,
    avgOverallScore: 0,
    bestGrade: '',
  };

  try {
    const { data: vocalAttempts } = await db.collection('attempts')
      .where({ openid: OPENID, subject: 'sight_singing' })
      .field({ autoScore: true })
      .orderBy('createdAt', 'desc')
      .limit(200)
      .get();

    const vaCount = vocalAttempts.length;
    if (vaCount > 0) {
      let sumPitch = 0, sumRhythm = 0, sumOverall = 0;
      let bestOverall = 0;

      vocalAttempts.forEach((a) => {
        const s = a.autoScore || {};
        sumPitch += s.pitchScore || 0;
        sumRhythm += s.rhythmScore || 0;
        sumOverall += s.overallScore || 0;
        if ((s.overallScore || 0) > bestOverall) bestOverall = s.overallScore;
      });

      // 最佳等级
      let grade = 'D';
      if (bestOverall >= 95) grade = 'S';
      else if (bestOverall >= 85) grade = 'A';
      else if (bestOverall >= 70) grade = 'B';
      else if (bestOverall >= 60) grade = 'C';

      vocalStats = {
        totalAttempts: vaCount,
        avgPitchScore: Math.round(sumPitch / vaCount),
        avgRhythmScore: Math.round(sumRhythm / vaCount),
        avgOverallScore: Math.round(sumOverall / vaCount),
        bestOverallScore: bestOverall,
        bestGrade: grade,
      };
    }
  } catch (_) {
    // 视唱统计失败不影响乐理统计
  }

  return {
    code: 0,
    data: {
      // 乐理
      totalAttempts,
      totalQuestions,
      totalScore,
      totalMaxScore,
      accuracy,
      totalDuration,
      wrongCount: wrongIds.length,
      weakTopics,
      // 视唱
      vocal: vocalStats,
    },
  };
};
