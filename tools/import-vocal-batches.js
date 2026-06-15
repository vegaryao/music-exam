/**
 * 批量导入视唱题目（合并 lite 批次 + 逐批 asset）
 * 用法: node tools/import-vocal-batches.js
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const FN_NAME = 'admin-import-questions';
const LITE_MERGE_SIZE = 5;

function invokeFile(filePath, label) {
  const absPath = path.resolve(filePath).replace(/\\/g, '/');
  console.log(`\n===== ${label} =====`);
  const size = (fs.statSync(filePath).size / 1024).toFixed(0);
  console.log(`  size: ${size}KB  file: ${absPath}`);

  const cmd = `npx cloudbase fn invoke ${FN_NAME} -d @${absPath} --json 2>&1`;
  try {
    const result = execSync(cmd, { timeout: 120000, encoding: 'utf8', stdio: 'pipe' });

    const success = result.includes('"InvokeResult": 0');
    const match = result.match(/"RetMsg":"({[^}]*})"/);
    if (match) {
      try {
        const msg = JSON.parse(match[1].replace(/\\"/g, '"'));
        const info = msg.data || msg;
        // 精简输出
        if (info.cleanup) {
          console.log(`  cleanup: removed=${info.cleanup.removed}`);
        } else if (info.questions) {
          console.log(`  questions: total=${info.questions.total} imported=${info.questions.imported} updated=${info.questions.updated} failed=${info.questions.failed}`);
          if (info.questions.errors && info.questions.errors.length) {
            console.log('  errors:', JSON.stringify(info.questions.errors));
          }
        } else if (info.assets) {
          console.log(`  assets: total=${info.assets.total} updated=${info.assets.updated} failed=${info.assets.failed} uploaded=${info.assets.assetsUploaded}`);
          if (info.assets.errors && info.assets.errors.length) {
            console.log('  errors:', JSON.stringify(info.assets.errors));
          }
        } else if (info.papers) {
          console.log(`  papers: total=${info.papers.total} imported=${info.papers.imported} updated=${info.papers.updated}`);
        } else {
          console.log('  result:', JSON.stringify(info));
        }
      } catch {
        console.log('  RetMsg:', match[1]);
      }
    }

    if (success) {
      console.log('  => OK');
      return true;
    } else {
      console.log('  => FAIL');
      console.log('  output tail:', result.slice(-400));
      return false;
    }
  } catch (err) {
    console.error('  => ERROR:', err.message);
    if (err.stderr) console.error('  stderr:', err.stderr.slice(0, 500));
    if (err.stdout) console.error('  stdout:', err.stdout.slice(0, 500));
    return false;
  }
}

console.log('========================================');
console.log('  视唱题库批量导入');
console.log('========================================');

// Step 1: Cleanup
invokeFile(path.join(DATA_DIR, 'vocal-cleanup.json'), 'cleanup');

// Step 2: Merge lite batches into larger files
const liteFiles = [];
for (let i = 1; i <= 22; i++) {
  liteFiles.push(path.join(DATA_DIR, `vocal-lite-batch-${i}.json`));
}

const liteMergedDir = path.join(DATA_DIR, 'vocal-lite-merged');
if (!fs.existsSync(liteMergedDir)) fs.mkdirSync(liteMergedDir);

const totalMerged = Math.ceil(liteFiles.length / LITE_MERGE_SIZE);
for (let g = 0; g < liteFiles.length; g += LITE_MERGE_SIZE) {
  const group = liteFiles.slice(g, g + LITE_MERGE_SIZE);
  const allQuestions = [];
  for (const f of group) {
    const data = JSON.parse(fs.readFileSync(f, 'utf8'));
    allQuestions.push(...data.questions);
  }
  const merged = {
    upsert: true,
    uploadAssets: false,
    source: 'vocal-lite-merged-' + (Math.floor(g / LITE_MERGE_SIZE) + 1),
    questions: allQuestions,
  };
  const idx = Math.floor(g / LITE_MERGE_SIZE) + 1;
  const mergedFile = path.join(liteMergedDir, `lite-merged-${idx}.json`);
  fs.writeFileSync(mergedFile, JSON.stringify(merged));
  const fileSize = (fs.statSync(mergedFile).size / 1024).toFixed(0);
  invokeFile(mergedFile, `lite-merged-${idx}/${totalMerged} (${fileSize}KB, ${allQuestions.length}q)`);
}

// Step 3: Asset batches one by one (each ~70KB, can't merge)
let assetOk = 0, assetFail = 0;
const failedAssets = [];
for (let i = 1; i <= 108; i++) {
  const file = path.join(DATA_DIR, `vocal-asset-batch-${i}.json`);
  if (invokeFile(file, `asset-${i}/108`)) {
    assetOk++;
  } else {
    assetFail++;
    failedAssets.push(i);
  }
}

// Step 4: Papers
invokeFile(path.join(DATA_DIR, 'vocal-papers-import.json'), 'papers');

console.log(`\n========================================`);
console.log(`  完成: Asset 成功 ${assetOk}, 失败 ${assetFail}`);
if (failedAssets.length) console.log(`  失败批次: ${failedAssets.join(', ')}`);
console.log(`========================================`);
