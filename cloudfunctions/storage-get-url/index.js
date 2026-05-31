const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

/**
 * 将 cloud:// 文件 ID 转为临时 HTTPS 链接
 * 云函数端有完整权限，可绕过客户端 STORAGE_EXCEED_AUTHORITY
 */
exports.main = async (event) => {
  const { fileID } = event;
  if (!fileID) return { code: 400, message: '缺少 fileID' };

  try {
    const result = await cloud.getTempFileURL({ fileList: [fileID] });
    const file = (result.fileList || [])[0] || {};
    if (file.tempFileURL) {
      return { code: 0, data: { tempFileURL: file.tempFileURL } };
    }
    return { code: 404, message: file.errMsg || '获取临时链接失败' };
  } catch (err) {
    return { code: 500, message: err.message };
  }
};
