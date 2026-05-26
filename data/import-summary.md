# 题库导入报告

- **源文件**：`data/*.xlsx`（广东音乐联考视唱练耳乐理训练社）
- **导入时间**：2026-05-26
- **题量**：300
- **题型**：全部为单选 `single_choice`
- **考点分布**（各 50 题）：

| topicId | 显示名 |
|---------|--------|
| interval | 音程识别 |
| chord | 和弦识别 |
| scale | 调式调性 |
| rhythm | 节拍节奏 |
| clef | 记谱法 |
| form | 综合题 |

- **输出**：`data/questions.json`（题目 id 格式 `TY-GD-1` … `TY-GD-300`）
- **下一步**：微信云开发控制台 → 数据库 `questions` → 导入该 JSON（或写云函数批量写入）

重新导入命令：

```powershell
cd E:\porject\ppt2
node tools/import-questions.js (Get-ChildItem data\*.xlsx).FullName -o data/questions.json
```
