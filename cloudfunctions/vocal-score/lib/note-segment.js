/**
 * 音符切分：从逐帧 F0 序列提取 Note 列表
 *
 * 输入：YIN 帧序列 [{f0, voiced, time}]
 * 输出：Note 列表 [{pitchMidi, startMs, endMs, avgF0}]
 */

const MIN_NOTE_MS = 80;          // 短于 80ms 的音符合并
const PITCH_MERGE_CENTS = 60;    // 相邻帧音高差 < 60 音分视为同一音
const SILENCE_GAP_MS = 60;       // 超过 60ms 清音视为音符间断

/**
 * 从 F0 帧序列切分为 Note 列表
 * @param {Array} frames      YIN 帧序列
 * @param {number} sampleRate 采样率
 * @returns {Array<{pitchMidi: number, startMs: number, endMs: number, avgF0: number}>}
 */
function segmentNotes(frames) {
  if (!frames || frames.length === 0) return [];

  // Step 1: 过滤并合并浊音帧
  const voicedSegments = [];
  let currentSegment = null;

  for (const frame of frames) {
    if (frame.voiced && frame.f0 > 0) {
      if (!currentSegment) {
        currentSegment = { frames: [frame], startTime: frame.time };
      } else {
        // 检查音高是否接近（同一音符内）
        const lastF0 = currentSegment.frames[currentSegment.frames.length - 1].f0;
        const cents = Math.abs(1200 * Math.log2(frame.f0 / lastF0));
        if (cents <= PITCH_MERGE_CENTS) {
          currentSegment.frames.push(frame);
        } else {
          // 音高变化 → 新音符开始
          voicedSegments.push(currentSegment);
          currentSegment = { frames: [frame], startTime: frame.time };
        }
      }
    } else {
      // 清音帧
      if (currentSegment) {
        const gapMs = (frame.time - currentSegment.frames[currentSegment.frames.length - 1].time) * 1000;
        if (gapMs > SILENCE_GAP_MS) {
          voicedSegments.push(currentSegment);
          currentSegment = null;
        }
        // 短间隙忽略，继续当前音符
      }
    }
  }
  if (currentSegment && currentSegment.frames.length > 0) {
    voicedSegments.push(currentSegment);
  }

  // Step 2: 每个 segment 转换为 Note
  const notes = [];
  for (const seg of voicedSegments) {
    const startMs = Math.round(seg.startTime * 1000);
    const endMs = Math.round((seg.frames[seg.frames.length - 1].time) * 1000);
    const durationMs = endMs - startMs;

    if (durationMs < MIN_NOTE_MS) continue;

    // 平均 F0
    const f0s = seg.frames.map((f) => f.f0);
    const avgF0 = f0s.reduce((a, b) => a + b, 0) / f0s.length;

    // 保留一位小数的 MIDI 值（方便后续算音分）
    const pitchMidi = Math.round(12 * Math.log2(avgF0 / 440) * 10 + 690) / 10;
    // MIDI note = 69 + 12*log2(f/440) → 69 + 12*log2(f/440)
    // 简化：pitchMidiNum = 69 + 12 * log2(avgF0 / 440)

    notes.push({
      pitchMidi: Math.round((69 + 12 * Math.log2(avgF0 / 440)) * 10) / 10,
      startMs,
      endMs,
      avgF0: Math.round(avgF0 * 10) / 10,
      durationMs,
    });
  }

  return notes;
}

/**
 * MIDI 音符号 → 音名（如 "C4", "F#4"）
 */
function midiToPitchName(midiNum) {
  const noteNames = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const rounded = Math.round(midiNum);
  const octave = Math.floor(rounded / 12) - 1;
  const name = noteNames[((rounded % 12) + 12) % 12];
  return `${name}${octave}`;
}

/**
 * 音名 → MIDI 数值
 */
function pitchToMidi(pitch) {
  const noteNames = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const match = pitch.match(/^([A-G][#b]?)(\d)$/);
  if (!match) throw new Error(`无效音名: ${pitch}`);
  const name = match[1];
  const octave = parseInt(match[2]);
  return noteNames[name] + (octave + 1) * 12;
}

module.exports = { segmentNotes, midiToPitchName, pitchToMidi };
