const { callCloudWithToast } = require('../../utils/request');

Page({
  data: {
    topicId: '',
    questions: [],
    currentIndex: 0,
    selected: [],
    answerMap: {},
    mode: 'answer',
    answeredCount: 0,
    loading: true,
    submitting: false,
  },

  onLoad(options) {
    this.setData({ topicId: options.topicId || '' });
    this.loadQuestions();
  },

  /** 同步计算属性到 data */
  syncComputed() {
    const q = this.data.questions[this.data.currentIndex];
    const state = q ? this.data.answerMap[q.id] : null;
    this.setData({
      mode: state ? 'review' : 'answer',
      answeredCount: Object.keys(this.data.answerMap).length,
    });
  },

  async loadQuestions() {
    this.setData({ loading: true });
    try {
      const list = await callCloudWithToast('question-list', {
        topicId: this.data.topicId || undefined,
        page: 1,
        pageSize: 20,
      });
      const questions = (list && list.list) || [];
      this.setData({
        questions,
        currentIndex: 0,
        selected: [],
        loading: false,
      });
      this.syncComputed();
      if (!questions.length) {
        wx.showToast({ title: '该考点暂无题目', icon: 'none' });
      }
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  onSelect(e) {
    this.setData({ selected: e.detail.selected });
  },

  onTapOption(e) {
    if (this.data.mode === 'review') return;
    const key = e.currentTarget.dataset.key;
    const q = this.data.questions[this.data.currentIndex];
    const selected = this.data.selected;
    if (!q) return;

    let next = [];
    if (q.type === 'multiple_choice') {
      const set = new Set(selected);
      if (set.has(key)) set.delete(key);
      else set.add(key);
      next = [...set];
    } else {
      next = [key];
    }
    this.setData({ selected: next });
  },

  goPrev() {
    if (this.data.currentIndex <= 0) return;
    const idx = this.data.currentIndex - 1;
    const prevQ = this.data.questions[idx];
    const state = this.data.answerMap[prevQ.id];
    this.setData({
      currentIndex: idx,
      selected: state ? state.selected : [],
    });
    this.syncComputed();
  },

  goNext() {
    if (this.data.currentIndex >= this.data.questions.length - 1) return;
    const idx = this.data.currentIndex + 1;
    const nextQ = this.data.questions[idx];
    const state = this.data.answerMap[nextQ.id];
    this.setData({
      currentIndex: idx,
      selected: state ? state.selected : [],
    });
    this.syncComputed();
  },

  async onSubmit() {
    const q = this.data.questions[this.data.currentIndex];
    const { selected } = this.data;
    if (!q) return;
    if (!selected.length) {
      wx.showToast({ title: '请选择答案', icon: 'none' });
      return;
    }

    this.setData({ submitting: true });
    try {
      const result = await callCloudWithToast('practice-submit', {
        questionId: q.id,
        userAnswer: selected,
      });

      this.setData({
        [`answerMap.${q.id}`]: {
          selected: [...selected],
          correct: result.correct,
          correctAnswer: result.correctAnswer,
          analysis: result.analysis,
        },
      });
      this.syncComputed();
    } catch (err) {
      // toast 已展示
    } finally {
      this.setData({ submitting: false });
    }
  },
});
