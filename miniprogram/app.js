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

    // 忽略手机静音开关，确保练耳音频/视唱标准音在静音模式下也能播放
    if (wx.setInnerAudioOption) {
      wx.setInnerAudioOption({ obeyMuteSwitch: false, mixWithOther: true });
    }

    // 先读本地缓存乐观设置用户状态，减少白屏/跳绑定页的概率
    const cached = wx.getStorageSync('userBind');
    if (cached && cached.orgCode && cached.classCode) {
      this.globalData.user = cached;
      this.globalData.needBind = false;
    }

    // 暴露 promise 让首页能等待远端登录结果
    this.globalData.loginReady = this.checkLogin();
  },

  checkLogin() {
    return wx.cloud
      .callFunction({ name: 'auth-login' })
      .then((res) => {
        const body = res.result || {};
        if (body.code === 0 && body.data) {
          this.globalData.user = body.data.user;
          this.globalData.needBind = body.data.needBind !== false;
          if (!this.globalData.needBind && body.data.user) {
            wx.setStorageSync('userBind', body.data.user);
          }
        }
      })
      .catch((err) => {
        console.error('登录检查失败:', err);
        // 如果有本地缓存，保留绑定状态；否则确实需要绑定
        const cached = wx.getStorageSync('userBind');
        if (!cached) {
          this.globalData.needBind = true;
        }
      });
  },
});
