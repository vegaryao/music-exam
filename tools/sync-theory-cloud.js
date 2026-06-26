/**
 * 同步修复后的乐理题库到云数据库
 * 步骤: 1) 云库清理论理题 (保留视唱VOC- / 练耳EAR-)
 *       2) 分批导入 468 道修复后乐理题
 *
 * 用法: node tools/sync-theory-cloud.js [--dryRun]
 *       不加参数则直接执行
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FN_IMPORT = 'admin-import-questions';
const FN_CLEAR = 'admin-clear-questions';
const BATCH_SIZE = 40;

const isDryRun = process.argv.includes('--dryRun');

function invokeCloudFn(fnName, payload, timeout = 120000) {
  const tmpFile = path.join(ROOT, 'data', '_tmp_invoke.json');
  fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
  const abs = tmpFile.replace(/\\/g, '/');

  try {
    const cmd = `npx cloudbase fn invoke ${fnName} -d @${abs} --json 2>&1`;
    const r = execSync(cmd, { timeout, encoding: 'utf8', stdio: 'pipe' });
    fs.unlinkSync(tmpFile);

    // cloudbase CLI 输出: 先有 "数据加载中..." 提示行，然后是一个 JSON 对象
    // RetMsg 是双编码的 JSON 字符串
    const jsonStart = r.indexOf('{');
    if (jsonStart === -1) return { raw: r.substring(0, 300) };

    try {
      const outer = JSON.parse(r.substring(jsonStart));
      const retMsg = JSON.parse(outer.data.RetMsg);
      return retMsg;
    } catch (_) {}

    return { raw: r.substring(0, 300) };
  } catch (err) {
    try { fs.unlinkSync(tmpFile); } catch (_) {}
    throw new Error(`云函数 ${fnName} 调用失败: ${err.message}`);
  }
}

// ---- 合并题目 ----
const q1 = require('../data/questions.json');
const q2 = require('../data/new-theory/all-301-600.json');
const allQuestions = [...q1, ...q2].sort((a, b) => {
  const na = parseInt(a.id.replace('TY-GD-', ''), 10);
  const nb = parseInt(b.id.replace('TY-GD-', ''), 10);
  return na - nb;
});

console.log(`合并题目: questions.json(${q1.length}) + all-301-600(${q2.length}) = ${allQuestions.length} 题`);
console.log(`ID 范围: ${allQuestions[0].id} ~ ${allQuestions[allQuestions.length - 1].id}\n`);

// ---- Step 1: 云库清理论理题 ----
console.log('=== Step 1: 清除云库旧乐理题 ===');
const clearPayload = { dryRun: true, keepPrefix: 'VOC-', keepPrefixes: ['EAR-'] };

if (isDryRun) {
  console.log('[DRY RUN] 预览范围...');
}
const dryRes = invokeCloudFn(FN_CLEAR, clearPayload);
console.log('云库状态:', JSON.stringify(dryRes, null, 2));

if (dryRes.data && dryRes.data.delete === 0) {
  console.log('\n无需删除，跳过清题步骤。');
} else if (isDryRun) {
  const ids = dryRes.data && dryRes.data.deleteIds;
  console.log(`\n[DRY RUN] 将删除 ${dryRes.data.delete} 题，保留 ${dryRes.data.keep} 题`);
  if (ids && ids.length <= 20) console.log('待删ID:', ids.join(', '));
  console.log('\n移除 --dryRun 参数以执行实际删除。');
  process.exit(0);
} else {
  const doClearPayload = { dryRun: false, keepPrefix: 'VOC-', keepPrefixes: ['EAR-'] };
  console.log('\n执行删除...');
  const doRes = invokeCloudFn(FN_CLEAR, doClearPayload, 180000);
  console.log('删除结果:', JSON.stringify(doRes, null, 2));
}

if (isDryRun) process.exit(0);

// ---- Step 2: 分批导入修复题 ----
console.log('\n=== Step 2: 分批导入修复题 ===');
const batches = [];
for (let i = 0; i < allQuestions.length; i += BATCH_SIZE) {
  batches.push(allQuestions.slice(i, i + BATCH_SIZE));
}
console.log(`共 ${batches.length} 批, 每批 ≤${BATCH_SIZE} 题`);

let totalImported = 0, totalUpdated = 0, totalFailed = 0;

batches.forEach((batch, idx) => {
  const ids = `${batch[0].id} ~ ${batch[batch.length - 1].id}`;
  const payload = {
    upsert: true,
    uploadAssets: false,
    source: `theory-fix-batch-${idx + 1}`,
    questions: batch,
  };

  const label = `[${idx + 1}/${batches.length}]`;
  process.stdout.write(`${label} ${ids} (${batch.length}题) ... `);

  try {
    const res = invokeCloudFn(FN_IMPORT, payload, 180000);
    const q = res.data && res.data.questions;
    if (q) {
      totalImported += (q.imported || 0);
      totalUpdated += (q.updated || 0);
      totalFailed += (q.failed || 0);
      console.log(`OK | 新增${q.imported} 更新${q.updated} 失败${q.failed}`);
    } else {
      console.log(`OK | ${JSON.stringify(res).substring(0, 100)}`);
    }
  } catch (err) {
    totalFailed += batch.length;
    console.log(`FAIL | ${err.message}`);
  }
});

console.log(`\n=== 完成 ===`);
console.log(`新增: ${totalImported}, 更新: ${totalUpdated}, 失败: ${totalFailed}`);
