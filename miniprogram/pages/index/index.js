const { callCloud } = require('../../utils/request');
const { mockExam } = require('../../config/features');

Page({
  data: {
    assignments: []
  },

  onShow() {
    const app = getApp();
    if (app.globalData.needBind) {
      wx.redirectTo({ url: '/pages/bind/bind' });
      return;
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
