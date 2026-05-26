Page({
  data: {
    user: null,
    roleText: '学生',
    isTeacher: false,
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
  },

  goTeacher() {
    wx.navigateTo({ url: '/pages/teacher/home/home' });
  },

  goWrongBook() {
    wx.navigateTo({ url: '/pages/wrong-book/wrong-book' });
  },
});
