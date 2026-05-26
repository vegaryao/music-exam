#!/usr/bin/env node
/**
 * Excel 题库 → JSON
 * 用法: node tools/import-questions.js <file.xlsx> [-o data/questions.json] [--sheet 0]
 *
 * 支持机构表格：第 1 行为标题「广东音乐联考视唱练耳乐理训练社」等，
 * 真实列名在下一行，脚本会自动识别表头行。
 */
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

/** 机构题库常见标题行（整行合并单元格），导入时自动跳过 */
const TITLE_ROW_PATTERNS = [
  /广东音乐联考视唱练耳乐理训练社/,
  /广东音乐.*视唱练耳/,
  /乐理训练社/
];

const HEADER_MARKERS = [
  '题目ID',
  '题号',
  '序号',
  '题干',
  '题目',
  '题型',
  '正确答案',
  '选项A',
  '选项 A',
  '考点',
  '知识点'
];

const COLUMN_ALIASES = {
  题目ID: ['题目ID', '题号', '序号', '编号', 'ID', 'id'],
  题型: ['题型', '题目类型', '类型'],
  考点: ['考点', '知识点', '模块', '章节', '训练模块'],
  难度: ['难度', '难易度'],
  题干: ['题干', '题目', '题目内容', '试题内容', '问题'],
  来源: ['来源', '出处', '试卷来源'],
  选项A: ['选项A', '选项 A', 'A', '答案A'],
  选项B: ['选项B', '选项 B', 'B', '答案B'],
  选项C: ['选项C', '选项 C', 'C', '答案C'],
  选项D: ['选项D', '选项 D', 'D', '答案D'],
  选项E: ['选项E', '选项 E', 'E'],
  选项F: ['选项F', '选项 F', 'F'],
  正确答案: ['正确答案', '答案', '标准答案', '参考答案'],
  解析: ['解析', '答案解析', '详解', '说明'],
  分值: ['分值', '分数', '得分'],
  机构ID: ['机构ID', '机构id', 'orgId']
};

const TOPIC_MAP = {
  音程: 'interval',
  音程识别: 'interval',
  音高: 'pitch',
  谱号: 'clef',
  记谱法: 'clef',
  和弦: 'chord',
  和弦识别: 'chord',
  三和弦: 'triad',
  七和弦: 'seventh',
  调式: 'scale',
  调式调性: 'scale',
  大小调: 'major_minor',
  民族调式: 'mode',
  和声: 'harmony',
  节奏: 'rhythm',
  节拍节奏: 'rhythm',
  拍号: 'rhythm',
  曲式: 'form',
  综合题: 'form',
  音乐史: 'history',
  乐理: 'pitch',
  视唱: 'pitch',
  练耳: 'pitch'
};

const TYPE_MAP = {
  单选: 'single_choice',
  单项选择: 'single_choice',
  单选题: 'single_choice',
  多选: 'multiple_choice',
  多项选择: 'multiple_choice',
  多选题: 'multiple_choice',
  判断: 'true_false',
  判断题: 'true_false',
  对错: 'true_false'
};

function parseArgs() {
  const args = process.argv.slice(2);
  let input = null;
  let output = path.join(__dirname, '../data/questions.json');
  let sheetIndex = 0;
  let headerRow = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-o' && args[i + 1]) {
      output = args[++i];
    } else if (args[i] === '--sheet' && args[i + 1]) {
      sheetIndex = Number(args[++i]) || 0;
    } else if (args[i] === '--header-row' && args[i + 1]) {
      headerRow = Number(args[++i]);
    } else if (!args[i].startsWith('-')) {
      input = args[i];
    }
  }
  return { input, output, sheetIndex, headerRow };
}

function isTitleRow(row) {
  const cells = row.map((c) => String(c ?? '').trim()).filter(Boolean);
  if (cells.length === 0) return true;
  if (cells.length === 1) {
    return TITLE_ROW_PATTERNS.some((p) => p.test(cells[0]));
  }
  const joined = cells.join('');
  if (cells.length <= 2 && TITLE_ROW_PATTERNS.some((p) => p.test(joined))) {
    return true;
  }
  return false;
}

function rowLooksLikeHeader(row) {
  const text = row.map((c) => String(c ?? '').trim()).join('|');
  return HEADER_MARKERS.some((m) => text.includes(m));
}

function findHeaderRowIndex(aoa, forced) {
  if (forced != null && forced >= 0) return forced;
  for (let i = 0; i < Math.min(aoa.length, 30); i++) {
    const row = aoa[i] || [];
    if (isTitleRow(row)) continue;
    if (rowLooksLikeHeader(row)) return i;
  }
  return 0;
}

function sheetToObjects(sheet, headerRowIndex) {
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const hi = findHeaderRowIndex(aoa, headerRowIndex);
  const headers = (aoa[hi] || []).map((h) => String(h ?? '').trim());
  const rows = [];
  for (let r = hi + 1; r < aoa.length; r++) {
    const line = aoa[r] || [];
    if (line.every((c) => String(c ?? '').trim() === '')) continue;
    const obj = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = line[i] ?? '';
    });
    rows.push({ obj, excelLine: r + 1 });
  }
  return { rows, headerRowIndex: hi, headers };
}

function normalizeRow(raw) {
  const row = { ...raw };
  for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES)) {
    if (row[canonical] !== undefined && row[canonical] !== '') continue;
    for (const alias of aliases) {
      if (raw[alias] !== undefined && String(raw[alias]).trim() !== '') {
        row[canonical] = raw[alias];
        break;
      }
    }
  }
  return row;
}

