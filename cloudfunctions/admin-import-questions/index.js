const path = require('path');
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 批量导入题目 / 试卷到云数据库
 *
 * 云函数测试示例:
 *   { "upsert": true, "questions": [...] }
 *   { "uploadAssets": true, "assets": [{ "id", "_assetImage", "_assetImageName" }] }
 *   { "cleanupMalformedImports": true }
 *   { "deleteQuestionIds": ["VOC-GD-0001"] }
 */

function pickNum(v, fallback) {
  return v === undefined || v === null ? fallback : v;
}

function toQuestionDoc(q) {
  const doc = {
    id: q.id,
    subject: q.subject || 'theory',
    type: q.type,
    topicId: q.topicId || 'pitch',
    difficulty: pickNum(q.difficulty, 2),
    stem: q.stem,
    options: q.options || [],
    answer: q.answer || [],
    analysis: q.analysis || '',
    score: pickNum(q.score, 2),
    tags: q.tags || [],
    audioUrl: q.audioUrl || '',
    imageUrl: q.imageUrl || q.scoreImageUrl || undefined,
    status: q.status || 'published',
    orgId: q.orgId || '',
    updatedAt: db.serverDate(),
  };

  if (doc.subject === 'sight_singing' || doc.type === 'sight_singing') {
    doc.subject = 'sight_singing';
    doc.type = 'sight_singing';
    doc.scoreSpec = q.scoreSpec || null;
    if (q.scoreImageUrl) doc.scoreImageUrl = q.scoreImageUrl;
    doc.referenceAudioUrl = q.referenceAudioUrl || '';
    doc.maxRecordSeconds = pickNum(q.maxRecordSeconds, 90);
    doc.practiceRetries = pickNum(q.practiceRetries, 3);
    doc.examMode = !!q.examMode;
  }

  if (q.midiSpec) doc.midiSpec = q.midiSpec;
  if (q.trainingMode) doc.trainingMode = q.trainingMode;

  return doc;
}

function toPaperDoc(p) {
  return {
    id: p.id,
    title: p.title,
    subject: p.subject || 'theory',
    durationMinutes: pickNum(p.durationMinutes, 30),
    questionIds: p.questionIds || [],
    totalScore: pickNum(p.totalScore, 100),
    orgId: p.orgId || '',
    updatedAt: db.serverDate(),
  };
}

async function uploadQuestionAsset(q, uploadAssets) {
  if (!uploadAssets || !q._assetImage) return q.scoreImageUrl || '';

  const ext = (q._assetImageName && path.extname(q._assetImageName)) || '.png';
  const cloudPath = 'vocal/scores/' + q.id + ext;
  const buffer = Buffer.from(q._assetImage, 'base64');

  const res = await cloud.uploadFile({ cloudPath: cloudPath, fileContent: buffer });
  return res.fileID || '';
}

/** 逐条删除异常记录（避免 where+remove 触发数据库 InternalError） */
async function cleanupMalformedImports(collection) {
  let removed = 0;
  const errors = [];
  const badSources = [
    'vocal-import-local',
    'vocal-import-batch-1',
    'vocal-import-batch-2',
    'vocal-import',
    'vocal-lite-batch-1',
    'vocal-lite-batch-2',
    'vocal-lite-batch-3',
    'vocal-lite-batch-4',
  ];

  for (let round = 0; round < 5; round++) {
    let found = 0;
    for (const src of badSources) {
      const res = await collection.where({ source: src }).limit(20).get();
      for (const doc of res.data) {
        found++;
        try {
          await collection.doc(doc._id).remove();
          removed++;
        } catch (err) {
          errors.push({ id: doc._id, reason: err.message || err.errMsg });
        }
      }
    }

    const emptyId = await collection.where({ id: '' }).limit(20).get();
    for (const doc of emptyId.data) {
      found++;
      try {
        await collection.doc(doc._id).remove();
        removed++;
      } catch (err) {
        errors.push({ id: doc._id, reason: err.message || err.errMsg });
      }
    }

    if (!found) break;
  }

  return { removed, errors };
}

async function deleteQuestions(collection, ids) {
  let deleted = 0;
  let notFound = 0;
  const errors = [];

  for (const id of ids) {
    try {
      const exist = await collection.where({ id: id }).limit(1).get();
      if (!exist.data.length) {
        notFound++;
        continue;
      }
      await collection.doc(exist.data[0]._id).remove();
      deleted++;
    } catch (err) {
      errors.push({ id: id, reason: err.message || err.errMsg });
    }
  }

  return { deleted, notFound, errors };
}

