/** 音名 → 自然音级 C=0 D=1 E=2 F=3 G=4 A=5 B=6 */
function diatonicIndex(pitch) {
  const map = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
  const m = pitch.match(/^([A-G])/);
  return m ? map[m[1]] : 0;
}

function octave(pitch) {
  const m = pitch.match(/(\d)$/);
  return m ? parseInt(m[1]) : 4;
}

function staffY(pitch) {
  return diatonicIndex(pitch) + octave(pitch) * 7 - 30;
}

function keyAccidentals(keySig) {
  if (!keySig) return [];
  const sharps = { G: [8, 1], D: [8, 1, 5], A: [8, 1, 5, 2], E: [8, 1, 5, 2, 6], B: [8, 1, 5, 2, 6, 3] };
  const flats = { F: [4], Bb: [4, 7], Eb: [4, 7, 3], Ab: [4, 7, 3, 6], Db: [4, 7, 3, 6, 2] };
  if (sharps[keySig]) return sharps[keySig].map(p => ({ pos: p, type: 'sharp' }));
  if (flats[keySig]) return flats[keySig].map(p => ({ pos: p, type: 'flat' }));
  const m = keySig.match(/^([A-G][#b]?)/);
  if (m) return keyAccidentals(m[1]);
  return [];
}

function groupMeasures(notes, beatsPerMeasure) {
  const measures = [];
  let cur = [];
  let beat = 0;
  for (const n of notes) {
    const dur = n.durationBeats || 1;
    if (beat + dur > beatsPerMeasure + 0.001 && cur.length > 0) {
      measures.push(cur);
      cur = [];
      beat = 0;
    }
    cur.push({ ...n, measureOffset: beat });
    beat += dur;
  }
  if (cur.length > 0) measures.push(cur);
  return measures;
}

Component({
  properties: {
    question: { type: Object, value: null },
  },

  data: {
    displayImageUrl: '',   // 图片最终显示地址（HTTPS 或本地路径）
    imageLoading: false,    // cloud:// 转换中
    imageError: false,      // 图片加载失败
    hasScoreSpec: false,
  },

  observers: {
    'question'(q) {
      this._resolveImage(q);
    },
  },

  methods: {
    /** 解析图片 URL，cloud:// 通过 getTempFileURL 转 HTTPS，再降级 downloadFile */
    _resolveImage(q) {
      const rawUrl = (q && q.scoreImageUrl) || '';
      const hasScoreSpec = !!(q && q.scoreSpec && q.scoreSpec.notes && q.scoreSpec.notes.length);
      this.setData({ displayImageUrl: '', imageLoading: false, imageError: false, hasScoreSpec });

      if (!rawUrl) {
        if (hasScoreSpec) setTimeout(() => this._renderScore(), 150);
        return;
      }

      if (rawUrl.startsWith('cloud://')) {
        this.setData({ imageLoading: true });
        this._loadCloudImage(rawUrl, hasScoreSpec);
      } else {
        this.setData({ displayImageUrl: rawUrl });
      }
    },

    /** 通过云函数获取临时 HTTPS 链接（客户端无直接访问云存储权限） */
    _loadCloudImage(fileID, hasScoreSpec) {
      wx.cloud.callFunction({ name: 'storage-get-url', data: { fileID } })
        .then((res) => {
          const body = res.result || {};
          const files = body.data?.files || (body.data?.tempFileURL ? [{ tempFileURL: body.data.tempFileURL }] : []);
          const file = files[0] || {};
          if (body.code === 0 && file.tempFileURL) {
            this.setData({ displayImageUrl: file.tempFileURL, imageLoading: false });
          } else {
            console.error('[score-view] storage-get-url 失败:', body.message || file.errMsg);
            this._fallbackToCanvas(hasScoreSpec);
          }
        })
        .catch((err) => {
          console.error('[score-view] storage-get-url 异常:', err);
          this._fallbackToCanvas(hasScoreSpec);
        });
    },

    _renderScore() {
      const query = this.createSelectorQuery().in(this);
      query.select('#scoreCanvas').fields({ node: true, size: true }).exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getSystemInfoSync().pixelRatio;
        const width = res[0].width;
        const spec = this.data.question.scoreSpec;
        if (!spec) return;
        const measures = groupMeasures(spec.notes, parseInt(spec.timeSignature.split('/')[0]));

        const lineSp = 10;
        const staffTop = 50;
        const beatWidth = 48;
        const barWidth = parseInt(spec.timeSignature.split('/')[0]) * beatWidth;
        const leftMargin = 16;
        const rightMargin = 12;

        const availW = width - leftMargin - rightMargin;
        const barsPerLine = Math.max(1, Math.floor(availW / barWidth));
        const scale = measures.length * barWidth > availW * 4
          ? Math.min(1, (availW * 4) / (measures.length * barWidth))
          : Math.min(1, availW / (Math.max(barsPerLine, 1) * barWidth));
        const sLineSp = lineSp * scale;
        const sBarW = barWidth * scale;
        const sBeatW = beatWidth * scale;
        const sBarsPerLine = Math.max(1, Math.floor(availW / sBarW));
        const lineCount = Math.ceil(measures.length / sBarsPerLine);
        const lineH = sLineSp * 4 + 46;
        const height = staffTop * 2 + lineCount * lineH;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, height);

        for (let li = 0; li < lineCount; li++) {
          const lineBaseY = staffTop + li * lineH;
          const lineBLY = lineBaseY + sLineSp * 4;

          ctx.strokeStyle = '#444';
          ctx.lineWidth = Math.max(0.6, 1 * scale);
          for (let i = 0; i < 5; i++) {
            const y = lineBaseY + i * sLineSp;
            ctx.beginPath();
            ctx.moveTo(leftMargin, y);
            ctx.lineTo(leftMargin + sBarsPerLine * sBarW, y);
            ctx.stroke();
          }

          ctx.lineWidth = Math.max(1.5, 2 * scale);
          ctx.beginPath();
          ctx.moveTo(leftMargin, lineBaseY);
          ctx.lineTo(leftMargin, lineBaseY + sLineSp * 4);
          ctx.stroke();

          let headX = leftMargin + 6;
          if (li === 0) {
            ctx.fillStyle = '#BC95C6';
            ctx.font = `${Math.round(28 * scale + 8)}px serif`;
            ctx.fillText('𝄞', headX, lineBaseY + sLineSp * 2.3);
            headX += 26;
            headX += 4;

            const accs = keyAccidentals(spec.keySignature);
            for (const acc of accs) {
              const accY = lineBLY - acc.pos * (sLineSp / 2);
              ctx.fillStyle = '#333';
              ctx.font = `${Math.round(16 * scale + 6)}px serif`;
              ctx.fillText(acc.type === 'sharp' ? '♯' : '♭', headX, accY + sLineSp * 0.35);
              headX += 13 * scale;
            }

            headX += 6;
            const [num, den] = spec.timeSignature.split('/');
            ctx.fillStyle = '#333';
            ctx.font = `bold ${Math.round(15 * scale + 6)}px serif`;
            ctx.fillText(num, headX, lineBaseY + sLineSp * 1.5);
            ctx.fillText(den, headX, lineBaseY + sLineSp * 3.2);
            headX += 16;
          }

          const startM = li * sBarsPerLine;
          const endM = Math.min(startM + sBarsPerLine, measures.length);
          const musicStart = leftMargin + (li === 0 ? headX - leftMargin : 2);

          for (let mi = startM; mi < endM; mi++) {
            const measure = measures[mi];
            const barX = musicStart + (mi - startM) * sBarW;

            for (const n of measure) {
              const noteX = barX + n.measureOffset * sBeatW + sBeatW * 0.5;
              const nStaffY = staffY(n.pitch);
              const noteY = lineBLY - nStaffY * (sLineSp / 2);

              if (nStaffY < 0) {
                for (let l = -2; l >= nStaffY; l -= 2) {
                  const ly = lineBLY - l * (sLineSp / 2);
                  ctx.strokeStyle = '#444';
                  ctx.lineWidth = Math.max(0.8, 1.2 * scale);
                  ctx.beginPath();
                  ctx.moveTo(noteX - 7 * scale, ly);
                  ctx.lineTo(noteX + 7 * scale, ly);
                  ctx.stroke();
                }
              } else if (nStaffY > 8) {
                for (let l = 10; l <= nStaffY; l += 2) {
                  const ly = lineBLY - l * (sLineSp / 2);
                  ctx.strokeStyle = '#444';
                  ctx.lineWidth = Math.max(0.8, 1.2 * scale);
                  ctx.beginPath();
                  ctx.moveTo(noteX - 7 * scale, ly);
                  ctx.lineTo(noteX + 7 * scale, ly);
                  ctx.stroke();
                }
              }

              const headR = 3.8 * scale;
              ctx.fillStyle = '#BC95C6';
              ctx.beginPath();
              ctx.arc(noteX, noteY, headR, 0, Math.PI * 2);
              ctx.fill();

              const stemUp = nStaffY < 4;
              const stemLen = sLineSp * 3.2;
              const stemX = stemUp ? noteX + headR - 0.8 : noteX - headR + 0.8;
              ctx.strokeStyle = '#BC95C6';
              ctx.lineWidth = Math.max(1, 1.3 * scale);
              ctx.beginPath();
              ctx.moveTo(stemX, stemUp ? noteY - stemLen : noteY);
              ctx.lineTo(stemX, stemUp ? noteY : noteY + stemLen);
              ctx.stroke();
            }

            if (mi > startM) {
              ctx.strokeStyle = '#444';
              ctx.lineWidth = Math.max(1, 1.5 * scale);
              ctx.beginPath();
              ctx.moveTo(barX, lineBaseY);
              ctx.lineTo(barX, lineBaseY + sLineSp * 4);
              ctx.stroke();
            }
            if (mi === measures.length - 1 && mi === endM - 1) {
              ctx.lineWidth = Math.max(1, 1.5 * scale);
              ctx.beginPath();
              ctx.moveTo(barX + sBarW, lineBaseY);
              ctx.lineTo(barX + sBarW, lineBaseY + sLineSp * 4);
              ctx.stroke();
              ctx.lineWidth = Math.max(0.6, 1 * scale);
              ctx.beginPath();
              ctx.moveTo(barX + sBarW + 3 * scale, lineBaseY);
              ctx.lineTo(barX + sBarW + 3 * scale, lineBaseY + sLineSp * 4);
              ctx.stroke();
            }
          }
        }
      });
    },

    _fallbackToCanvas(hasScoreSpec) {
      this.setData({ imageLoading: false, imageError: true, displayImageUrl: '' });
      if (hasScoreSpec) setTimeout(() => this._renderScore(), 150);
    },

    onImageError() {
      console.warn('[score-view] 图片加载失败，降级 Canvas');
      this._fallbackToCanvas(this.data.hasScoreSpec);
    },
  },
});
