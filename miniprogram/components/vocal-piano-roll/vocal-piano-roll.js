/**
 * vocal-piano-roll · MIDI 钢琴卷帘评分对比组件
 *
 * Canvas 2D 渲染，Y轴=音高（半音阶），X轴=时间。
 * 标准音符（参考）与用户演唱音块叠放对比：
 *   - 蓝色半透明块 = 标准旋律
 *   - 绿色/橙/红色块 = 用户演唱（按偏差着色）
 *   - 红色虚线框 = 漏音
 */

const ROW_H = 20;           // 每半音行高 (px)
const LEFT_W = 56;          // 左侧音名标签宽度
const TOP_H = 28;           // 顶部时间标尺高度
const PAD = 3;              // 音块上下留白
const BLOCK_R = 3;          // 音块圆角
const BASE_PX_PER_MS = 0.08; // 基准时间轴缩放 (1ms = 0.08px, 1s = 80px)
const MAX_CANVAS_W = 3500;   // Canvas 最大宽度（设备限制 ~4096px，留余量）
const MIN_CANVAS_W = 300;
const MIN_VISIBLE_MIDI = 53; // F3
const MAX_VISIBLE_MIDI = 81; // A5

Component({
  properties: {
    noteDetails: { type: Array, value: [], observer: '_onDataChange' },
    totalDurationMs: { type: Number, value: 0 },
  },

  data: {
    canvasWidth: MIN_CANVAS_W,
    canvasHeight: 200,
    ready: false,
  },

  lifetimes: {
    attached() {
      this._ctx = null;
      this._canvasNode = null;
      this._labelCtx = null;
      this._labelNode = null;
      this._dpr = 1;
      this._initCanvas();
    },
  },

  methods: {
    _onDataChange() {
      if (this._ctx) this._draw();
    },

    _initCanvas() {
      const query = this.createSelectorQuery();
      query.select('#pianoCanvas').fields({ node: true, size: true });
      query.select('#labelCanvas').fields({ node: true, size: true });
      query.exec((res) => {
        if (!res || !res[0] || !res[0].node) {
          setTimeout(() => this._initCanvas(), 200);
          return;
        }
        const dpr = wx.getSystemInfoSync().pixelRatio || 2;
        this._canvasNode = res[0].node;
        this._ctx = res[0].node.getContext('2d');
        this._dpr = dpr;

        if (res[1] && res[1].node) {
          this._labelNode = res[1].node;
          this._labelCtx = res[1].node.getContext('2d');
        }

        this._layout();
        this._draw();
      });
    },

    /** 根据数据计算画布尺寸并更新 */
    _layout() {
      const details = this.properties.noteDetails || [];

      // 从 noteDetails 推算实际最大时间，兜底用 totalDurationMs
      let dataMaxMs = 0;
      for (const n of details) {
        if (n.refEndMs != null && n.refEndMs > dataMaxMs) dataMaxMs = n.refEndMs;
        if (n.userEndMs != null && n.userEndMs > dataMaxMs) dataMaxMs = n.userEndMs;
      }
      const totalMs = dataMaxMs > 0 ? dataMaxMs + 2000 : (this.properties.totalDurationMs || 30000);
      this._totalMs = totalMs;

      // 音高范围：固定可见 F3(53) ~ A5(81)，数据超出则扩展
      let dataMin = 127, dataMax = 0;
      const collect = (midi) => {
        if (midi != null && midi > 0) {
          if (midi < dataMin) dataMin = midi;
          if (midi > dataMax) dataMax = midi;
        }
      };
      for (const n of details) {
        collect(n.refMidi);
        collect(n.detectedMidi);
      }
      if (dataMin > dataMax) { dataMin = 60; dataMax = 72; }

      const minMidi = Math.min(dataMin, MIN_VISIBLE_MIDI);
      const maxMidi = Math.max(dataMax, MAX_VISIBLE_MIDI);
      const semitones = maxMidi - minMidi + 1;

      // 动态时间轴缩放：Canvas 宽度不超过 MAX_CANVAS_W
      const contentMaxW = MAX_CANVAS_W - LEFT_W - 20;
      const pxPerMs = (totalMs * BASE_PX_PER_MS > contentMaxW)
        ? contentMaxW / totalMs
        : BASE_PX_PER_MS;
      this._pxPerMs = pxPerMs;

      const w = Math.max(MIN_CANVAS_W, Math.ceil(totalMs * pxPerMs) + LEFT_W + 20);
      const h = TOP_H + semitones * ROW_H + 18;

      this._minMidi = minMidi;
      this._maxMidi = maxMidi;
      this._semitones = semitones;

      this.setData({
        canvasWidth: w,
        canvasHeight: h,
        ready: true,
      });

      if (this._canvasNode) {
        this._canvasNode.width = w * this._dpr;
        this._canvasNode.height = h * this._dpr;
      }
      if (this._labelNode) {
        this._labelNode.width = LEFT_W * this._dpr;
        this._labelNode.height = h * this._dpr;
      }
    },

    /** 主绘制 */
    _draw() {
      const ctx = this._ctx;
      if (!ctx) return;

      const dpr = this._dpr;
      const w = this.data.canvasWidth;
      const h = this.data.canvasHeight;
      const semitones = this._semitones;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      this._drawGrid(ctx, w, semitones);
      this._drawTimeRuler(ctx, w);
      this._drawNoteBlocks(ctx);
      this._drawLegend(ctx, w, h);

      ctx.restore();

      // 标签层：优先绘制到固定 labelCanvas，未就绪时降级到主画布
      if (this._labelCtx) {
        this._drawLabels(semitones);
      } else {
        this._drawLabelsOnMain(ctx, semitones);
      }
    },

    /** 降级：标签绘制到主画布（labelCanvas 未就绪时） */
    _drawLabelsOnMain(ctx, semitones) {
      const noteNames = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
      const maxMidi = this._maxMidi;

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < semitones; i++) {
        const midi = maxMidi - i;
        const name = noteNames[((midi % 12) + 12) % 12];
        const octave = Math.floor(midi / 12) - 1;
        const y = TOP_H + i * ROW_H + ROW_H / 2;

        if (((midi % 12) + 12) % 12 === 0) {
          ctx.fillStyle = '#333';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(`${name}${octave}`, LEFT_W - 6, y);
        } else {
          ctx.fillStyle = '#888';
          ctx.font = '9px sans-serif';
          ctx.fillText(name, LEFT_W - 6, y);
        }
      }
    },

    /** 在固定标签 Canvas 上绘制音名 */
    _drawLabels(semitones) {
      const ctx = this._labelCtx;
      if (!ctx) return;

      const dpr = this._dpr;
      const h = this.data.canvasHeight;
      const noteNames = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
      const maxMidi = this._maxMidi;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, LEFT_W, h);

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < semitones; i++) {
        const midi = maxMidi - i;
        const name = noteNames[((midi % 12) + 12) % 12];
        const octave = Math.floor(midi / 12) - 1;
        const y = TOP_H + i * ROW_H + ROW_H / 2;

        if (((midi % 12) + 12) % 12 === 0) {
          ctx.fillStyle = '#333';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(`${name}${octave}`, LEFT_W - 6, y);
        } else {
          ctx.fillStyle = '#888';
          ctx.font = '9px sans-serif';
          ctx.fillText(name, LEFT_W - 6, y);
        }
      }

      ctx.restore();
    },

    /** 网格背景 + 钢琴键交替色（高音在上） */
    _drawGrid(ctx, w, semitones) {
      const whiteKeys = new Set([0, 2, 4, 5, 7, 9, 11]);
      const maxMidi = this._maxMidi;

      for (let i = 0; i < semitones; i++) {
        const y = TOP_H + i * ROW_H;
        const midi = maxMidi - i; // 从高到低：top=最高音
        const isWhite = whiteKeys.has(((midi % 12) + 12) % 12);

        ctx.fillStyle = isWhite ? '#fafafa' : '#eeeeee';
        ctx.fillRect(LEFT_W, y, w - LEFT_W, ROW_H);

        ctx.strokeStyle = '#ddd';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(LEFT_W, y);
        ctx.lineTo(w, y);
        ctx.stroke();

        // C 音（八度边界）加粗线
        if (((midi % 12) + 12) % 12 === 0) {
          ctx.strokeStyle = '#bbb';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(LEFT_W, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }
      // 底边
      const bottomY = TOP_H + semitones * ROW_H;
      ctx.strokeStyle = '#bbb';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(LEFT_W, bottomY);
      ctx.lineTo(w, bottomY);
      ctx.stroke();
    },

    /** 顶部时间标尺 */
    _drawTimeRuler(ctx, w) {
      const totalMs = this._totalMs || this.properties.totalDurationMs || 30000;
      ctx.fillStyle = '#888';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      // 每秒一个刻度
      const stepMs = totalMs > 30 ? 2000 : 1000;
      for (let t = 0; t <= totalMs; t += stepMs) {
        const x = LEFT_W + t * this._pxPerMs;
        if (x > w) break;
        ctx.fillText((t / 1000).toFixed(0) + 's', x, 4);
        ctx.strokeStyle = '#ccc';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(x, TOP_H - 2);
        ctx.lineTo(x, TOP_H);
        ctx.stroke();
      }
    },

    /** 绘制音符块 */
    _drawNoteBlocks(ctx) {
      const details = this.properties.noteDetails || [];
      if (!details.length) return;

      let hasValid = false;

      for (const note of details) {
        if (note.extra) {
          // 多余用户音
          if (note.userStartMs != null && note.detectedMidi != null) {
            const x = LEFT_W + note.onsetMs * this._pxPerMs;
            const dur = 180; // 估算时长
            const y = this._midiToY(note.detectedMidi);
            this._drawBlock(ctx, x, y, dur, '#E74C3C', 0.4, true, '多余音');
          }
          continue;
        }

        // 参考音块
        if (note.refStartMs != null && note.refMidi != null) {
          const rx = LEFT_W + note.refStartMs * this._pxPerMs;
          const rDur = Math.max(8, (note.refEndMs - note.refStartMs) * this._pxPerMs);
          const ry = this._midiToY(note.refMidi);

          if (note.missed) {
            // 漏音：红色虚线框
            this._drawMissedBlock(ctx, rx, ry, rDur);
          } else {
            // 标准音块：浅蓝半透明
            this._drawBlock(ctx, rx, ry, rDur, '#5DADE2', 0.35, false);
          }
        }

        // 用户音块
        if (!note.missed && note.userStartMs != null && note.detectedMidi != null) {
          const ux = LEFT_W + note.userStartMs * this._pxPerMs;
          const uDur = Math.max(8, (note.userEndMs - note.userStartMs) * this._pxPerMs);
          const uy = this._midiToY(note.detectedMidi);

          // 按偏差着色
          const absCents = Math.abs(note.pitchCents || 0);
          let color, alpha;
          if (absCents <= 25) {
            color = '#27AE60'; alpha = 0.7;       // 准确 → 绿
          } else if (absCents <= 50) {
            color = '#7DCEA0'; alpha = 0.65;      // 微小偏差 → 浅绿
          } else if (absCents <= 100) {
            color = '#F39C12'; alpha = 0.6;       // 中等偏差 → 橙
          } else {
            color = '#E74C3C'; alpha = 0.55;      // 大偏差 → 红
          }

          this._drawBlock(ctx, ux, uy, uDur, color, alpha, true);
          hasValid = true;
        }
      }
    },

    /** 绘制单个音块 */
    _drawBlock(ctx, x, y, dur, color, alpha, bordered, label) {
      const bw = Math.max(dur, 4);
      const bh = ROW_H - PAD * 2;

      // 阴影
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      this._roundRect(ctx, x + 1, y + PAD + 1, bw, bh, BLOCK_R);
      ctx.fill();

      // 主体
      ctx.fillStyle = this._rgba(color, alpha);
      this._roundRect(ctx, x, y + PAD, bw, bh, BLOCK_R);
      ctx.fill();

      if (bordered) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        this._roundRect(ctx, x, y + PAD, bw, bh, BLOCK_R);
        ctx.stroke();
      }

      // 文字标注（仅当块足够宽时）
      if (label && bw > 30) {
        ctx.fillStyle = '#fff';
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + bw / 2, y + ROW_H / 2);
      }
    },

    /** 漏音标记：红色虚线框 */
    _drawMissedBlock(ctx, x, y, dur) {
      const bw = Math.max(dur, 6);
      const bh = ROW_H - PAD * 2;
      ctx.strokeStyle = '#E74C3C';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(x, y + PAD, bw, bh);
      ctx.setLineDash([]);

      // X 标记
      ctx.strokeStyle = '#E74C3C';
      ctx.lineWidth = 1;
      const cx = x + bw / 2, cy = y + ROW_H / 2;
      const s = 4;
      ctx.beginPath();
      ctx.moveTo(cx - s, cy - s);
      ctx.lineTo(cx + s, cy + s);
      ctx.moveTo(cx + s, cy - s);
      ctx.lineTo(cx - s, cy + s);
      ctx.stroke();
    },

    /** 底部图例 */
    _drawLegend(ctx, w, h) {
      const ly = h - 10;
      const items = [
        { color: '#5DADE2', alpha: 0.35, label: '标准', border: false },
        { color: '#27AE60', alpha: 0.7, label: '准确(≤25¢)', border: true },
        { color: '#F39C12', alpha: 0.6, label: '偏差(≤100¢)', border: true },
        { color: '#E74C3C', alpha: 0.55, label: '跑调(>100¢)', border: true },
      ];

      let lx = LEFT_W + 4;
      ctx.font = '9px sans-serif';
      ctx.textBaseline = 'middle';

      for (const item of items) {
        const bw = 14, bh = 10;
        ctx.fillStyle = this._rgba(item.color, item.alpha);
        this._roundRect(ctx, lx, ly - bh / 2, bw, bh, 2);
        ctx.fill();
        if (item.border) {
          ctx.strokeStyle = item.color;
          ctx.lineWidth = 1;
          this._roundRect(ctx, lx, ly - bh / 2, bw, bh, 2);
          ctx.stroke();
        }
        lx += bw + 4;
        ctx.fillStyle = '#666';
        ctx.textAlign = 'left';
        ctx.fillText(item.label, lx, ly);
        lx += ctx.measureText(item.label).width + 12;
      }

      // 漏音图例
      ctx.strokeStyle = '#E74C3C';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(lx, ly - 5, 14, 10);
      ctx.setLineDash([]);
      lx += 18;
      ctx.fillStyle = '#666';
      ctx.textAlign = 'left';
      ctx.fillText('漏唱', lx, ly);
    },

    /** MIDI值 → 画布 Y 坐标（高音在上） */
    _midiToY(midi) {
      return TOP_H + (this._maxMidi - midi) * ROW_H;
    },

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.arcTo(x + w, y, x + w, y + r, r);
      ctx.lineTo(x + w, y + h - r);
      ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
      ctx.lineTo(x + r, y + h);
      ctx.arcTo(x, y + h, x, y + h - r, r);
      ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r);
      ctx.closePath();
    },

    _rgba(hex, alpha) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    },
  },
});
