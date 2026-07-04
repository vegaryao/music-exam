import cloudbase from '@cloudbase/js-sdk';

const ENV_ID = 'cloudbase-d4gvlw35ua35b4430';

const app = cloudbase.init({ env: ENV_ID });
const auth = app.auth({ persistence: 'local' });

export { app, auth, ENV_ID };

/** 登录并验证管理员身份 */
export async function login(username, password) {
  const loginState = await auth.signInWithUsernameAndPassword(username, password);
  const uid = loginState && loginState.user && loginState.user.uid;
  if (!uid) throw new Error('登录成功但无法获取用户 UID');

  const res = await app.callFunction({
    name: 'admin-web-check-auth',
    data: { uid, username },
  });

  if (res.result && res.result.code === 0) {
    return res.result.data;
  }

  await auth.signOut();
  throw new Error((res.result && res.result.message) || '无管理员权限');
}

/** 检查当前是否已登录且为管理员 */
export async function getCurrentUser() {
  try {
    const state = await auth.getLoginState();
    if (!state || !state.user) return null;

    const uid = state.user.uid;
    if (!uid) return null;

    const res = await app.callFunction({
      name: 'admin-web-check-auth',
      data: { uid },
    });

    if (res.result && res.result.code === 0) {
      return res.result.data;
    }
    return null;
  } catch {
    return null;
  }
}

/** 登出 */
export async function logout() {
  await auth.signOut();
}

/** 调用云函数（自动带认证） */
export async function callFunction(name, data = {}) {
  // 自动注入 CloudBase 登录 UID，供云函数做鉴权
  let uid = data.uid;
  if (!uid) {
    try {
      const state = await auth.getLoginState();
      if (state && state.user) uid = state.user.uid;
    } catch (_) {}
  }
  const res = await app.callFunction({ name, data: { ...data, uid } });
  if (res.result && res.result.code !== 0) {
    throw new Error(res.result.message || '操作失败');
  }
  return res.result;
}
