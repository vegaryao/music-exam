const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 数据库初始化：创建集合
 * 索引请在「云开发控制台 → 数据库 → 索引管理」中手动创建，见下方 INDEX_MAP
 */

const COLLECTIONS = [
  'orgs',
  'classes',
  'users',
  'questions',
  'papers',
  'assignments',
  'attempts',
  'wrong_book',
];

exports.main = async () => {
  const results = { created: [], skipped: [], manualIndexes: [] };

  for (const name of COLLECTIONS) {
    try {
      await db.collection(name).add({ data: { _placeholder: true } });
      const { _id } = await db.collection(name)
        .where({ _placeholder: true })
        .limit(1)
        .get()
        .then(r => r.data[0] || {});
      if (_id) await db.collection(name).doc(_id).remove();
      results.created.push(name);
    } catch (err) {
      // 集合已存在
      if (err.errCode === -502005 || err.message.includes('not exist')) {
        // 集合不存在但 add 也失败了（极端情况）
        results.skipped.push(`${name}: ${err.message}`);
      } else {
        results.skipped.push(name);
      }
    }
  }

  // 提示手动创建索引
  results.manualIndexes = [
    { collection: 'users', index: 'openid', type: '唯一索引' },
    { collection: 'questions', index: 'id', type: '唯一索引' },
    { collection: 'orgs', index: 'orgCode', type: '唯一索引' },
  ];

  return { code: 0, data: results };
};
