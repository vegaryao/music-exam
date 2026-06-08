# 视唱题库本地素材

将 **五线谱 PNG** 与 **MIDI** 放在本目录（如 `1.png` + `1.mid` … `40.png` + `40.mid`）。

批量生成 `metadata.json`（自动读 MIDI 调号/拍号）：

```powershell
npm run gen:vocal-meta
# 或指定数量: node tools/gen-vocal-metadata.js 40
```

然后运行导入：

```powershell
cd E:\porject\ppt2
npm run import:vocal
```

## metadata.json 示例

```json
[
  {
    "id": "VOC-GD-0101",
    "topicId": "vocal_key_1flat",
    "difficulty": 3,
    "stem": "F大调综合视唱练习，4/4拍，含八分音符与附点节奏",
    "midiFile": "data/vocal/1.mid",
    "imageFile": "data/vocal/1.png",
    "analysis": "F大调，注意Bb4降号音准。",
    "maxRecordSeconds": 60,
    "practiceRetries": 3,
    "examMode": false,
    "tempo": 60
  }
]
```

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | ✓ | 题目唯一 ID |
| `topicId` | ✓ | 考点（见 `docs/topic-tree-vocal.json`） |
| `stem` | ✓ | 题干 |
| `midiFile` | ✓ | MIDI 路径（相对项目根） |
| `imageFile` | 建议 | 五线谱 PNG，导入时自动上传云存储 |
| `tempo` / `key` / `meter` | 否 | 覆盖 MIDI 内嵌元数据 |
| `scoring` | 否 | 覆盖默认容差 |

## 云函数导入（分两阶段，避免请求超限）

`npm run import:vocal` 后，在 **云函数测试**（非数据库导入）按序粘贴：

1. `vocal-lite-batch-*.json` — 题目 + scoreSpec（无图，~70KB/批）
2. `vocal-asset-batch-*.json` — 谱面 PNG（3 张/批，~220KB/批）
3. `vocal-papers-import.json` — 试卷

勿用旧的 `vocal-import-batch-*.json`（含大量 base64，会触发 SignatureFailure）。

## 批量加题

1. 新增 PNG + MIDI
2. 更新 `metadata.json` 或 `npm run gen:vocal-meta`
3. `npm run import:vocal` 重新生成 lite/asset 分批文件
