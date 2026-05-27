#!/usr/bin/env node
/**
 * 题库答案审计：格式校验 + 解析与标答一致性 + 可程序化乐理核对
 */
const fs = require('fs');
const path = require('path');

const NOTE_TO_SEMI = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11
};

function parseNote(s) {
  const m = String(s)
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/升/g, '#')
    .replace(/降/g, 'b')
    .match(/^([A-Ga-g])([#b]*)/);
  if (!m) return null;
  const letter = m[1].toUpperCase();
  let semi = NOTE_TO_SEMI[letter];
  if (semi == null) return null;
  for (const ch of (m[2] || '').split('')) {
    if (ch === '#') semi += 1;
    else if (ch === 'b') semi -= 1;
  }
  return ((semi % 12) + 12) % 12;
}

function parseIntervalOption(text) {
  const t = String(text).replace(/—|–|-|至|到/g, '-').replace(/\s/g, '');
  const parts = t.split('-').filter(Boolean);
  if (parts.length !== 2) return null;
  const a = parseNote(parts[0]);
  const b = parseNote(parts[1]);
  if (a == null || b == null) return null;
  let diff = b - a;
  if (diff < 0) diff += 12;
  return diff;
}

const INTERVAL_NAMES = {
  0: '纯一度',
  1: '小二度',
  2: '大二度',
  3: '小三度',
  4: '大三度',
  5: '纯四度',
  6: '三全音',
  7: '纯五度',
  8: '小六度',
  9: '大六度',
  10: '小七度',
  11: '大七度'
};

function optionText(q, key) {
  const opt = (q.options || []).find((o) => o.key === key);
  return opt ? String(opt.text).trim() : '';
}

function normalizeAnswerKeys(raw, q) {
  const s = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[,，、\s]+/g, ',');
  if (!s) return [];
  if (q.type === 'true_false') {
    if (/对|正确|TRUE|T|√|是/.test(s)) return ['T'];
    if (/错|错误|FALSE|F|×|否/.test(s)) return ['F'];
    return [s];
  }
  return s.split(',').filter((k) => /^[A-F]$/.test(k));
}

function extractMentionedKeys(analysis) {
  if (!analysis) return [];
  const keys = new Set();
  const a = String(analysis);
  const patterns = [
    /选\s*([A-F])(?:[、,，\s]|和|与|及|$)/gi,
    /答案[是为：:]\s*([A-F])/gi,
    /正确答案[是为：:]\s*([A-F])/gi,
    /应选\s*([A-F])/gi,
    /故选\s*([A-F])/gi,
    /([A-F])\s*项/gi,
    /选项\s*([A-F])/gi
  ];
  for (const p of patterns) {
    let m;
    while ((m = p.exec(a)) !== null) keys.add(m[1].toUpperCase());
  }
  // "A、C 为大三" style at end
  const multi = a.match(/([A-F](?:\s*[,，、]\s*[A-F])+)/);
  if (multi) {
    multi[0].split(/[,，、]/).forEach((k) => {
      const c = k.trim().toUpperCase();
      if (/^[A-F]$/.test(c)) keys.add(c);
    });
  }
  return [...keys];
}

function checkIntervalQuestion(q) {
  const stem = q.stem || '';
  const intervalKeywords = [
    { re: /小二度/, semi: 1 },
    { re: /大二度/, semi: 2 },
    { re: /小三度/, semi: 3 },
    { re: /大三度/, semi: 4 },
    { re: /纯四度/, semi: 5 },
    { re: /增四度|三全音/, semi: 6 },
    { re: /纯五度/, semi: 7 },
    { re: /小六度/, semi: 8 },
    { re: /大六度/, semi: 9 },
    { re: /小七度/, semi: 10 },
    { re: /大七度/, semi: 11 },
    { re: /纯八度|八度/, semi: 0 }
  ];
  let targetSemi = null;
  let targetName = null;
  for (const { re, semi } of intervalKeywords) {
    if (re.test(stem)) {
      targetSemi = semi;
      targetName = INTERVAL_NAMES[semi];
      break;
    }
  }
  if (targetSemi == null) return null;

  const matching = [];
  const all = [];
  for (const o of q.options || []) {
    const semi = parseIntervalOption(o.text);
    if (semi == null) continue;
    all.push({ key: o.key, semi, text: o.text });
    if (semi === targetSemi) matching.push(o.key);
  }
  if (all.length < 2) return null;

  const ans = q.answer || [];
  const wrong =
    ans.length > 0 &&
    matching.length > 0 &&
    !ans.every((k) => matching.includes(k));

  return {
    kind: 'interval',
    targetName,
    targetSemi,
    matching,
    computed: all,
    wrong
  };
}

function checkSemitoneCountQuestion(q) {
  const stem = q.stem || '';
  const m = stem.match(/(小|大|纯|增|减)?(二度|三度|四度|五度|六度|七度|八度).*?几个半音/);
  if (!m) return null;
  const map = {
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
    纯八度: 12,
    八度: 12
  };
  const name = (m[1] || '') + m[2];
  const expected = map[name];
  if (expected == null) return null;

  const numOpts = (q.options || []).map((o) => {
    const n = String(o.text).match(/(\d+)\s*个?/);
    return { key: o.key, n: n ? Number(n[1]) : null, text: o.text };
  });
  if (numOpts.every((x) => x.n == null)) return null;
  const matching = numOpts.filter((x) => x.n === expected).map((x) => x.key);
  const ans = q.answer || [];
  const wrong = ans.length > 0 && matching.length > 0 && !ans.every((k) => matching.includes(k));
  return { kind: 'semitone_count', name, expected, matching, wrong };
}

function analysisContradicts(q) {
  const mentioned = extractMentionedKeys(q.analysis);
  if (mentioned.length === 0) return null;
  const ans = (q.answer || []).map((k) => k.toUpperCase());
  const conflict = mentioned.filter((k) => !ans.includes(k));
  const missing = ans.filter((k) => !mentioned.includes(k));
  if (conflict.length === 0) return null;
  // only flag if analysis clearly points to different option(s)
  if (mentioned.length <= 2 && conflict.length === mentioned.length) {
    return { mentioned, answer: ans, analysis: q.analysis };
  }
  if (conflict.length > 0 && mentioned.length === 1) {
    return { mentioned, answer: ans, analysis: q.analysis };
  }
  return null;
}

function main() {
  const input = process.argv[2] || path.join(__dirname, '../data/temp-check.json');
  const questions = JSON.parse(fs.readFileSync(input, 'utf8'));

  const issues = [];

  for (const q of questions) {
    const id = q.id;
    const optionKeys = (q.options || []).map((o) => o.key);

    for (const k of q.answer || []) {
      if (!optionKeys.includes(k)) {
        issues.push({
          id,
          severity: 'error',
          type: 'invalid_answer_key',
          message: `答案 ${k} 不在选项 ${optionKeys.join(',')} 中`,
          stem: q.stem?.slice(0, 60)
        });
      }
    }

    if (!q.answer || q.answer.length === 0) {
      issues.push({
        id,
        severity: 'error',
        type: 'empty_answer',
        message: '正确答案为空',
        stem: q.stem?.slice(0, 60)
      });
    }

    if (q.type === 'multiple_choice' && (q.answer || []).length < 2) {
      issues.push({
        id,
        severity: 'warn',
        type: 'multi_needs_two',
        message: '多选题标答少于2项',
        answer: q.answer
      });
    }

    const ac = analysisContradicts(q);
    if (ac) {
      issues.push({
        id,
        severity: 'error',
        type: 'analysis_mismatch',
        message: `解析提到 ${ac.mentioned.join(',')} 但标答为 ${ac.answer.join(',')}`,
        analysis: ac.analysis?.slice(0, 120),
        stem: q.stem?.slice(0, 80)
      });
    }

    const iv = checkIntervalQuestion(q);
    if (iv && iv.wrong) {
      issues.push({
        id,
        severity: 'error',
        type: 'interval_compute',
        message: `题干求「${iv.targetName}」，计算应选 ${iv.matching.join(',')}，标答为 ${(q.answer || []).join(',')}`,
        stem: q.stem?.slice(0, 80),
        options: iv.computed.map((c) => `${c.key}=${c.semi}半音(${c.text})`).join('; ')
      });
    }

    const sc = checkSemitoneCountQuestion(q);
    if (sc && sc.wrong) {
      issues.push({
        id,
        severity: 'error',
        type: 'semitone_count',
        message: `「${sc.name}」应为 ${sc.expected} 个半音，应选 ${sc.matching.join(',')}，标答 ${(q.answer || []).join(',')}`,
        stem: q.stem?.slice(0, 80)
      });
    }

    // 解析内半音数与选项数字矛盾
    if (q.analysis && /(\d+)\s*个半音/.test(q.analysis)) {
      const am = q.analysis.match(/(\d+)\s*个半音/);
      const expectedN = Number(am[1]);
      const ansKey = (q.answer || [])[0];
      const ansText = optionText(q, ansKey);
      const om = ansText.match(/(\d+)/);
      if (om && Number(om[1]) !== expectedN) {
        issues.push({
          id,
          severity: 'error',
          type: 'analysis_semitone_vs_option',
          message: `解析写 ${expectedN} 个半音，但标答选项 ${ansKey}「${ansText}」`,
          stem: q.stem?.slice(0, 80)
        });
      }
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warns = issues.filter((i) => i.severity === 'warn');

  console.log(JSON.stringify({ total: questions.length, errors: errors.length, warns: warns.length, issues }, null, 2));
}

main();
