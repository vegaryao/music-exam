const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

/**
 * 诊断云存储文件——检查 fileID 是否有效，能否获取临时链接
 *
 * 入参:
 *   fileID:  cloud:// 格式的文件 ID
 *   fileIDs: 批量检查多个文件
 */
exports.main = async (event) => {
  const fileIDs = event.fileIDs || (event.fileID ? [event.fileID] : []);

  if (!fileIDs.length) {
    return { code: 400, message: '请提供 fileID 或 fileIDs 参数' };
  }

  try {
    const result = await cloud.getTempFileURL({ fileList: fileIDs });
    const files = (result.fileList || []).map((f) => ({
      fileID: f.fileID,
      ok: !!f.tempFileURL,
      tempFileURL: f.tempFileURL ? f.tempFileURL.substring(0, 80) + '...' : '',
      errMsg: f.errMsg || '',
      status: f.status,
    }));

    return {
      code: 0,
      data: {
        total: files.length,
        success: files.filter((f) => f.ok).length,
        failed: files.filter((f) => !f.ok).length,
        files,
      },
    };
  } catch (err) {
    return { code: 500, message: err.message };
  }
};
