/**
 * 新增视唱题 Q253-319，追加到已有 Q1-252
 * 用法: node tools/add-vocal-253-319.js [--dry] [--noimport]
 *
 * --dry:    只生成 metadata 和 JSON，不导入云数据库
 * --noimport: 同上
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { parseMIDI, toScoreSpec } = require('./midi-parser');

const ROOT = path.join(__dirname, '..');
const SRC_DIR = 'c:/Users/vegaryao/Desktop/视唱题库/6';
const VOCAL_DIR = path.join(ROOT, 'data', 'vocal');
const META_PATH = path.join(VOCAL_DIR, 'metadata.json');
const FN_NAME = 'admin-import-questions';
const START = 253;
const END = 319;
const KEY = 'C';

// 从调号拍号.docx 提取的元数据
const docx = {
  253: { meter: '4/4', bars: 8 },
  254: { meter: '3/4', bars: 16 },
  255: { meter: '2/4', bars: 16 },
  256: { meter: '4/4', bars: 8 },
  257: { meter: '3/4', bars: 16 },
  258: { meter: '2/4', bars: 16 },
  259: { meter: '2/4', bars: 16 },
  260: { meter: '4/4', bars: 8 },
  261: { meter: '3/4', bars: 16 },
  262: { meter: '4/4', bars: 8 },
  263: { meter: '2/4', bars: 16 },
  264: { meter: '3/4', bars: 16 },
  265: { meter: '3/4', bars: 16 },
  266: { meter: '4/4', bars: 8 },
  267: { meter: '3/4', bars: 16 },
  268: { meter: '2/4', bars: 16 },
  269: { meter: '4/4', bars: 8 },
  270: { meter: '4/4', bars: 8 },
  271: { meter: '3/4', bars: 16 },
  272: { meter: '4/4', bars: 8 },
  273: { meter: '2/4', bars: 16 },
  274: { meter: '3/4', bars: 16 },
  275: { meter: '4/4', bars: 8 },
  276: { meter: '4/4', bars: 8 },
  277: { meter: '3/4', bars: 16 },
  278: { meter: '2/4', bars: 16 },
  279: { meter: '3/4', bars: 16 },
  280: { meter: '4/4', bars: 8 },
  281: { meter: '2/4', bars: 16 },
  282: { meter: '2/4', bars: 16 },
  283: { meter: '4/4', bars: 8 },
  284: { meter: '4/4', bars: 8 },
  285: { meter: '2/4', bars: 16 },
  286: { meter: '3/4', bars: 16 },
  287: { meter: '3/4', bars: 16 },
  288: { meter: '4/4', bars: 8 },
  289: { meter: '2/4', bars: 18 },
  290: { meter: '3/4', bars: 16 },
  291: { meter: '4/4', bars: 8 },
  292: { meter: '4/4', bars: 8 },
  293: { meter: '4/4', bars: 8 },
  294: { meter: '3/4', bars: 16 },
  295: { meter: '2/4', bars: 16 },
  296: { meter: '4/4', bars: 8 },
  297: { meter: '3/4', bars: 16 },
  298: { meter: '4/4', bars: 8 },
  299: { meter: '4/4', bars: 8 },
  300: { meter: '4/4', bars: 8 },
  301: { meter: '2/4', bars: 16 },
  302: { meter: '2/4', bars: 16 },
  303: { meter: '2/4', bars: 16 },
  304: { meter: '3/4', bars: 16 },
  305: { meter: '3/4', bars: 16 },
  306: { meter: '4/4', bars: 8 },
  307: { meter: '4/4', bars: 8 },
  308: { meter: '4/4', bars: 8 },
  309: { meter: '2/4', bars: 16 },
  310: { meter: '2/4', bars: 16 },
  311: { meter: '2/4', bars: 16 },
  312: { meter: '3/4', bars: 16 },
  313: { meter: '4/4', bars: 8 },
  314: { meter: '3/4', bars: 16 },
  315: { meter: '3/4', bars: 16 },
  316: { meter: '4/4', bars: 12 },
  317: { meter: '4/4', bars: 8 },
  318: { meter: '4/4', bars: 8 },
  319: { meter: '3/4', bars: 16 },
};

const DRY = process.argv.includes('--dry') || process.argv.includes('--noimport');

function buildStem(n, meter, bars) {
  return `视唱练习 ${n}（C自然调·C大调，${meter}拍，${bars}小节，♩=60）`;
}

function getDiff(meter) {
  if (meter === '4/4' || meter === '2/4') return 1;
  if (meter === '3/4' || meter === '3/8') return 2;
  return 2;
}

function getMaxRec(bars) {
  if (bars >= 14) return 90;
  if (bars >= 10) return 75;
  if (bars >= 9) return 70;
  return 60;
}

// ======== 步骤 1: 复制文件 ========
console.log('=== 步骤 1: 复制 MIDI/PNG 文件 ===');
let copied = 0, skipped = 0;
for (let n = START; n <= END; n++) {
  for (const ext of ['mid', 'png']) {
    const src = path.join(SRC_DIR, `${n}.${ext}`);
    const dst = path.join(VOCAL_DIR, `${n}.${ext}`);
    if (!fs.existsSync(src)) {
      console.error(`  缺少源文件: ${src}`);
      process.exit(1);
    }
    if (fs.existsSync(dst)) {
      skipped++;
      continue;
    }
    fs.copyFileSync(src, dst);
    copied++;
  }
  if ((n - START + 1) % 10 === 0) console.log(`  已处理 ${n - START + 1}/${END - START + 1}`);
}
console.log(`  完成: 复制 ${copied} 个, 跳过 ${skipped} 个（已存在）\n`);

// ======== 步骤 2: 解析 MIDI → 生成 metadata ========
console.log('=== 步骤 2: 解析 MIDI → 生成 metadata ===');
const newMeta = [];

for (let n = START; n <= END; n++) {
  const midiPath = path.join(VOCAL_DIR, `${n}.mid`);
  const buf = fs.readFileSync(midiPath);
  const scoreSpec = toScoreSpec(parseMIDI(buf));
  const doc = docx[n];
  const meter = doc.meter;
  const bars = doc.bars;
  const tempo = 60;

  scoreSpec.keySignature = KEY;
  scoreSpec.timeSignature = meter;
  scoreSpec.tempo = tempo;

  const totalBeats = scoreSpec.notes.reduce((a, x) => Math.max(a, x.startBeat + x.durationBeats), 0);
  const beatsPerBar = parseInt(meter, 10) || 4;
  const actualBars = Math.ceil(totalBeats / beatsPerBar);

  const item = {
    id: `VOC-GD-${String(100 + n).padStart(4, '0')}`,
    subject: 'sight_singing',
    type: 'sight_singing',
    topicId: 'vocal_key_c',
    difficulty: getDiff(meter),
    stem: buildStem(n, meter, bars),
    midiFile: `data/vocal/${n}.mid`,
    imageFile: `data/vocal/${n}.png`,
    analysis: 'C大调视唱，注意音阶自然音准，保持节奏稳定。',
    maxRecordSeconds: getMaxRec(bars),
    practiceRetries: 3,
    examMode: false,
    tempo,
    key: KEY,
    meter,
    scoreSpec,
  };

  newMeta.push(item);
  const status = actualBars !== bars ? ` (MIDI=${actualBars}≠DOCX=${bars})` : '';
  console.log(`  ✓ Q${n} ${item.id}: C大调 ${meter} ${bars}小节 diff:${item.difficulty} rec:${item.maxRecordSeconds}s${status}`);
}

// ======== 步骤 3: 追加到 metadata.json ========
console.log('\n=== 步骤 3: 更新 metadata.json ===');
const existMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
console.log(`  已有: ${existMeta.length} 题`);
// 去重：如果已有相同 ID 则不重复追加
const existIds = new Set(existMeta.map(q => q.id));
const toAdd = newMeta.filter(q => !existIds.has(q.id));
if (toAdd.length < newMeta.length) {
  console.log(`  跳过 ${newMeta.length - toAdd.length} 个重复 ID`);
}
const merged = [...existMeta, ...toAdd];
fs.writeFileSync(META_PATH, JSON.stringify(merged, null, 2));
console.log(`  更新后: ${merged.length} 题 (+${toAdd.length})\n`);

// ======== 步骤 4: 生成导入 JSON ========
console.log('=== 步骤 4: 生成导入 JSON ===');

function readImageBase64(n) {
  const pngPath = path.join(VOCAL_DIR, `${n}.png`);
  return fs.readFileSync(pngPath).toString('base64');
}

// lite 批次（10 题一批，不含 base64 图片）
const LITE_SIZE = 10;
const liteBatches = [];
for (let i = 0; i < toAdd.length; i += LITE_SIZE) {
  const batch = toAdd.slice(i, i + LITE_SIZE).map(q => {
    const { midiFile, imageFile, ...rest } = q;
    return rest;
  });
  liteBatches.push(batch);
}

// asset 批次（1 题一批，含 base64 图片）
const assetBatches = [];
for (let i = 0; i < toAdd.length; i++) {
  const q = toAdd[i];
  const n = START + newMeta.indexOf(q);
  assetBatches.push({
    id: q.id,
    _assetImage: readImageBase64(n),
    _assetImageName: `${n}.png`,
  });
}

const DATA_DIR = path.join(ROOT, 'data');
const prefix = `vocal-new-${START}-${END}`;

// 写 lite 批次
for (let i = 0; i < liteBatches.length; i++) {
  const f = path.join(DATA_DIR, `${prefix}-lite-${i + 1}.json`);
  fs.writeFileSync(f, JSON.stringify({
    upsert: true,
    uploadAssets: false,
    source: `${prefix}-lite-${i + 1}`,
    questions: liteBatches[i],
  }));
  const kb = (fs.statSync(f).size / 1024).toFixed(0);
  console.log(`  ${prefix}-lite-${i + 1}.json (${kb}KB, ${liteBatches[i].length}q)`);
}

// 写 asset 批次
for (let i = 0; i < assetBatches.length; i++) {
  const f = path.join(DATA_DIR, `${prefix}-asset-${i + 1}.json`);
  fs.writeFileSync(f, JSON.stringify({
    upsert: true,
    uploadAssets: true,
    source: `${prefix}-asset-${i + 1}`,
    assets: [assetBatches[i]],
  }));
  const kb = (fs.statSync(f).size / 1024).toFixed(0);
  console.log(`  ${prefix}-asset-${i + 1}.json (${kb}KB)`);
}

console.log(`\n  生成: ${liteBatches.length} lite + ${assetBatches.length} asset`);

// ======== 步骤 5: 导入云数据库 ========
if (DRY) {
  console.log('\n=== DRY RUN: 跳过云数据库导入 ===');
  console.log('准备好后执行: npx cloudbase fn invoke admin-import-questions -d @<batch.json> --json');
  process.exit(0);
}

console.log('\n=== 步骤 5: 导入云数据库 ===');

function invoke(filePath, label) {
  const abs = path.resolve(filePath).replace(/\\/g, '/');
  const cmd = `npx cloudbase fn invoke ${FN_NAME} -d @${abs} --json 2>&1`;
  try {
    const r = execSync(cmd, { timeout: 120000, encoding: 'utf8', stdio: 'pipe' });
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
  } catch (err) {
    console.error(`  ${label}: ERROR | ${err.message.slice(0, 120)}`);
    return false;
  }
}

// 先导入 lite（题目元数据，不含图片）
console.log('--- 导入题目元数据 ---');
let liteOk = 0, liteFail = 0;
for (let i = 0; i < liteBatches.length; i++) {
  const f = path.join(DATA_DIR, `${prefix}-lite-${i + 1}.json`);
  if (invoke(f, `lite-${i + 1}/${liteBatches.length}`)) liteOk++;
  else liteFail++;
}

// 再导入 asset（谱面图片）
console.log('\n--- 导入谱面图片 ---');
let assetOk = 0, assetFail = 0;
const failed = [];
for (let i = 0; i < assetBatches.length; i++) {
  const f = path.join(DATA_DIR, `${prefix}-asset-${i + 1}.json`);
  if (invoke(f, `asset-${i + 1}/${assetBatches.length}`)) assetOk++;
  else { assetFail++; failed.push(i + 1); }
}

console.log(`\n=== 完成: lite OK=${liteOk} FAIL=${liteFail}, asset OK=${assetOk} FAIL=${assetFail} ===`);
if (failed.length) console.log(`  失败批次: ${failed.join(', ')}`);
