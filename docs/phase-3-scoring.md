# Phase 3 · 视唱自动评分（参考全民K歌）

> 对标 **全民K歌 1.0~2.0** 的「音准 + 节奏」智能评分；**本期只做音准、节奏两维**，不做气息/情感/技巧/颤音（五维评分留 Phase 3E）。

---

## 1. 与全民K歌的对照

| 全民K歌 | 本产品（视唱） |
|---------|----------------|
| 原曲 MIDI 模板 | 题目 `scoreSpec` 标准旋律（考纲视唱条） |
| 提取干音基频 F0 | 学生录音 → 基频序列 |
| 音符起止点检测 | 从 F0 切分 Note 序列 |
| DTW 时间对齐 | 用户 Note 序列 ↔ 标准 Note 序列 |
| 音准分 + 节奏分 | **MVP 两维**；综合分加权 |
| SSS~C 等级 | 沿用 **S / A / B / C**（可显示百分制） |
| 逐句打分汇总 | **逐音/逐小节**明细 + 总分 |
| 实时音高线（可选） | Phase 3D：录唱时 pitch 条（类 K 歌） |

公开资料摘要：K 歌评分核心是将用户演唱与标准模板在 **音高、时间** 上对齐后算相似度；常用 **基频估计 + 音符切分 + DTW**；2.0 起增加节奏等维度，综合输出多维分数与等级。

---

## 2. 评分维度（MVP 锁定）

| 维度 | 字段 | 权重 | 说明 |
|------|------|------|------|
| **音准** | `pitchScore` | **60%** | 每个标准音的音高偏差（音分 cents），在容差内满分 |
| **节奏** | `rhythmScore` | **40%** | 起音偏差（50%）+ 时值偏差（50%），经全局 tempo 校正 |
| **完整度** | `coverage` | 乘数 | 已对齐标准音数 / 总标准音数，对音准/节奏分做乘法惩罚 |
| **综合** | `overallScore` | — | `0.6 × pitchScore + 0.4 × rhythmScore`，四舍五入 |
| **等级** | `grade` | — | 见下表 |
| **版本** | `scoringVersion` | — | `"2.0"`，用于回溯调参 |

### 等级映射（类全民K歌 SABC）

| overallScore | grade | 文案 |
|--------------|-------|------|
| ≥ 95 | S | 优秀 |
| ≥ 85 | A | 良好 |
| ≥ 70 | B | 合格 |
| ≥ 60 | C | 需加强 |
| < 60 | D | 继续练 |

> 练习模式显示 **百分制 + 等级 + 音准/节奏分项**；教师端可见同样数据。**不替代**省统考人工评分，仅供日常训练反馈。

### 容差参数（可调 `scoreSpec.scoring`）

| 参数 | 默认 | 说明 |
|------|------|------|
| `pitchToleranceCents` | 50 | ±50 音分内视为「准」 |
| `rhythmOnsetToleranceMs` | 120 | 起音偏差 ±120ms 内满分 |
| `rhythmDurToleranceMs` | 150 | 时值偏差 ±150ms 内满分 |
| `rhythmOnsetWeight` | 0.5 | 起音在节奏分中的权重（剩余给时值） |
| `pitchWeight` | 0.6 | 音准在综合分中的权重 |
| `rhythmWeight` | 0.4 | 节奏在综合分中的权重 |
| `coveragePenalty` | true | 漏音是否乘性惩罚音准/节奏分 |
| `dtwPitchWeight` | 1.0 | DTW 对齐中音高距离权重 |
| `dtwTimeWeight` | 0.5 | DTW 对齐中时间距离权重 |

---

## 3. 标准模板：`scoreSpec`

每道视唱题必须含 **可打分的标准旋律**，结构与 Phase 2 的 `midiSpec` 类似但面向 **期望演唱**：

```json
{
  "scoreSpec": {
    "tempo": 88,
    "timeSignature": "4/4",
    "keySignature": "G",
    "pickupBeats": 0,
    "scoring": {
      "pitchToleranceCents": 50,
      "rhythmOnsetToleranceMs": 120,
      "rhythmDurToleranceMs": 150,
      "pitchWeight": 0.6,
      "rhythmWeight": 0.4,
      "coveragePenalty": true,
      "scoringVersion": "2.0"
    },
    "notes": [
      { "pitch": "D4", "startBeat": 0, "durationBeats": 1 },
      { "pitch": "E4", "startBeat": 1, "durationBeats": 1 },
      { "pitch": "G4", "startBeat": 2, "durationBeats": 2 }
    ]
  }
}
```

构建期可由 `tools/generate-vocal-scores.js` 从 `scoreSpec` 生成：

- `scoreImageUrl` — 五线谱图
- `referenceMelodyUrl` — 可选，标准 MIDI/音频（**仅练习模式**可开「对照听」，模拟考关闭）

---

## 4. 评分流水线

```mermaid
flowchart LR
  A[录音 mp3/aac] --> B[云函数 vocal-score]
  C[scoreSpec 标准 Note 序列] --> B
  B --> D[F0 基频提取]
  D --> E[Note 切分]
  E --> F[DTW 对齐]
  F --> G[音准分]
  F --> H[节奏分]
  G --> I[综合分 + 等级]
  H --> I
  I --> J[attempts.autoScore]
  I --> K[结果页 pitch 曲线]
```

### 4.1 基频与 Note 序列（用户侧）

