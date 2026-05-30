const RECORDER_OPTIONS = {
  duration: 120000,       // 最长录制 120 秒
  sampleRate: 44100,
  numberOfChannels: 1,
  encodeBitRate: 192000,
  format: 'wav',
};

Component({
  properties: {
    maxSeconds: { type: Number, value: 90 },
    disabled: { type: Boolean, value: false },
  },

  data: {
    state: 'idle',        // idle | recording | recorded | playing
    recordTime: 0,         // 已录制秒数
    recordTimeText: '00:00',
    tempFilePath: '',
    hasRecording: false,
  },

  lifetimes: {
    attached() {
      this._recorder = wx.getRecorderManager();
      this._audio = wx.createInnerAudioContext();
      this._timer = null;

      this._recorder.onStart(() => {
        this._startTimer();
      });

      this._recorder.onStop((res) => {
        this._stopTimer();
        this.setData({
          state: 'recorded',
          tempFilePath: res.tempFilePath,
          hasRecording: true,
        });
        this.triggerEvent('recordcomplete', {
          tempFilePath: res.tempFilePath,
          durationMs: this.data.recordTime * 1000,
        });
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
    },

    detached() {
      this._stopTimer();
      if (this._audio) {
        this._audio.destroy();
      }
    },
  },

  methods: {
    async startRecord() {
      if (this.data.disabled) return;

      // 检查录音权限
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
      this.setData({
        state: 'idle',
        recordTime: 0,
        recordTimeText: '00:00',
        tempFilePath: '',
        hasRecording: false,
      });
      this.triggerEvent('reset');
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
