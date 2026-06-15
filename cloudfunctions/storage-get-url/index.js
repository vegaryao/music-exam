const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

/**
 * 将 cloud:// 文件 ID 转为临时 HTTPS 链接
 * 云函数端有完整权限，可绕过客户端 STORAGE_EXCEED_AUTHORITY
 * 入参: fileID (单个) 或 fileList (数组)
 */
exports.main = async (event) => {
  const { fileID, fileList } = event;
  const ids = fileList || (fileID ? [fileID] : []);
  if (!ids.length) return { code: 400, message: '缺少 fileID' };

  try {
    const result = await cloud.getTempFileURL({ fileList: ids });
    return { code: 0, data: { files: result.fileList } };
  } catch (err) {
    return { code: 500, message: err.message };
  }
};
