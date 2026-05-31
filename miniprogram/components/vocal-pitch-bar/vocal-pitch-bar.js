/**
 * 实时音高条组件（类全民K歌）
 *
 * properties:
 *   examMode: 是否模拟考模式（隐藏标准线）
 *   refNotes: 标准 Note 序列 [{pitchMidi, startMs, endMs}]
 *
 * 通过方法 addPitchPoint({time, midi, voiced}) 添加实时数据点
 */

const CANVAS_H = 320; // rpx 转换前逻辑高度
const MIDI_MIN = 57;   // A3
const MIDI_MAX = 79;   // G5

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
      if (this._rafId) cancelAnimationFrame(this._rafId);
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
        this._rafId = requestAnimationFrame(() => this._draw());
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

      // 绘制网格线
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineWidth = 0.5;
      for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
        const y = this._midiToY(midi, h);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();

        // 标注音名（C4=60 等自然音）
        const noteNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
        const noteIdx = ((midi % 12) + 12) % 12;
        if (noteIdx === 0) {
          ctx.fillStyle = '#ccc';
          ctx.font = '10px sans-serif';
          ctx.fillText(`C${Math.floor(midi / 12) - 1}`, 4, y - 3);
        }
      }

      // 绘制标准参考线（练习模式）
      if (!this.data.examMode && this._refRects.length > 0) {
        const totalMs = this._totalMs || 90000;
        for (const note of this._refRects) {
          const x1 = (note.startMs / totalMs) * w;
          const x2 = (note.endMs / totalMs) * w;
          const y = this._midiToY(note.pitchMidi, h);
          ctx.fillStyle = 'rgba(26, 95, 74, 0.25)';
          ctx.fillRect(x1, y - 6, Math.max(x2 - x1, 3), 12);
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
      return h - (ratio * h * 0.85 + h * 0.075); // 留上下边距
    },
  },
});
