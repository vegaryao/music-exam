#!/usr/bin/env node
/**
 * 校验所有「X度包含几个半音」— 含倍增/倍减
 * 基准：纯/大小度半音数 + 增减每次 ±1
 */
const questions = JSON.parse(require('fs').readFileSync('data/temp-check.json', 'utf8'));

/** 纯音程基准半音（八度内） */
const PERFECT = { 一度: 0, 四度: 5, 五度: 7, 八度: 12 };
/** 大小音程基准（相对纯/大） */
const MAJOR = { 二度: 2, 三度: 4, 六度: 9, 七度: 11 };
const MINOR_DELTA = -1; // 小X度 = 大X度 - 1

function expectedSemitones(name) {
  let n = name;
  let delta = 0;
  if (n.startsWith('倍增')) {
    delta = 2;
    n = n.slice(2);
  } else if (n.startsWith('倍减')) {
    delta = -2;
    n = n.slice(2);
  } else if (n.startsWith('增')) {
    delta = 1;
    n = n.slice(1);
  } else if (n.startsWith('减')) {
    delta = -1;
    n = n.slice(1);
  }

  let quality = '';
  if (n[0] === '纯' || n[0] === '大' || n[0] === '小') {
    quality = n[0];
    n = n.slice(1);
  }
  const degree = n.match(/([一二三四五六七八])度/)?.[1];
  if (!degree) return null;

  const d = `${degree}度`;
  let base;
  if (PERFECT[d] != null) {
    if (quality && quality !== '纯') return null;
    base = PERFECT[d];
  } else if (MAJOR[d] != null) {
    if (quality === '大') base = MAJOR[d];
    else if (quality === '小') base = MAJOR[d] + MINOR_DELTA;
    else return null;
  } else return null;

  return base + delta;
}

function optionNum(q, key) {
  const t = q.options.find((o) => o.key === key)?.text || '';
  const m = String(t).match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

const issues = [];
for (const x of questions) {
  if (!/几个半音/.test(x.stem || '')) continue;
  const m = (x.stem || '').match(/((?:倍增|倍减|减|增)?(?:纯|大|小)?[一二三四五六七八]度)/);
  if (!m) continue;
  const name = m[1];
  const expected = expectedSemitones(name);
  const on = optionNum(x, x.answer[0]);
  if (expected == null || on == null) continue;
  if (expected !== on) {
    issues.push({
      id: x.id,
      name,
      expected,
      answer: x.answer[0],
      optionValue: on,
      stem: x.stem,
      analysis: x.analysis
    });
  }
}

console.log(JSON.stringify({ count: issues.length, issues }, null, 2));
