const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  const { topicId, subject, timeSignature, difficulty, page = 1, pageSize = 20 } = event;
  const skip = (page - 1) * pageSize;
  const where = { status: 'published' };
  if (topicId) where.topicId = topicId;
  if (subject) where.subject = subject;
  if (timeSignature) where['scoreSpec.timeSignature'] = timeSignature;
  if (difficulty != null) where.difficulty = Number(difficulty);

  const isVocal = subject === 'sight_singing';
  const isEar = subject === 'ear_training';
  const field = isVocal
    ? {
        id: true, type: true, topicId: true, subject: true,
        stem: true, difficulty: true, score: true,
        scoreImageUrl: true, maxRecordSeconds: true, practiceRetries: true,
        examMode: true
      }
    : isEar
    ? {
        id: true, type: true, topicId: true, subject: true,
        stem: true, options: true, score: true,
        imageUrl: true, audioUrl: true,
        answer: true, analysis: true
      }
    : {
        id: true, type: true, topicId: true,
        stem: true, options: true, score: true,
        answer: true, analysis: true
      };

  const coll = db.collection('questions');
  const { data } = await coll
    .where(where)
    .field(field)
    .skip(skip)
    .limit(pageSize)
    .get();

  const { total } = await coll.where(where).count();
  return { code: 0, data: { list: data, total } };
};
