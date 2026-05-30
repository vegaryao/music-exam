# Phase 3 产品决策（视唱 · 已锁定）

| 项 | 决策 | 说明 |
|----|------|------|
| Phase 2 | **暂停** | 练耳指令包 `ppt2-phase2-pack`，不在主项目开发 |
| 视唱评分 | **自动评音准 + 节奏** | 参考 **全民K歌** 智能评分；详见 `docs/phase-3-scoring.md` |
| 评分维度 MVP | **音准 60% + 节奏 40%** | 不做气息/情感/技巧；输出 S/A/B/C/D + 百分制 |
| 谱面展示 | **五线谱** | scoreSpec 驱动渲染或 scoreImageUrl |
| 标准音 | **开始前播 a¹** | 模拟考：录制中无提示；练习模式可看重播曲线 |
| 录音 | **一遍完成** | 练习可重录 N 次；每次重录重新评分 |
| 考纲范围 | **广东 2024 视唱** | 见 `docs/phase-3-sight-singing.md` |
| 与乐理关系 | **独立 subject** | `sight_singing`，不破坏 Phase 1 |

---

## 题型

| type | 说明 |
|------|------|
| `sight_singing` | 看谱录音视唱 + 自动评分 |

---

## 数据字段（题目）

| 字段 | 说明 |
|------|------|
| `subject` | `sight_singing` |
| `scoreSpec` | 标准旋律 + 拍号调号 + `scoring` 容差（**评分模板**，类 K 歌 MIDI） |
| `scoreImageUrl` | 五线谱 PNG |
| `referenceAudioUrl` | 标准音 a¹ |
| `maxRecordSeconds` | 默认 90 |
| `practiceRetries` | 默认 3 |
| `examMode` | 题目级：是否隐藏实时音高线、是否允许对照旋律 |

**作答 / attempts**

```json
{
  "recordFileId": "cloud://xxx/recording.mp3",
  "durationMs": 32000,
  "autoScore": {
    "pitchScore": 88,
    "rhythmScore": 76,
    "overallScore": 83,
    "grade": "A",
    "noteDetails": [],
    "contour": { "reference": [], "user": [] }
  }
}
```

---

## 评分流程

```
录音 → 上传云存储 → vocal-submit / vocal-score
     → F0 + Note 切分 + DTW 对齐 scoreSpec
     → pitchScore + rhythmScore + overallScore + grade
     → 结果页（曲线 + 分项，类全民K歌）
```

算法细节：**`docs/phase-3-scoring.md`**

---

## 明确不做（本期）

- 全民K歌五维中的气息/情感/技巧/颤音
- 省统考官方评分对接
- Phase 2 练耳
- 录唱过程中的节拍器或标准旋律提示（模拟考）

---

## 页面规划

| 页面/组件 | 用途 |
|-----------|------|
| `pages/vocal-topics/` | 考点入口 |
| `pages/vocal-practice/` | 看谱 → 标准音 → 录音 → **评分结果** |
| `components/vocal-score-result/` | 综合分、SABC、音准/节奏条、pitch 曲线 |
| `pages/teacher/vocal-review/` | （3B）听录音 + 看 autoScore |
