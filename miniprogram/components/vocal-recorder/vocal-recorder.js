const { detectF0 } = require('../../utils/vocal-f0');
const { Metronome } = require('../../utils/metronome');

const RECORDER_OPTIONS = {
  duration: 120000,
  sampleRate: 22050,
  numberOfChannels: 1,
  encodeBitRate: 64000,
  format: 'wav',
  frameSize: 10,
};

/** 将 PCM 帧缓冲区拼装为 WAV 文件 */
function assembleWav(frames, sampleRate, numChannels) {
  const dataSize = frames.reduce((sum, f) => sum + f.byteLength, 0);
  const headerSize = 44;
  const buffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  writeStr(8, 'WAVE');

  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);

  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const u8 = new Uint8Array(buffer);
  let offset = 44;
  for (const frame of frames) {
    u8.set(new Uint8Array(frame), offset);
    offset += frame.byteLength;
  }
  return buffer;
}

Component({
  properties: {
    maxSeconds: { type: Number, value: 90 },
    disabled: { type: Boolean, value: false },
    enablePitch: { type: Boolean, value: false },

    // 节拍器参数
    tempo: { type: Number, value: 60 },
    timeSignature: { type: String, value: '4/4' },
    countInBars: { type: Number, value: 1 },
    enableMetronome: { type: Boolean, value: true },
  },

  data: {
    state: 'idle',
    recordTime: 0,
    recordTimeText: '00:00',
    tempFilePath: '',
    hasRecording: false,

    // 预备拍
    countInActive: false,
    countInBeat: 0,
    countInTotal: 0,
    countInNumber: '',
    beatsPerBar: 4,

    // 节拍指示
    beatFlash: false,
    isAccentBeat: false,
  },

  observers: {
    'timeSignature': function (sig) {
      this.setData({ beatsPerBar: this._parseBeatsPerBar(sig) });
    },
  },

  lifetimes: {
    attached() {
      try {
        this._recorder = wx.getRecorderManager();
        this._audio = wx.createInnerAudioContext();
        this._timer = null;
        this._pcmFrames = [];
        this._frameCount = 0;
        this._metro = null;

        this._recorder.onStart(() => {
          this._pcmFrames = [];
          this._frameCount = 0;
          this._startTimer();
          this._startMetronome();
        });

        this._recorder.onStop((res) => {
          this._stopTimer();
          this._stopMetronome();
          setTimeout(() => {
            this._assembleAndSaveWav().then((wavPath) => {
              const finalPath = wavPath || res.tempFilePath;
              console.log('[vocal-recorder] 录音完成, 路径:', finalPath, '帧数:', this._pcmFrames.length);
              this.setData({ state: 'recorded', tempFilePath: finalPath, hasRecording: true });
              this.triggerEvent('recordcomplete', {
                tempFilePath: finalPath,
                durationMs: this.data.recordTime * 1000,
              });
            });
          }, 300);
        });

        this._recorder.onError((err) => {
          this._stopTimer();
          this._stopMetronome();
          this.setData({ state: 'idle' });
          wx.showToast({ title: '录音失败，请重试', icon: 'none' });
          console.error('[vocal-recorder]', err);
        });

        this._audio.onEnded(() => {
          this.setData({ state: 'recorded' });
        });

        this._audio.onError((err) => {
          wx.showToast({ title: '播放失败', icon: 'none' });
          console.error('[vocal-recorder] audio', err);
        });

        this._recorder.onFrameRecorded((res) => {
          this._pcmFrames.push(res.frameBuffer);
          this._frameCount++;

          if (this.data.enablePitch) {
            if (this._frameCount % 2 !== 0) return;
            try {
              const result = detectF0(res.frameBuffer);
              if (result) {
                this.triggerEvent('pitch', {
                  time: this.data.recordTime * 1000 + (this._frameCount * 23),
                  midi: result.midi,
                  voiced: result.voiced,
                  f0: result.f0,
                });
              }
            } catch (_) {}
          }
        });

      } catch (err) {
        console.error('[vocal-recorder] attached 初始化异常:', err);
      }
    },

    detached() {
      this._stopTimer();
      this._stopMetronome();
      if (this._audio) this._audio.destroy();
    },
  },

  methods: {
    /**
     * 开始录音（含预备拍）
     * 点击后先播放预备拍，结束后自动开始实际录音
     */
    async startRecord() {
      if (this.data.disabled) return;

      try {
        await this._requestAuth();
      } catch (_) {
        wx.showToast({ title: '需要录音权限才能使用视唱功能', icon: 'none' });
        return;
      }

      const bars = this.data.countInBars;
      if (bars > 0 && this.data.enableMetronome) {
        this._startCountIn(bars);
      } else {
        this._startActualRecord();
      }
    },

    /** 预备拍倒计时 */
    _startCountIn(bars) {
      const beatsPerBar = this._parseBeatsPerBar(this.data.timeSignature);
      const totalBeats = bars * beatsPerBar;

      this.setData({
        state: 'countIn',
        countInActive: true,
        countInBeat: 0,
        countInTotal: totalBeats,
        countInDots: new Array(totalBeats).fill(0),
        countInNumber: '',
      });

      if (!this._metro) this._metro = new Metronome();

      this._metro.startCountIn(
        this.data.tempo,
        beatsPerBar,
        bars,
        (current, total) => {
          const remaining = total - current + 1;
          this.setData({
            countInBeat: current,
            countInNumber: remaining <= 4 ? String(remaining) : '', // 最后 4 拍显示数字
            beatFlash: true,
            isAccentBeat: (current - 1) % beatsPerBar === 0,
          });
          // 闪一下节拍指示
          clearTimeout(this._flashTimer);
          this._flashTimer = setTimeout(() => this.setData({ beatFlash: false }), 120);
        },
        () => {
          this.setData({ state: 'idle', countInActive: false, countInNumber: '' });
          this._startActualRecord();
        }
      );
    },

    /** 实际开始录音（预备拍结束后调用） */
    _startActualRecord() {
      this.setData({ state: 'recording', recordTime: 0, recordTimeText: '00:00' });
      this._recorder.start(RECORDER_OPTIONS);
    },

    stopRecord() {
      if (this.data.state !== 'recording') return;
      this._recorder.stop();
    },

    playRecord() {
      if (!this.data.tempFilePath) return;
      this.setData({ state: 'playing' });
      this._audio.src = this.data.tempFilePath;
      this._audio.play();
    },

    stopPlay() {
      this._audio.stop();
      this.setData({ state: 'recorded' });
    },

    resetRecord() {
      this._stopTimer();
      this._stopMetronome();
      if (this._audio && this.data.state === 'playing') this._audio.stop();
      this._pcmFrames = [];
      this._frameCount = 0;
      this.setData({
        state: 'idle',
        recordTime: 0,
        recordTimeText: '00:00',
        tempFilePath: '',
        hasRecording: false,
        countInActive: false,
        countInBeat: 0,
        countInNumber: '',
      });
      this.triggerEvent('reset');
    },

    /** 开始持续节拍器（录制期间使用） */
    _startMetronome() {
      if (!this.data.enableMetronome) return;

      const beatsPerBar = this._parseBeatsPerBar(this.data.timeSignature);

      if (!this._metro) this._metro = new Metronome();

      this._metro.startContinuous(
        this.data.tempo,
        beatsPerBar,
        (beatIndex) => {
          const beatInBar = beatIndex % beatsPerBar;
          this.setData({
            beatFlash: true,
            isAccentBeat: beatInBar === 0,
          });
          clearTimeout(this._flashTimer);
          this._flashTimer = setTimeout(() => this.setData({ beatFlash: false }), 120);
        }
      );
    },

    /** 停止节拍器 */
    _stopMetronome() {
      if (this._metro) {
        this._metro.stop();
        this._metro = null;
      }
    },

    async _assembleAndSaveWav() {
      const frames = this._pcmFrames;
      if (frames.length === 0) return '';

      try {
        const wavBuf = assembleWav(frames, 22050, 1);
        const fs = wx.getFileSystemManager();
        const wavPath = `${wx.env.USER_DATA_PATH}/vocal_${Date.now()}.wav`;
        fs.writeFileSync(wavPath, wavBuf);
        console.log('[vocal-recorder] WAV 拼装完成, 帧数:', frames.length, '大小:', wavBuf.byteLength);
        return wavPath;
      } catch (err) {
        console.error('[vocal-recorder] WAV 拼装失败:', err);
        return '';
      }
    },

    _startTimer() {
      this._timer = setInterval(() => {
        const t = this.data.recordTime + 1;
        const min = Math.floor(t / 60);
        const sec = t % 60;
        this.setData({
          recordTime: t,
          recordTimeText: `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
        });
        if (t >= this.data.maxSeconds) {
          this.stopRecord();
          wx.showToast({ title: '已达到最大录音时长', icon: 'none' });
        }
      }, 1000);
    },

    _stopTimer() {
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
    },

    /** 从拍号字符串解析每小节拍数 */
    _parseBeatsPerBar(sig) {
      const parts = (sig || '4/4').split('/');
      const numer = parseInt(parts[0], 10);
      return (numer > 0 && numer <= 12) ? numer : 4;
    },

    _requestAuth() {
      return new Promise((resolve, reject) => {
        wx.getSetting({
          success: (res) => {
            if (res.authSetting['scope.record'] === false) {
              wx.openSetting({
                success: (s) => {
                  s.authSetting['scope.record'] ? resolve() : reject();
                },
                fail: reject,
              });
            } else {
              wx.authorize({ scope: 'scope.record' }).then(resolve).catch(() => {
                wx.openSetting({
                  success: (s) => {
                    s.authSetting['scope.record'] ? resolve() : reject();
                  },
                  fail: reject,
                });
              });
            }
          },
          fail: reject,
        });
      });
    },
  },
});
