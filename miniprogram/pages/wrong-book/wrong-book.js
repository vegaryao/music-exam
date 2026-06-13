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
    const { id, subject, topicId } = e.currentTarget.dataset;
    if (subject === 'ear_training') {
      wx.navigateTo({ url: `/pages/ear-training-practice/ear-training-practice?topicId=${topicId || ''}` });
    } else {
      wx.navigateTo({ url: `/pages/theory-practice/theory-practice?topicId=${topicId || ''}` });
    }
  },

  practiceAll() {
    if (!this.data.list.length) {
      wx.showToast({ title: '错题本为空', icon: 'none' });
      return;
    }
    // 按 question ID 去重
    const seen = {};
    const unique = [];
    this.data.list.forEach((item) => {
      if (!seen[item.id]) {
        seen[item.id] = true;
        unique.push(item);
      }
    });

    // 判断科目：如果大部分是练耳题则跳转练耳练习，否则乐理
    const earCount = unique.filter(item => item.subject === 'ear_training').length;
    const targetPage = earCount > unique.length / 2
      ? '/pages/ear-training-practice/ear-training-practice'
      : '/pages/theory-practice/theory-practice';

    getApp().globalData.wrongPracticeData = {
      questions: unique.map((item) => ({
        id: item.id,
        type: item.type,
        stem: item.stem,
        options: item.options,
        answer: item.answer,
        analysis: item.analysis,
        score: item.score || 2,
        subject: item.subject,
        imageUrl: item.imageUrl,
        audioUrl: item.audioUrl,
      })),
    };
    wx.navigateTo({ url: `/pages/exam/exam?source=wrongbook` });
  },
});
