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

    // 优先从 globalData 读取完整详情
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
    } else {
      // 兜底：仅显示分数
      this.setData({ paperId, score, totalScore, loading: false });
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
