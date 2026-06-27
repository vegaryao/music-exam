const { callCloud, callCloudWithToast } = require('../../utils/request');

Page({
  data: {
    topicId: '',
    questions: [],
    currentIndex: 0,
    selected: [],
    fillAnswers: [],
    answers: {},
    answeredCount: 0,
    loading: true,
    submitting: false,
    audioPlaying: false,
    audioCurrentTime: 0,
    audioDuration: 0,
    imageUrlMap: {},
    audioUrlMap: {},
  },

  onLoad(options) {
    // 练耳板块暂未开放
    wx.showToast({ title: '练耳板块暂未开放', icon: 'none', duration: 2000 });
    setTimeout(() => wx.navigateBack({ delta: 1 }), 1500);
    return;
    /* 暂未开放，以下代码保留待启用
    this._sessionStart = Date.now();
    this.setData({ topicId: options.topicId || '' });
    this.loadQuestions();
    */
  },

  onUnload() {
    if (this._audioCtx) {
      this._audioCtx.destroy();
      this._audioCtx = null;
    }
  },

  syncSelected() {
    const q = this.data.questions[this.data.currentIndex];
    if (!q) return;

    const cur = this.data.answers[q.id] || [];
    if (q.type === 'fill_blank') {
      const fillAnswers = (q.answer || []).map((_, i) => cur[i] || '');
      this.setData({ fillAnswers, selected: [] });
    } else {
      this.setData({ selected: cur, fillAnswers: [] });
    }
    this.stopAudio();
  },

  async loadQuestions() {
    this.setData({ loading: true });
    try {
      const params = { subject: 'ear_training', page: 1, pageSize: 200 };
      if (this.data.topicId) params.topicId = this.data.topicId;
      const list = await callCloudWithToast('question-list', params);
      const all = this.shuffle(list && list.list || []);
      const questions = all.slice(0, 20);
      if (!questions.length) {
        this.setData({ loading: false });
        wx.showToast({ title: '该考点暂无题目', icon: 'none' });
        return;
      }
      const answers = {};
      questions.forEach((q) => { answers[q.id] = []; });
      this.setData({ questions, answers, currentIndex: 0, loading: false });
      await this.resolveTempUrls(questions);
      this.syncSelected();
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  async resolveTempUrls(questions) {
    const fileIDs = [];
    questions.forEach((q) => {
      if (q.imageUrl && q.imageUrl.startsWith('cloud://')) fileIDs.push(q.imageUrl);
      if (q.audioUrl && q.audioUrl.startsWith('cloud://')) fileIDs.push(q.audioUrl);
    });
    const unique = [...new Set(fileIDs)];
    if (!unique.length) return;

    const imageUrlMap = { ...this.data.imageUrlMap };
    const audioUrlMap = { ...this.data.audioUrlMap };
    for (const fid of unique) {
      try {
        const res = await callCloud('storage-get-url', { fileID: fid });
        const url = res?.files?.[0]?.tempFileURL || res?.tempFileURL;
        if (url) {
          if (fid.includes('.mp3') || fid.includes('.wav') || questions.some(q => q.audioUrl === fid)) {
            audioUrlMap[fid] = url;
          } else {
            imageUrlMap[fid] = url;
          }
        }
      } catch (_) { /* 单文件失败跳过 */ }
    }
    this.setData({ imageUrlMap, audioUrlMap });
  },

  shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  // === 选择题交互 ===
  onTapOption(e) {
    const key = e.currentTarget.dataset.key;
    const q = this.data.questions[this.data.currentIndex];
    if (!q || q.type === 'fill_blank') return;

    const cur = this.data.answers[q.id] || [];
    let next;
    if (q.type === 'multiple_choice') {
      const set = new Set(cur);
      if (set.has(key)) set.delete(key); else set.add(key);
      next = [...set];
    } else {
      next = [key];
    }
    const update = {};
    update[`answers.${q.id}`] = next;
    update.selected = next;
    this.setData(update);
    this.updateAnsweredCount();
  },

  // === 填空交互 ===
  onFillInput(e) {
    const idx = e.currentTarget.dataset.index;
    const val = (e.detail.value || '').toUpperCase();
    const fillAnswers = [...this.data.fillAnswers];
    fillAnswers[idx] = val;
    this.setData({ fillAnswers });

    const q = this.data.questions[this.data.currentIndex];
    const update = {};
    update[`answers.${q.id}`] = fillAnswers.filter(v => v);
    this.setData(update);
    this.updateAnsweredCount();
  },

  // === 音频播放 ===
  playAudio() {
    const q = this.data.questions[this.data.currentIndex];
    if (!q) return;
    const url = this.data.audioUrlMap[q.audioUrl];
    if (!url) {
      wx.showToast({ title: '音频链接未就绪', icon: 'none' });
      return;
    }
    if (this.data.audioPlaying) {
      this.stopAudio();
      return;
    }

    // 如果已有实例且 src 相同，直接 seek(0) 重播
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
      this.setData({
        audioCurrentTime: audio.currentTime || 0,
        audioDuration: audio.duration || 0,
      });
    });
    audio.onError((err) => {
      console.error('[ear] audio error:', err);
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

  // === 图片预览 ===
  previewImage() {
    const q = this.data.questions[this.data.currentIndex];
    if (!q) return;
    const url = this.data.imageUrlMap[q.imageUrl];
    if (url) wx.previewImage({ urls: [url], current: url });
  },

  // === 导航 ===
  goPrev() {
    if (this.data.currentIndex <= 0) return;
    this.setData({ currentIndex: this.data.currentIndex - 1 });
    this.syncSelected();
  },

  goNext() {
    if (this.data.currentIndex >= this.data.questions.length - 1) return;
    this.setData({ currentIndex: this.data.currentIndex + 1 });
    this.syncSelected();
  },

  jumpTo(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ currentIndex: idx });
    this.syncSelected();
  },

  updateAnsweredCount() {
    let n = 0;
    Object.values(this.data.answers).forEach((a) => {
      if (a && a.length) n++;
    });
    this.setData({ answeredCount: n });
  },

  // === 交卷 ===
  async submitAll() {
    if (this.data.submitting) return;
    const questions = this.data.questions;
    if (!questions.length) return;

    const unanswered = questions.filter(
      (q) => !this.data.answers[q.id] || !this.data.answers[q.id].length
    ).length;

    if (unanswered > 0) {
      const res = await new Promise((r) =>
        wx.showModal({
          title: '确认交卷',
          content: `还有 ${unanswered} 题未作答，确定交卷吗？`,
          success: (s) => r(s.confirm),
        })
      );
      if (!res) return;
    }

    this.setData({ submitting: true });
    wx.showLoading({ title: '提交中…', mask: true });

    let score = 0;
    let totalScore = 0;
    const details = [];

    questions.forEach((q) => {
      const userAnswer = this.data.answers[q.id] || [];
      const correct = [...(q.answer || [])].sort().join(',') === [...userAnswer].sort().join(',');
      const qScore = q.score || 2;
      totalScore += qScore;
      if (correct) score += qScore;

      details.push({
        questionId: q.id,
        userAnswer,
        correct,
        correctAnswer: q.answer,
        score: correct ? qScore : 0,
        maxScore: qScore,
        stem: q.stem,
        options: q.options,
        type: q.type,
        analysis: q.analysis || '',
        imageUrl: q.imageUrl || '',
        audioUrl: q.audioUrl || '',
      });

      if (!correct) {
        wx.cloud.callFunction({
          name: 'practice-submit',
          data: { questionId: q.id, userAnswer },
        }).catch(() => {});
      }
    });

    wx.hideLoading();

    // 记录练习时长
    const durationSeconds = Math.round((Date.now() - this._sessionStart) / 1000);
    wx.cloud.callFunction({
      name: 'practice-log',
      data: { subject: 'ear_training', durationSeconds, score, totalScore, questionCount: questions.length },
    }).catch(() => {});

    const app = getApp();
    app.globalData.examReview = {
      paperId: 'ear-training-practice',
      paperTitle: '练耳练习',
      score,
      totalScore,
      details,
    };
    wx.redirectTo({
      url: `/pages/exam-result/exam-result?paperId=ear-training-practice&score=${score}&totalScore=${totalScore}`,
    });
  },
});
