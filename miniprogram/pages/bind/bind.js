const { callCloudWithToast } = require('../../utils/request');
const { defaultOrgCode } = require('../../config/env');

Page({
  data: {
    orgCode: defaultOrgCode,
    classCode: '',
    realName: '',
    loading: false,
  },

  onInput(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [field]: e.detail.value });
  },

  onSkip() {
    const app = getApp();
    app.globalData.needBind = false;
    wx.switchTab({ url: '/pages/index/index' });
  },

  async onSubmit() {
    const { orgCode, classCode, realName } = this.data;
    if (!orgCode.trim()) {
      wx.showToast({ title: '请输入机构码', icon: 'none' });
      return;
    }
    if (!classCode.trim()) {
      wx.showToast({ title: '请输入班级码', icon: 'none' });
      return;
    }
    if (!realName.trim()) {
      wx.showToast({ title: '请输入你的名字', icon: 'none' });
      return;
    }

    this.setData({ loading: true });
    try {
      const user = await callCloudWithToast('org-bind', {
        orgCode: orgCode.trim(),
        classCode: classCode.trim(),
        realName: realName.trim(),
      });
      const app = getApp();
      app.globalData.user = user;
      app.globalData.needBind = false;
      wx.showToast({ title: '绑定成功', icon: 'success' });
      setTimeout(() => wx.switchTab({ url: '/pages/index/index' }), 800);
    } catch (err) {
      // callCloudWithToast 已 toast 错误消息
    } finally {
      this.setData({ loading: false });
    }
  },
});
