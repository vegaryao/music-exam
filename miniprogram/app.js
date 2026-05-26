const { cloudEnvId } = require('./config/env');

const CLOUD_READY = cloudEnvId && cloudEnvId !== 'replace-with-your-cloud-env-id';

App({
  globalData: {
    user: null,
    needBind: true,
    cloudReady: CLOUD_READY,
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 及以上基础库并开通云开发');
      return;
    }

    if (!CLOUD_READY) {
      console.warn('云环境 ID 未配置，跳过云开发初始化。请在 miniprogram/config/env.js 中设置 cloudEnvId。');
      this.globalData.needBind = false;
      return;
    }

    wx.cloud.init({ env: cloudEnvId, traceUser: true });
    this.checkLogin();
  },

  checkLogin() {
    wx.cloud
      .callFunction({ name: 'auth-login' })
      .then((res) => {
        const body = res.result || {};
        if (body.code === 0 && body.data) {
          this.globalData.user = body.data.user;
          this.globalData.needBind = body.data.needBind !== false;
        }
      })
      .catch((err) => {
        console.error('登录检查失败:', err);
        this.globalData.needBind = true;
      });
  },
});
