# 广东音乐高考 · 视唱练耳乐理答题小程序

机构版微信小程序。Phase 1 **乐理**已内测；Phase 2 练耳**暂停**；当前开发 **Phase 3 视唱**（谱面 + 录音 + 自动评分已调通）。

## 技术栈

| 层 | 选型 | 说明 |
|----|------|------|
| 客户端 | 微信小程序原生 | 目录 `miniprogram/`，不用 uni-app（首期） |
| 后端 | 微信云开发（推荐）或自建 Node | 首期可用云函数 + 云数据库 |
| 题库 | JSON + Excel 导入 | 见 `docs/question-bank-schema.md` |
| 工具 | Node + xlsx | `tools/import-questions.js` |

## 目录约定

```
miniprogram/          # 小程序前端
  app.js|json|wxss
  pages/              # 页面
  components/         # 可复用组件
  utils/              # 请求、鉴权、常量
  services/           # 业务 API 封装
cloudfunctions/       # 云函数（若用云开发）
tools/                # 题库导入等脚本
data/                 # 本地样例题库（开发用，勿提交大文件）
docs/                 # 产品与接口文档
tasks/                # 分阶段任务清单（Claude Code 按此执行）
```

## 角色与权限

- **学生**：绑定机构 + 班级；刷题、模考、错题本、看自己的统计
- **教师**：管理所辖班级；布置作业/模考；查看班级考点薄弱度
- **机构管理员**：创建班级、分配教师、导入题库（或仅后台）

权限以 `role: student | teacher | admin` 区分，所有写操作经云函数校验 `orgId` / `classId`。

## 编码规范

- 使用 ES6+，小程序 API 用 `async/await` + 统一 `utils/request.js`
- 页面路径 kebab-case：`pages/theory-practice/`
- 组件名 PascalCase 目录：`components/question-card/`
- 考点 ID 与 `docs/question-bank-schema.md` 中 `topicId` 一致，便于对接半月考 Excel
- 不引入重型 UI 库；样式用 rpx，主色建议 `#1a5f4a`（可改）
- 中文注释仅写非显而易见逻辑

## 乐理题型（首期）

- `single_choice` 单选
- `multiple_choice` 多选（部分得分可二期）
- `true_false` 判断

听辨、记谱题型属 Phase 2（暂停）。视唱自动评分见 `docs/phase-3-scoring.md`（音准+节奏，参考全民K歌）。

## 环境与配置

- `miniprogram/config/env.js`：`cloudEnvId`、`apiBase`（自建时）
- 敏感配置不进仓库；用 `project.private.config.json`（已 gitignore）

## 协作方式

1. Phase 1 已完成见 `tasks/phase-1-mvp.md`
2. **Phase 3 视唱**按 `tasks/phase-3-plan.md` 执行
3. Phase 2 练耳暂停，勿在主项目实现 `ear_training`
4. 大改前先读 `docs/PLAN.md` 与 `docs/api-contract.md`
5. 乐理题库：Excel → `node tools/import-questions.js` → 云库 `questions`
6. Cursor 负责架构与任务文档；Claude Code 负责实现；冲突时以 `docs/` 为准

## 禁止

- 不要宣称「官方真题」除非有授权
- 不要把完整题库 commit 到公开仓库（大文件走云存储）
- 视唱 **必须** 做音准+节奏自动评分（见 `docs/phase-3-scoring.md`）；**禁止**宣称等同省统考官方评分

## Phase 3 视唱评分管道

```
客户端录音 → PCM帧收集 → 拼装WAV → 上传云存储
  → vocal-score云函数: downloadFile → decodeAudio → downsample(11025Hz)
  → YIN基频估计 → Note切分 → 八度纠偏 → DTW对齐 → 评分(pitch:60% + rhythm:40%)
  → 写入attempts集合 → 返回autoScore
  → 客户端展示总分/等级/逐音对比竖条图
```

### 评分云函数 (`cloudfunctions/vocal-score/`)

| 模块 | 文件 | 职责 |
|------|------|------|
| 入口 | `index.js` | 步骤编排 + 八度纠偏 `correctOctave()` |
| 音频解码 | `lib/audio-decoder.js` | 自动检测 WAV/MP3，WASM + JS降级 |
| WAV解析 | `lib/wav.js` | parseWav + downsample，含边界保护 |
| 基频估计 | `lib/yin.js` | YIN算法，MIN_F0=80Hz, hop=32ms |
| 音符切分 | `lib/note-segment.js` | 浊音帧聚合，80ms最短音 |
| DTW对齐 | `lib/dtw.js` | 音高+时间联合距离 |
| 评分 | `lib/scorer.js` | 音准容差50音分，节奏比较时值比率 |

### 关键参数

