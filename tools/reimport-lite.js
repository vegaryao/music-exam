/**
 * 重新导入 lite 批次（更新题目元数据，图片不动）
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FN = 'admin-import-questions';

function invoke(filePath, label) {
  const abs = path.resolve(filePath).replace(/\\/g, '/');
  const cmd = `npx cloudbase fn invoke ${FN} -d @${abs} --json 2>&1`;
  const r = execSync(cmd, { timeout: 60000, encoding: 'utf8', stdio: 'pipe' });
  const ok = r.includes('"InvokeResult": 0');
  const m = r.match(/"RetMsg":"({[^}]*})"/);
  let info = '';
  if (m) {
    try {
      const msg = JSON.parse(m[1].replace(/\\"/g, '"'));
      const d = msg.data || msg;
      if (d.questions) {
        info = `total=${d.questions.total} imported=${d.questions.imported} updated=${d.questions.updated} failed=${d.questions.failed}`;
      } else if (d.papers) {
        info = `papers total=${d.papers.total} imported=${d.papers.imported}`;
      } else {
        info = JSON.stringify(d).slice(0, 120);
      }
    } catch (e) {
      info = m[1].slice(0, 100);
    }
  }
  console.log(`${label}: ${ok ? 'OK' : 'FAIL'} | ${info}`);
  return ok;
}

// 合并 lite 批次 (22 个 → 5 个)
const DATA = path.join(ROOT, 'data');
const mergedDir = path.join(DATA, 'vocal-lite-merged');
if (!fs.existsSync(mergedDir)) fs.mkdirSync(mergedDir);

let totalOk = 0, totalFail = 0;

// Cleanup first
invoke(path.join(DATA, 'vocal-cleanup.json'), 'cleanup');

for (let g = 0; g < 5; g++) {
  const questions = [];
  for (let i = g * 5 + 1; i <= Math.min((g + 1) * 5, 22); i++) {
    const d = JSON.parse(fs.readFileSync(path.join(DATA, `vocal-lite-batch-${i}.json`), 'utf8'));
    questions.push(...d.questions);
  }
  const merged = {
    upsert: true,
    uploadAssets: false,
    source: `vocal-lite-merged-${g + 1}`,
    questions,
  };
  const mf = path.join(mergedDir, `lite-merged-${g + 1}.json`);
  fs.writeFileSync(mf, JSON.stringify(merged));
  const kb = (fs.statSync(mf).size / 1024).toFixed(0);
  if (invoke(mf, `lite-merged-${g + 1}/5 (${kb}KB, ${questions.length}q)`)) totalOk++;
  else totalFail++;
}

// Papers
if (invoke(path.join(DATA, 'vocal-papers-import.json'), 'papers')) totalOk++;
else totalFail++;

console.log(`\nDone: OK=${totalOk} FAIL=${totalFail}`);