function mapTopic(raw) {
  if (!raw) return 'pitch';
  const s = String(raw).trim();
  return TOPIC_MAP[s] || s.replace(/\s/g, '_').toLowerCase();
}

function mapType(raw) {
  const s = String(raw || '单选').trim();
  return TYPE_MAP[s] || 'single_choice';
}

function parseAnswer(raw, type) {
  if (type === 'true_false') {
    const v = String(raw).trim();
    if (['对', '正确', 'T', 'true', '√', '是', 'Y'].includes(v)) return ['T'];
    return ['F'];
  }
  return String(raw)
    .split(/[,，、\s]+/)
    .map((k) => k.trim().toUpperCase())
    .filter(Boolean);
}

function rowToQuestion(row, index) {
  const type = mapType(row['题型']);
  const options = [];
  ['A', 'B', 'C', 'D', 'E', 'F'].forEach((key) => {
    const col = row[`选项${key}`];
    if (col != null && String(col).trim() !== '') {
      options.push({ key, text: String(col).trim() });
    }
  });

  if (type === 'true_false' && options.length === 0) {
    options.push({ key: 'T', text: '正确' }, { key: 'F', text: '错误' });
  }

  let rawId = String(row['题目ID'] || '').trim();
  if (!rawId) rawId = String(index);
  const id = /^TY-/i.test(rawId) ? rawId : `TY-GD-${rawId}`;

  const source = String(row['来源'] || '').trim();
  const tags = ['imported', 'gd_training'];
  if (source) tags.push(source);

  return {
    id,
    subject: 'theory',
    type,
    topicId: mapTopic(row['考点']),
    topicLabel: String(row['考点'] || '').trim(),
    difficulty: Number(row['难度']) || 2,
    stem: String(row['题干'] || '').trim(),
    options,
    answer: parseAnswer(row['正确答案'], type),
    analysis: String(row['解析'] || '').trim(),
    score: Number(row['分值']) || 2,
    tags,
    status: 'published',
    orgId: String(row['机构ID'] || '').trim()
  };
}

function validate(q, line) {
  const errors = [];
  if (!q.stem) errors.push('题干为空');
  if (!q.id) errors.push('id 为空');
  if (q.type !== 'true_false' && q.options.length < 2) {
    errors.push('选项不足');
  }
  if (!q.answer.length) errors.push('无答案');
  q.answer.forEach((k) => {
    if (q.type !== 'true_false' && !q.options.find((o) => o.key === k)) {
      errors.push(`答案 ${k} 不在选项中`);
    }
  });
  return errors.length ? { line, id: q.id, errors } : null;
}

function processExcel(input, { sheetIndex, headerRow }) {
  const wb = XLSX.readFile(input);
  const sheetName = wb.SheetNames[sheetIndex];
  const sheet = wb.Sheets[sheetName];
  const { rows, headerRowIndex, headers } = sheetToObjects(sheet, headerRow);

  console.log(`工作表: ${sheetName}`);
  console.log(`表头行: 第 ${headerRowIndex + 1} 行 → [${headers.filter(Boolean).join(', ')}]`);

  const questions = [];
  const failures = [];
  const ids = new Set();

  rows.forEach(({ obj, excelLine }) => {
    try {
      const row = normalizeRow(obj);
      const q = rowToQuestion(row, excelLine);
      if (!q.stem) return;
      const err = validate(q, excelLine);
      if (err) { failures.push(err); return; }
      if (ids.has(q.id)) {
        failures.push({ line: excelLine, id: q.id, errors: ['id 重复'] });
        return;
      }
      ids.add(q.id);
      questions.push(q);
    } catch (e) {
      failures.push({ line: excelLine, errors: [e.message] });
    }
  });

  return { questions, failures };
}

function processJSON(input) {
  const raw = JSON.parse(fs.readFileSync(input, 'utf8'));
  const arr = Array.isArray(raw) ? raw : (raw.questions || []);
  const questions = [];
  const failures = [];
  const ids = new Set();

  arr.forEach((q, i) => {
    const err = validate(q, i + 1);
    if (err) { failures.push(err); return; }
    if (ids.has(q.id)) {
      failures.push({ line: i + 1, id: q.id, errors: ['id 重复'] });
      return;
    }
    ids.add(q.id);
    questions.push(q);
  });

  return { questions, failures };
}

function main() {
  const { input, output, sheetIndex, headerRow } = parseArgs();
  if (!input) {
    console.error(
      '用法: node tools/import-questions.js <file.xlsx|file.json> [-o out.json] [--sheet 0] [--header-row 2]'
    );
    process.exit(1);
  }
  if (!fs.existsSync(input)) {
    console.error('文件不存在:', input);
    process.exit(1);
  }

  const ext = path.extname(input).toLowerCase();
  let questions, failures;

  if (ext === '.json') {
    console.log(`输入: JSON → ${input}`);
    ({ questions, failures } = processJSON(input));
  } else {
    ({ questions, failures } = processExcel(input, { sheetIndex, headerRow }));
  }

  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(questions, null, 2), 'utf8');

  console.log(`导入完成: 成功 ${questions.length} 题 → ${output}`);
  if (failures.length) {
    console.log(`失败 ${failures.length} 行:`);
    failures.slice(0, 20).forEach((f) => console.log(JSON.stringify(f)));
    if (failures.length > 20) console.log(`… 另有 ${failures.length - 20} 条`);
    process.exit(1);
  }
}

main();
