/**
 * 客户端评分工具（复用云函数侧逻辑，但独立打包以减小云函数体积）
 */

/**
 * 音名 → MIDI 数值
 */
function pitchToMidi(pitch) {
  const noteNames = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4,
    F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9,
    'A#': 10, Bb: 10, B: 11,
  };
  const match = pitch.match(/^([A-G][#b]?)(\d)$/);
  if (!match) throw new Error(`无效音名: ${pitch}`);
  const name = match[1];
  const octave = parseInt(match[2]);
  return noteNames[name] + (octave + 1) * 12;
}

/**
 * 将 scoreSpec.notes 转为带毫秒时间的 refNotes
 */
function scoreSpecToRefNotes(scoreSpec) {
  if (!scoreSpec) return { notes: [], totalMs: 0 };
  const { tempo, timeSignature, notes } = scoreSpec;
  const denom = parseInt((timeSignature || '4/4').split('/')[1]);
  const beatMs = (60000 / tempo) * (4 / denom);

  const refNotes = notes.map((n) => ({
    pitchMidi: pitchToMidi(n.pitch),
    startMs: Math.round(n.startBeat * beatMs),
    endMs: Math.round((n.startBeat + n.durationBeats) * beatMs),
  }));

  const totalMs = refNotes.length > 0 ? refNotes[refNotes.length - 1].endMs + 1000 : 45000;
  return { notes: refNotes, totalMs };
}

module.exports = { pitchToMidi, scoreSpecToRefNotes };
