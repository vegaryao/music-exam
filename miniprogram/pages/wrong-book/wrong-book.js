const { callCloudWithToast } = require('../../utils/request');

Page({
  data: {
    list: [],
    total: 0,
    loading: true,
    expandedId: '',
  },

  onShow() {
    this.loadList();
  },

  async loadList() {
    this.setData({ loading: true });
    try {
      const res = await callCloudWithToast('wrongbook-list', { page: 1, pageSize: 50 });
      this.setData({
        list: res.list || [],
        total: res.total || 0,
        loading: false,
      });
    } catch (err) {
      this.setData({ loading: false });
    }
  },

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
    } catch (err) {
      // toast handled
    }
  },

  toggleExpand(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ expandedId: this.data.expandedId === id ? '' : id });
  },

  goPractice(e) {
    const topicId = e.currentTarget.dataset.topicId;
    wx.navigateTo({ url: `/pages/theory-practice/theory-practice?topicId=${topicId || ''}` });
  },

  practiceAll() {
    const ids = this.data.list.map((item) => item.id);
    if (!ids.length) {
      wx.showToast({ title: '错题本为空', icon: 'none' });
      return;
    }
    // 将题目 ID 列表传给练习页
    getApp().globalData.wrongPracticeIds = ids;
    wx.navigateTo({ url: '/pages/theory-practice/theory-practice?source=wrongbook' });
  },
});
