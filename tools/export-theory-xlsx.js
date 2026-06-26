/**
 * 导出全部乐理题到 XLSX
 * 用法: node tools/export-theory-xlsx.js
 * 输出: data/乐理题库导出.xlsx
 */
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');

function loadJSON(filePath) {
  const fullPath = path.resolve(ROOT, filePath);
  if (!fs.existsSync(fullPath)) return [];
  return require(fullPath);
}

// 合并两个数据源
const q1 = loadJSON('data/questions.json');          // TY-GD-1 ~ 300
const q2 = loadJSON('data/new-theory/all-301-600.json'); // TY-GD-301 ~ 600

// 按 ID 数字排序
const allQuestions = [...q1, ...q2].sort((a, b) => {
  const numA = parseInt(a.id.replace('TY-GD-', ''), 10);
  const numB = parseInt(b.id.replace('TY-GD-', ''), 10);
  return numA - numB;
});

console.log(`questions.json: ${q1.length} 题`);
console.log(`all-301-600.json: ${q2.length} 题`);
console.log(`合并去重后: ${allQuestions.length} 题`);

// 列定义
const columns = [
  { key: 'id',         label: '题目ID' },
  { key: 'topicId',    label: '考点ID' },
  { key: 'topicLabel', label: '考点名称' },
  { key: 'type',       label: '题型' },
  { key: 'difficulty', label: '难度' },
  { key: 'stem',       label: '题干' },
  { key: 'options',    label: '选项' },
  { key: 'answer',     label: '答案' },
  { key: 'analysis',   label: '解析' },
  { key: 'score',      label: '分值' },
  { key: 'tags',       label: '标签' },
  { key: 'status',     label: '状态' },
];

// 题型翻译
const typeMap = {
  single_choice: '单选',
  multiple_choice: '多选',
  true_false: '判断',
};

// 转工作表
const rows = allQuestions.map((q, i) => {
  const row = {};
  columns.forEach(col => {
    let val = q[col.key];
    if (val === undefined || val === null) val = '';

    if (col.key === 'type') {
      val = typeMap[val] || val;
    } else if (col.key === 'options' && Array.isArray(val)) {
      val = val.map((o) => {
        if (o && typeof o === 'object') return `${o.key || '?'}. ${o.text || ''}`;
        return o;
      }).join('\n');
    } else if (col.key === 'answer' && Array.isArray(val)) {
      val = val.join(', ');
    } else if (col.key === 'tags' && Array.isArray(val)) {
      val = val.join(', ');
    } else if (col.key === 'difficulty' && typeof val === 'number') {
      val = ['', '★', '★★', '★★★'][val] || `L${val}`;
    }

    row[col.label] = val;
  });
  return row;
});

const ws = XLSX.utils.json_to_sheet(rows);

// 列宽
const colWidths = [
  { wch: 16 },  // ID
  { wch: 22 },  // topicId
  { wch: 14 },  // 考点名称
  { wch: 8 },   // 题型
  { wch: 6 },   // 难度
  { wch: 50 },  // 题干
  { wch: 36 },  // 选项
  { wch: 14 },  // 答案
  { wch: 30 },  // 解析
  { wch: 6 },   // 分值
  { wch: 20 },  // 标签
  { wch: 8 },   // 状态
];
ws['!cols'] = colWidths;

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, '乐理题库');

const outPath = path.resolve(ROOT, 'data', '乐理题库导出.xlsx');
XLSX.writeFile(wb, outPath);
console.log(`\n已导出: ${outPath}`);
console.log(`共 ${rows.length} 行数据`);

// 统计
const typeCount = {};
const topicCount = {};
allQuestions.forEach(q => {
  const t = typeMap[q.type] || q.type;
  typeCount[t] = (typeCount[t] || 0) + 1;
  topicCount[q.topicLabel] = (topicCount[q.topicLabel] || 0) + 1;
});

console.log('\n--- 题型分布 ---');
Object.entries(typeCount).sort((a,b) => b[1]-a[1]).forEach(([k,v]) => console.log(`  ${k}: ${v}`));
console.log('\n--- 考点分布 ---');
Object.entries(topicCount).sort((a,b) => b[1]-a[1]).forEach(([k,v]) => console.log(`  ${k}: ${v}`));
