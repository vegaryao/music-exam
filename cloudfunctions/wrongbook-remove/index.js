const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 移除错题本中的题目
 * 入参: { questionId } 或 { _id }
 */
exports.main = async (event) => {
  try {
    const { questionId, _id } = event;
    const { OPENID } = cloud.getWXContext();

    if (_id) {
      await db.collection('wrong_book').doc(_id).remove();
      return { code: 0, data: { removed: true } };
    }

    if (questionId) {
      const exist = await db.collection('wrong_book')
        .where({ openid: OPENID, questionId })
        .limit(1)
        .get();

      if (exist.data.length) {
        await db.collection('wrong_book').doc(exist.data[0]._id).remove();
      }
      return { code: 0, data: { removed: true } };
    }

    return { code: 400, message: '缺少 questionId 或 _id' };
  } catch (err) {
    console.error('[wrongbook-remove]', err);
    return { code: 500, message: '移除失败' };
  }
};
