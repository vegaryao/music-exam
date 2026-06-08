#!/usr/bin/env node
/**
 * 视唱题库：本地 PNG + MIDI → 云函数导入 JSON（分两阶段，避免控制台请求超限）
 *
 * 用法: npm run import:vocal
 *
 * 生成（推荐按序粘贴云函数测试）:
 *   data/vocal-lite-batch-*.json   — 题目+scoreSpec（无图，约 50KB/批）
 *   data/vocal-asset-batch-*.json  — 仅谱面图（每批 1 张，约 70KB/批）
 *   data/vocal-papers-import.json  — 视唱试卷
 */
const fs = require('fs');
const path = require('path');
const { parseMIDI, toScoreSpec } = require('./midi-parser');

const ROOT = path.join(__dirname, '..');
const DEFAULT_META = path.join(ROOT, 'data/vocal/metadata.json');
const DEFAULT_PAPERS = path.join(ROOT, 'data/sample-papers.json');
const OUT_DIR = path.join(ROOT, 'data');
const OUT_PAPERS = path.join(OUT_DIR, 'vocal-papers-import.json');
const LITE_BATCH_SIZE = 5;
const ASSET_BATCH_SIZE = 1;      // 每批 1 张图，避免云函数输入超限

const LEGACY_TEST_IDS = Array.from({ length: 12 }, (_, i) =>
  `VOC-GD-${String(i + 1).padStart(4, '0')}`
);

function parseArgs() {
  const args = process.argv.slice(2);
  let input = DEFAULT_META;
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('-')) input = path.resolve(args[i]);
  }
  return { input };
}

function resolvePath(p) {
  if (!p) return '';
  return path.isAbsolute(p) ? p : path.join(ROOT, p);
}

function normalizeScoring(scoring = {}) {
  const s = { ...scoring };
  if (s.rhythmToleranceMs != null && s.rhythmOnsetToleranceMs == null) {
    s.rhythmOnsetToleranceMs = s.rhythmToleranceMs;
  }
  if (s.rhythmToleranceMs != null && s.rhythmDurToleranceMs == null) {
    s.rhythmDurToleranceMs = Math.round(s.rhythmToleranceMs * 1.25);
  }
  return s;
}

function stripAsset(doc) {
  const { _assetImage, _assetImageName, ...rest } = doc;
  return rest;
}

function buildFromMeta(meta) {
  const errors = [];
  if (!meta.id) errors.push('缺少 id');
  if (!meta.topicId) errors.push('缺少 topicId');
  if (!meta.stem) errors.push('缺少 stem');
  if (!meta.midiFile) errors.push('缺少 midiFile');

  const midiPath = resolvePath(meta.midiFile);
  const imagePath = resolvePath(meta.imageFile);

  if (errors.length) return { ok: false, id: meta.id || '(无id)', errors };
  if (!fs.existsSync(midiPath)) {
    return { ok: false, id: meta.id, errors: [`MIDI 不存在: ${meta.midiFile}`] };
  }

  let scoreSpec;
  try {
    const buf = fs.readFileSync(midiPath);
    const midiData = parseMIDI(buf);
    scoreSpec = toScoreSpec(midiData, {
      key: meta.key || undefined,
      meter: meta.meter || undefined,
      tempo: meta.tempo || undefined,
    });
    scoreSpec.scoring = normalizeScoring({
      ...scoreSpec.scoring,
      ...(meta.scoring || {}),
    });
  } catch (e) {
    return { ok: false, id: meta.id, errors: [`MIDI 解析失败: ${e.message}`] };
  }

  if (!scoreSpec.notes?.length) {
    return { ok: false, id: meta.id, errors: ['MIDI 未解析到音符'] };
  }

  let assetImage = null;
  let assetImageName = '';
  if (imagePath && fs.existsSync(imagePath)) {
    assetImage = fs.readFileSync(imagePath).toString('base64');
    assetImageName = path.basename(imagePath);
  } else if (meta.imageFile) {
    return { ok: false, id: meta.id, errors: [`图片不存在: ${meta.imageFile}`] };
  }

  const doc = {
    id: meta.id,
    subject: 'sight_singing',
    type: 'sight_singing',
    topicId: meta.topicId,
    difficulty: meta.difficulty ?? 2,
    stem: meta.stem,
    scoreSpec,
    scoreImageUrl: meta.scoreImageUrl || '',
    referenceAudioUrl: meta.referenceAudioUrl || '',
    maxRecordSeconds: meta.maxRecordSeconds ?? 90,
    practiceRetries: meta.practiceRetries ?? 3,
    examMode: !!meta.examMode,
    options: [],
    answer: [],
    analysis: meta.analysis || '',
    score: meta.score ?? 100,
    tags: meta.tags || ['vocal', 'gd_2025'],
    audioUrl: '',
    imageUrl: meta.scoreImageUrl || '',
    status: meta.status || 'published',
    orgId: meta.orgId || '',
  };

  if (assetImage) {
    doc._assetImage = assetImage;
    doc._assetImageName = assetImageName;
  }

  return { ok: true, doc, noteCount: scoreSpec.notes.length, key: scoreSpec.keySignature };
}

function loadVocalPapers(questionIds) {
  if (!fs.existsSync(DEFAULT_PAPERS)) return [];
  const all = JSON.parse(fs.readFileSync(DEFAULT_PAPERS, 'utf8'));
  return all
    .filter((p) => p.subject === 'sight_singing')
    .map((p) => {
      if (!p.questionIds?.length && questionIds.length) {
        return { ...p, questionIds: [questionIds[0]] };
      }
      return p;
    });
}

