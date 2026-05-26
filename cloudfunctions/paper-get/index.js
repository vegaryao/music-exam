const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  try {
    const { paperId, mode } = event;
    if (!paperId) return { code: 400, message: '缺少 paperId' };

    // 1. 查试卷
    const paperRes = await db.collection('papers').where({ id: paperId }).limit(1).get();
    if (!paperRes.data.length) return { code: 404, message: '试卷不存在' };

    const paper = paperRes.data[0];

    // 2. 查全部题目
    const { data: questions } = await db.collection('questions')
      .where({ id: _.in(paper.questionIds || []) })
      .get();

    // 按 paper.questionIds 顺序排列
    const ordered = [];
    (paper.questionIds || []).forEach((qid) => {
      const q = questions.find((q) => q.id === qid);
      if (q) {
        if (mode === 'exam') {
          // exam 模式：隐藏答案与解析
          ordered.push({
            id: q.id,
            subject: q.subject,
            type: q.type,
            topicId: q.topicId,
            difficulty: q.difficulty,
            stem: q.stem,
            options: q.options,
            score: q.score,
            audioUrl: q.audioUrl || '',
            imageUrl: q.imageUrl || '',
          });
        } else {
          ordered.push(q);
        }
      }
    });

    return {
      code: 0,
      data: {
        paper: {
          id: paper.id,
          title: paper.title,
          subject: paper.subject || 'theory',
          durationMinutes: paper.durationMinutes || 60,
          totalScore: paper.totalScore || 100,
        },
        questions: ordered,
      },
    };
  } catch (err) {
    console.error('[paper-get]', err);
    return { code: 500, message: '获取试卷失败' };
  }
};
