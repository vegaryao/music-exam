/**
 * 修复乐理题库：
 *   1) 删除所有综合题 (topicLabel === '综合题')
 *   2) 将每个选项的 key 按位置重新赋值 (位置0→A, 1→B, 2→C, 3→D / T→F)；
 *      答案不变（因为旧显示也是位置映射，所以语义一致）
 * 用法: node tools/fix-theory-questions.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function loadJSON(filePath) {
  const fullPath = path.resolve(ROOT, filePath);
  if (!fs.existsSync(fullPath)) return [];
  return require(fullPath);
}

function saveJSON(filePath, data) {
  const fullPath = path.resolve(ROOT, filePath);
  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`  已写入: ${filePath} (${data.length} 题)`);
}

/**
 * 将选项 key 按数组位置重新赋值
 * 返回新选项数组 + 是否做了修改
 */
function reassignKeys(options) {
  if (!Array.isArray(options) || options.length === 0) return { options, changed: false };
  if (typeof options[0] !== 'object' || !options[0].key) return { options, changed: false };

  const labelOrder = options.length === 2 ? ['T', 'F'] : ['A', 'B', 'C', 'D'];
  const origKeys = options.map(o => o.key).join('');

  const newOptions = options.map((opt, i) => {
    const newKey = labelOrder[i] || String.fromCharCode(65 + i);
    if (opt.key === newKey) return opt;
    return { ...opt, key: newKey };
  });

  const newKeys = newOptions.map(o => o.key).join('');
  return { options: newOptions, changed: origKeys !== newKeys };
}

function fixFile(filePath) {
  const questions = loadJSON(filePath);
  const before = questions.length;

  // 删除综合题
  const compCount = questions.filter(q => q.topicLabel === '综合题').length;
  let filtered = questions.filter(q => q.topicLabel !== '综合题');

  // 选项 key 按位置重赋值
  let keyFixed = 0;
  filtered = filtered.map(q => {
    if (!Array.isArray(q.options) || q.options.length <= 1) return q;
    const { options, changed } = reassignKeys(q.options);
    if (changed) keyFixed++;
    return { ...q, options };
  });

  saveJSON(filePath, filtered);
  return { before, after: filtered.length, compDeleted: compCount, keyFixed };
}

// 执行
console.log('=== 修复 questions.json (1-300) ===');
const r1 = fixFile('data/questions.json');
console.log(`  删除前: ${r1.before} → 删除后: ${r1.after} (综合题删${r1.compDeleted}, key修正${r1.keyFixed})`);

console.log('\n=== 修复 all-301-600.json ===');
const r2 = fixFile('data/new-theory/all-301-600.json');
console.log(`  删除前: ${r2.before} → 删除后: ${r2.after} (综合题删${r2.compDeleted}, key修正${r2.keyFixed})`);

console.log(`\n总计: ${r1.before + r2.before} → ${r1.after + r2.after} (减少${r1.compDeleted + r2.compDeleted}题)`);
console.log(`Key 按位置重赋值: ${r1.keyFixed + r2.keyFixed} 题`);
