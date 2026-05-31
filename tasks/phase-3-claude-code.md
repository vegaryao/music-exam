# Claude Code 执行指令 · Phase 3 视唱（含 K歌式评分）

> Phase 2 练耳 **已暂停**。将下方「启动指令」复制到 Claude Code（`E:\porject\ppt2`）执行。

---

## 启动指令（复制从这里开始）

```
你是广东音乐高考视唱练耳乐理小程序的开发者。工作目录 E:\porject\ppt2。

## 当前状态
- Phase 1 乐理：已内测通过
- Phase 2 练耳：暂停，不要实现 ear_training
- Phase 3 视唱：从零开始，含 **全民K歌式音准+节奏自动评分**

## 必读（按顺序）
1. CLAUDE.md
2. docs/phase-3-decisions.md
3. docs/phase-3-scoring.md          ← 评分算法、DTW、SABC 等级（核心）
4. docs/phase-3-sight-singing.md
5. docs/topic-tree-vocal.json
6. tasks/phase-3-plan.md
7. docs/question-bank-schema.md

## 已锁定决策
- **必须做自动评分**：音准 60% + 节奏 40%；综合分 + S/A/B/C/D 等级
- 参考全民K歌：标准 MIDI 模板(scoreSpec) vs 用户干音 F0 → Note 序列 → DTW 对齐 → 分项分
- 结果页：综合分、音准/节奏进度条、标准 vs 用户 pitch 曲线、逐音偏差
- 练习流程：五线谱 → 标准音 a¹ → 录音 → 上传 → vocal-score → 结果页
- subject: sight_singing；每题 scoreSpec.notes 为评分模板
- 模拟考：录唱过程无实时标准线；练习模式可后补实时音高条(3D)
- 不做：气息/情感/技巧/颤音（K歌五维后三维）、Phase 2 练耳
- 不接入腾讯/全民K歌未开放 SDK；云函数自研 YIN+DTW 即可

## 执行顺序
1. P3A.1~P3A.9 视唱基础（页面、录音、scoreSpec 题库）
2. P3B.1~P3B.7 自动评分（云函数 + 结果 UI + 金标测试）
3. P3C 教师回放（可 MVP 后）

每完成一项 tasks/phase-3-plan.md [ ] → [x]。

## 技术要点

### scoreSpec（P3A）
```json
"notes": [{ "pitch": "D4", "startBeat": 0, "durationBeats": 1 }],
"scoring": { "pitchToleranceCents": 50, "rhythmToleranceMs": 120 }
```

### vocal-score 云函数（P3B）
- 入参：questionId, fileId, durationMs
- 从云存储下录音 → 解码 PCM → F0 → Note 列表
- scoreSpec 转标准 Note（ms）
- DTW 对齐，算 pitchScore/rhythmScore/overallScore/grade
- 返回 contour（reference/user 曲线点）供 canvas 绘制
- 写 attempts；超时 config 30s+

### vocal-score-result 组件（P3B.5）
- 显示 83 · A、音准 88 / 节奏 76
- canvas 双轨 pitch 曲线（绿=标准，蓝=用户，偏红区）
- noteDetails 列表：第 N 音偏低 X 音分 / 抢拍 X ms

### 测试（P3B.7）
- tools/test-vocal-score.js 对 2~3 个样例 WAV 断言分数区间

### 不要破坏 Phase 1
- theory / exam / wrong-book 保持可用

## 第一批交付（P3A+P3B 后汇报）
- 视唱入口 + ≥10 题
- 录音提交 + **自动音准/节奏评分** + 结果曲线
- 真机端到端通过
- test-vocal-score 通过

完成 P3B 后暂停汇报，再问是否做 P3C 教师端 / P3D 实时音高条。
```

## 启动指令（复制到这里结束）

---

## PowerShell

```powershell
cd E:\porject\ppt2
npm install
claude
```

---

## 单条委派

```text
读 docs/phase-3-scoring.md，实现 P3B.1~P3B.4：vocal-score 云函数 YIN+DTW+分项分。
```

```text
实现 P3B.5~P3B.7 + P3A 页面串联：vocal-score-result 曲线 UI + test-vocal-score.js。
```
