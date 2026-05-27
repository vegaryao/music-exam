# Phase 1：机构版乐理 MVP

按顺序执行。完成后将 `[ ]` 改为 `[x]`，并在 PR/提交说明中写对应任务编号。

**前置阅读**：`CLAUDE.md`、`docs/PLAN.md`、`docs/question-bank-schema.md`、`docs/api-contract.md`

---

## W1 · 骨架与绑定

- [x] **T1.1** 完善 `miniprogram/`：`app.json` 注册页面与 tabBar（学生：首页/练习/我的；教师见 T4 再加）
- [x] **T1.2** `utils/request.js` 封装云函数调用与错误处理
- [x] **T1.3** `config/env.js` 占位云环境 ID
- [x] **T1.4** 云开发初始化：`project.config.json`、创建云环境说明写入 `docs/deploy-wechat.md`
- [x] **T1.5** 云数据库：按 `docs/PLAN.md` 创建集合空表 + 索引（`users.openid`、`questions.id`）
- [x] **T1.6** 云函数 `auth.login`、`org.bind`（机构码+班级码写死测试数据即可）
- [x] **T1.7** 页面 `pages/bind/`：未绑定用户输入机构码、班级码、姓名
- [x] **T1.8** 将 `data/sample-questions.json` 导入云库 `questions`（脚本或云函数 `admin.importQuestions`）

## W2 · 乐理练习

- [x] **T2.1** 组件 `components/question-card/`：展示题干、选项（单选/多选/判断）
- [x] **T2.2** 页面 `pages/theory-practice/`：按 `topicId` 刷题，上一题/下一题
- [x] **T2.3** 云函数 `question.list`、`question.get`（列表不含答案）
- [x] **T2.4** 云函数 `practice.submit`：判分并返回解析
- [x] **T2.5** 页面 `pages/theory-topics/`：考点树来自 `docs/topic-tree.json`（可放 `miniprogram/assets/`）
- [x] **T2.6** 练习结果页：对错、解析、加入错题本

## W3 · 模考与错题

- [x] **T3.1** 云库 `papers` 样例 + 云函数 `paper.get`
- [x] **T3.2** 页面 `pages/exam/`：答题卡、倒计时、`attempt.submit`
- [x] **T3.3** 页面 `pages/exam-result/`：总分、每题对错、回看解析
- [x] **T3.4** 云函数 `wrongBook.list`、`wrongBook.remove`
- [x] **T3.5** 页面 `pages/wrong-book/`：错题列表再练

## W4 · 机构教师端

- [x] **T4.1** `users.role` 区分：登录后教师跳转 `pages/teacher/home/`
- [x] **T4.2** 云函数 `org.listClasses`、`stats.classOverview`
- [x] **T4.3** 页面 `pages/teacher/classes/`：班级列表与完成率
- [x] **T4.4** 云函数 `assignment.create`、`assignment.list`
- [x] **T4.5** 页面 `pages/teacher/assign/`：选班级、选试卷、设截止时间
- [x] **T4.6** 学生首页展示「待完成作业」入口

## W5 · 真实题库与打磨

- [x] **T5.1** 与机构确认 Excel 列名，更新 `tools/import-questions.js` 的 `TOPIC_MAP`（实测表头见 `tools/excel-template.md`）
- [x] **T5.2** 运行导入生产题库，校验无重复 id（300 题 → `data/questions.json`，见 `data/import-summary.md`）
- [x] **T5.3** 空态、加载态、网络错误统一处理
- [x] **T5.4** 编写 `docs/deploy-wechat.md`：上传、体验版、权限配置

---

## 验收标准（Phase 1 完成）✅ 已达成 · 可内测

1. ✅ 学生可绑定班级并完成 10 道题练习，看到解析
2. ✅ 学生可完成一套模考并查看成绩
3. ✅ 错题本可列出并移除（答对自动移除）
4. ✅ 教师可布置作业，学生首页可见；教师可看到班级提交概况
5. ✅ 题库 ≥ 50 题（**300 题**，`data/questions.json`）
6. ✅ 我的页统计（正确率 / 时长 / 薄弱考点）

**内测发布步骤**见 `docs/deploy-wechat.md` 第 7 节（体验版）。

---

## Phase 1 收尾记录（2026-05-26 ~ 2026-05-27）

### 云部署
- 部署 16 个云函数（含新增 `stats-user-profile`）
- 创建 8 个数据库集合 + 3 个唯一索引
- 导入 3 道样例题 + 1 套测试试卷
- 打通 DEMO001/CLASS01 登录绑定

### Bug 修复（共 8 项）
1. **组件编译缓存** → 内联模板到页面，新增 `utils/wxs-helpers.wxs`
2. **Array.indexOf 不可用** → 全局改用 WXS `W.includes()`
3. **createIndex 报错** → 改手动建索引
4. **字段名不统一** → orgCode/classCode 全局对齐
5. **analysis 不显示** → 从 answerMap 读取
6. **错题重复写入** → attempt-submit 加查重
7. **Promise.all 雪崩** → 改 for-of 逐个容错
8. **错题练习选态残留** → 传题目前去重
9. **云数据库导入格式** → 必须 JSON Lines + .json 后缀
10. **tabBar 页面跳转** → 必须 switchTab/open-type="switchTab"
11. **lazyCodeLoading bug** → 移除，基础库 3.16.0 有兼容问题
12. **attempt-submit 判分不一致** → 用客户端实际题号，不用试卷固定题号
13. **paper-get exam 模式缺 answer** → 保留 answer/analysis 供本地判分
14. **WeakMap ID 英文显示** → 前端映射为中文

### 增强
- 错题本：显示选项+正确答案标记，"练习全部错题"合集训练（模考式答题卡）
- 模考结果页：展示选项+用户选择+正确答案对照
- 我的页：正确率/模考次数/累计得分/练习时长/薄弱考点排行榜（中文）
- 选中态：●/○ 纯文字标记+绿底白字圆圈+绿色边框+阴影
- 考点练习/模拟考试：随机出题顺序
- 模拟考试：从 300 题随机抽取 16 题
- 随机练习：改模考式汇总答题卡，一次交卷看全部结果

---

## 给 Claude Code 的启动指令（复制即用）

```
阅读 CLAUDE.md 和 tasks/phase-1-mvp.md。
从第一个未勾选任务开始实现，不要跳过依赖项。
每完成一项在 phase-1-mvp.md 打勾并简短说明改了哪些文件。
遇到考纲/字段疑问以 docs/question-bank-schema.md 为准。
```
