const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

function calcAccuracy(attempts) {
  if (!attempts.length) return 0;
  const score = attempts.reduce((s, a) => s + (a.score || 0), 0);
  const total = attempts.reduce((s, a) => s + (a.totalScore || 0), 0);
  return total > 0 ? Math.round((score / total) * 100) : 0;
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext();

  try {
    const [wrongRes, attRes] = await Promise.all([
      db.collection('wrong_book')
        .where({ openid: OPENID })
        .field({ questionId: true })
        .limit(500)
        .get(),
      db.collection('attempts')
        .where({ openid: OPENID })
        .field({ score: true, totalScore: true, autoScore: true, subject: true })
        .limit(500)
        .get(),
    ]);

    // 薄弱考点
    const wrongEntries = wrongRes.data || [];
    const wrongIds = [...new Set(wrongEntries.map((e) => e.questionId))];
    let weakTopics = { theory: [], ear_training: [] };

    if (wrongIds.length) {
      const { data: wrongQuestions } = await db.collection('questions')
        .where({ id: _.in(wrongIds) })
        .field({ topicId: true, subject: true })
        .limit(wrongIds.length)
        .get();

      const theoryCount = {};
      const earCount = {};
      wrongQuestions.forEach((q) => {
        if (q.subject === 'ear_training') {
          earCount[q.topicId] = (earCount[q.topicId] || 0) + 1;
        } else {
          theoryCount[q.topicId] = (theoryCount[q.topicId] || 0) + 1;
        }
      });

      weakTopics.theory = Object.entries(theoryCount)
        .sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([topicId, count]) => ({ topicId, count }));
      weakTopics.ear_training = Object.entries(earCount)
        .sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([topicId, count]) => ({ topicId, count }));
    }

    // 按学科拆分 attempts
    const allAttempts = attRes.data || [];
    const theoryAtts = allAttempts.filter(a => a.subject === 'theory');
    const earAtts = allAttempts.filter(a => a.subject === 'ear_training');
    const vocalAtts = allAttempts.filter(a => a.subject === 'sight_singing');

    // 视唱统计
    let vocalStats = { totalAttempts: 0, avgPitchScore: 0, avgRhythmScore: 0, avgOverallScore: 0, bestGrade: '' };
    if (vocalAtts.length > 0) {
      let sumPitch = 0, sumRhythm = 0, sumOverall = 0, bestOverall = 0;
      vocalAtts.forEach((a) => {
        const s = a.autoScore || {};
        sumPitch += s.pitchScore || 0;
        sumRhythm += s.rhythmScore || 0;
        sumOverall += s.overallScore || 0;
        if ((s.overallScore || 0) > bestOverall) bestOverall = s.overallScore;
      });
      let grade = 'D';
      if (bestOverall >= 95) grade = 'S';
      else if (bestOverall >= 85) grade = 'A';
      else if (bestOverall >= 70) grade = 'B';
      else if (bestOverall >= 60) grade = 'C';
      vocalStats = {
        totalAttempts: vocalAtts.length,
        avgPitchScore: Math.round(sumPitch / vocalAtts.length),
        avgRhythmScore: Math.round(sumRhythm / vocalAtts.length),
        avgOverallScore: Math.round(sumOverall / vocalAtts.length),
        bestOverallScore: bestOverall,
        bestGrade: grade,
      };
    }

    return {
      code: 0,
      data: {
        theory: { totalAttempts: theoryAtts.length, accuracy: calcAccuracy(theoryAtts) },
        ear_training: { totalAttempts: earAtts.length, accuracy: calcAccuracy(earAtts) },
        wrongCount: wrongIds.length,
        weakTopics,
        vocal: vocalStats,
      },
    };
  } catch (err) {
    console.error('[stats-user-profile]', err);
    return { code: 500, message: '查询失败' };
  }
};
