const { callCloudWithToast } = require('../../../utils/request');

Page({
  data: {
    classes: [],
    loading: true,
  },

  onShow() {
    this.loadClasses();
  },

  async loadClasses() {
    this.setData({ loading: true });
    try {
      const res = await callCloudWithToast('org-list-classes', {});
      const classes = res.classes || [];
      this.setData({ classes, loading: false });
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  async onTapClass(e) {
    const classCode = e.currentTarget.dataset.code;
    const name = e.currentTarget.dataset.name;

    try {
      const res = await callCloudWithToast('stats-class-overview', { classCode });
      wx.showModal({
        title: `${name} 概况`,
        content: `学生数: ${res.studentCount || 0}\n已提交: ${res.submittedCount || 0}`,
        showCancel: false,
      });
    } catch (err) {
      // handled
    }
  },
});
