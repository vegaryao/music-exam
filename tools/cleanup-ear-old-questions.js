/**
 * 删除练耳老题（保留 EAR-GD-0001 ~ EAR-GD-0020）
 * 用法: node tools/cleanup-ear-old-questions.js
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(ROOT, 'tmp-ear-cleanup.json');

const KEEP = new Set();
for (let i = 1; i <= 20; i++) KEEP.add(`EAR-GD-${String(i).padStart(4, '0')}`);

function parseRetMsg(cliOutput) {
  // CLI 输出第一行是 "- 数据加载中..."，后续是 JSON
  const lines = cliOutput.split('\n');
  const jsonStart = lines.findIndex(l => l.trim().startsWith('{'));
  if (jsonStart < 0) return null;
  try {
    const outer = JSON.parse(lines.slice(jsonStart).join('\n'));
    const retMsg = outer.data && outer.data.RetMsg;
    if (!retMsg) return null;
    return JSON.parse(retMsg);
  } catch (e) {
    console.error('解析失败:', e.message);
    return null;
  }
}

function cli(fn, payload) {
  fs.writeFileSync(TMP, JSON.stringify(payload));
  const abs = TMP.replace(/\\/g, '/');
  return execSync(`npx cloudbase fn invoke ${fn} -d @${abs} --json 2>&1`, {
    timeout: 60000, encoding: 'utf8', stdio: 'pipe',
  });
}

// 1. 查询
const queryOut = cli('question-list', { subject: 'ear_training', page: 1, pageSize: 200 });
const ret = parseRetMsg(queryOut);
if (!ret || ret.code !== 0) {
  console.error('查询失败');
  console.log(queryOut.slice(-500));
  process.exit(1);
}

const all = ret.data.list || [];
console.log(`练耳题总数: ${ret.data.total}`);

const keepList = all.filter(q => KEEP.has(q.id));
const oldList = all.filter(q => !KEEP.has(q.id));
console.log(`保留: ${keepList.length}, 待删: ${oldList.length}`);

if (!oldList.length) {
  console.log('无老题');
  fs.unlinkSync(TMP);
  process.exit(0);
}

oldList.forEach(q => console.log(`  ${q.id}  ${q.stem}`));

// 2. 删除（分批）
const BATCH = 50;
let totalDeleted = 0;
for (let i = 0; i < oldList.length; i += BATCH) {
  const ids = oldList.slice(i, i + BATCH).map(q => q.id);
  console.log(`\n批次 ${Math.floor(i / BATCH) + 1}: ${ids.length} 题`);
  const delOut = cli('admin-import-questions', { deleteQuestionIds: ids });
  const delRet = parseRetMsg(delOut);
  if (delRet && delRet.code === 0 && delRet.data && delRet.data.deleted) {
    const d = delRet.data.deleted;
    console.log(`  deleted=${d.deleted} notFound=${d.notFound} errors=${(d.errors||[]).length}`);
    totalDeleted += d.deleted || 0;
  } else {
    console.log('  响应:', delOut.slice(-300));
  }
}

fs.unlinkSync(TMP);
console.log(`\n共删除 ${totalDeleted} 道老题`);
