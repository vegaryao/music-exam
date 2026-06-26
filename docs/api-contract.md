# 云函数 API 约定（首期）

统一响应：

```json
{ "code": 0, "message": "ok", "data": {} }
```

`code !== 0` 时前端 `wx.showToast` 展示 `message`。

鉴权：请求头或 body 带 `_openid`（云函数自动注入），服务端查 `users` 校验角色与 `orgId`。

---

## 用户与机构

### `auth-login`

- 入参：无（云函数 context 取 openid）
- 出参：`{ user, needBind: false }`
- 新用户自动创建记录（默认 DEMO001 机构、试用会员），无需手动绑定

### `org.bind`

- 入参：`{ orgCode, classCode, realName? }`
- 出参：`{ user }`
- 逻辑：校验码 → 写入 `users.classId`、`users.orgId`、`role: student`

### `org.listClasses`（教师）

- 入参：`{ orgId }`
- 出参：`{ classes: [] }`
- 权限：`teacher | admin`

---

## 题目与练习

### `question.list`

- 入参：`{ topicId?, difficulty?, page, pageSize, orgId? }`
- 出参：`{ list, total }`
- 不返回答案字段（或返回答案密文，首期可列表不含 `answer`，详情再取）

### `question.get`

- 入参：`{ id }`
- 出参：单题（练习模式含 `answer`、`analysis`）

### `practice.submit`

- 入参：`{ questionId, userAnswer: string[] }`
- 出参：`{ correct, correctAnswer, analysis }`

### `paper.get`

- 入参：`{ paperId, mode: 'exam' | 'review' }`
- `exam` 模式不返回 `answer`；`review` 交卷后可用

### `attempt.submit`

- 入参：`{ paperId, answers: [{ questionId, userAnswer }], durationSeconds }`
- 出参：`{ score, totalScore, details: [{ questionId, correct, score }] }`
- 副作用：写 `attempts`、更新 `wrong_book`

---

## 错题本

### `wrongBook.list`

- 入参：`{ page, pageSize }`
- 出参：`{ list }`

### `wrongBook.remove`

- 入参：`{ questionId }`

---

## 教师 · 作业

### `assignment.create`

- 入参：`{ classId, paperId, title, dueAt }`
- 权限：`teacher`

### `assignment.list`（学生）

- 入参：无
- 出参：本班未过期作业

### `stats.classOverview`（教师）

- 入参：`{ classId, assignmentId? }`
- 出参：`{ studentCount, submittedCount, topicAccuracy: [{ topicId, rate }] }`

---

## 管理（首期可简化）

机构/班级/教师创建可先通过**云开发控制台**录入，W4 再做 `admin.*` 云函数。

字段约定与 `docs/PLAN.md` 集合表一致。
