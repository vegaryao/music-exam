const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 获取单题详情（含答案与解析）
 * 用于练习/复习模式
 */
exports.main = async (event) => {
  const { id } = event;
  if (!id) return { code: 400, message: '缺少题目 id' };

  try {
    const { data } = await db.collection('questions').where({ id }).limit(1).get();
    if (!data.length) {
      return { code: 404, message: '题目不存在' };
    }
    return { code: 0, data: data[0] };
  } catch (err) {
    console.error('[question-get]', err);
    return { code: 500, message: '查询异常' };
  }
};
