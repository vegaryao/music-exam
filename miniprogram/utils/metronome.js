/**
 * 视唱节拍器工具
 *
 * 基于 WebAudio API 合成点击音，支持：
 * - 预备拍倒计时（1-2 小节）
 * - 录制中持续节拍器
 * - 每小节首拍重音
 * - setInterval 驱动（含不可避免的微小抖动，训练用途可接受）
 */

const CLICK_FREQ_ACCENT = 800;  // 重拍（第 1 拍）频率 Hz
const CLICK_FREQ_NORMAL = 1200; // 普通拍频率 Hz
const CLICK_DURATION = 0.06;    // 点击音持续秒数

class Metronome {
  constructor() {
    this._ctx = null;
    this._timer = null;
    this._tempo = 60;
    this._beatsPerBar = 4;
    this._beatIndex = 0;
    this._running = false;
  }

  /** 初始化 WebAudio 上下文 */
  _ensureCtx() {
    if (this._ctx) return true;
    try {
      this._ctx = wx.createWebAudioContext({ obeyMuteSwitch: false });
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * 开始预备拍倒计时
   * @param {number} tempo       BPM
   * @param {number} beatsPerBar 每小节拍数（通常 4）
   * @param {number} countInBars 预备拍小节数
   * @param {function} onBeat    每拍回调 (currentBeat, totalBeats)
   * @param {function} onDone    倒计时完成回调
   */
  startCountIn(tempo, beatsPerBar, countInBars, onBeat, onDone) {
    if (!this._ensureCtx()) {
      if (onDone) onDone();
      return;
    }

    this._tempo = tempo;
    this._beatsPerBar = beatsPerBar;
    this._beatIndex = 0;
    this._running = true;

    const totalBeats = countInBars * beatsPerBar;
    const beatMs = 60000 / tempo;

    let beat = 0;

    // 立即播放第一声
    this._click(beat % beatsPerBar === 0);
    if (onBeat) onBeat(beat + 1, totalBeats);

    this._timer = setInterval(() => {
      beat++;
      if (beat >= totalBeats) {
        clearInterval(this._timer);
        this._timer = null;
        if (onDone) onDone();
        return;
      }
      this._click(beat % beatsPerBar === 0);
      if (onBeat) onBeat(beat + 1, totalBeats);
    }, beatMs);
  }

  /**
   * 开始持续节拍器（录制中使用）
   * @param {function} onBeat  每拍回调 (beatIndexInBar, barCount)
   */
  startContinuous(tempo, beatsPerBar, onBeat) {
    if (!this._ensureCtx()) return;

    this._tempo = tempo;
    this._beatsPerBar = beatsPerBar;
    this._beatIndex = 0;
    this._running = true;

    const beatMs = 60000 / tempo;

    this._click(true); // 重拍开始
    if (onBeat) onBeat(0, 0);

    this._timer = setInterval(() => {
      this._beatIndex++;
      const beatInBar = this._beatIndex % beatsPerBar;
      this._click(beatInBar === 0);
      if (onBeat) onBeat(this._beatIndex, this._beatIndex % beatsPerBar === 0);
    }, beatMs);
  }

  /** 停止节拍器 */
  stop() {
    this._running = false;
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (this._ctx) {
      try { this._ctx.close(); } catch (_) {}
      this._ctx = null;
    }
  }

  /** 播放一次点击音 */
  _click(accented) {
    if (!this._ctx) return;
    try {
      const osc = this._ctx.createOscillator();
      const gain = this._ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = accented ? CLICK_FREQ_ACCENT : CLICK_FREQ_NORMAL;
      const vol = accented ? 0.4 : 0.2;
      const now = this._ctx.currentTime;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + CLICK_DURATION);
      osc.connect(gain);
      gain.connect(this._ctx.destination);
      osc.start(now);
      osc.stop(now + CLICK_DURATION + 0.01);
    } catch (_) {
      // WebAudio 振荡器数量超限时静默忽略
    }
  }
}

module.exports = { Metronome };
