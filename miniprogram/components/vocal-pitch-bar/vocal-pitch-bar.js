/**
 * 实时音高条组件（类全民K歌）
 *
 * properties:
 *   examMode: 是否模拟考模式（隐藏标准线）
 *   refNotes: 标准 Note 序列 [{pitchMidi, startMs, endMs}]
 *
 * 通过方法 addPitchPoint({time, midi, voiced}) 添加实时数据点
 */

const CANVAS_H = 320;
const MIDI_MIN = 53;   // F3
const MIDI_MAX = 81;   // A5

Component({
  properties: {
    examMode: { type: Boolean, value: false },
    refNotes: { type: Array, value: [] },
    visible: { type: Boolean, value: true },
  },

  data: {
    points: [],      // 已绘制的用户音高点
    scrollX: 0,
  },

  lifetimes: {
    attached() {
      this._points = [];
      this._refRects = [];
      this._totalMs = 0;
      this._canvas = null;
      this._ctx = null;
    },

    ready() {
      this._initCanvas();
    },

    detached() {
      if (this._rafId) clearTimeout(this._rafId);
    },
  },

  methods: {
    _initCanvas() {
      const query = this.createSelectorQuery();
      query.select('#pitchCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          if (!res || !res[0] || !res[0].node) return;
          const canvas = res[0].node;
          const ctx = canvas.getContext('2d');
          const dpr = wx.getSystemInfoSync().pixelRatio;
          canvas.width = res[0].width * dpr;
          canvas.height = res[0].height * dpr;
          ctx.scale(dpr, dpr);
          this._canvas = canvas;
          this._ctx = ctx;
          this._w = res[0].width;
          this._h = res[0].height;
          this._draw();
        });
    },

    /** 外部调用：添加一个 F0 点 */
    addPitchPoint(point) {
      if (!this.data.visible) return;
      this._points.push({
        time: point.time,
        midi: point.midi,
        voiced: point.voiced,
      });
      // 限制点数
      if (this._points.length > 600) {
        this._points = this._points.slice(-400);
      }
      if (!this._rafId) {
        this._rafId = setTimeout(() => this._draw(), 16);
      }
    },

    /** 设置标准参考音符 */
    setRefNotes(notes, totalMs) {
      this._refRects = notes || [];
      this._totalMs = totalMs || 90000;
    },

    /** 清除数据（重录时） */
    clear() {
      this._points = [];
      this._refRects = [];
      if (this._ctx) {
        this._ctx.clearRect(0, 0, this._w, this._h);
      }
    },

    _draw() {
      this._rafId = null;
      const ctx = this._ctx;
      const w = this._w;
      const h = this._h;
      if (!ctx || !w) return;

      ctx.clearRect(0, 0, w, h);

      // 绘制网格线 + 左侧音名标签（低音在上，高音在下）
      const whiteKeys = new Set([0, 2, 4, 5, 7, 9, 11]);

      for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
        const y = this._midiToY(midi, h);
        const noteIdx = ((midi % 12) + 12) % 12;
        const isWhite = whiteKeys.has(noteIdx);

        // 网格线
        ctx.strokeStyle = isWhite ? '#e8e8e8' : '#f0f0f0';
        ctx.lineWidth = isWhite ? 0.5 : 0.3;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();

        // C 音粗线 + 标签
        if (noteIdx === 0) {
          ctx.strokeStyle = '#ccc';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();

          const octave = Math.floor(midi / 12) - 1;
          ctx.fillStyle = '#999';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`C${octave}`, 4, y);
        }
      }

      // 绘制标准参考线（练习模式）
      if (!this.data.examMode && this._refRects.length > 0) {
        const totalMs = this._totalMs || 90000;
        for (const note of this._refRects) {
          const x1 = (note.startMs / totalMs) * w;
          const x2 = (note.endMs / totalMs) * w;
          const bw = Math.max(x2 - x1, 4);
          const y = this._midiToY(note.pitchMidi, h);
          const bh = 14;

          // 填充
          ctx.fillStyle = 'rgba(26, 95, 74, 0.18)';
          ctx.fillRect(x1, y - bh / 2, bw, bh);

          // 描边
          ctx.strokeStyle = 'rgba(26, 95, 74, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x1, y - bh / 2, bw, bh);

          // 音名标注（宽度 > 40px 时显示）
          if (bw > 40) {
            const name = this._midiToName(note.pitchMidi);
            ctx.fillStyle = 'rgba(26, 95, 74, 0.6)';
            ctx.font = '9px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(name, x1 + bw / 2, y);
          }
        }
      }

      // 绘制用户音高点
      if (this._points.length < 2) return;

      const maxTime = this._points[this._points.length - 1].time;
      const minTime = Math.max(0, maxTime - 8000); // 显示最近 8 秒

      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      let started = false;
      ctx.beginPath();

      for (const p of this._points) {
        const x = ((p.time - minTime) / Math.max(1, maxTime - minTime)) * w;
        if (x < -50) continue;

        const midi = p.voiced ? Math.max(MIDI_MIN, Math.min(MIDI_MAX, p.midi)) : null;
        if (midi === null) {
          started = false;
          continue;
        }

        const y = this._midiToY(midi, h);

        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }

      ctx.strokeStyle = '#3498db';
      ctx.stroke();

      // 音高区域填充
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fillStyle = 'rgba(52, 152, 219, 0.08)';
      ctx.fill();
    },

    _midiToY(midi, h) {
      const ratio = (midi - MIDI_MIN) / (MIDI_MAX - MIDI_MIN);
      return ratio * h * 0.85 + h * 0.075; // 低音在上，高音在下
    },

    _midiToName(midi) {
      const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
      const rounded = Math.round(midi);
      const octave = Math.floor(rounded / 12) - 1;
      const name = names[((rounded % 12) + 12) % 12];
      return `${name}${octave}`;
    },
  },
});
