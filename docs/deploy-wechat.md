# 微信小程序 · 云开发部署指南

## 1. 准备工作

1. 注册[微信公众平台](https://mp.weixin.qq.com/)小程序账号（教育类目需资质）
2. 安装[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
3. 在开发者工具中开通**云开发**环境，记下环境 ID

## 2. 本地配置

1. 用开发者工具打开项目根目录（含 `project.config.json`）
2. 修改 `project.config.json` 的 `appid` 为你的 AppID
3. 修改 `miniprogram/config/env.js`：

```js
module.exports = {
  cloudEnvId: 'your-env-id',   // 云开发环境 ID
  apiBase: '',                  // 自建后端留空
  defaultOrgCode: 'DEMO001',
};
```

4. 本地调试配置写入 `project.private.config.json`（已 gitignore），不影响协作成员。

## 3. 部署云函数

在开发者工具中，右键 `cloudfunctions/` 下每个函数目录 →「上传并部署：云端安装依赖」。

| 云函数目录 | 说明 | Phase |
|-----------|------|-------|
| `auth-login` | 微信登录，返回用户/绑定状态 | W1 |
| `org-bind` | 机构码+班级码绑定 | W1 |
| `question-list` | 题目列表查询（不含答案） | W2 |
| `practice-submit` | 提交单题判分+解析 | W2 |
| `assignment-list` | 学生端获取本班作业 | W4 |

## 4. 数据库集合

在「云开发控制台 → 数据库」创建以下集合：

| 集合 | 用途 | 关键索引 |
|------|------|----------|
| `orgs` | 机构信息 | `orgCode` 唯一 |
| `classes` | 班级 | `orgId`, `classCode` |
| `users` | 用户 | `openid` 唯一 |
| `questions` | 题库 | `id` 唯一, `topicId` |
| `papers` | 试卷 | `id` 唯一 |
| `assignments` | 教师布置作业 | `classId`, `paperId` |
| `attempts` | 作答记录 | `userId`, `paperId` |
| `wrong_book` | 错题索引 | `userId`, `questionId` |

**安全规则**：`users` 集合读权限设为「仅创建者可读」，其余集合根据 phase 逐步收紧。

## 5. 导入样例题库

```bash
node tools/import-questions.js data/sample-questions.json
```

或通过云开发控制台导入 JSON → 云数据库 `questions` 集合。

## 6. 手动录入测试数据

在云开发控制台 `users` 集合添加：

```json
// 学生（openid 为开发者工具 Trace User 显示的 openid）
{ "openid": "oXXXX", "role": "student", "orgId": "DEMO", "classId": "CLASS01", "realName": "测试学生" }

// 教师
{ "openid": "oYYYY", "role": "teacher", "orgId": "DEMO", "classIds": ["CLASS01"], "realName": "测试教师" }
```

调试 openid：开发者工具「调试器 → Console → Cloud → Trace User」。

## 7. 上传体验版

1. 工具栏「上传」→ 填写版本号（如 0.1.0）与备注
2. [mp.weixin.qq.com](https://mp.weixin.qq.com) →「版本管理」
3. 开发版本 → 设为「体验版」
4. 添加体验成员微信号

## 8. 权限配置（二期）

- 录音权限 `scope.record`（视唱模块）
- 云存储读权限（音频/图片题）
