#!/usr/bin/env node
/**
 * MIDI 文件 → scoreSpec JSON（单文件转换，调试用）
 *
 * 用法:
 *   node tools/midi-to-score-spec.js <file.mid> [--key G] [--meter 4/4] [--tempo 80]
 */
const fs = require('fs');
const { parseMIDI, toScoreSpec } = require('./midi-parser');

function main() {
  const args = process.argv.slice(2);
  const opts = {};
  let input = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--key' && args[i + 1]) opts.key = args[++i];
    else if (args[i] === '--meter' && args[i + 1]) opts.meter = args[++i];
    else if (args[i] === '--tempo' && args[i + 1]) opts.tempo = parseInt(args[++i]);
    else if (!args[i].startsWith('-')) input = args[i];
  }

  if (!input) {
    console.error('用法: node tools/midi-to-score-spec.js <file.mid> [--key G] [--meter 4/4]');
    process.exit(1);
  }
  if (!fs.existsSync(input)) {
    console.error('文件不存在:', input);
    process.exit(1);
  }

  const buf = fs.readFileSync(input);
  const midiData = parseMIDI(buf);
  const scoreSpec = toScoreSpec(midiData, opts);
  console.log(JSON.stringify(scoreSpec, null, 2));
}

main();