async function importQuestions(collection, questions, upsert, uploadAssets) {
  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  let assetsUploaded = 0;
  const errors = [];

  for (const q of questions) {
    try {
      if (!q.id || !q.stem || !q.type) {
        failed++;
        errors.push({ id: q.id || '(无)', reason: '缺少必填字段(id/stem/type)' });
        continue;
      }

      if (q.type === 'sight_singing') {
        const notes = q.scoreSpec && q.scoreSpec.notes;
        if (!notes || !notes.length) {
          failed++;
          errors.push({ id: q.id, reason: '视唱题缺少 scoreSpec.notes' });
          continue;
        }
      }

      const doc = toQuestionDoc(q);

      if (uploadAssets && q._assetImage) {
        const fileID = await uploadQuestionAsset(q, true);
        if (fileID) {
          doc.scoreImageUrl = fileID;
          doc.imageUrl = fileID;
          assetsUploaded++;
        }
      }

      const exist = await collection.where({ id: q.id }).limit(1).get();

      if (exist.data.length) {
        if (upsert) {
          await collection.doc(exist.data[0]._id).update({ data: doc });
          updated++;
        } else {
          skipped++;
        }
        continue;
      }

      await collection.add({
        data: Object.assign({}, doc, { createdAt: db.serverDate() }),
      });
      imported++;
    } catch (err) {
      failed++;
      errors.push({ id: q.id, reason: err.message || err.errMsg });
    }
  }

  return { imported, updated, skipped, failed, assetsUploaded, errors };
}

async function importVocalAssets(collection, assets, uploadAssets) {
  let updated = 0;
  let failed = 0;
  let assetsUploaded = 0;
  const errors = [];

  for (const a of assets) {
    try {
      if (!a.id || !a._assetImage) {
        failed++;
        errors.push({ id: a.id || '(无)', reason: '缺少 id 或 _assetImage' });
        continue;
      }

      const exist = await collection.where({ id: a.id }).limit(1).get();
      if (!exist.data.length) {
        failed++;
        errors.push({ id: a.id, reason: '题目不存在，请先导入 lite 批次' });
        continue;
      }

      const fileID = await uploadQuestionAsset(a, uploadAssets);
      if (!fileID) {
        failed++;
        errors.push({ id: a.id, reason: '图片上传失败' });
        continue;
      }

      await collection.doc(exist.data[0]._id).update({
        data: {
          scoreImageUrl: fileID,
          imageUrl: fileID,
          updatedAt: db.serverDate(),
        },
      });
      updated++;
      assetsUploaded++;
    } catch (err) {
      failed++;
      errors.push({ id: a.id, reason: err.message || err.errMsg });
    }
  }

  return { updated, failed, assetsUploaded, errors };
}

async function importPapers(papers, upsert) {
  const collection = db.collection('papers');
  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const errors = [];

  for (const p of papers) {
    try {
      if (!p.id || !p.title) {
        failed++;
        errors.push({ id: p.id || '(无)', reason: '缺少 id/title' });
        continue;
      }

      const doc = toPaperDoc(p);
      const exist = await collection.where({ id: p.id }).limit(1).get();

      if (exist.data.length) {
        if (upsert) {
          await collection.doc(exist.data[0]._id).update({ data: doc });
          updated++;
        } else {
          skipped++;
        }
        continue;
      }

      await collection.add({
        data: Object.assign({}, doc, { createdAt: db.serverDate() }),
      });
      imported++;
    } catch (err) {
      failed++;
      errors.push({ id: p.id, reason: err.message || err.errMsg });
    }
  }

  return { imported, updated, skipped, failed, errors };
}

