#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const input = process.argv[2] || path.join(__dirname, '../data/temp-check.json');
const questions = JSON.parse(fs.readFileSync(input, 'utf8'));

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function parseNote(s) {
  const m = String(s)
    .trim()
    .replace(/升/g, '#')
    .replace(/降/g, 'b')
    .match(/^([A-G])([#b]*)/i);
  if (!m) return null;
  let semi = NOTE[m[1].toUpperCase()];
  for (const ch of m[2] || '') {
    if (ch === '#') semi++;
    else if (ch === 'b') semi--;
  }
  return ((semi % 12) + 12) % 12;
}

function parsePair(text) {
  const parts = String(text)
    .replace(/—|–/g, '-')
    .split('-')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length !== 2) return null;
  const a = parseNote(parts[0]);
  const b = parseNote(parts[1]);
  if (a == null || b == null) return null;
  let d = b - a;
  if (d < 0) d += 12;
  return d;
}

function stemInterval(stem) {
  const m = String(stem).match(/((?:倍增|倍减|减|增)?(?:纯|大|小)?[一二三四五六七八]度)/);
  return m ? m[1] : null;
}

function parseAnalysisSemitones(name, analysis) {
  if (!name || !analysis) return null;
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`${esc}\\s*[=＝]\\s*(\\d+(?:\\.\\d+)?)\\s*个半音`);
  const m = String(analysis).match(re);
  return m ? Number(m[1]) : null;
}

function optionNum(q, key) {
  const t = (q.options || []).find((o) => o.key === key)?.text || '';
  const m = String(t).match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

const TARGET = {
  小二度: 1,
  大二度: 2,
  小三度: 3,
  大三度: 4,
  纯四度: 5,
  增四度: 6,
  减五度: 6,
  纯五度: 7,
  小六度: 8,
  大六度: 9,
  小七度: 10,
  大七度: 11
};

const issues = [];

for (const x of questions) {
  const stem = x.stem || '';
  const name = stemInterval(stem);

  if (name && /几个半音/.test(stem)) {
    const expected = parseAnalysisSemitones(name, x.analysis);
    const on = optionNum(x, x.answer[0]);
    if (expected != null && on != null && expected !== on) {
      issues.push({
        id: x.id,
        type: 'semitone_vs_analysis',
        name,
        expected,
        answer: x.answer[0],
        optionValue: on,
        stem,
        analysis: x.analysis
      });
    }
  }

  if (/音数/.test(stem)) {
    const m = String(x.analysis || '').match(/音数是\s*(\d+(?:\.\d+)?)/);
    const expected = m ? Number(m[1]) : null;
    const on = optionNum(x, x.answer[0]);
    if (expected != null && on != null && expected !== on) {
      issues.push({
        id: x.id,
        type: 'yinshu_vs_analysis',
        expected,
        answer: x.answer[0],
        optionValue: on,
        stem,
        analysis: x.analysis
      });
    }
  }

  for (const [target, semi] of Object.entries(TARGET)) {
    if (!stem.includes(target)) continue;
    if (!/哪个|下列|以下/.test(stem)) continue;
    if (!/音程|度/.test(stem)) continue;

    const matching = (x.options || [])
      .filter((o) => parsePair(o.text) === semi)
      .map((o) => o.key);
    if (matching.length && !x.answer.every((k) => matching.includes(k))) {
      issues.push({
        id: x.id,
        type: 'interval_id',
        target,
        matching,
        answer: x.answer,
        stem
      });
    }
  }

  // 判断题：解析说"正确/错误"与标答
  if (x.type === 'true_false' || (x.options || []).length <= 2) {
    const a = String(x.analysis || '');
    const ans = x.answer[0];
    if (/错误|不对|不正确/.test(a) && (ans === 'T' || ans === 'A')) {
      issues.push({ id: x.id, type: 'tf_analysis', stem, answer: ans, analysis: a });
    }
    if (/正确|对的/.test(a) && (ans === 'F' || ans === 'B') && !/不正确|错误/.test(a)) {
      // weak signal, skip
    }
  }
}

// 多选题：解析列举的选项应包含于答案
for (const x of questions) {
  if (x.type !== 'multiple_choice') continue;
  const a = String(x.analysis || '');
  const m = a.match(/([A-F](?:\s*[,，、和]\s*[A-F])+)/);
  if (!m) continue;
  const mentioned = m[0].split(/[,，、和]/).map((s) => s.trim().toUpperCase()).filter((k) => /^[A-F]$/.test(k));
  const missing = mentioned.filter((k) => !x.answer.includes(k));
  if (missing.length) {
    issues.push({
      id: x.id,
      type: 'multi_missing',
      missing,
      answer: x.answer,
      analysis: a.slice(0, 100),
      stem: (x.stem || '').slice(0, 60)
    });
  }
}

console.log(JSON.stringify({ count: issues.length, issues }, null, 2));
