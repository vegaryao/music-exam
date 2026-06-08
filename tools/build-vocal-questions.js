#!/usr/bin/env node
/**
 * @deprecated 请使用 npm run import:vocal（tools/import-vocal-questions.js）
 *
 * 批量构建视唱题目：PNG + MIDI + 元数据 → JSON Lines（仅调试 MIDI 解析用）
 *
 * 用法:
 *   node tools/build-vocal-questions.js <metadata.json> [--out data/vocal-questions.json]
 *
 * 元数据 JSON（数组格式）:
 * [
 *   {
 *     "id": "VOC-GD-0101",
 *     "topicId": "vocal_key_1sharp",
 *     "difficulty": 1,
 *     "stem": "G大调基础级进练习",
 *     "midiFile": "data/vocal/VOC-0101.mid",
 *     "imageFile": "data/vocal/VOC-0101.png",
 *     "analysis": "注意F#4音准",
 *     "maxRecordSeconds": 45,
 *     "practiceRetries": 5,
 *     "examMode": false,
 *     "key": "G",
 *     "meter": "4/4",
 *     "tempo": 80
 *   }
 * ]
 *
 * 必填: id, topicId, stem, midiFile
 * 可选: imageFile, analysis, maxRecordSeconds(默认45), practiceRetries(默认3),
 *        examMode(默认false), key, meter, tempo（覆盖 MIDI 自带元数据）
 *
 * 输出: JSON Lines 文件，可直接导入云数据库 questions 集合
 *
 * 完整流程:
 *   1. 准备 PNG + MIDI 文件，放入 data/vocal/ 目录
 *   2. 编写 metadata.json
 *   3. node tools/build-vocal-questions.js metadata.json
 *   4. 将输出的 JSON Lines 文件导入云数据库
 *   5. 将 PNG 图片上传到云存储，拿到 fileID 后填入 scoreImageUrl
 */

const fs = require('fs');
const path = require('path');
const { parseMIDI, toScoreSpec } = require('./midi-parser');

function main() {
  const args = process.argv.slice(2);
  let input, output = 'data/vocal-questions-nl.json';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) output = args[++i];
    else if (!args[i].startsWith('-')) input = args[i];
  }

  if (!input) {
    console.error('用法: node tools/build-vocal-questions.js <metadata.json> [--out questions.json]');
    console.error('');
    console.error('metadata.json 格式（数组，每个元素一道题）:');
    console.error(JSON.stringify([{
      id: 'VOC-GD-0101',
      topicId: 'vocal_key_1sharp',
      difficulty: 1,
      stem: 'G大调基础练习',
      midiFile: 'data/vocal/VOC-0101.mid',
    }], null, 2));
    process.exit(1);
  }

  if (!fs.existsSync(input)) {
    console.error('元数据文件不存在:', input);
    process.exit(1);
  }

  const metaList = JSON.parse(fs.readFileSync(input, 'utf8'));
  if (!Array.isArray(metaList)) {
    console.error('元数据必须是 JSON 数组');
    process.exit(1);
  }

  const questions = [];
  const errors = [];

  for (const meta of metaList) {
    if (!meta.id || !meta.topicId || !meta.stem || !meta.midiFile) {
      errors.push({ id: meta.id || '(无id)', error: '缺少必填字段: id / topicId / stem / midiFile' });
      continue;
    }
    if (!fs.existsSync(meta.midiFile)) {
      errors.push({ id: meta.id, error: `MIDI 文件不存在: ${meta.midiFile}` });
      continue;
    }

    try {
      const buf = fs.readFileSync(meta.midiFile);
      const midiData = parseMIDI(buf);
      const scoreSpec = toScoreSpec(midiData, {
        key: meta.key || undefined,
        meter: meta.meter || undefined,
        tempo: meta.tempo || undefined,
      });

      const question = {
        id: meta.id,
        subject: 'sight_singing',
        type: 'sight_singing',
        topicId: meta.topicId,
        difficulty: meta.difficulty || 2,
        stem: meta.stem,
        scoreImageUrl: '',   // 上传 PNG 到云存储后，回到此处填入 cloud:// fileID
        maxRecordSeconds: meta.maxRecordSeconds || 45,
        practiceRetries: meta.practiceRetries || 3,
        examMode: meta.examMode || false,
        scoreSpec,
        score: 100,
        analysis: meta.analysis || '',
        status: 'published',
        orgId: meta.orgId || '',
      };

      questions.push(question);
      console.log(`  ✓ ${meta.id}: ${scoreSpec.notes.length} 音, ${scoreSpec.keySignature}大调 ${scoreSpec.timeSignature}`);
    } catch (e) {
      errors.push({ id: meta.id, error: e.message });
    }
  }

  // 输出 JSON Lines
  const nl = questions.map((q) => JSON.stringify(q)).join('\n');
  const outDir = path.dirname(output);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(output, nl, 'utf8');

  console.log(`\n完成: ${questions.length} 题 → ${output}`);
  if (errors.length) {
    console.log(`\n失败 ${errors.length} 题:`);
    errors.forEach((e) => console.log(`  ✗ ${e.id}: ${e.error}`));
    process.exit(1);
  }

  console.log('\n下一步:');
  console.log('  1. 将输出文件导入云数据库 questions 集合（JSON Lines 新增模式）');
  console.log('  2. 将 PNG 图片上传云存储，拿到 fileID');
  console.log('  3. 在数据库中把每题的 scoreImageUrl 更新为对应的 cloud:// fileID');
}

main();
