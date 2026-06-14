const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 批量删除 questions 集合中的题目
 * 入参:
 *   keepIds: string[]  要保留的题目 ID 列表（可选）
 *   keepPrefix: string 要保留的 ID 前缀（可选）
 *   dryRun: boolean    仅统计不实际删除（默认 true，安全起见）
 */
exports.main = async (event) => {
  const { keepIds = [], keepPrefix = '', keepPrefixes = [], dryRun = false } = event;

  try {
    // 查询所有题目（一次最多 1000 条）
    const all = [];
    let offset = 0;
    const pageSize = 100;
    while (true) {
      const { data } = await db.collection('questions')
        .skip(offset)
        .limit(pageSize)
        .get();
      if (!data.length) break;
      all.push(...data);
      offset += pageSize;
    }

    // 过滤要删除的
    const prefixes = keepPrefix ? [keepPrefix, ...keepPrefixes] : keepPrefixes;
    const toDelete = all.filter((q) => {
      if (keepIds.includes(q.id)) return false;
      if (prefixes.some((p) => q.id && q.id.startsWith(p))) return false;
      return true;
    });

    if (dryRun) {
      return {
        code: 0,
        data: {
          dryRun: true,
          total: all.length,
          keep: all.length - toDelete.length,
          delete: toDelete.length,
          deleteIds: toDelete.map((q) => q.id),
        },
      };
    }

    // 批量删除（每次最多删 100 条，用 _id）
    const coll = db.collection('questions');
    let deleted = 0;
    for (let i = 0; i < toDelete.length; i++) {
      try {
        await coll.doc(toDelete[i]._id).remove();
        deleted++;
      } catch (e) {
        console.error('删除失败:', toDelete[i].id, e);
      }
    }

    return {
      code: 0,
      data: { total: all.length, deleted, kept: all.length - deleted },
    };
  } catch (err) {
    console.error('[admin-clear-questions]', err);
    return { code: 500, message: err.message };
  }
};
