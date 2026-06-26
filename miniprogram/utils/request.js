/**
 * 云函数统一调用封装
 *
 * 统一响应格式（与 docs/api-contract.md 一致）：
 *   { code: 0, message: "ok", data: {} }
 *
 * 约定：
 *   - code === 0 表示成功，直接返回 data
 *   - code 不存在则透传原始 result（兼容云函数未规范返回）
 *   - 云函数报错 / 网络异常统一 reject
 */

const APP_ERROR = 'AppError';

/**
 * 业务异常（code !== 0）
 */
class AppError extends Error {
  constructor(code, message, data) {
    super(message);
    this.name = APP_ERROR;
    this.code = code;
    this.data = data;
  }
}

/**
 * 调用云函数
 * @param {string}  name  云函数名（目录 kebab-case）
 * @param {object}  data  请求参数
 * @param {object}  opts  可选配置
 * @param {boolean} opts.showLoading  是否展示 loading
 * @param {string}  opts.loadingTitle loading 文案
 */
function callCloud(name, data = {}, opts = {}) {
  // 云环境未配置时直接拒绝，避免超时等待
  const app = getApp();
  if (!app || !app.globalData || !app.globalData.cloudReady) {
    return Promise.reject(new AppError(-1, '云环境未配置，请在 config/env.js 中设置 cloudEnvId'));
  }

  if (opts.showLoading) {
    wx.showLoading({ title: opts.loadingTitle || '加载中…', mask: true });
  }

  return wx.cloud
    .callFunction({ name, data })
    .then((res) => {
      const body = res.result || {};
      // 云函数抛出的原始 Error 会被包装成 { errorCode, errorMessage }
      if (body.errorCode) {
        throw new AppError(-1, body.errorMessage || '云函数内部错误', body);
      }
      // 规范响应：code !== 0 为业务错误
      if (body.code !== 0 && body.code !== undefined) {
        throw new AppError(body.code, body.message || '请求失败', body.data);
      }
      // code === 0: 返回 data；code 不存在: 透传整个 body（兼容）
      return body.data !== undefined ? body.data : body;
    })
    .catch((err) => {
      // 网络 / 云函数调用异常（非业务错误）
      if (err.name !== APP_ERROR) {
        console.error(`[callCloud] ${name} 调用失败:`, err);
        wx.showToast({ title: '网络异常，请重试', icon: 'none', duration: 2000 });
      }
      throw err;
    })
    .finally(() => {
      if (opts.showLoading) wx.hideLoading();
    });
}

/**
 * 便捷方法：调用并直接展示业务错误
 */
function callCloudWithToast(name, data = {}, opts = {}) {
  return callCloud(name, data, opts).catch((err) => {
    if (err.name === APP_ERROR) {
      wx.showToast({ title: err.message, icon: 'none', duration: 2500 });
    }
    throw err;
  });
}

module.exports = { callCloud, callCloudWithToast, AppError };
