# Cursor 代跑任务（偶尔使用）

由 Cursor 通过 `claude -p` 或 Cursor 子代理执行的小块任务。完成后在此记录。

| 日期 | 任务 | 状态 | 备注 |
|------|------|------|------|
| 2026-05-26 | 初始化文档 + 小程序骨架 | 完成 | 见本次提交 |

## 可委派给 `claude -p` 的示例

```powershell
cd E:\porject\ppt2
claude -p "阅读 tasks/phase-1-mvp.md，仅实现 T2.1 和 T2.2：question-card 组件与 theory-practice 页面。不要改云函数。" --allowed-tools "Edit Read Write"
```

```powershell
claude -p "实现 cloudfunctions/practice-submit，按 docs/api-contract.md 的 practice.submit 约定，含单选多选判断判分。" --allowed-tools "Edit Read Write Bash"
```

**注意**：代跑前确保 `tasks/phase-1-mvp.md` 中依赖项已勾选，避免与 Claude Code 会话同时改同一文件。
