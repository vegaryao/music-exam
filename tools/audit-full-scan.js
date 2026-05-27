#!/usr/bin/env node
/** 全库扫描：解析结论句、选项文本与标答、重复题干 */
const fs = require('fs');
const questions = JSON.parse(fs.readFileSync(process.argv[2] || 'data/temp-check.json', 'utf8'));

function optionText(q, k) {
  return (q.options || []).find((o) => o.key === k)?.text?.trim() || '';
}

const issues = [];

for (const x of questions) {
  const a = String(x.analysis || '');
  const ansKey = x.answer[0];
  const ansText = optionText(x, ansKey);

  // 解析明确写「选X」
  const pick = a.match(/(?:故|应|正确)?选\s*([A-F])/i);
  if (pick && pick[1].toUpperCase() !== ansKey) {
    issues.push({
      id: x.id,
      type: 'explicit_pick',
      pick: pick[1],
      answer: ansKey,
      stem: x.stem?.slice(0, 50)
    });
  }

  // 解析末句「X是/为正确答案」类 — 选项文字匹配
  const opts = (x.options || []).map((o) => ({ key: o.key, text: o.text.trim() }));
  for (const o of opts) {
    if (o.text.length < 2) continue;
    const patterns = [
      new RegExp(`${o.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[。，]?是正确`),
      new RegExp(`正确(?:答案)?[是为：:]\\s*${o.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
      new RegExp(`应(?:该)?是\\s*${o.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
    ];
    for (const p of patterns) {
      if (p.test(a) && o.key !== ansKey) {
        issues.push({
          id: x.id,
          type: 'text_points_other_option',
          correctText: o.text,
          correctKey: o.key,
          answer: ansKey,
          stem: x.stem?.slice(0, 50),
          analysis: a.slice(0, 80)
        });
        break;
      }
    }
  }

  // 解析说「不是X」但选了X
  for (const o of opts) {
    if (o.key !== ansKey && new RegExp(`不是\\s*${o.key}[项。]`).test(a)) {
      issues.push({ id: x.id, type: 'negated_chosen', key: ansKey, negated: o.key, stem: x.stem?.slice(0, 50) });
    }
  }
}

// 重复题干不同答案
const byStem = new Map();
for (const x of questions) {
  const k = (x.stem || '').trim();
  if (!k) continue;
  if (!byStem.has(k)) byStem.set(k, []);
  byStem.get(k).push({ id: x.id, answer: x.answer.join(',') });
}
for (const [stem, arr] of byStem) {
  if (arr.length < 2) continue;
  const answers = new Set(arr.map((a) => a.answer));
  if (answers.size > 1) {
    issues.push({ type: 'duplicate_stem_conflict', stem: stem.slice(0, 60), items: arr });
  }
}

const dedup = [];
const seen = new Set();
for (const i of issues) {
  const key = i.id + i.type + (i.correctKey || '') + (i.pick || '');
  if (seen.has(key)) continue;
  seen.add(key);
  dedup.push(i);
}

console.log(JSON.stringify({ count: dedup.length, issues: dedup }, null, 2));