/** 一键修复：从已有图片记录提取 cloud:// 前缀，批量补全空白 scoreImageUrl */
async function recoverVocalImageUrls(collection) {
  // 1. 一次查询获取所有视唱题，同时找前缀和待修复列表
  const { data: allVocal } = await collection
    .where({ subject: 'sight_singing' })
    .limit(200)
    .get();

  let prefix = null;
  const needFix = [];

  for (const doc of allVocal) {
    const url = doc.scoreImageUrl || '';
    if (!prefix && url.startsWith('cloud://')) {
      const m = url.match(/^(cloud:\/\/[^/]+\/)/);
      if (m) prefix = m[1];
    }
    if (!url.startsWith('cloud://')) {
      needFix.push(doc);
    }
  }

  if (!prefix) {
    return { error: '未找到任何有效 cloud:// 图片链接，请先导入至少一道 asset 批次' };
  }

  if (!needFix.length) {
    return { message: '所有题目已有有效 scoreImageUrl，无需修复', fixed: 0 };
  }

  // 2. 分批并行更新（每批 10 个并发，避免超 DB 限制）
  const BATCH = 10;
  let fixed = 0;
  const failed = [];

  for (let i = 0; i < needFix.length; i += BATCH) {
    const batch = needFix.slice(i, i + BATCH);
    const results = await Promise.all(
      batch.map(async (doc) => {
        const fileID = prefix + 'vocal/scores/' + doc.id + '.png';
        try {
          await collection.doc(doc._id).update({
            data: {
              scoreImageUrl: fileID,
              imageUrl: fileID,
              updatedAt: db.serverDate(),
            },
          });
          return { ok: true };
        } catch (err) {
          return { ok: false, id: doc.id, reason: err.message || err.errMsg };
        }
      })
    );
    for (const r of results) {
      if (r.ok) fixed++;
      else failed.push({ id: r.id, reason: r.reason });
    }
  }

  return { fixed, total: needFix.length, prefix, failed: failed.slice(0, 10) };
}

exports.main = async (event) => {
  try {
    const questions = event.questions;
    const assets = event.assets;
    const papers = event.papers;
    const source = event.source;
    const upsert = !!event.upsert;
    const uploadAssets = !!event.uploadAssets;
    const deleteQuestionIds = event.deleteQuestionIds;
    const doCleanup = !!event.cleanupMalformedImports;

    const result = { source: source || 'unknown', upsert: upsert, uploadAssets: uploadAssets };

    if (event.listVocalStatus) {
      const { data } = await db.collection('questions')
        .where({ subject: 'sight_singing' })
        .field({ id: true, stem: true, scoreImageUrl: true })
        .limit(200)
        .get();
      return {
        code: 0,
        data: {
          total: data.length,
          items: data.map(d => ({
            id: d.id,
            stem: d.stem,
            hasImage: !!(d.scoreImageUrl && d.scoreImageUrl.startsWith('cloud://')),
            scoreImageUrl: d.scoreImageUrl || '',
          })),
        },
      };
    }

    if (event.recoverVocalImageUrls) {
      const recRes = await recoverVocalImageUrls(db.collection('questions'));
      result.recover = recRes;
      return { code: 0, data: result };
    }

    if (doCleanup) {
      const cleanRes = await cleanupMalformedImports(db.collection('questions'));
      result.cleanup = {
        removed: cleanRes.removed,
        errors: cleanRes.errors.slice(0, 10),
      };
    }

    if (deleteQuestionIds && Array.isArray(deleteQuestionIds) && deleteQuestionIds.length) {
      const delRes = await deleteQuestions(db.collection('questions'), deleteQuestionIds);
      result.deleted = {
        total: deleteQuestionIds.length,
        deleted: delRes.deleted,
        notFound: delRes.notFound,
        errors: delRes.errors.slice(0, 10),
      };
    }

    if (questions && Array.isArray(questions) && questions.length) {
      const qRes = await importQuestions(
        db.collection('questions'),
        questions,
        upsert,
        uploadAssets
      );
      result.questions = {
        total: questions.length,
        imported: qRes.imported,
        updated: qRes.updated,
        skipped: qRes.skipped,
        failed: qRes.failed,
        assetsUploaded: qRes.assetsUploaded,
        errors: qRes.errors.slice(0, 10),
      };
    }

    if (assets && Array.isArray(assets) && assets.length) {
      const aRes = await importVocalAssets(
        db.collection('questions'),
        assets,
        uploadAssets !== false
      );
      result.assets = {
        total: assets.length,
        updated: aRes.updated,
        failed: aRes.failed,
        assetsUploaded: aRes.assetsUploaded,
        errors: aRes.errors.slice(0, 10),
      };
    }

    if (papers && Array.isArray(papers) && papers.length) {
      const pRes = await importPapers(papers, upsert);
      result.papers = {
        total: papers.length,
        imported: pRes.imported,
        updated: pRes.updated,
        skipped: pRes.skipped,
        failed: pRes.failed,
        errors: pRes.errors.slice(0, 10),
      };
    }

    if (!result.questions && !result.assets && !result.papers && !result.deleted && !result.cleanup) {
      return {
        code: 400,
        message: '请提供 questions、assets、papers、deleteQuestionIds 或 cleanupMalformedImports',
      };
    }

    return { code: 0, data: result };
  } catch (err) {
    console.error('[admin-import-questions]', err);
    return {
      code: 500,
      message: '导入异常: ' + (err.message || err.errMsg || String(err)),
      stack: err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : '',
    };
  }
};
