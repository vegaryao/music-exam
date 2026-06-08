# 广东音乐高考 · 乐理答题（机构版）

> **Phase 1 已内测 · Phase 2 练耳暂停 · Phase 3 视唱开发中**

微信小程序：机构班级绑定、乐理刷题（300 题）、**视唱（K歌式音准/节奏评分）**、模考、错题本、教师端。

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

**Phase 3 视唱（当前）**：

```
阅读 CLAUDE.md 和 tasks/phase-3-claude-code.md，按 tasks/phase-3-plan.md 从 P3A.1 开始实现。
```

Phase 1 已完成见 `tasks/phase-1-mvp.md`。Phase 2 练耳已暂停，指令包见 `E:\porject\ppt2-phase2-pack`。

Cursor 代跑记录见 `tasks/cursor-delegate.md`。

## 文档

| 文件 | 说明 |
|------|------|
| `CLAUDE.md` | 项目约定 |
| `docs/PLAN.md` | 产品与分期 |
| `docs/phase-3-sight-singing.md` | Phase 3 视唱考纲与流程 |
| `docs/phase-3-decisions.md` | Phase 3 产品决策 |
| `docs/phase-3-scoring.md` | K歌式音准/节奏评分算法 |
| `docs/phase-3-scoring-optimization.md` | **评分优化方案（当前重点）** |
| `tasks/phase-3-claude-code.md` | **Claude Code 执行指令（当前）** |
| `tasks/phase-3-plan.md` | Phase 3 任务清单 |
| `tasks/phase-1-mvp.md` | 首期任务清单 |
| `docs/api-contract.md` | 云函数 API |