- 录音采样率 11025Hz（兼顾质量与文件大小，适配免费版3秒超时）
- YIN frameSize ~46ms, hopSize 32ms
- 下采样目标 11025Hz
- 音准权重 60%，节奏权重 40%
- DTW 距离 = pitchCents/100 + timeDiff/200，八度错误 +10 惩罚

## 参考考纲

广东省音乐类专业省统考：Phase 1 乐理见 `docs/topic-tree.json`；Phase 3 视唱见 `docs/topic-tree-vocal.json`。

## 踩坑记录（Phase 1 实战经验）

### 1. 组件 WXML 编译缓存 bug

**现象**：修改组件 `.wxml` / `.wxss` 文件后，微信开发者工具编译不生效，页面级 WXML 修改正常。
**根因**：开发者工具对组件的编译缓存机制有缺陷，组件文件变更不触发重新编译。
**解决**：把组件模板内联到页面 WXML 中，不再依赖 `<question-card>` 组件。**教训：MVP 阶段优先用页面内联模板，避免组件缓存问题。**

### 2. WXML 不支持 Array.indexOf()

**现象**：`{{selected.indexOf(item.key) >= 0}}` 表达式在 WXML 中始终返回 false，即使数组确实包含该元素。
**根因**：微信小程序的 WXML 数据绑定表达式受限，`Array.prototype.indexOf` 不可用。
**解决**：创建 `utils/wxs-helpers.wxs`，用 WXS 模块提供 `W.includes(arr, val)` 函数。在 WXML 顶部引入 `<wxs module="W" src="/utils/wxs-helpers.wxs" />`。
**教训：WXML 中数组/对象操作一律走 WXS，不要依赖 JS 原型方法。**

### 3. wx-server-sdk 不支持 createIndex

**现象**：`db.collection('xxx').createIndex(...)` 报错 `is not a function`。
**根因**：微信云开发的 Node SDK 没有暴露 createIndex 方法。
**解决**：索引在「云开发控制台 → 数据库 → 索引管理」手动创建，`admin-init-db` 云函数仅负责创建集合。

### 4. 字段名不一致导致静默失败

**现象**：`org-bind` 写入 `orgCode`/`classCode`，但教师端云函数查询 `orgId`/`classId`，查不到数据。
**教训**：**数据库字段名一次定好，全局搜索替换确保所有云函数和页面一致。** 当前统一为 `orgCode` / `classCode`。

### 5. question-list 排除 analysis 字段

**现象**：练习页提交后不显示解析。
**根因**：`question-list` 云函数用 `.field()` 只返回 `id/type/topicId/stem/options/score`，排除了 `analysis`。但 `practice-submit` 返回解析存在 `answerMap` 中。
**解决**：练习页 WXML 从 `answerMap[qid].analysis` 读取解析，而不是 `question.analysis`。

### 6. attempt-submit 不查重写入错题本

**现象**：同一题答错多次，错题本出现重复条目。
**根因**：`practice-submit` 写入前会查重，但 `attempt-submit`（模考交卷）直接 `add`。
**解决**：`attempt-submit` 写入前先 `where({ openid, questionId }).get()` 检查是否存在。`wrongbook-list` 也加入按 questionId 去重 + 清理旧重复记录。

### 7. Promise.all 单题失败导致整批中断

**现象**：错题合集练习加载失败，显示"暂无错题"。
**根因**：`Promise.all` 中任何一个 `question-get` 调用 reject，整个 Promise 失败。
**解决**：改用 `for...of` 循环 + 单题 `try/catch`，单个失败不影响其他。

### 8. 云数据库导入必须 JSON Lines + .json 后缀

**现象**：导入 `questions.json`（数组格式 `[...]`）报错"导入数据格式不正确"，`.jsonl` 后缀报错"only support .json or .csv"。
**解决**：格式必须是 **JSON Lines（每行一个 JSON 对象，无外层数组）**，文件扩展名必须是 `.json`。

### 9. tabBar 页面必须用 switchTab 跳转

**现象**：首页 `<navigator>` 或 `wx.navigateTo` 跳 tabBar 页面（如练习页）无反应。
**根因**：微信小程序中 tabBar 页面不能用 `navigateTo`，必须用 `wx.switchTab` 或 `<navigator open-type="switchTab">`。
**教训**：跳转前确认目标页面是否在 tabBar 中注册。

### 10. lazyCodeLoading 导致 WXML 找不到

**现象**：`app.json` 中 `lazyCodeLoading: "requiredComponents"` 导致 WXML 文件找不到、页面白屏。
**解决**：移除 `lazyCodeLoading` 配置项，该特性在部分基础库版本有 bug。

### 11. 云部署前置条件

- 部署云函数前，必须右键 `cloudfunctions/` 根目录选择云环境
- 数据库集合需要先在控制台手动创建，云函数无法凭空建集合
- `.gitignore` 必须排除 `project.private.config.json` 和完整题库文件

## 踩坑记录（Phase 3 视唱实战经验）

