const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  try {
    const { paperId, mode, randomCount } = event;
    if (!paperId) return { code: 400, message: '缺少 paperId' };

    const paperRes = await db.collection('papers').where({ id: paperId }).limit(1).get();
    if (!paperRes.data.length) return { code: 404, message: '试卷不存在' };

    const paper = paperRes.data[0];
    let questions = [];

    if (randomCount && randomCount > 0) {
      // 随机抽题模式：从全部题库随机取 randomCount 道
      const { data: all } = await db.collection('questions')
        .field({
          id: true, subject: true, type: true, topicId: true,
          difficulty: true, stem: true, options: true,
          score: true, answer: true, analysis: true,
          audioUrl: true, imageUrl: true,
        })
        .limit(1000)
        .get();

      // Fisher-Yates 局部洗牌，取前 randomCount
      const arr = [...all];
      const n = Math.min(randomCount, arr.length);
      for (let i = 0; i < n; i++) {
        const j = i + Math.floor(Math.random() * (arr.length - i));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      questions = arr.slice(0, n);
    } else {
      // 固定题目模式
      const { data: qs } = await db.collection('questions')
        .where({ id: _.in(paper.questionIds || []) })
        .get();

      const qMap = {};
      qs.forEach((q) => { qMap[q.id] = q; });

      (paper.questionIds || []).forEach((qid) => {
        const q = qMap[qid];
        if (q) questions.push(q);
      });
    }

    // exam 模式同样包含答案和解析（WXML 不渲染，仅用于本地判分）
    const ordered = questions.map((q) => {
      if (mode === 'exam') {
        return {
          id: q.id, subject: q.subject, type: q.type, topicId: q.topicId,
          difficulty: q.difficulty, stem: q.stem, options: q.options,
          score: q.score, answer: q.answer, analysis: q.analysis || '',
          audioUrl: q.audioUrl || '', imageUrl: q.imageUrl || '',
        };
      }
      return q;
    });

    const totalScore = ordered.reduce((s, q) => s + (q.score || 2), 0);

    return {
      code: 0,
      data: {
        paper: {
          id: paper.id,
          title: paper.title,
          subject: paper.subject || 'theory',
          durationMinutes: paper.durationMinutes || 60,
          totalScore: paper.totalScore || totalScore,
        },
        questions: ordered,
      },
    };
  } catch (err) {
    console.error('[paper-get]', err);
    return { code: 500, message: '获取试卷失败' };
  }
};
