#!/usr/bin/env node
/** 音程转位：度数 9-n，性质大↔小、增↔减、纯↔纯 */
const questions = JSON.parse(require('fs').readFileSync('data/temp-check.json', 'utf8'));

const INV = {
  小二度: '大七度',
  大二度: '小七度',
  小三度: '大六度',
  大三度: '小六度',
  纯四度: '纯五度',
  纯五度: '纯四度',
  增四度: '减五度',
  减五度: '增四度',
  小六度: '大三度',
  大六度: '小三度',
  小七度: '大二度',
  大七度: '小二度',
  增三度: '减六度',
  减三度: '增六度',
  增六度: '减三度',
  减六度: '增三度'
};

const issues = [];
for (const x of questions) {
  const stem = x.stem || '';
  const m = stem.match(/((?:增|减|纯|大|小)?[一二三四五六七八]度)音?程?转位后变成什么音程/);
  if (!m) continue;
  const src = m[1];
  const expected = INV[src];
  if (!expected) continue;
  const ansText = x.options.find((o) => o.key === x.answer[0])?.text || '';
  if (!ansText.includes(expected)) {
    issues.push({ id: x.id, src, expected, answer: x.answer[0], ansText, analysis: x.analysis });
  }
}

console.log(JSON.stringify({ count: issues.length, issues }, null, 2));
