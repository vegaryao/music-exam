// 生成测试 MIDI 文件（C5 D5 E5 三音，G大调 4/4）
const fs = require('fs');

function w16(v) { return Buffer.from([(v >> 8) & 0xff, v & 0xff]); }
function w32(v) { return Buffer.from([(v >> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]); }
function varLen(v) {
  const b = [v & 0x7f]; v >>= 7;
  while (v) { b.unshift((v & 0x7f) | 0x80); v >>= 7; }
  return Buffer.from(b);
}

const ppq = 480;
const tempo = 500000;
const notes = [
  { pitch: 72, start: 0, dur: ppq },
  { pitch: 74, start: ppq, dur: ppq },
  { pitch: 76, start: ppq * 2, dur: ppq * 2 },
];

let trackData = Buffer.alloc(0);
let lastTick = 0;

function addEvent(delta, ...bytes) {
  trackData = Buffer.concat([trackData, varLen(delta), Buffer.from(bytes)]);
}

addEvent(0, 0xff, 0x51, 0x03, (tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff);
addEvent(0, 0xff, 0x58, 0x04, 4, 2, 24, 8);
addEvent(0, 0xff, 0x59, 0x02, 1, 0); // G major

for (const n of notes) {
  addEvent(n.start - lastTick, 0x90, n.pitch, 64);
  lastTick = n.start;
}
for (const n of notes) {
  addEvent(n.start + n.dur - lastTick, 0x80, n.pitch, 0);
  lastTick = n.start + n.dur;
}
addEvent(0, 0xff, 0x2f, 0x00);

const header = Buffer.concat([
  Buffer.from('MThd'), w32(6), w16(0), w16(1), w16(ppq),
]);

const trackChunk = Buffer.concat([
  Buffer.from('MTrk'), w32(trackData.length), trackData,
]);

const midi = Buffer.concat([header, trackChunk]);
fs.writeFileSync('data/test.mid', midi);
console.log('测试 MIDI: data/test.mid (' + midi.length + ' bytes)');
