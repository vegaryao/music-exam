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
| `admin-init-db` | 初始化测试机构/班级/试卷 | W1 |
| `admin-import-questions` | 批量导入题库 | W1 |
| `question-list` | 题目列表（不含答案） | W2 |
| `question-get` | 单题详情 | W2 |
| `practice-submit` | 单题判分+解析+错题 | W2 |
| `paper-get` | 获取试卷 | W3 |
| `attempt-submit` | 模考交卷 | W3 |
| `wrongbook-list` | 错题列表 | W3 |
| `wrongbook-remove` | 移除错题 | W3 |
| `org-list-classes` | 教师班级列表 | W4 |
| `stats-class-overview` | 班级统计 | W4 |
| `stats-user-profile` | 学生个人统计 | W4 |
| `assignment-create` | 布置作业 | W4 |
| `assignment-list` | 学生待完成作业 | W4 |
| `vocal-score` | 视唱录音自动评分 | P3 |
| `vocal-review-list` | 教师班级视唱录音列表 | P3 |
| `admin-import-questions` | 批量导入题库/试卷（含视唱 upsert） | W1/P3 |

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

## 5. 导入题库

```powershell
cd E:\porject\ppt2
node tools/import-questions.js (Get-ChildItem data\*.xlsx).FullName -o data/questions.json
```

云开发控制台 → `questions` 集合 → 导入 `data/questions.json`（300 题），或调用云函数 `admin-import-questions`。

### 视唱题库（本地 PNG + MIDI）

1. 将五线谱 **PNG** 与 **MIDI** 放入 `data/vocal/`
2. 在 `data/vocal/metadata.json` 登记每道题（见 `data/vocal/README.md`）
3. 生成导入包：

```powershell
cd E:\porject\ppt2
npm run import:vocal
```

生成（**两阶段**，避免云函数测试请求体超限 `SignatureFailure / request size limit`）：

| 文件 | 用途 | 约大小 |
|------|------|--------|
| `data/vocal-import-prep.json` | 清理误导入 + 删旧测试题（**先跑**） | ~1KB |
| `data/vocal-lite-batch-*.json` | 题目 + `scoreSpec`（无图，5 题/批） | ~35KB/批 |
| `data/vocal-asset-batch-*.json` | 仅谱面 PNG（2 张/批） | ~150KB/批 |
| `data/vocal-papers-import.json` | 视唱模考卷 | 很小 |

**⚠ 禁止「数据库 → questions → 导入文件」**（会 `id: null` → E11000）。

**云函数测试 `admin-import-questions`（按序执行）：**

1. **重新部署** `admin-import-questions`（`config.json` **120s / 256MB**）
2. `data/vocal-import-prep.json` — 清理误导入 + 删 `VOC-GD-0001`～`0012`
3. **阶段 A**：依次粘贴 `vocal-lite-batch-1.json` … `vocal-lite-batch-8.json`（每批 5 题）  
   - 期望 `code: 0`，`questions.imported` 或 `updated`
4. **阶段 B**：依次粘贴 `vocal-asset-batch-1.json` … `vocal-asset-batch-20.json`（每批 2 图）  
   - 期望 `assets.updated` + `assetsUploaded`（谱面上传至 `vocal/scores/`）
5. `data/vocal-papers-import.json` — 更新试卷
6. 小程序「视唱」验证谱面图与评分

单文件含大量 base64（如旧的 `vocal-import-batch-*.json`）会超过控制台限制，**请用 lite + asset 分批**。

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
