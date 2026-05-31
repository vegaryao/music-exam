const { detectF0 } = require('../../utils/vocal-f0');

const RECORDER_OPTIONS = {
  duration: 120000,
  sampleRate: 11025,
  numberOfChannels: 1,
  encodeBitRate: 32000,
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
  },

  data: {
    state: 'idle',
    recordTime: 0,
    recordTimeText: '00:00',
    tempFilePath: '',
    hasRecording: false,
  },

  lifetimes: {
    attached() {
      this._recorder = wx.getRecorderManager();
      this._audio = wx.createInnerAudioContext();
      this._timer = null;
      this._pcmFrames = [];      // 收集 PCM 帧用于拼 WAV
      this._frameCount = 0;

      this._recorder.onStart(() => {
        this._pcmFrames = [];
        this._frameCount = 0;
        this._startTimer();
      });

      this._recorder.onStop((res) => {
        this._stopTimer();
        // 小额延迟确保最后一帧到达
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

      // 收集 PCM 帧 + 实时音高检测
      this._recorder.onFrameRecorded((res) => {
        this._pcmFrames.push(res.frameBuffer);
        this._frameCount++;

        if (this.data.enablePitch) {
          // 每 2 帧检测一次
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
    },

    detached() {
      this._stopTimer();
      if (this._audio) this._audio.destroy();
    },
  },

  methods: {
    async startRecord() {
      if (this.data.disabled) return;

      try {
        await this._requestAuth();
      } catch (_) {
        wx.showToast({ title: '需要录音权限才能使用视唱功能', icon: 'none' });
        return;
      }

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
      if (this._audio) this._audio.stop();
      this._pcmFrames = [];
      this._frameCount = 0;
      this.setData({
        state: 'idle',
        recordTime: 0,
        recordTimeText: '00:00',
        tempFilePath: '',
        hasRecording: false,
      });
      this.triggerEvent('reset');
    },

    /** 将收集的 PCM 帧拼成 WAV 文件保存到本地 */
    async _assembleAndSaveWav() {
      const frames = this._pcmFrames;
      if (frames.length === 0) return '';

      try {
        const wavBuf = assembleWav(frames, 11025, 1);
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
