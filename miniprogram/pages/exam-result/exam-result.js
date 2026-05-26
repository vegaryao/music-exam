const { callCloudWithToast } = require('../../utils/request');

Page({
  data: {
    paperId: '',
    score: 0,
    totalScore: 0,
    details: [],
    loading: true,
    expandedIndex: -1,
  },

  onLoad(options) {
    const paperId = options.paperId || '';
    const score = Number(options.score) || 0;
    const totalScore = Number(options.totalScore) || 0;
    this.setData({ paperId, score, totalScore });
    this.loadReview();
  },

  async loadReview() {
    try {
      const review = await callCloudWithToast('paper-get', {
        paperId: this.data.paperId,
        mode: 'review',
      });

      const questions = review.questions || [];
      const details = questions.map((q) => ({
        questionId: q.id,
        stem: q.stem,
        options: q.options,
        type: q.type,
        answer: q.answer || [],
        analysis: q.analysis || '',
        score: q.score || 2,
      }));

      this.setData({ details, loading: false });
    } catch (err) {
      this.setData({ loading: false });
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

  goWrongBook() {
    wx.navigateTo({ url: '/pages/wrong-book/wrong-book' });
  },
});
