#!/usr/bin/env node
/**
 * 批量调用 admin-import-questions 云函数导入第7批视唱题库
 * 用法: node tools/batch-import-vocal-batch7.js
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

function invoke(fname) {
  const filePath = path.join(DATA_DIR, fname);
  if (!fs.existsSync(filePath)) {
    console.log(`  ✗ 文件不存在: ${fname}`);
    return false;
  }
  const cmd = `npx cloudbase fn invoke admin-import-questions -d @${filePath} --json`;
  try {
    const stdout = execSync(cmd, { encoding: 'utf8', timeout: 120000, stdio: ['pipe', 'pipe', 'pipe'] });
    // 解析输出
    const jsonStart = stdout.indexOf('{');
    if (jsonStart < 0) {
      console.log(`  ✗ 无JSON输出`);
      return false;
    }
    const result = JSON.parse(stdout.slice(jsonStart));
    const ret = JSON.parse(result.data.RetMsg || '{}');
    const data = ret.data || {};
    const stats = data.questions || data.assets || {};
    const duration = result.data.Duration || 0;
    const imported = stats.imported || 0;
    const updated = stats.updated || 0;
    const failed = stats.failed || 0;
    const uploaded = stats.assetsUploaded || 0;
    const parts = [];
    if (imported) parts.push(`新增${imported}`);
    if (updated) parts.push(`更新${updated}`);
    if (uploaded) parts.push(`上传${uploaded}`);
    if (failed) parts.push(`失败${failed}`);
    console.log(`  ✓ ${parts.join(', ')} (${duration}ms)`);
    if (stats.errors && stats.errors.length) {
      stats.errors.forEach(e => console.log(`    ⚠ ${e.id || ''}: ${e.reason}`));
    }
    return failed === 0;
  } catch (err) {
    console.log(`  ✗ 调用失败: ${err.message}`);
    return false;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  console.log('=== 第7批视唱题库 320~379 号 CLI 批量导入 ===\n');

  // 阶段 A: 题目 lite 批次 (12 批)
  console.log('--- 阶段 A: 题目（无图）---');
  for (let i = 1; i <= 12; i++) {
    const fname = `vocal-lite-batch-${i}.json`;
    console.log(`[${i}/12] ${fname}`);
    const ok = invoke(fname);
    if (!ok) {
      console.log('  终止导入，请检查错误');
      return;
    }
    if (i < 12) await sleep(500);
  }

  // 阶段 B: 谱面图 asset 批次 (60 批)
  console.log('\n--- 阶段 B: 谱面图 ---');
  for (let i = 1; i <= 60; i++) {
    const fname = `vocal-asset-batch-${i}.json`;
    console.log(`[${i}/60] ${fname}`);
    const ok = invoke(fname);
    if (!ok) {
      console.log('  终止导入，请检查错误');
      return;
    }
    if (i < 60) await sleep(500);
  }

  console.log('\n=== 全部导入完成 ===');
}

main().catch(console.error);
