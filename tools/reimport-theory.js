const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FN_IMPORT = 'admin-import-questions';
const FN_CLEAR = 'admin-clear-questions';
const BATCH_DIR = path.join(ROOT, 'data', 'theory-batches');

// Step 1: 清理论理题 (保留视唱 VOC- 前缀)
console.log('=== Step 1: 清理旧乐理题 (dryRun) ===');
const dryRunPayload = { dryRun: true, keepPrefix: 'VOC-' };
const dryRunFile = path.join(ROOT, 'data', '_clear_dryrun.json');
fs.writeFileSync(dryRunFile, JSON.stringify(dryRunPayload), 'utf8');

try {
  const r = execSync(
    `npx cloudbase fn invoke ${FN_CLEAR} -d @${dryRunFile.replace(/\\/g, '/')} --json 2>&1`,
    { timeout: 60000, encoding: 'utf8', stdio: 'pipe' }
  );
  console.log(r.substring(0, 500));
  fs.unlinkSync(dryRunFile);
} catch (err) {
  console.error('dryRun 失败:', err.message);
  process.exit(1);
}

// 确认执行
console.log('\n=== Step 2: 执行删除 ===');
const doClearFile = path.join(ROOT, 'data', '_clear_do.json');
fs.writeFileSync(doClearFile, JSON.stringify({ dryRun: false, keepPrefix: 'VOC-' }), 'utf8');

try {
  const r = execSync(
    `npx cloudbase fn invoke ${FN_CLEAR} -d @${doClearFile.replace(/\\/g, '/')} --json 2>&1`,
    { timeout: 120000, encoding: 'utf8', stdio: 'pipe' }
  );
  console.log(r.substring(0, 500));
  fs.unlinkSync(doClearFile);
} catch (err) {
  console.error('删除失败:', err.message);
  process.exit(1);
}

// Step 3: 分批导入
console.log('\n=== Step 3: 分批导入 ===');
const batchFiles = fs.readdirSync(BATCH_DIR)
  .filter(f => f.endsWith('.json'))
  .sort();

let totalImported = 0;
let totalFailed = 0;

batchFiles.forEach((f, idx) => {
  const fpath = path.join(BATCH_DIR, f);
  const abs = fpath.replace(/\\/g, '/');
  const kb = (fs.statSync(fpath).size / 1024).toFixed(1);

  const payload = JSON.parse(fs.readFileSync(fpath, 'utf8'));
  const qs = payload.questions;
  const ids = qs[0].id + ' ~ ' + qs[qs.length - 1].id;

  console.log(`[${idx + 1}/${batchFiles.length}] ${f} (${kb}KB) ${ids}`);

  try {
    const r = execSync(
      `npx cloudbase fn invoke ${FN_IMPORT} -d @${abs} --json 2>&1`,
      { timeout: 120000, encoding: 'utf8', stdio: 'pipe' }
    );

    // 解析返回信息
    const m = r.match(/"RetMsg":"({[^}]*})"/);
    let info = '';
    if (m) {
      try {
        const msg = JSON.parse(m[1].replace(/\\"/g, '"'));
        const d = msg.data || msg;
        if (d.questions) {
          info = `total=${d.questions.total} imported=${d.questions.imported} updated=${d.questions.updated} failed=${d.questions.failed}`;
          totalImported += (d.questions.imported || 0);
          totalFailed += (d.questions.failed || 0);
        } else {
          info = JSON.stringify(d).slice(0, 120);
        }
      } catch (e) {
        info = m[1].slice(0, 100);
      }
    }
    console.log(`  OK | ${info}`);
  } catch (err) {
    console.log(`  FAIL | ${err.message}`);
    totalFailed += qs.length;
  }
});

console.log(`\n=== 完成 ===`);
console.log(`导入 ${totalImported} 题, 失败 ${totalFailed} 题`);
