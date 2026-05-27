#!/usr/bin/env node
const questions = JSON.parse(require('fs').readFileSync('data/temp-check.json', 'utf8'));

const MAJOR_SHARPS = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7
};
const MAJOR_FLATS = {
  C: 0, F: 1, Bb: 2, Eb: 3, Ab: 4, Db: 5, Gb: 6, Cb: 7
};

function parseKey(stem) {
  const m = String(stem).match(/([A-G](?:升|降|#|b)?)\s*大调/);
  if (!m) return null;
  let k = m[1].replace(/升/g, '#').replace(/降/g, 'b');
  if (k.length === 2 && k[1] === 'b') k = k[0] + 'b';
  return k;
}

function optionCount(q) {
  const on = q.answer[0];
  const t = q.options.find((o) => o.key === on)?.text || '';
  const m = String(t).match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

const issues = [];
for (const x of questions) {
  const stem = x.stem || '';
  if (!/调号有几个/.test(stem)) continue;
  const key = parseKey(stem);
  if (!key) continue;

  let expected = null;
  if (/升号/.test(stem)) {
    const k = key.replace('b', '');
    expected = MAJOR_SHARPS[k] ?? MAJOR_SHARPS[key];
    if (key.includes('b')) {
      // Bb major uses flats not sharps - skip wrong pattern
      continue;
    }
  }
  if (/降号/.test(stem)) {
    const flatKey = key.includes('b') ? key[0] + 'b' : key;
    if (flatKey === 'F') expected = 1;
    else if (flatKey === 'Bb') expected = 2;
    else if (flatKey === 'Eb') expected = 3;
    else if (flatKey === 'Ab') expected = 4;
    else if (flatKey === 'Db') expected = 5;
    else if (flatKey === 'Gb') expected = 6;
    else if (flatKey === 'C') expected = 0;
    else {
      const m = stem.match(/([A-G])大调/);
      if (m) {
        const map = { F: 1, B: 2, E: 3, A: 4, D: 5, G: 6, C: 0 };
        // need flat notation from Chinese
        const cm = stem.match(/([A-G])(升|降)?大调/);
        if (cm && cm[2] === '降') {
          const names = { B: 2, E: 3, A: 4, D: 5, G: 6, C: 0, F: 1 };
          expected = names[cm[1]];
        } else if (cm && !cm[2] && cm[1] === 'F') expected = 1;
      }
    }
  }

  const fromAnalysis = String(x.analysis).match(/(\d+)\s*个(?:升|降)号/);
  const expA = fromAnalysis ? Number(fromAnalysis[1]) : expected;
  const on = optionCount(x);
  if (expA != null && on != null && expA !== on) {
    issues.push({ id: x.id, stem, expA, answer: x.answer[0], on, analysis: x.analysis });
  }
}

console.log(JSON.stringify({ count: issues.length, issues }, null, 2));
