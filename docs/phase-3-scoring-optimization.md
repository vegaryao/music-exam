# 视唱评分系统 · 现状审查与优化方案

> 审查日期：2026-05-26  
> 代码基线：`cloudfunctions/vocal-score/`、`miniprogram/pages/vocal-practice/`、`tools/test-vocal-score.js`

---

## 1. 项目现状（已实现）

| 模块 | 状态 | 路径 |
|------|------|------|
| 视唱页面 + 录音 | ✅ | `pages/vocal-practice/`、`components/vocal-recorder/` |
| 云函数评分管线 | ✅ | `vocal-score`：WAV/MP3 → YIN → Note → DTW → scorer |
| 结果展示 | ✅ 部分 | 综合分、SABC、双进度条、**逐音柱状图** |
| 实时音高条 | ✅ | `vocal-pitch-bar`（练习模式） |
| 教师回放 | ✅ | `vocal-review` + `vocal-review-list` |
| 回归测试 | ✅ 合成音 | `test-vocal-score.js` 5/5（**仅正弦波金标**） |
| 样例题库 | ✅ 12 题 | `data/sample-vocal-questions.json` |

**结论**：MVP 链路已通，但评分算法与全民 K 歌体验仍有明显差距，**真人人声未纳入测试**。

---

## 2. 核心问题（按优先级）

### P0 · 影响真机得分可信度

| # | 问题 | 现状 | 影响 |
|---|------|------|------|
| 1 | **节奏分定义与文档不一致** | `scorer.js` 用 **时值比率** `userDur/refDur`，文档写的是 **起音时刻偏差** `startMs` | 抢拍/拖拍惩罚弱；整体放慢仍可能 rhythm=100 |
| 2 | **MP3 解码降级不可靠** | `audio-decoder.js` MP3 失败时用 **440Hz 正弦波填充** | 若真机上传非 WAV 且 WASM 失败 → 分数随机 |
| 3 | **测试仅用合成正弦波** | 无真人清唱、无噪声、无换气 | 线上分数与测试脱节 |
| 4 | **漏音/多音未扣分** | DTW path 去重后，未匹配的标准音 **不进入 noteDetails** | 少唱几音仍可能高分 |
| 5 | **客户端固定录 WAV** | `vocal-recorder` 拼 WAV 上传（✅ 较好） | 需确认真机帧率与采样率一致 44100 |

### P1 · 算法精度

| # | 问题 | 现状 | 优化方向 |
|---|------|------|----------|
| 6 | YIN 半频/倍频 | 仅 `correctOctave` 整体 ±12 半音 | 帧级 pYIN/HMM 或中值滤波 |
| 7 | 下采样 11025Hz | 为省算力降采样 | 高音 e² 精度下降；可分段或 22050Hz |
| 8 | Note 切分阈值固定 | `PITCH_MERGE_CENTS=60`、`SILENCE_GAP_MS=60` | 按题型/速度自适应 |
| 9 | DTW 代价权重固定 | 音高/时间 1:1 粗归一化 | 可配置；视唱更重视音准 |
| 10 | 容差偏松 | 默认 ±50 音分、±120ms | 考纲训练建议 ±35 音分、±80ms 起 |

### P2 · 体验（对标全民 K 歌）

| # | 问题 | 现状 | 优化方向 |
|---|------|------|----------|
| 11 | **无连续 pitch 曲线** | `contour` 已返回但 **前端未绘制** | canvas 双轨曲线（绿标准/蓝用户） |
| 12 | 练习模式无「跟线」 | 仅有实时音高条，无标准线 | 叠加 `scoreSpec` 期望音高 |
| 13 | 无逐句/逐小节汇总 | 仅逐音列表 | 按小节聚合 + 薄弱小节高亮 |
| 14 | 评分反馈文案模板化 | `buildSummary` 规则简单 | 结合 noteDetails 生成可操作建议 |

### P3 · 工程与运营

| # | 问题 | 建议 |
|---|------|------|
| 15 | 无评分版本号 | `autoScore.scoringVersion` 便于回溯调参 |
| 16 | 无双端评分 | 客户端 `vocal-f0`（自相关）与云端 YIN 不一致 | 可选：上传前本地粗分预览 |
| 17 | 无人工标定集 | 教师标注 20 条「期望分数」 | 用于回归与权重调参 |
| 18 | `npm run test:vocal-score` 未写入 package.json | 补脚本 + CI |

