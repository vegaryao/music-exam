const { callCloud } = require('../../utils/request');
const { mockExam } = require('../../config/features');

Page({
  data: {
    assignments: []
  },

  onEarComingSoon() {
    wx.showToast({ title: '练耳板块暂未开放', icon: 'none', duration: 2000 });
  },

  async onShow() {
    const app = getApp();
    if (app.globalData.loginReady) {
      await app.globalData.loginReady;
    }
    // 教师/管理员重定向到教师工作台
    const user = app.globalData.user;
    if (user && (user.role === 'teacher' || user.role === 'admin')) {
      wx.redirectTo({ url: '/pages/teacher/home/home' });
      return;
    }
    if (app.globalData.cloudReady) {
      this.loadAssignments();
    }
  },

  async loadAssignments() {
    try {
      const list = await callCloud('assignment-list', {});
      const assignments = (list || []).filter((item) => {
        if (mockExam) return true;
        return item.subject === 'sight_singing';
      });
      this.setData({ assignments });
    } catch (e) {
      // 云函数未部署时静默
    }
  }
});
