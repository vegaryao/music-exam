Page({
  data: {
    userName: '',
  },

  onShow() {
    const app = getApp();
    const user = app.globalData.user;
    if (user && user.role !== 'teacher' && user.role !== 'admin') {
      wx.switchTab({ url: '/pages/index/index' });
      return;
    }
    this.setData({ userName: (user && user.realName) || '老师' });
  },

  goClasses() {
    wx.navigateTo({ url: '/pages/teacher/classes/classes' });
  },

  goAssign() {
    wx.navigateTo({ url: '/pages/teacher/assign/assign' });
  },

  goVocalReview() {
    wx.navigateTo({ url: '/pages/teacher/vocal-review/vocal-review' });
  },
});