---

## 3. 优化目标（量化）

| 指标 | 当前 | 目标（优化后） |
|------|------|----------------|
| 合成金标准唱分 | 100 | 保持 ≥ 95 |
| 合成跑调 +200c | 40 | 保持 < 60 |
| **真人清唱金标**（老师示范） | 未测 | ≥ 85 |
| **真人明显跑调** | 未测 | < 55 |
| 同录音重复评分波动 | ≤ 2 | ≤ 2 |
| 云函数 P95 耗时（12 音/30s） | 未统计 | < 8s |
| 用户主观「分数合理」抽样 | 未测 | ≥ 80% 认可 |

---

## 4. 优化方案（分阶段）

### 阶段 O1 · 评分正确性（1–2 周，必做）

#### O1.1 节奏分改为「起音 + 时值」双指标（类 K 歌）

```
rhythmOnsetMs = |user.startMs - ref.startMs|     // 抢拍/拖拍
rhythmDurMs   = |userDur - refDur|               // 唱长/唱短
noteRhythm = f(onset, dur)  // 各 50% 或 onset 70% + dur 30%
```

- 修改：`cloudfunctions/vocal-score/lib/scorer.js`
- 全局速度偏移：DTW 后估 `tempoScale`，起音偏差先除以 scale（避免整体拖慢全线扣分）
- 更新：`docs/phase-3-scoring.md` 与测试用例

#### O1.2 完整性扣分（漏音 / 多音）

```
coverage = 已对齐标准音数 / refNotes.length
pitchScore_final = pitchScore × coverage
rhythmScore_final = rhythmScore × coverage
// 或：每漏 1 音扣固定分
```

- 修改：`scorer.js`、`dtw.js`（返回未匹配 ref 列表）

#### O1.3 移除 MP3 危险降级

- 强制客户端 **只上传 WAV**（已做）→ 云函数 MP3 分支仅日志告警
- 或：确保 `mpg123-decoder` WASM 在云函数可用并加集成测试
- 删除 `decodeMp3Fallback` 正弦波填充

#### O1.4 真人金标测试集

```
data/vocal-golden/
  VOC-GD-0001-perfect.wav   # 老师示范
  VOC-GD-0001-flat.wav      # 故意偏低
  VOC-GD-0001-rush.wav      # 抢拍
  manifest.json             # 期望分数区间
```

- 扩展：`tools/test-vocal-score.js` → 读 manifest 断言区间
- 新增：`npm run test:vocal-score`

---

### 阶段 O2 · 算法增强（2–3 周）

#### O2.1 帧级 F0 后处理

- 中值滤波去野点
- 八度纠错：帧级检测 2×/0.5× 跳变并修正
- 可选：引入轻量 pYIN（纯 JS，不引大依赖）

#### O2.2 采样与性能

- 默认 `TARGET_SR = 22050`（折中精度与超时）
- 长录音（>60s）分段 YIN + 拼接
- `vocal-score` 返回 `steps` 耗时供监控（已有，可接日志）

#### O2.3 DTW 与容差可配置

`scoreSpec.scoring` 扩展：

```json
{
  "pitchToleranceCents": 35,
  "rhythmOnsetToleranceMs": 80,
  "rhythmDurToleranceMs": 100,
  "pitchWeight": 0.65,
  "rhythmWeight": 0.35,
  "coveragePenalty": true,
  "scoringVersion": "2.0"
}
```

#### O2.4 等级校准

- 按题库难度 `difficulty` 调整等级线（简单题 S≥90，模拟考 S≥95）
- 防止「全 S」失去激励

---

### 阶段 O3 · K 歌式体验（2 周）

#### O3.1 连续音高曲线组件

- 新建 `components/vocal-contour-chart/`
- 消费 `autoScore.contour.reference` / `.user`
- 偏差区域填充红色半透明
- 录音回放时指针跟随（可选）

#### O3.2 练习模式「跟线」

