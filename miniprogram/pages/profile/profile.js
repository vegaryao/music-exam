const { callCloud } = require('../../utils/request');

// 考点名称映射
const TOPIC_NAMES = {
  pitch: '音高与音准',
  interval: '音程',
  triad: '三和弦',
  rhythm: '节奏与节拍',
  scale: '调式与音阶',
  key_signature: '调号',
  notation: '记谱法',
  musical_term: '音乐术语',
};

Page({
  data: {
    user: null,
    roleText: '学生',
    isTeacher: false,
    stats: null,
  },

  onShow() {
    const app = getApp();
    const user = app && app.globalData && app.globalData.user;
    if (user) {
      const roleMap = { student: '学生', teacher: '教师', admin: '管理员' };
      this.setData({
        user,
        roleText: roleMap[user.role] || '学生',
        isTeacher: user.role === 'teacher' || user.role === 'admin',
      });
    }
    if (app && app.globalData && app.globalData.cloudReady) {
      this.loadStats();
    }
  },

  async loadStats() {
    try {
      const stats = await callCloud('stats-user-profile', {});
      this.setData({ stats });
    } catch (_) {
      // 云函数未部署时静默
    }
  },

  goWrongBook() {
    wx.navigateTo({ url: '/pages/wrong-book/wrong-book' });
  },

  goTeacher() {
    wx.navigateTo({ url: '/pages/teacher/home/home' });
  },
});
