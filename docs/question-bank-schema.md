# 题库数据规范

## 1. 题目 JSON 结构

```json
{
  "id": "TY-2025-00001",
  "subject": "theory",
  "type": "single_choice",
  "topicId": "interval",
  "difficulty": 2,
  "stem": "下列音程中，属于纯五度的是（  ）。",
  "options": [
    { "key": "A", "text": "C—G" },
    { "key": "B", "text": "C—F" },
    { "key": "C", "text": "E—G" },
    { "key": "D", "text": "D—F" }
  ],
  "answer": ["A"],
  "analysis": "纯五度为七个半音……",
  "score": 2,
  "tags": ["gd_2025", "interval"],
  "audioUrl": "",
  "imageUrl": "",
  "status": "published",
  "orgId": ""
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | 是 | 全局唯一，建议 `TY-年份-序号` |
| `subject` | 是 | 首期固定 `theory` |
| `type` | 是 | `single_choice` \| `multiple_choice` \| `true_false` \| `sight_singing` |
| `subject` | 是 | `theory` \| `sight_singing` |
| `topicId` | 是 | 考点，见 `docs/topic-tree.json` |
| `difficulty` | 否 | 1–5 |
| `stem` | 是 | 题干，支持 `\n` |
| `options` | 选择题必填 | `true_false` 可省略，默认对/错 |
| `answer` | 是 | 选项 key 数组，如 `["A"]` 或 `["A","C"]` |
| `analysis` | 建议 | 解析 |
| `score` | 否 | 默认 2 |
| `orgId` | 否 | 空=平台公共题；有值=机构私有题 |

## 2. Excel 导入列（与机构题库对齐）

机构现有表格常见格式：

- **第 1 行**：标题 `广东音乐联考视唱练耳乐理训练社`（合并单元格，导入时自动跳过）
- **第 2 行**：列名（表头）
- **第 3 行起**：题目

详见 `tools/excel-template.md`。`import-questions.js` 会自动识别表头行。

标准列名（第 2 行）：

| 列名（表头） | 对应字段 | 示例 |
|--------------|----------|------|
| 题目ID | id | TY-2025-00001 |
| 题型 | type | 单选 / 多选 / 判断 |
| 考点 | topicId | 音程 → 需在 `topic-tree` 中有映射 |
| 难度 | difficulty | 2 |
| 题干 | stem | … |
| 选项A | option_A | … |
| 选项B | option_B | … |
| 选项C | option_C | … |
| 选项D | option_D | … |
| 正确答案 | answer | A 或 A,C |
| 解析 | analysis | … |
| 分值 | score | 2 |

**题型映射**

| Excel | type |
|-------|------|
| 单选、单项选择 | single_choice |
| 多选、多项选择 | multiple_choice |
| 判断、对错 | true_false |

**考点映射**：若 Excel 用中文（如「音程」），在 `tools/import-questions.js` 的 `TOPIC_MAP` 中维护中文 → `topicId`。

## 3. 试卷 JSON

```json
{
  "id": "PAPER-001",
  "title": "乐理模拟卷 A",
  "subject": "theory",
  "durationMinutes": 60,
  "questionIds": ["TY-2025-00001", "TY-2025-00002"],
  "totalScore": 100,
  "orgId": ""
}
```

## 4. 校验规则

- `answer` 中每个 key 必须存在于 `options`（判断题除外）
- `multiple_choice` 至少 2 个正确项
- `id` 不可重复
- 导入脚本应输出：成功数、跳过数、错误行号

## 5. 样例文件

- `data/sample-questions.json` — 开发联调
- 机构完整题库放 `data/` 外或 `.gitignore` 的 `data/questions.full.json`

## 6. 视唱题型（`sight_singing`）

视唱题结构与选择题不同，核心是 **scoreSpec**（评分模板）和谱面展示：

```json
{
  "id": "VOC-GD-0001",
  "subject": "sight_singing",
  "type": "sight_singing",
  "topicId": "vocal_key_1sharp",
  "difficulty": 2,
  "stem": "G 大调视唱练习",
  "scoreImageUrl": "cloud://xxx/score.png",
  "referenceAudioUrl": "cloud://xxx/a1-440.wav",
  "maxRecordSeconds": 90,
  "practiceRetries": 3,
  "examMode": false,
  "scoreSpec": {
    "tempo": 88,
    "timeSignature": "4/4",
    "keySignature": "G",
    "pickupBeats": 0,
    "scoring": {
      "pitchToleranceCents": 50,
      "rhythmToleranceMs": 120
    },
    "notes": [
      { "pitch": "D4", "startBeat": 0, "durationBeats": 1 },
      { "pitch": "E4", "startBeat": 1, "durationBeats": 1 },
      { "pitch": "G4", "startBeat": 2, "durationBeats": 2 }
    ]
  },
  "score": 100,
  "analysis": "本条视唱为 G 大调基础练习，注意第3小节大跳音准。",
  "status": "published",
  "orgId": ""
}
```

| 视唱字段 | 必填 | 说明 |
|----------|------|------|
| `scoreSpec` | 是 | 评分模板，含 tempo/timeSignature/keySignature/notes |
| `scoreSpec.notes` | 是 | 标准音符序列，每音含 pitch(如"D4")/startBeat/durationBeats |
| `scoreSpec.scoring` | 否 | 评分容差，默认 pitchToleranceCents=50, rhythmToleranceMs=120 |
| `scoreImageUrl` | 建议 | 五线谱图片（PNG/云存储），由 generate-vocal-scores.js 生成 |
| `referenceAudioUrl` | 否 | 标准音 a¹=440Hz 参考音频（WAV） |
| `maxRecordSeconds` | 否 | 最大录音时长（秒），默认 90 |
| `practiceRetries` | 否 | 练习模式可重录次数，默认 3 |
| `examMode` | 否 | 题目级：true 则隐藏实时音高线、关闭对照旋律 |

### scoreSpec.notes 音高命名

采用 **科学音高记谱法**：
- C4 = 中央 C（MIDI 60）
- 音域 b–e² → B3(59) 至 E5(76)
- 支持升降号：C#4、Eb4 等

### 导入注意事项

- 视唱题不建议从 Excel 批量导入（结构复杂），用 JSON 直接录入
- scoreSpec.notes 最少 8 个音，确保评分有意义
- 建议每题含 8–16 小节，与省统考要求一致
