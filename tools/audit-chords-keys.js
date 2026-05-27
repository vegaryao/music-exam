#!/usr/bin/env node
const fs = require('fs');
const questions = JSON.parse(fs.readFileSync(process.argv[2] || 'data/temp-check.json', 'utf8'));

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function parseNotes(text) {
  const tokens = String(text)
    .replace(/和弦|音|的/g, ' ')
    .split(/[\s,，、]+/)
    .filter(Boolean);
  const semis = [];
  for (const raw of tokens) {
    const m = raw.match(/^([A-G])([#b升降]*)/i);
    if (!m) continue;
    let s = NOTE[m[1].toUpperCase()];
    const acc = (m[2] || '').replace(/升/g, '#').replace(/降/g, 'b');
    for (const ch of acc) {
      if (ch === '#') s++;
      else if (ch === 'b') s--;
    }
    semis.push(((s % 12) + 12) % 12);
  }
  return semis;
}

function chordQuality(semis) {
  if (semis.length < 3) return null;
  const root = semis[0];
  const i3 = (semis[1] - root + 12) % 12;
  const i5 = (semis[2] - root + 12) % 12;
  if (i3 === 4 && i5 === 7) return 'major';
  if (i3 === 3 && i5 === 7) return 'minor';
  if (i3 === 3 && i5 === 6) return 'dim';
  if (i3 === 4 && i5 === 8) return 'aug';
  if (i3 === 4 && i5 === 7 && semis.length >= 4) return 'major7'; // simplified
  return `unknown:${i3},${i5}`;
}

const QUALITY_KEYWORDS = {
  major: /大三|大调三和弦/,
  minor: /小三|小调三和弦/,
  dim: /减三|减三和弦/,
  aug: /增三|增三和弦/
};

const issues = [];

for (const x of questions) {
  const stem = x.stem || '';
  let want = null;
  for (const [q, re] of Object.entries(QUALITY_KEYWORDS)) {
    if (re.test(stem) && /哪个|下列|以下|属于/.test(stem)) want = q;
  }
  if (!want) continue;

  const matching = [];
  for (const o of x.options || []) {
    const semis = parseNotes(o.text);
    const q = chordQuality(semis);
    if (q === want) matching.push(o.key);
  }
  if (matching.length && !x.answer.every((k) => matching.includes(k))) {
    issues.push({
      id: x.id,
      want,
      matching,
      answer: x.answer,
      stem: stem.slice(0, 60),
      options: x.options.map((o) => `${o.key}:${o.text}=>${chordQuality(parseNotes(o.text))}`)
    });
  }
}

console.log(JSON.stringify({ chord_issues: issues.length, issues }, null, 2));
