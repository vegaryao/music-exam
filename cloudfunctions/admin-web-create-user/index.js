const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  try {
    const { username, password, realName, role, orgCode, classCode } = event;
    if (!username || !password) return { code: 400, message: '用户名和密码不能为空' };
    if (!realName) return { code: 400, message: '姓名不能为空' };
    if (!role || !['teacher', 'admin'].includes(role)) return { code: 400, message: '角色无效' };

    // 校验用户名唯一
    const existUser = await db.collection('users').where({ username }).limit(1).get();
    if (existUser.data.length) return { code: 400, message: '用户名已存在' };

    // 校验机构
    if (orgCode) {
      const orgRes = await db.collection('orgs').where({ orgCode }).limit(1).get();
      if (!orgRes.data.length) return { code: 400, message: '机构不存在' };
    }

    // 通过 CloudBase 管理 API 创建认证用户
    let cloudbaseUid = '';
    try {
      const envId = process.env.TCB_ENV_ID || cloud.DYNAMIC_CURRENT_ENV;
      let accessToken;
      try {
        const nodeSDK = require('@cloudbase/node-sdk');
        const adminApp = nodeSDK.init({ env: envId });
        accessToken = (await adminApp.auth.getAdminToken()).accessToken;
      } catch {
        // node-sdk 不可用时跳过，仅写数据库
      }

      if (accessToken) {
        const https = require('https');
        cloudbaseUid = await new Promise((resolve) => {
          const body = JSON.stringify({ username, password });
          const req = https.request({
            hostname: `${envId}.service.tcloudbase.com`,
            path: '/auth/v1/signup',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${accessToken}`,
              'Content-Length': Buffer.byteLength(body),
            },
          }, (res) => {
            let data = '';
            res.on('data', c => { data += c; });
            res.on('end', () => {
              try { resolve(JSON.parse(data).uid || ''); } catch { resolve(''); }
            });
          });
          req.on('error', () => resolve(''));
          req.write(body);
          req.end();
        });
      }
    } catch (e) {
      console.warn('[admin-web-create-user] 自动创建 CloudBase 认证账号失败:', e.message);
    }

    // Web 用户没有真实 openid，用 web_{username} 作为唯一标识兼容唯一索引
    await db.collection('users').add({
      data: {
        username,
        realName,
        role,
        orgCode: orgCode || '',
        classCode: classCode || '',
        cloudbaseUid,
        openid: 'web_' + username,
        createTime: db.serverDate(),
      },
    });

    return {
      code: 0,
      message: '创建成功' + (cloudbaseUid ? '' : '（请在 CloudBase 控制台手动创建同名认证账号）'),
    };
  } catch (err) {
    console.error('[admin-web-create-user]', err);
    return { code: 500, message: '创建用户失败' };
  }
};