- `vocal-pitch-bar` 叠加标准阶梯线（来自 `refNotes`）
- `examMode=true` 时隐藏标准线

#### O3.3 逐小节诊断

- `noteDetails` 按 `startBeat` 聚合到小节
- 结果页展示「第 3 小节节奏偏弱」

#### O3.4 评分报告页独立化

- 抽离 `vocal-practice` 内联结果为 `components/vocal-score-result/`
- 教师端 `vocal-review` 复用同一组件

---

### 阶段 O4 · 数据与教师闭环（可选）

- 教师可对 `autoScore` **人工覆写** `teacherScore` + 评语
- 对比 auto vs teacher 持续调参
- 班级薄弱音程/拍号统计（从 noteDetails 聚合）
- 对标全民 K 歌五维：气息/乐句连贯（**长期**，需更多特征）

---

## 5. 推荐实施顺序

```mermaid
flowchart TD
  O1_1[O1.1 节奏起音+时值] --> O1_2[O1.2 漏音扣分]
  O1_2 --> O1_3[O1.3 去掉 MP3 假波形]
  O1_3 --> O1_4[O1.4 真人金标测试]
  O1_4 --> O2[O2 算法增强]
  O2 --> O3[O3 K歌曲线 UI]
  O3 --> O4[O4 教师标定]
```

**建议立刻开工**：O1.1 + O1.2 + O1.4（不改 UI 也能显著提升可信度）

---

## 6. 任务清单（写入 `tasks/phase-3-plan.md`）

### 3E · 评分优化

- [ ] **P3E.1** scorer 节奏分：起音偏差 + 时值偏差 + 全局 tempo 校正
- [ ] **P3E.2** 漏音/多音 coverage 扣分 + noteDetails 标未唱音
- [ ] **P3E.3** 移除 MP3 正弦波降级；WAV-only 契约测试
- [ ] **P3E.4** `data/vocal-golden/` + 扩展 `test-vocal-score.js`
- [ ] **P3E.5** F0 后处理（中值滤波 + 帧级八度纠错）
- [ ] **P3E.6** `scoreSpec.scoring` v2 字段 + `scoringVersion`
- [ ] **P3E.7** `vocal-contour-chart` 连续曲线 UI
- [ ] **P3E.8** 练习模式标准音高跟线
- [ ] **P3E.9** `vocal-score-result` 组件抽离 + 教师端复用
- [ ] **P3E.10** `package.json` 增加 `test:vocal-score`

---

## 7. Claude Code 启动指令（仅评分优化）

```
阅读 docs/phase-3-scoring-optimization.md，仅实现 P3E.1~P3E.4：
1. 修改 scorer.js 节奏算法（起音+时值，对齐文档）
2. 漏音 coverage 扣分
3. 删除 audio-decoder MP3 假波形降级
4. 建立 vocal-golden 测试集并扩展 test-vocal-score.js
5. 更新 docs/phase-3-scoring.md
不要改视唱页面 UI（P3E.7 之后再做）。
```

---

## 8. 关键代码锚点

| 文件 | 职责 |
|------|------|
| `cloudfunctions/vocal-score/lib/scorer.js` | **节奏/音准计分（首要修改）** |
| `cloudfunctions/vocal-score/lib/dtw.js` | 对齐代价、未匹配检测 |
| `cloudfunctions/vocal-score/lib/note-segment.js` | Note 切分阈值 |
| `cloudfunctions/vocal-score/lib/yin.js` | F0 精度 |
| `cloudfunctions/vocal-score/lib/audio-decoder.js` | MP3 降级风险 |
| `cloudfunctions/vocal-score/index.js` | `correctOctave`、`buildContour` |
| `miniprogram/pages/vocal-practice/vocal-practice.wxml` | 结果 UI（O3） |
| `tools/test-vocal-score.js` | 回归测试扩展 |

---

## 9. 风险说明

| 风险 | 缓解 |
|------|------|
| 调参后历史分数不可比 | `autoScore.scoringVersion` |
| 云函数超时 | 22050Hz + 分段；config 60s 已有 |
| 男声/童声八度 | 保留 `correctOctave` + 帧级修正 |
| 与统考评分不一致 | 产品文案标明「练习参考分，非官方成绩」 |
