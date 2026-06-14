Page({
  data: {
    paperId: '',
    score: 0,
    totalScore: 0,
    details: [],
    loading: true,
    expandedIndex: -1,
    audioPlayingIndex: -1,
    audioCurrentTime: 0,
    audioDuration: 0,
  },

  onLoad(options) {
    const paperId = options.paperId || '';
    const score = Number(options.score) || 0;
    const totalScore = Number(options.totalScore) || 0;

    const app = getApp();
    const review = app.globalData.examReview;
    if (review && review.paperId === paperId) {
      this.setData({
        paperId,
        score: review.score,
        totalScore: review.totalScore,
        details: review.details || [],
        loading: false,
      });
      app.globalData.examReview = null;
      this.resolveDetailAssets();
    } else {
      this.setData({ paperId, score, totalScore, loading: false });
    }
  },

  async resolveDetailAssets() {
    const details = this.data.details;
    const cloudUrls = [];
    details.forEach((item) => {
      if (item.imageUrl && item.imageUrl.startsWith('cloud://')) cloudUrls.push(item.imageUrl);
      if (item.audioUrl && item.audioUrl.startsWith('cloud://')) cloudUrls.push(item.audioUrl);
    });
    if (!cloudUrls.length) return;

    try {
      const res = await wx.cloud.callFunction({
        name: 'storage-get-url',
        data: { fileList: [...new Set(cloudUrls)] },
      });
      const urlMap = {};
      const files = res.result?.data?.files || res.result?.files || [];
      files.forEach((f) => {
        if (f.fileID && f.tempFileURL) urlMap[f.fileID] = f.tempFileURL;
      });

      const resolved = details.map((item) => ({
        ...item,
        imageUrl: urlMap[item.imageUrl] || item.imageUrl,
        audioUrl: urlMap[item.audioUrl] || item.audioUrl,
      }));
      this.setData({ details: resolved });
    } catch (e) {
      console.error('resolveDetailAssets error:', e);
    }
  },

  toggleExpand(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({
      expandedIndex: this.data.expandedIndex === idx ? -1 : idx,
    });
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  previewImage(e) {
    const url = e.currentTarget.dataset.url;
    if (url) wx.previewImage({ urls: [url], current: url });
  },

  toggleAudio(e) {
    const idx = e.currentTarget.dataset.index;
    const url = e.currentTarget.dataset.url;
    if (this.data.audioPlayingIndex === idx) {
      this.stopAudio();
      return;
    }

    // 同一道题的音频：seek(0) 重播，避免频繁 destroy/create
    if (this._audioCtx && this._audioSrc === url) {
      this._audioCtx.seek(0);
      this._audioCtx.play();
      return;
    }

    if (this._audioCtx) {
      this._audioCtx.destroy();
      this._audioCtx = null;
    }
    if (!url) return;
    this._audioSrc = url;

    const audio = wx.createInnerAudioContext();
    audio.src = url;
    audio.autoplay = true;
    audio.onPlay(() => this.setData({ audioPlayingIndex: idx }));
    audio.onEnded(() => this.setData({ audioPlayingIndex: -1, audioCurrentTime: 0, audioDuration: 0 }));
    audio.onError((err) => {
      console.error('[exam-result] audio error:', err);
      wx.showToast({ title: '音频加载失败', icon: 'none' });
      this.setData({ audioPlayingIndex: -1, audioCurrentTime: 0, audioDuration: 0 });
    });
    audio.onTimeUpdate(() => {
      this.setData({
        audioCurrentTime: audio.currentTime || 0,
        audioDuration: audio.duration || 0,
      });
    });
    this._audioCtx = audio;
  },

  stopAudio() {
    if (this._audioCtx) {
      this._audioCtx.destroy();
      this._audioCtx = null;
    }
    this._audioSrc = null;
    this.setData({ audioPlayingIndex: -1, audioCurrentTime: 0, audioDuration: 0 });
  },

  formatTime(sec) {
    const s = Math.floor(sec || 0);
    const m = Math.floor(s / 60);
    const secPart = s % 60;
    return m + ':' + (secPart < 10 ? '0' : '') + secPart;
  },

  goWrongBook() {
    wx.navigateTo({ url: '/pages/wrong-book/wrong-book' });
  },

  onUnload() {
    this.stopAudio();
  },
});