### 12. Windows 微信 RecorderManager 输出 WebM 而非 WAV

**现象**：`format: 'wav'` 设置后，Windows 客户端实际输出 WebM+Opus 格式，文件头为 `1a45dfa3`（EBML）。
**根因**：Windows 版微信的录音实现不受 `format` 参数控制，始终输出 WebM。
**解决**：录音时通过 `onFrameRecorded` 收集原始 PCM 帧，录音结束后客户端自主拼装 WAV 头（44字节）+ PCM 数据写入本地文件。**教训：不要信任跨平台 RecorderManager 的 format 参数，PCM 帧拼装是最可靠的方式。**

### 13. parseWav data chunk 边界越界

**现象**：`RangeError: offset is out of range. Received 2975926, max 2975924`。
**根因**：客户端拼装 WAV 时 dataSize 计算多出 44 字节（等于整个文件大小），导致解析时 `readInt16LE` 读到 buffer 外。
**解决**：`parseWav` 中加 `maxDataSize = bufLen - dataOffset` 截断；chunk 循环中防 chunkSize 越界提前 break；data chunk 特殊处理（先记录 dataOffset 再跳出，不做越界检查）。**教训：所有二进制解析必须加边界保护，不能信任文件头中的 size 字段。**

### 14. 免费版云函数 3 秒硬超时

**现象**：所有步骤日志都打印了（包括 `db:ok`），但仍报 `Invoking task timed out after 3 seconds`。
**根因**：微信云开发免费版云函数硬限制 3 秒，`config.json` 中 `timeout` 不生效。下载 3MB WAV 文件就耗时 ~2.5 秒。
**解决**：逐步降录音采样率 44100→22050→11025（文件从 3MB→0.75MB），YIN 跳步 12ms→32ms（帧数减半），parseWav 用 Int16Array 视图替代逐次 readInt16LE。最终总耗时 ~2 秒。**教训：免费版云函数不适合大文件 I/O + 重计算，需要激进优化。考虑后续迁移到付费版或自建服务器。**

### 15. 男声八度偏低（YIN 倍周期错误）

**现象**：男声演唱音准评分为 0，实际演唱正确但 YIN 检测到的 F0 低一个八度。
**根因**：`MIN_F0=60Hz` 太低，YIN 算法可能在真声的倍周期（2×真实周期 = 半频）处找到更深的谷值，从而锁在低八度上。
**解决**：1) `MIN_F0` 提升到 80Hz；2) 在评分管道中新增 `correctOctave()` 函数，计算用户音符与标准音符的中位差，若偏差在 -900~-1500 音分则整体上移 12 半音。**教训：基频检测的 MIN_F0 要匹配目标人声范围（男声 80-400Hz，女声 160-900Hz），并加入语义级纠偏作为兜底。**

### 16. 节奏评分不能用绝对时间差

**现象**：用户演唱速度和标准节拍器不完全一致，导致所有音符的节奏分都被扣。
**根因**：`scorer.js` 原用 `userNote.startMs - refNote.startMs` 的绝对起始时间差判节奏，DTW 对齐的是序列而非绝对时间轴。
**解决**：改为比较音符时值比率 `(userDur / refDur)`，转为等效时长偏差后沿用原评分公式。偏差方向从"偏早/偏晚"改为"偏长/偏短"。**教训：节奏评估应基于相对时值而非绝对时间，除非用户被要求跟随节拍器。**

### 17. requestAnimationFrame 在小程序中不可用

**现象**：`ReferenceError: requestAnimationFrame is not a function`。
**根因**：`requestAnimationFrame` 是浏览器 API，微信小程序不支持。
**解决**：用 `setTimeout(() => this._draw(), 16)` 替代 `requestAnimationFrame`，`clearTimeout` 替代 `cancelAnimationFrame`。

### 18. 云存储图片客户端无权限直接访问

**现象**：`STORAGE_EXCEED_AUTHORITY`，客户端用 `wx.cloud.getTempFileURL` 访问云存储图片失败。
**根因**：通过云开发控制台上传的文件没有客户端访问权限。
**解决**：创建 `storage-get-url` 云函数，服务端调用 `cloud.getTempFileURL` 获取临时链接返回客户端。**教训：云存储文件访问权限分客户端/服务端，控制台上传的文件需走服务端代理。**

### 19. RecorderManager encodeBitRate 范围随采样率变化

**现象**：`invalid encodeBitRate "192000"` → 改为 96000 又报 `should be greater than 16000 and less than 48000`。
**根因**：WeChat RecorderManager 的 `encodeBitRate` 有效范围随 `sampleRate` 而变：44100Hz 时是 32000~128000，11025Hz 时是 16000~48000。
**解决**：11025Hz 采样率对应 `encodeBitRate: 32000`。**教训：encodeBitRate 不是固定范围，降低采样率时需同步调整。**
