#!/usr/bin/env node
/** 校验「音程X-Y是几度」类题目 */
const questions = JSON.parse(require('fs').readFileSync('data/temp-check.json', 'utf8'));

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

function intervalName(semi, simple = true) {
  const names = [
    ['纯一度', '小二度'],
    ['小二度', '大二度'],
    ['大二度', '小三度'],
    ['小三度', '大三度'],
    ['大三度', '纯四度'],
    ['纯四度', '增四度'],
    ['增四度', '减五度'],
    ['纯五度', '小六度'],
    ['小六度', '大六度'],
    ['大六度', '小七度'],
    ['小七度', '大七度'],
    ['大七度', '纯八度']
  ];
  if (semi === 12) return '纯八度';
  const n = names[semi % 12];
  return n ? n[0] : `?${semi}`;
}

function parseStemNotes(stem) {
  const m = String(stem).match(/音程\s*([A-G][升降#b]*)\s*[-—]\s*([A-G][升降#b]*)/);
  if (!m) return null;
  return [parseNote(m[1]), parseNote(m[2])];
}

const issues = [];
for (const x of questions) {
  if (!/音程.+是几度/.test(x.stem || '')) continue;
  const notes = parseStemNotes(x.stem);
  if (!notes || notes[0] == null || notes[1] == null) continue;
  let semi = notes[1] - notes[0];
  if (semi < 0) semi += 12;
  const computed = intervalName(semi);
  const ansText = x.options.find((o) => o.key === x.answer[0])?.text || '';
  if (!ansText.includes(computed.replace(/纯|大|小|增|减/, '')) && ansText !== computed) {
    // fuzzy: check semitone match to answer option
    const table = {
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
      大七度: 11,
      减六度: 7,
      增五度: 8
    };
    let matched = false;
    for (const [name, s] of Object.entries(table)) {
      if (s === semi && ansText.includes(name)) matched = true;
    }
    if (!matched) {
      issues.push({
        id: x.id,
        stem: x.stem,
        semi,
        computed,
        answer: x.answer[0],
        ansText,
        analysis: x.analysis
      });
    }
  }
}

console.log(JSON.stringify({ count: issues.length, issues }, null, 2));