function writeLiteBatches(questions, deleteIds) {
  const liteQuestions = questions.map(stripAsset);
  const batches = [];

  for (let i = 0; i < liteQuestions.length; i += LITE_BATCH_SIZE) {
    const chunk = liteQuestions.slice(i, i + LITE_BATCH_SIZE);
    const batchNum = Math.floor(i / LITE_BATCH_SIZE) + 1;
    const batchPath = path.join(OUT_DIR, `vocal-lite-batch-${batchNum}.json`);
    const payload = {
      upsert: true,
      uploadAssets: false,
      source: `vocal-lite-batch-${batchNum}`,
      questions: chunk,
    };
    fs.writeFileSync(batchPath, JSON.stringify(payload, null, 2), 'utf8');
    const kb = Math.round(fs.statSync(batchPath).size / 1024);
    batches.push({ path: batchPath, count: chunk.length, kb });
  }
  return batches;
}

function writeAssetBatches(questions) {
  const withAssets = questions.filter((q) => q._assetImage);
  const batches = [];

  for (let i = 0; i < withAssets.length; i += ASSET_BATCH_SIZE) {
    const chunk = withAssets.slice(i, i + ASSET_BATCH_SIZE);
    const batchNum = Math.floor(i / ASSET_BATCH_SIZE) + 1;
    const batchPath = path.join(OUT_DIR, `vocal-asset-batch-${batchNum}.json`);
    const payload = {
      uploadAssets: true,
      source: `vocal-asset-batch-${batchNum}`,
      assets: chunk.map((q) => ({
        id: q.id,
        _assetImage: q._assetImage,
        _assetImageName: q._assetImageName,
      })),
    };
    fs.writeFileSync(batchPath, JSON.stringify(payload, null, 2), 'utf8');
    const kb = Math.round(fs.statSync(batchPath).size / 1024);
    batches.push({ path: batchPath, count: chunk.length, kb });
  }
  return batches;
}

function removeLegacyBatches() {
  for (const name of fs.readdirSync(OUT_DIR)) {
    if (/^vocal-import-batch-\d+\.json$/.test(name) || name === 'vocal-import-payload.json') {
      fs.unlinkSync(path.join(OUT_DIR, name));
    }
  }
}

function main() {
  const { input } = parseArgs();

  if (!fs.existsSync(input)) {
    console.error('元数据文件不存在:', input);
    process.exit(1);
  }

  const metaList = JSON.parse(fs.readFileSync(input, 'utf8'));
  if (!Array.isArray(metaList) || !metaList.length) {
    console.error('metadata.json 必须是非空 JSON 数组');
    process.exit(1);
  }

  const questions = [];
  const failures = [];

  metaList.forEach((meta) => {
    const result = buildFromMeta(meta);
    if (result.ok) {
      questions.push(result.doc);
      const img = result.doc._assetImage ? ' + PNG' : '';
      console.log(`  ✓ ${result.doc.id}: ${result.noteCount} 音, ${result.key}大调${img}`);
    } else {
      failures.push(result);
    }
  });

  if (failures.length) {
    console.error('\n校验失败:');
    failures.forEach((f) => console.error(`  ✗ ${f.id}: ${f.errors.join('; ')}`));
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  removeLegacyBatches();

  const deleteIds = LEGACY_TEST_IDS;
  const liteBatches = writeLiteBatches(questions, deleteIds);
  const assetBatches = writeAssetBatches(questions);

  const prepPath = path.join(OUT_DIR, 'vocal-import-prep.json');
  fs.writeFileSync(
    prepPath,
    JSON.stringify(
      { cleanupMalformedImports: true, deleteQuestionIds: deleteIds, source: 'vocal-import-prep' },
      null,
      2
    ),
    'utf8'
  );

  const papersPayload = {
    upsert: true,
    source: 'vocal-papers',
    papers: loadVocalPapers(questions.map((q) => q.id)),
  };
  fs.writeFileSync(OUT_PAPERS, JSON.stringify(papersPayload, null, 2), 'utf8');

  console.log(`\n视唱题库: ${questions.length} 题`);
  console.log('\n阶段 A — 题目（无图，先导入）:');
  liteBatches.forEach((b) => console.log(`  ${b.path} (${b.count} 题, ~${b.kb}KB)`));
  console.log('\n阶段 B — 谱面图（题目导入后再导入）:');
  assetBatches.forEach((b) => console.log(`  ${b.path} (${b.count} 张, ~${b.kb}KB)`));
  console.log(`\n试卷: ${OUT_PAPERS}`);
  console.log(`\n预备（单独执行一次）: ${prepPath}`);
  console.log('\n云函数测试顺序（每步粘贴对应 JSON 全文）:');
  console.log('  0. vocal-import-prep.json（清理+删旧测试题，约 1KB）');
  liteBatches.forEach((b, i) => {
    console.log(`  ${i + 1}. ${path.basename(b.path)}`);
  });
  assetBatches.forEach((b, i) => {
    console.log(`  ${liteBatches.length + i + 1}. ${path.basename(b.path)}`);
  });
  console.log(`  ${liteBatches.length + assetBatches.length + 1}. vocal-papers-import.json`);
  console.log('\n⚠ 勿用「数据库→导入」；单文件勿超过 ~500KB（含 base64 会超限）');
}

main();
