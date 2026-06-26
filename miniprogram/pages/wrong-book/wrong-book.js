const { callCloud, callCloudWithToast } = require('../../utils/request');

Page({
  data: {
    list: [],
    displayList: [],
    theoryCount: 0,
    earCount: 0,
    total: 0,
    loading: true,
    expandedId: '',
    activeTab: 'all',
    imageUrlMap: {},
    audioUrlMap: {},
    audioPlaying: false,
    audioCurrentTime: 0,
    audioDuration: 0,
  },

  onShow() {
    this.stopAudio();
    this.loadList();
  },

  onUnload() {
    this.stopAudio();
  },

  async loadList() {
    this.setData({ loading: true });
    try {
      const res = await callCloudWithToast('wrongbook-list', { page: 1, pageSize: 200 });
      const list = res.list || [];
      const theoryCount = list.filter(i => i.subject !== 'ear_training').length;
      const earCount = list.filter(i => i.subject === 'ear_training').length;
      this.setData({ list, theoryCount, earCount, total: res.total || 0, loading: false });
      this.updateDisplay();
      this.resolveTempUrls(list);
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  updateDisplay() {
    const { list, activeTab } = this.data;
    let displayList;
    if (activeTab === 'theory') displayList = list.filter(i => i.subject !== 'ear_training');
    else if (activeTab === 'ear_training') displayList = list.filter(i => i.subject === 'ear_training');
    else displayList = list;
    this.setData({ displayList });
  },

  async resolveTempUrls(list) {
    const fileIDs = [];
    list.forEach((q) => {
      if (q.imageUrl && q.imageUrl.startsWith('cloud://')) fileIDs.push(q.imageUrl);
      if (q.audioUrl && q.audioUrl.startsWith('cloud://')) fileIDs.push(q.audioUrl);
    });
    const unique = [...new Set(fileIDs)];
    if (!unique.length) return;

    const imageUrlMap = { ...this.data.imageUrlMap };
    const audioUrlMap = { ...this.data.audioUrlMap };
    for (const fid of unique) {
      try {
        const body = await callCloud('storage-get-url', { fileID: fid });
        const url = body?.files?.[0]?.tempFileURL || body?.tempFileURL;
        if (url) {
          if (fid.includes('.mp3') || fid.includes('.wav') || list.some(q => q.audioUrl === fid)) {
            audioUrlMap[fid] = url;
          } else {
            imageUrlMap[fid] = url;
          }
        }
      } catch (_) { /* 单文件失败跳过 */ }
    }
    this.setData({ imageUrlMap, audioUrlMap });
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.stopAudio();
    this.setData({ activeTab: tab, expandedId: '' });
    this.updateDisplay();
  },

  // === 音频 ===
  playAudio(e) {
    const qid = e.currentTarget.dataset.id;
    const item = this.data.list.find(i => i.id === qid);
    if (!item) return;
    const url = this.data.audioUrlMap[item.audioUrl];
    if (!url) {
      wx.showToast({ title: '音频链接未就绪', icon: 'none' });
      return;
    }
    if (this.data.audioPlaying) {
      this.stopAudio();
      return;
    }

    if (this._audioCtx && this._audioSrc === url) {
      this._audioCtx.seek(0);
      this._audioCtx.play();
      return;
    }

    if (this._audioCtx) {
      this._audioCtx.destroy();
      this._audioCtx = null;
    }
    this._audioSrc = url;

    const audio = wx.createInnerAudioContext();
    audio.src = url;
    audio.autoplay = true;
    audio.onPlay(() => this.setData({ audioPlaying: true }));
    audio.onStop(() => this.setData({ audioPlaying: false }));
    audio.onEnded(() => this.setData({ audioPlaying: false }));
    audio.onTimeUpdate(() => {
      this.setData({ audioCurrentTime: audio.currentTime || 0, audioDuration: audio.duration || 0 });
    });
    audio.onError((err) => {
      console.error('[wrongbook] audio error:', err);
      wx.showToast({ title: '音频加载失败', icon: 'none' });
      this.setData({ audioPlaying: false });
    });
    this._audioCtx = audio;
  },

  stopAudio() {
    if (this._audioCtx) {
      this._audioCtx.destroy();
      this._audioCtx = null;
    }
    this._audioSrc = null;
    this.setData({ audioPlaying: false, audioCurrentTime: 0, audioDuration: 0 });
  },

  formatTime(sec) {
    const s = Math.floor(sec || 0);
    const m = Math.floor(s / 60);
    const secPart = s % 60;
    return m + ':' + (secPart < 10 ? '0' : '') + secPart;
  },

  previewImage(e) {
    const qid = e.currentTarget.dataset.id;
    const item = this.data.list.find(i => i.id === qid);
    if (!item) return;
    const url = this.data.imageUrlMap[item.imageUrl];
    if (url) wx.previewImage({ urls: [url], current: url });
  },

  // === 操作 ===
  async onRemove(e) {
    const { id: questionId, _id } = e.currentTarget.dataset;
    const ok = await new Promise((resolve) => {
      wx.showModal({
        title: '移除错题',
        content: '确定从错题本中移除此题？',
        success: (res) => resolve(res.confirm),
      });
    });
    if (!ok) return;
    try {
      await callCloudWithToast('wrongbook-remove', { questionId, _id });
      wx.showToast({ title: '已移除', icon: 'success' });
      this.loadList();
    } catch (err) { /* toast handled */ }
  },

  toggleExpand(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ expandedId: this.data.expandedId === id ? '' : id });
  },

  goPractice(e) {
    const { id, subject, topicId } = e.currentTarget.dataset;
    if (subject === 'ear_training') {
      wx.navigateTo({ url: `/pages/ear-training-practice/ear-training-practice?topicId=${topicId || ''}` });
    } else {
      wx.navigateTo({ url: `/pages/theory-practice/theory-practice?topicId=${topicId || ''}` });
    }
  },

  practiceAll() {
    const filtered = this.data.displayList;
    if (!filtered.length) {
      wx.showToast({ title: '错题本为空', icon: 'none' });
      return;
    }
    const seen = {};
    const unique = [];
    filtered.forEach((item) => {
      if (!seen[item.id]) { seen[item.id] = true; unique.push(item); }
    });

    const earCount = unique.filter(item => item.subject === 'ear_training').length;
    const targetPage = earCount > unique.length / 2
      ? '/pages/ear-training-practice/ear-training-practice'
      : '/pages/theory-practice/theory-practice';

    getApp().globalData.wrongPracticeData = {
      questions: unique.map((item) => ({
        id: item.id, type: item.type, stem: item.stem, options: item.options,
        answer: item.answer, analysis: item.analysis, score: item.score || 2,
        subject: item.subject, imageUrl: item.imageUrl, audioUrl: item.audioUrl,
      })),
    };
    wx.navigateTo({ url: `/pages/exam/exam?source=wrongbook` });
  },
});