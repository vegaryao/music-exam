# Phase 3 任务规划（视唱 + K歌式自动评分）

**必读**：`docs/phase-3-decisions.md`、`docs/phase-3-scoring.md`、`docs/phase-3-sight-singing.md`、`docs/topic-tree-vocal.json`

**原则**：Phase 2 暂停；复用 Phase 1 机构/作业/统计；**必须实现音准+节奏自动评分**（参考全民K歌）。

---

## 3A · 视唱基础（识谱 + 录音）

- [x] **P3A.1** 扩展 `docs/question-bank-schema.md`：`sight_singing`、`scoreSpec`（含 notes + scoring 容差）
- [x] **P3A.2** `data/sample-vocal-questions.json`（12 题，**每题 notes 可打分**）
- [x] **P3A.3** 标准音 a¹：`tools/generate-vocal-audio.js` → `data/a1-440.wav`
- [x] **P3A.4** 组件 `components/score-view/`：五线谱展示
- [x] **P3A.5** 组件 `components/vocal-recorder/`：录音、试听、重录
- [x] **P3A.6** 页面 `pages/vocal-topics/`、`pages/vocal-practice/`
- [x] **P3A.7** 云函数 `question-list` 支持 `subject=sight_singing`
- [x] **P3A.8** `app.json` 页面 + 录音权限；视唱入口
- [x] **P3A.9** `miniprogram/assets/topic-tree-vocal.js`

## 3B · 自动评分（全民K歌式 · 核心）

- [x] **P3B.1** `cloudfunctions/vocal-score/`（下载录音 → PCM → YIN → Note 切分 → DTW → 评分）
- [x] **P3B.2** `cloudfunctions/vocal-score/lib/`：**F0 基频**（YIN 算法）、WAV 解析、Note 切分
- [x] **P3B.3** **DTW 对齐** 用户 Note ↔ `scoreSpec.notes`；算 pitchScore / rhythmScore
- [x] **P3B.4** 综合分加权、**S/A/B/C/D 等级**；写 `attempts.autoScore`
- [x] **P3B.5** 评分结果内联在 `vocal-practice` 页面（大分、双进度条、逐音列表）
- [x] **P3B.6** `vocal-practice` 提交后展示评分结果；逐音偏差列表
- [x] **P3B.7** `tools/test-vocal-score.js`：金标 WAV 回归（5/5 通过）

## 3C · 教师与统计

- [x] **P3C.1** `pages/teacher/vocal-review/`：班级录音 + autoScore（含 vocal-review-list 云函数）
- [x] **P3C.2** `stats-user-profile` 视唱练习次数、均分、最佳等级
- [x] **P3C.3** `PAPER-VOCAL-DEMO` + 作业布置（assign 页含视唱卷、首页按 subject 跳转）

## 3E · 评分系统优化（当前重点）

> 详见 **`docs/phase-3-scoring-optimization.md`**（现状审查 + 分阶段方案）

- [x] **P3E.1** scorer 节奏分：起音偏差 + 时值偏差 + 全局 tempo 校正
- [x] **P3E.2** 漏音/多音 coverage 扣分 + 未唱音标记
- [x] **P3E.3** 移除 MP3 正弦波降级；WAV 契约测试
- [x] **P3E.4** `data/vocal-golden/` 真人金标 + 扩展 `test-vocal-score.js`
- [x] **P3E.5** F0 后处理（中值滤波 + 帧级八度纠错）
- [x] **P3E.6** `scoreSpec.scoring` v2 + `scoringVersion`
- [x] **P3E.7** `vocal-contour-chart` 连续 pitch 曲线（消费 contour）
- [x] **P3E.8** 练习模式标准音高跟线
- [x] **P3E.9** `vocal-score-result` 组件抽离 + 教师端复用
- [x] **P3E.10** `npm run test:vocal-score`

---

## 3D · 增强（可选）

- [x] **P3D.1** 录唱中实时音高条（练习模式，类 K 歌）
- [x] **P3D.2** score-view Canvas 动态渲染五线谱（替代离线 PNG 生成）
- [x] **P3D.3** 气息/技巧等扩展维（对标全民K歌五维，非 MVP）

---

## 验收标准

| 阶段 | 标准 |
|------|------|
| **3A** | 看谱、标准音、录音上传；真机通过 |
| **3B** | **音准+节奏自动分**；结果页曲线；金标测试通过 |
| **3C** | 教师可看分数与录音 |

---

## 部署

云函数：**`vocal-score`**（建议 30s+ 超时）、更新 `question-list`。

```powershell
npm run test:vocal-score
```

`app.json` 录音权限说明需提及「用于视唱评分」。
