/**
 * 零依赖 MIDI 文件解析器
 * 提供 parseMIDI(buf) → { notes, tempo, timeSignature, keySignature, ppq }
 */

function readVarLen(buf, offset) {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    const byte = buf[offset + i];
    value = (value << 7) | (byte & 0x7f);
    if (!(byte & 0x80)) return { value, bytes: i + 1 };
  }
  return { value, bytes: 4 };
}

function readUInt16BE(buf, offset) {
  return (buf[offset] << 8) | buf[offset + 1];
}

function readUInt24BE(buf, offset) {
  return (buf[offset] << 16) | (buf[offset + 1] << 8) | buf[offset + 2];
}

function readUInt32BE(buf, offset) {
  return (buf[offset] * 0x1000000) + ((buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]);
}

/** 判断调号是否为降号调 */
function isFlatKey(key) {
  return ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'].includes(key);
}

function midiToPitch(midi, key) {
  const sharps = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const flats  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const names = isFlatKey(key) ? flats : sharps;
  return names[midi % 12] + (Math.floor(midi / 12) - 1);
}

function keySigToName(sf) {
  const sharps = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
  const flats = ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
  if (sf >= 0 && sf < sharps.length) return sharps[sf];
  if (sf < 0 && Math.abs(sf) < flats.length) return flats[Math.abs(sf)];
  return 'C';
}

function parseMIDI(buf) {
  let offset = 0;
  const headerId = buf.toString('ascii', offset, offset + 4);
  if (headerId !== 'MThd') throw new Error('不是有效的 MIDI 文件');
  offset += 4;
  const headerLen = readUInt32BE(buf, offset);
  offset += 4;
  /* const format = */ readUInt16BE(buf, offset); offset += 2;
  const tracks = readUInt16BE(buf, offset); offset += 2;
  const division = readUInt16BE(buf, offset); offset += 2;
  if (headerLen > 6) offset += (headerLen - 6);

  const ppq = division;
  let tempo = 500000;
  let timeSignature = '4/4';
  let keySF = 0;
  let keyMI = 0;
  const notes = [];
  const activeNotes = {};

  for (let t = 0; t < tracks; t++) {
    const trackId = buf.toString('ascii', offset, offset + 4);
    if (trackId !== 'MTrk') throw new Error(`Track ${t}: 无效 MTrk`);
    offset += 4;
    const trackLen = readUInt32BE(buf, offset);
    offset += 4;
    const trackEnd = offset + trackLen;
    let absTick = 0;
    let runningStatus = 0;

    while (offset < trackEnd) {
      const { value: delta, bytes: dLen } = readVarLen(buf, offset);
      offset += dLen;
      absTick += delta;

      let status = buf[offset];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        runningStatus = status;
        offset++;
      }

      if (status === 0xff) {
        const metaType = buf[offset++];
        const { value: metaLen, bytes: mLen } = readVarLen(buf, offset);
        offset += mLen;
        if (metaType === 0x51 && metaLen === 3) tempo = readUInt24BE(buf, offset);
        else if (metaType === 0x58 && metaLen === 4) {
          timeSignature = `${buf[offset]}/${Math.pow(2, buf[offset + 1])}`;
        } else if (metaType === 0x59 && metaLen === 2) {
          keySF = buf[offset]; if (keySF > 127) keySF -= 256;
          keyMI = buf[offset + 1];
        } else if (metaType === 0x2f) { offset += metaLen; break; }
        offset += metaLen;
      } else if ((status & 0xf0) === 0x90) {
        const note = buf[offset++];
        const velocity = buf[offset++];
        if (velocity > 0) {
          activeNotes[note] = { pitch: note, startTick: absTick };
        } else {
          const active = activeNotes[note];
          if (active) { notes.push({ pitch: active.pitch, startTick: active.startTick, endTick: absTick }); delete activeNotes[note]; }
        }
      } else if ((status & 0xf0) === 0x80) {
        const note = buf[offset++]; offset++;
        const active = activeNotes[note];
        if (active) { notes.push({ pitch: active.pitch, startTick: active.startTick, endTick: absTick }); delete activeNotes[note]; }
      } else if ((status & 0xf0) === 0xb0 || (status & 0xf0) === 0xe0) {
        offset += 2;
      } else if ((status & 0xf0) === 0xc0 || (status & 0xf0) === 0xd0) {
        offset += 1;
      } else {
        break;
      }
    }
    offset = trackEnd;
  }

  return { notes, tempo, timeSignature, keySignature: keySigToName(keySF), ppq };
}

/** 将 MIDI 解析结果转为 scoreSpec */
function toScoreSpec(midiData, options = {}) {
  const { notes, tempo: midiTempo, timeSignature: midiMeter, keySignature, ppq } = midiData;
  const tempoBPM = options.tempo || Math.round(60000000 / midiTempo);
  const timeSig = options.meter || midiMeter;
  const keySig = options.key || keySignature;

  notes.sort((a, b) => a.startTick - b.startTick);

  // 转为拍号分母音符单位：X/4 保持四分音符，X/8 转为八分音符
  const [, denom] = timeSig.split('/').map(Number);
  const beatScale = denom / 4;  // 4/4→1, 3/8→2, 6/8→2
  const scoreNotes = notes.map((n) => ({
    pitch: midiToPitch(n.pitch, keySig),
    startBeat: Math.round((n.startTick / ppq * beatScale) * 1000) / 1000,
    durationBeats: Math.round(((n.endTick - n.startTick) / ppq * beatScale) * 1000) / 1000,
  }));

  return {
    tempo: tempoBPM,
    timeSignature: timeSig,
    keySignature: keySig,
    pickupBeats: scoreNotes.length > 0 ? scoreNotes[0].startBeat : 0,
    scoring: { pitchToleranceCents: 50, rhythmToleranceMs: 120 },
    notes: scoreNotes,
  };
}

module.exports = { parseMIDI, toScoreSpec, midiToPitch };
