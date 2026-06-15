/**
 * 从 Excel 对应类别.xlsx 读取数据，填充 ear-26day2-skeleton.json
 * 用法: node tools/fill-ear-skeleton.js
 */
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const EXCEL_PATH = 'd:/音乐高考/2025DXC/26联考第二天/对应类别.xlsx';
const SKELETON_PATH = path.join(__dirname, '../data/ear-uploads/ear-26day2-skeleton.json');

// 考点 → topicId 映射
const TOPIC_MAP = {
  '单音': 'ear_pitch_white',
  '音程': 'ear_interval_melodic',
  '和弦': 'ear_chord_triad',
  '旋律': 'ear_melody_short',
  '节奏': 'ear_rhythm_2_4',
  '调式': 'ear_mode_basic',
  '音阶': 'ear_scale_basic',
  '常识': 'ear_general_basic',
};

// 考点 → 题干
const STEM_MAP = {
  '单音': '请听辨以下单音',
  '音程': '请听辨以下音程',
  '和弦': '请听辨以下和弦',
  '旋律': '请听辨以下旋律',
  '节奏': '请听辨以下节奏',
  '调式': '请听辨以下调式',
  '音阶': '请听辨以下音阶',
  '常识': '请回答以下问题',
};

// 题型映射
const TYPE_MAP = {
  '单选': 'single_choice',
  '填空': 'fill_blank',
};

function main() {
  // 1. 读取 Excel
  const wb = XLSX.readFile(EXCEL_PATH);
  const ws = wb.Sheets['Sheet1'];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
  // rows[0] = ["题目","类型","考点","答案"], rows[1..22] = data

  // 2. 读取 skeleton
  const skeleton = JSON.parse(fs.readFileSync(SKELETON_PATH, 'utf8'));

  // 3. 逐题填充
  for (let i = 1; i <= 22; i++) {
    const row = rows[i];
    if (!row) continue;

    const qNum = row[0];       // 题号
    const qType = row[1];      // 单选/填空/写作
    const category = row[2];   // 考点
    const answer = row[3];     // 答案

    const q = skeleton.questions[i - 1];
    if (!q) continue;

    // 跳过写作题
    if (qType === '写作') {
      console.log(`  Q${qNum}: 写作题，跳过`);
      q.status = 'draft'; // 标记为草稿，不参与练习
      continue;
    }

    const topicId = TOPIC_MAP[category];
    if (!topicId) {
      console.warn(`  Q${qNum}: 未知考点 "${category}"，跳过`);
      continue;
    }

    const type = TYPE_MAP[qType];
    if (!type) {
      console.warn(`  Q${qNum}: 未知题型 "${qType}"，跳过`);
      continue;
    }

    // 更新字段
    q.type = type;
    q.topicId = topicId;
    q.stem = STEM_MAP[category] || '';
    q.answer = answer ? [answer] : [];

    // 填空题型不需要 options
    if (type === 'fill_blank') {
      q.options = [];
    }

    console.log(`  Q${qNum}: type=${type}, topicId=${topicId}, answer=${answer || '(空)'}`);
  }

  // 4. 写回
  fs.writeFileSync(SKELETON_PATH, JSON.stringify(skeleton, null, 2), 'utf8');
  console.log(`\n已写入 ${SKELETON_PATH}`);

  // 5. 打印统计
  const draftCount = skeleton.questions.filter(q => q.status === 'draft').length;
  const readyCount = skeleton.questions.length - draftCount;
  console.log(`就绪: ${readyCount} 题, 跳过: ${draftCount} 题`);
}

main();
