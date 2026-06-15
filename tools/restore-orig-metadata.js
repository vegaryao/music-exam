/**
 * 恢复 metadata.json: Q1-78 用原始版本(3c09739), Q79-108 保留当前版本
 * 注意: VOC-GD-0101 的 parseInt 结果是 101 (leading zero)
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const META_PATH = path.join(ROOT, 'data', 'vocal', 'metadata.json');

function qNum(q) {
  return parseInt(q.id.replace('VOC-GD-', ''));
}

// 1. 从 git 获取原始版本
console.log('提取原始 metadata (commit 3c09739)...');
const origRaw = execSync('git show 3c09739:data/vocal/metadata.json', {
  cwd: ROOT, encoding: 'utf8', stdio: 'pipe', maxBuffer: 50 * 1024 * 1024,
});
const origAll = JSON.parse(origRaw);
// IDs: VOC-GD-0101~0178, parseInt → 101~178
const origQ1_78 = origAll.filter(q => {
  const n = qNum(q);
  return n >= 101 && n <= 178;
});
console.log(`原始 Q1-78 (IDs 0101-0178): ${origQ1_78.length} 题`);

// 2. 读取当前版本 Q79-108
console.log('读取当前 metadata...');
const curAll = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
// IDs: VOC-GD-0179~0208, parseInt → 179~208
const curQ79_108 = curAll.filter(q => {
  const n = qNum(q);
  return n >= 179 && n <= 208;
});
console.log(`当前 Q79-108 (IDs 0179-0208): ${curQ79_108.length} 题`);

// 3. 合并
const merged = [...origQ1_78, ...curQ79_108];
console.log(`合并后: ${merged.length} 题`);

// 4. 备份并写入
const bak = META_PATH.replace('.json', '.bak.json');
fs.copyFileSync(META_PATH, bak);
fs.writeFileSync(META_PATH, JSON.stringify(merged, null, 2));
console.log(`已写入 ${META_PATH}`);

// 5. 验证抽样
const verify = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
const sampleNums = [101, 102, 120, 140, 141, 142, 145, 150, 160, 170, 178, 179, 180, 190, 200, 208];
console.log('\n=== 抽样验证 ===');
for (const q of verify) {
  const n = qNum(q);
  if (sampleNums.includes(n)) {
    console.log(`  ${q.id} (#${n-100}): ${q.stem.slice(0,50)} | topicId:${q.topicId} | diff:${q.difficulty} | key:${q.key||'-'} | meter:${q.meter||'-'}`);
  }
}
