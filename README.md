# 广东音乐高考 · 乐理答题（机构版）

> **Phase 1 已完成验收，可发布体验版内测。**

微信小程序：机构班级绑定、乐理刷题（300 题）、模考、错题本、教师布置作业与班级统计。

## 快速开始

1. 用**微信开发者工具**打开本目录 `E:\porject\ppt2`
2. 填写 `miniprogram/config/env.js` 中的云环境 ID
3. 将 `project.config.json` 的 `appid` 改为你的小程序 AppID
4. 部署 `cloudfunctions/` 下云函数，创建云数据库集合（见 `docs/deploy-wechat.md`）
5. 导入样例题：`data/sample-questions.json` → 集合 `questions`

## 题库导入

```powershell
node tools/import-questions.js "你的题库.xlsx" -o data/questions.json
```

列格式见 `tools/excel-template.md` 与 `docs/question-bank-schema.md`。

## Claude Code 协作

```
阅读 CLAUDE.md 和 tasks/phase-1-mvp.md，从第一个未勾选任务开始实现。
```

Cursor 代跑记录见 `tasks/cursor-delegate.md`。

## 文档

| 文件 | 说明 |
|------|------|
| `CLAUDE.md` | 项目约定 |
| `docs/PLAN.md` | 产品与分期 |
| `tasks/phase-1-mvp.md` | 首期任务清单 |
| `docs/api-contract.md` | 云函数 API |
