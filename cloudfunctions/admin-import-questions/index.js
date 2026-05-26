const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 批量导入题目到云数据库
 *
 * 调用方式：
 *   1. 工具脚本: node tools/import-questions.js data/sample-questions.json
 *      生成 JSON 后，通过云开发控制台导入到 questions 集合
 *   2. 云函数: 在云开发控制台「云函数 → admin-import-questions → 测试」
 *      传入 { questions: [...] }（推荐单次 ≤ 50 条）
 */

exports.main = async (event) => {
  try {
    const { questions, source } = event;

    if (!questions || !Array.isArray(questions) || questions.length === 0) {
      return { code: 400, message: '请提供 questions 数组' };
    }

    const collection = db.collection('questions');
    const _ = db.command;

    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const errors = [];

    // 云开发单次事务限制 20 条，改为逐条 upsert
    for (const q of questions) {
      try {
        // 校验必填字段
        if (!q.id || !q.stem || !q.type) {
          failed++;
          errors.push({ id: q.id || '(无)', reason: '缺少必填字段(id/stem/type)' });
          continue;
        }

        // 已存在则跳过（避免重复导入）
        const exist = await collection.where({ id: q.id }).limit(1).get();
        if (exist.data.length) {
          skipped++;
          continue;
        }

        await collection.add({
          data: {
            id: q.id,
            subject: q.subject || 'theory',
            type: q.type,
            topicId: q.topicId || 'pitch',
            difficulty: q.difficulty || 2,
            stem: q.stem,
            options: q.options || [],
            answer: q.answer || [],
            analysis: q.analysis || '',
            score: q.score || 2,
            tags: q.tags || [],
            audioUrl: q.audioUrl || '',
            imageUrl: q.imageUrl || '',
            status: 'published',
            orgId: q.orgId || '',
            createdAt: db.serverDate(),
          },
        });
        imported++;
      } catch (err) {
        failed++;
        errors.push({ id: q.id, reason: err.message || err.errMsg });
      }
    }

    return {
      code: 0,
      data: {
        total: questions.length,
        imported,
        skipped,
        failed,
        source: source || 'unknown',
      },
    };
  } catch (err) {
    console.error('[admin-import-questions]', err);
    return { code: 500, message: '导入异常: ' + (err.message || err.errMsg) };
  }
};