1. 解码录音为 PCM（云函数侧 `ffmpeg` 或纯 JS 解码，视环境）
2. 帧长 20–40ms，估计 F0（推荐 **YIN / pYIN** 思路；八度纠错）
3. 浊音段 → 合并为 Note：`{ pitchMidi, startMs, endMs }`
4. 静音/换气 → 切分

### 4.2 标准 Note 序列

由 `scoreSpec.notes` + `tempo` 换算：

```
startMs = startBeat × (60000 / tempo) × (4 / 分母拍号)
```

### 4.3 DTW 对齐

- 输入：标准 Note 列表、用户 Note 列表（特征：pitchMidi + startMs）
- **Dynamic Time Warping** 找最优对齐路径
- 对每个对齐对计算：
  - `pitchErrorCents = 1200 × log2(f_user / f_ref)`
  - `rhythmErrorMs = |startUser - startRef|`

### 4.4 分项计分

**音准分**（每个对齐音）：

```
if |pitchErrorCents| <= tolerance: notePitch = 100
else: notePitch = max(0, 100 - 2 × (|error| - tolerance))
pitchScore = 加权平均(notePitch) × coverage，权重按时值
```

**节奏分**（每个对齐音，v2.0 起音+时值双指标）：

```
onsetErrorMs = |startUser - startRef| / tempoScale   // 经全局速度校正
durErrorMs = |(endUser-startUser) - (endRef-startRef)|
noteRhythm = 0.5 × onsetPoints + 0.5 × durPoints    // 各50%
rhythmScore = 加权平均(noteRhythm) × coverage
```

**tempoScale**：从对齐对时值比率取中位数，避免整体偏快/偏慢导致全线扣分。

**coverage**（v2.0 新增）：`已对齐标准音数 / refNotes.length`，漏音按比例惩罚音准分和节奏分。未匹配的标准音在 noteDetails 中标记 `missed: true`；多余的用户音标记 `extra: true`。

**八度错误**：`correctOctave()` 整体检测 ±12 半音偏移并修正；DTW 八度错误额外 +10 代价。

---

## 5. API 与数据结构

### `vocal-score`（云函数，可与 submit 合并）

**入参**

```json
{
  "questionId": "VOC-GD-001",
  "fileId": "cloud://.../recording.mp3",
  "durationMs": 32000
}
```

**出参 `data.autoScore`**

```json
{
  "pitchScore": 88,
  "rhythmScore": 76,
  "overallScore": 83,
  "grade": "A",
  "coverage": 100,
  "summary": "音准较好，第 3、7 音偏低；第 5 音起音偏晚",
  "scoringVersion": "2.0",
  "noteDetails": [
    {
      "index": 0,
      "refPitch": "D4",
      "refMidi": 62,
      "detectedPitch": "D4",
      "detectedMidi": 61.9,
      "pitchCents": -8,
      "onsetMs": 45,
      "durMs": 30,
      "pitchPoints": 98,
      "rhythmPoints": 92
    }
  ],
  "contour": {
    "reference": [{ "t": 0, "midi": 62 }, { "t": 100, "midi": 62 }],
    "user": [{ "t": 0, "midi": 62 }, { "t": 100, "midi": 61.5 }]
  }
}
```

写入 `attempts`：`recordFileId`、`autoScore`、`questionId`、`userId`。

---

## 6. 前端体验（类 K 歌）

### 提交后结果页 `components/vocal-score-result/`

| 元素 | 说明 |
|------|------|
| 大号综合分 + 等级徽章 | 如 **83 · A** |
| 双进度条 | 音准 88 / 节奏 76 |
| **音高曲线图** | 上方标准（绿）、下方用户（蓝），偏差区域标红 |
| 逐音列表 | 哪几个音偏低/偏高、抢拍/拖拍 |
| 回放录音 | 与曲线联动（可选） |
| 再练一次 | 消耗 `practiceRetries` |

### 录唱中（Phase 3D，可选）

- 实时 F0 显示为横向 **音高条**（不显示标准线，避免作弊；或练习模式可开「跟线」）
- 模拟考模式：**无**实时提示，仅录完后评分

---

## 7. 技术选型建议

| 层级 | 方案 | 说明 |
|------|------|------|
| **首选** | 云函数 `vocal-score` + Node | 下载云存储录音，PCM + 自研/移植 YIN，DTW 纯 JS |
| 备选 | 云函数 + Python 层 | 若 Node 基频不稳，独立 scoring 容器（后期） |
| 客户端 | 仅上传 + 展示 | 评分算力放云端，避免主包体积 |
| 开发 MVP | 固定 3~5 条题 + 金标 WAV 回归测试 | `tools/test-vocal-score.js` 断言分数区间 |

**禁止**：为 MVP 接入腾讯/全民K歌未开放 SDK；**自研简化版**即可，算法对齐公开原理。

---

## 8. 本期不做

- 气息、情感、技巧、颤音检测（全民K歌五维中的后三维）
- 与省统考评分官方对接
- 实时伴奏/原唱跟唱
- 修音、自动 pitch shift

---

## 9. 验收（评分相关）

- [ ] 同一录音重复评分结果稳定（误差 ≤2 分）
- [ ] 明显跑调样本 overallScore < 60
- [ ] 标准 MIDI/人声金标样本 overallScore ≥ 90
- [ ] 结果页可见音准/节奏分项与曲线
- [ ] 真机录音 → 云端评分 → 3s 内返回（视音频长度）

---

## 10. 优化路线

MVP 已实现后，见 **`docs/phase-3-scoring-optimization.md`**（节奏算法修正、真人金标、pitch 曲线 UI 等）。
