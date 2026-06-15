/**
 * 导入新增 300 道乐理题 (TY-GD-301 ~ 600)
 * 用法: node tools/import-new-theory.js
 *
 * 前置条件:
 *   1. cloudbase CLI 已安装并登录
 *   2. admin-import-questions 云函数已部署
 *   3. 用户已检查 data/new-theory/ 下的题目文件
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FN = 'admin-import-questions';
const IMPORT_FILE = path.join(ROOT, 'data', 'new-theory', 'import-301-600.json');

if (!fs.existsSync(IMPORT_FILE)) {
  console.error('导入文件不存在: ' + IMPORT_FILE);
  console.error('请先运行合并步骤生成导入文件');
  process.exit(1);
}

const abs = IMPORT_FILE.replace(/\\/g, '/');
const kb = (fs.statSync(IMPORT_FILE).size / 1024).toFixed(1);
console.log(`导入文件: ${IMPORT_FILE} (${kb} KB)`);

// 分批：每批 50 题，避免单次调用超时
const payload = JSON.parse(fs.readFileSync(IMPORT_FILE, 'utf8'));
const allQuestions = payload.questions;
const BATCH_SIZE = 50;
const batches = [];
for (let i = 0; i < allQuestions.length; i += BATCH_SIZE) {
  batches.push(allQuestions.slice(i, i + BATCH_SIZE));
}

console.log(`共 ${allQuestions.length} 题，分 ${batches.length} 批导入\n`);

let totalImported = 0;
let totalFailed = 0;

batches.forEach((batch, idx) => {
  const batchPayload = {
    upsert: true,
    uploadAssets: false,
    source: `new-theory-batch-${idx + 1}`,
    questions: batch
  };

  const tmpFile = path.join(ROOT, 'data', 'new-theory', `_import_batch_${idx + 1}.json`);
  fs.writeFileSync(tmpFile, JSON.stringify(batchPayload), 'utf8');
  const tmpAbs = tmpFile.replace(/\\/g, '/');

  const ids = batch[0].id + ' ~ ' + batch[batch.length - 1].id;
  console.log(`[${idx + 1}/${batches.length}] ${ids} (${batch.length} 题)`);

  try {
    const cmd = `npx cloudbase fn invoke ${FN} -d @${tmpAbs} --json 2>&1`;
    const r = execSync(cmd, { timeout: 120000, encoding: 'utf8', stdio: 'pipe' });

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
    totalFailed += batch.length;
  }

  // 清理临时文件
  try { fs.unlinkSync(tmpFile); } catch (_) {}
});

console.log(`\n完成: 导入 ${totalImported} 题, 失败 ${totalFailed} 题`);
