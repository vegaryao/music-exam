/**
 * 新增视唱题（Q109-136），不覆盖已有 Q1-108
 * 用法: node tools/add-new-vocal-questions.js
 *
 * 步骤:
 *   1. 复制 MIDI/PNG 到 data/vocal/
 *   2. 只解析新题 MIDI → 生成 metadata
 *   3. DOCX 调号拍号覆盖
 *   4. 追加到 metadata.json
 *   5. 生成新题导入 JSON（lite + asset + papers）
 *   6. 只导入新批次到云数据库
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { parseMIDI, toScoreSpec } = require('./midi-parser');

const ROOT = path.join(__dirname, '..');
const SRC_DIR = 'c:/Users/vegaryao/Desktop/视唱题库/3';
const VOCAL_DIR = path.join(ROOT, 'data', 'vocal');
const META_PATH = path.join(VOCAL_DIR, 'metadata.json');
const FN_NAME = 'admin-import-questions';
const START = 109;
const END = 136;

// DOCX 数据: { 题号: { meter, bars } }
const docx = {
  109: { meter: '4/4', bars: 9 },
  110: { meter: '4/4', bars: 8 },
  111: { meter: '4/4', bars: 8 },
  112: { meter: '4/4', bars: 8 },
  113: { meter: '4/4', bars: 9 },
  114: { meter: '4/4', bars: 8 },
  115: { meter: '4/4', bars: 8 },
  116: { meter: '4/4', bars: 8 },
  117: { meter: '4/4', bars: 8 },
  118: { meter: '4/4', bars: 8 },
  119: { meter: '2/4', bars: 16 },
  120: { meter: '3/4', bars: 16 },
  121: { meter: '4/4', bars: 8 },
  122: { meter: '3/4', bars: 12 },
  123: { meter: '2/4', bars: 16 },
  124: { meter: '4/4', bars: 8 },
  125: { meter: '3/4', bars: 16 },
  126: { meter: '4/4', bars: 8 },
  127: { meter: '4/4', bars: 8 },
  128: { meter: '3/4', bars: 16 },
  129: { meter: '4/4', bars: 8 },
  130: { meter: '4/4', bars: 8 },
  131: { meter: '3/4', bars: 16 },
  132: { meter: '4/4', bars: 8 },
  133: { meter: '2/4', bars: 16 },
  134: { meter: '4/4', bars: 8 },
  135: { meter: '4/4', bars: 8 },
  136: { meter: '3/4', bars: 16 },
};

function buildStem(n, key, meter, bars, tempo) {
  const keyLabel = key === 'C' ? 'C大调' : `${key}大调`;
  const groupMap = { C: 'C自然调', G: '一升调', F: '一降调' };
  const group = groupMap[key] || 'C自然调';
  return `视唱练习 ${n}（${group}·${keyLabel}，${meter}拍，${bars}小节，♩=${tempo}）`;
}

function buildAnalysis(key) {
  if (key === 'F') return 'F大调视唱，注意 Bb 降号音准，保持节奏稳定。';
  if (key === 'G') return 'G大调视唱，注意 F# 升号音准，保持节奏稳定。';
  return 'C大调视唱，注意音阶自然音准，保持节奏稳定。';
}

function getDiff(meter) {
  if (meter === '4/4' || meter === '2/4') return 1;
  if (meter === '3/4' || meter === '3/8') return 2;
  return 2;
}

function getMaxRec(bars) {
  if (bars >= 12) return 90;
  if (bars >= 9) return 70;
  return 60;
}

function midiToPitch(m) {
  const nn = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const r = Math.round(m);
  const oct = Math.floor(r / 12) - 1;
  return nn[((r % 12) + 12) % 12] + oct;
}

// ======== 步骤 1: 复制文件 ========
console.log('=== 步骤 1: 复制 MIDI/PNG 文件 ===');
for (let n = START; n <= END; n++) {
  for (const ext of ['mid', 'png']) {
    const src = path.join(SRC_DIR, `${n}.${ext}`);
    const dst = path.join(VOCAL_DIR, `${n}.${ext}`);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
    } else {
      console.error(`缺少文件: ${src}`);
      process.exit(1);
    }
  }
  process.stdout.write(`  ${n} `);
}
console.log('\n  完成\n');

// ======== 步骤 2: 解析 MIDI → 生成新题 metadata ========
console.log('=== 步骤 2: 生成新题 metadata (DOCX 覆盖) ===');
const newMeta = [];

for (let n = START; n <= END; n++) {
  const midiPath = path.join(VOCAL_DIR, `${n}.mid`);
  const buf = fs.readFileSync(midiPath);
  const scoreSpec = toScoreSpec(parseMIDI(buf));
  const doc = docx[n];
  const key = 'C'; // 全部 C 大调
  const meter = doc.meter;
  const bars = doc.bars;
  const tempo = 60;

  const totalBeats = scoreSpec.notes.reduce((a, x) => Math.max(a, x.startBeat + x.durationBeats), 0);
  const beatsPerBar = parseInt(meter, 10) || 4;
  const actualBars = Math.ceil(totalBeats / beatsPerBar);

  const item = {
    id: `VOC-GD-${String(100 + n).padStart(4, '0')}`,
    subject: 'sight_singing',
    type: 'sight_singing',
    topicId: 'vocal_key_c',
    difficulty: getDiff(meter),
    stem: buildStem(n, key, meter, bars, tempo),
    midiFile: `data/vocal/${n}.mid`,
    imageFile: `data/vocal/${n}.png`,
    analysis: buildAnalysis(key),
    maxRecordSeconds: getMaxRec(bars),
    practiceRetries: 3,
    examMode: false,
    tempo,
    key,
    meter,
  };

  // 更新 scoreSpec 的 key/meter 为 DOCX 数据
  scoreSpec.keySignature = key;
  scoreSpec.timeSignature = meter;
  item.scoreSpec = scoreSpec;

  newMeta.push(item);
  console.log(`  ✓ Q${n} ${item.id}: ${key}大调 ${meter} ${bars}小节 (MIDI:${actualBars}小节) diff:${item.difficulty} rec:${item.maxRecordSeconds}s`);
}

// ======== 步骤 3: 追加到 metadata.json ========
console.log('\n=== 步骤 3: 追加到 metadata.json ===');
const existMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
console.log(`  已有: ${existMeta.length} 题`);
const merged = [...existMeta, ...newMeta];
fs.writeFileSync(META_PATH, JSON.stringify(merged, null, 2));
console.log(`  更新后: ${merged.length} 题\n`);

// ======== 步骤 4: 生成导入 JSON（只生成新题） ========
console.log('=== 步骤 4: 生成导入 JSON ===');
const fs2 = fs, path2 = path;

// 读取谱面图 base64
function readImageBase64(n) {
  const pngPath = path2.join(VOCAL_DIR, `${n}.png`);
  return fs2.readFileSync(pngPath).toString('base64');
}

// 生成 lite 批次（5 题一批）
const liteBatches = [];
for (let i = 0; i < newMeta.length; i += 5) {
  const batch = newMeta.slice(i, i + 5).map(q => {
    const { midiFile, imageFile, ...rest } = q;
    return rest;
  });
  liteBatches.push(batch);
}

// 生成 asset 批次（1 题一批）
const assetBatches = [];
for (let i = 0; i < newMeta.length; i++) {
  const q = newMeta[i];
  const n = START + i;
  assetBatches.push({
    id: q.id,
    _assetImage: readImageBase64(n),
    _assetImageName: `${n}.png`,
  });
}

const DATA_DIR = path2.join(ROOT, 'data');
const prefix = `vocal-new-${START}-${END}`;

// Write lite batches
for (let i = 0; i < liteBatches.length; i++) {
  const f = path2.join(DATA_DIR, `${prefix}-lite-${i + 1}.json`);
  fs2.writeFileSync(f, JSON.stringify({
    upsert: true,
    uploadAssets: false,
    source: `${prefix}-lite-${i + 1}`,
    questions: liteBatches[i],
  }));
  const kb = (fs2.statSync(f).size / 1024).toFixed(0);
  console.log(`  ${prefix}-lite-${i + 1}.json (${kb}KB, ${liteBatches[i].length}q)`);
}

// Write asset batches
for (let i = 0; i < assetBatches.length; i++) {
  const f = path2.join(DATA_DIR, `${prefix}-asset-${i + 1}.json`);
  fs2.writeFileSync(f, JSON.stringify({
    upsert: true,
    uploadAssets: true,
    source: `${prefix}-asset-${i + 1}`,
    assets: [assetBatches[i]],
  }));
  const kb = (fs2.statSync(f).size / 1024).toFixed(0);
  console.log(`  ${prefix}-asset-${i + 1}.json (${kb}KB)`);
}

console.log(`\n  生成: ${liteBatches.length} lite + ${assetBatches.length} asset`);

// ======== 步骤 5: 导入到云数据库 ========
console.log('\n=== 步骤 5: 导入云数据库 ===');

function invoke(filePath, label) {
  const abs = path2.resolve(filePath).replace(/\\/g, '/');
  const cmd = `npx cloudbase fn invoke ${FN_NAME} -d @${abs} --json 2>&1`;
  const r = execSync(cmd, { timeout: 60000, encoding: 'utf8', stdio: 'pipe' });
  const ok = r.includes('"InvokeResult": 0');
  const m = r.match(/"RetMsg":"({[^}]*})"/);
  let info = '';
  if (m) {
    try {
      const msg = JSON.parse(m[1].replace(/\\"/g, '"'));
      const d = msg.data || msg;
      if (d.questions) info = `imported=${d.questions.imported} updated=${d.questions.updated} failed=${d.questions.failed}`;
      else if (d.assets) info = `updated=${d.assets.updated} uploaded=${d.assets.assetsUploaded} failed=${d.assets.failed}`;
      else info = JSON.stringify(d).slice(0, 100);
    } catch { info = m[1].slice(0, 80); }
  }
  console.log(`  ${label}: ${ok ? 'OK' : 'FAIL'} | ${info}`);
  return ok;
}

// Merge lite batches (5 per merged file)
const mergeSize = 5;
const mergedLiteCount = Math.ceil(liteBatches.length / mergeSize);
const mergedLiteDir = path2.join(DATA_DIR, `${prefix}-lite-merged`);
if (!fs2.existsSync(mergedLiteDir)) fs2.mkdirSync(mergedLiteDir);

for (let g = 0; g < liteBatches.length; g += mergeSize) {
  const group = liteBatches.slice(g, g + mergeSize);
  const allQ = [].concat(...group);
  const mf = path2.join(mergedLiteDir, `lite-merged-${Math.floor(g / mergeSize) + 1}.json`);
  fs2.writeFileSync(mf, JSON.stringify({
    upsert: true,
    uploadAssets: false,
    source: `${prefix}-lite-merged-${Math.floor(g / mergeSize) + 1}`,
    questions: allQ,
  }));
  const kb = (fs2.statSync(mf).size / 1024).toFixed(0);
  invoke(mf, `lite-${Math.floor(g / mergeSize) + 1}/${mergedLiteCount} (${kb}KB, ${allQ.length}q)`);
}

// Asset batches one by one
let assetOk = 0, assetFail = 0;
const failed = [];
for (let i = 0; i < assetBatches.length; i++) {
  const f = path2.join(DATA_DIR, `${prefix}-asset-${i + 1}.json`);
  if (invoke(f, `asset-${i + 1}/${assetBatches.length}`)) assetOk++;
  else { assetFail++; failed.push(i + 1); }
}

// Cleanup merged dir
fs2.rmSync(mergedLiteDir, { recursive: true, force: true });

console.log(`\n=== 完成: lite OK, asset OK=${assetOk} FAIL=${assetFail} ===`);
if (failed.length) console.log(`  失败批次: ${failed.join(', ')}`);
