# 广东音乐高考 · 视唱练耳乐理答题小程序

机构版微信小程序。Phase 1 **乐理**已内测；Phase 2 **练耳**开发中；Phase 3 **视唱**已上线。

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

听辨、记谱题型属 Phase 2（开发中）。视唱自动评分见 `docs/phase-3-scoring.md`（音准+节奏，参考全民K歌）。

## 环境与配置

- `miniprogram/config/env.js`：`cloudEnvId`、`apiBase`（自建时）
- 敏感配置不进仓库；用 `project.private.config.json`（已 gitignore）

## 协作方式

1. Phase 1 已完成见 `tasks/phase-1-mvp.md`
2. **Phase 3 视唱**已上线，按 `tasks/phase-3-plan.md` 执行
3. **Phase 2 练耳**开发中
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
  → vocal-score云函数: downloadFile → decodeAudio → 22050Hz（付费版）
  → YIN基频估计 → [F0后处理: 中值滤波+帧级八度纠错] → Note切分
  → 全局八度纠偏 → DTW对齐 → 评分(pitch:60% + rhythm:40%)
  → 写入attempts集合 → 返回autoScore
  → 客户端展示总分/等级/钢琴卷帘对比图
```

### 评分云函数 (`cloudfunctions/vocal-score/`)

| 模块 | 文件 | 职责 |
|------|------|------|
| 入口 | `index.js` | 步骤编排 + 全局八度纠偏 `correctOctave()` |
| 音频解码 | `lib/audio-decoder.js` | 自动检测 WAV/MP3，WASM + JS降级 |
| WAV解析 | `lib/wav.js` | parseWav + downsample，含边界保护 |
| 基频估计 | `lib/yin.js` | YIN算法，MIN_F0=80Hz, hop=32ms |
| **F0后处理** | **`lib/f0-post.js`** | **中值滤波(5帧) + 帧级八度纠错(邻域检测±12半音跳变)** |
| 音符切分 | `lib/note-segment.js` | 浊音帧聚合，80ms最短音 |
| DTW对齐 | `lib/dtw.js` | 音高+时间联合距离，可配权重 |
| 评分 | `lib/scorer.js` | v2.0 音准+节奏(起音+时值双指标)，coverage扣分，全参数可配 |

### 前端组件

| 组件 | 路径 | 功能 |
|------|------|------|
| vocal-recorder | `components/vocal-recorder/` | 录音控制，含预备拍+节拍器 |
| vocal-pitch-bar | `components/vocal-pitch-bar/` | 实时音高条 F3-A5（**已从练习页移除**，组件保留备用） |
| **vocal-piano-roll** | `components/vocal-piano-roll/` | Canvas MIDI钢琴卷帘，双Canvas（固定音名标签+可滚动内容），音块对比 |
| **vocal-score-result** | `components/vocal-score-result/` | 视唱评分结果展示（总分、等级、维度分、钢琴卷帘、操作按钮），练习页与教师回放页复用 |
| score-view | `components/score-view/` | 五线谱渲染 |

### 节拍器

`utils/metronome.js`：WebAudio 合成节拍器，支持预备拍（countIn）+ 录制中持续节拍。强拍 880Hz/弱拍 1200Hz 短促 click 音。

### 关键参数

- 录音采样率 22050Hz（付费版，平衡质量与文件大小）
- YIN frameSize ~46ms, hopSize 23ms
- 无需下采样（录音即目标采样率）
- 音准权重 60%，节奏权重 40%（可通过 `scoreSpec.scoring` 配置）
- 音准默认容差 35 音分（v2 收紧），扣分斜率 2分/音分
- 节奏分 = onsetWeight × 起音分 + (1-onsetWeight) × 时值分
- 节奏默认容差：起音 200ms / 时值 250ms / 扣分斜率 0.33/ms
- coverage 完整度扣分（可关闭 `coveragePenalty: false`）
- DTW 距离 = dtwPitchWeight × pitchCents/100 + dtwTimeWeight × timeDiff/200
- 可视音域：F3(53) ~ A5(81)
- 评分版本 `scoringVersion: "2.0"`
- 练习速度可调（BPM 数字输入，30-200），变速评分由云函数按 practiceTempo 重算参考时间线

## 视唱题库

| 项目 | 内容 |
|------|------|
| 题目数 | 108 题（VOC-GD-0101 ~ 0208） |
| 调性分布 | F大调 20 题 + G大调 20 题 |
| 难度 | 全部 L1（基础），♩=60，8-10 小节 |
| 素材 | 每题配 MIDI（scoreSpec.notes 来源）+ PNG 谱面图 |
| 试卷 | PAPER-VOCAL-DEMO（4 题抽选） |
| 导入方式 | `admin-import-questions` 云函数，分 40 批单张上传谱面图 |

生成工具：`tools/import-vocal-questions.js` + `tools/gen-vocal-metadata.js`
元数据：`data/vocal/metadata.json`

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

### 20. vocal-pitch-bar 音高轴方向要匹配直觉

**现象**：实时音高条左侧标签从上往下读高→低（与钢琴卷帘一致），用户反馈"反了"。
**根因**：钢琴卷帘类视图高音在上是标准；但实时滚动的音高条（上下范围固定），从上往下低→高（瀑布图方向）更符合演唱直觉。
**解决**：`_midiToY` 改用 `ratio * h` 映射（低音在上，高音在下），从左到右读标签自上而下为 F3→A5。**教训：实时跟随类视图与静态对比图的 Y 轴约定可以不同，优先匹配用户直觉而非统一标准。**

### 21. Canvas 组件需在 attached 延迟获取 node

**现象**：`createSelectorQuery().select('#canvas').fields({ node: true })` 返回 null。
**根因**：组件 `attached` 生命周期时 Canvas 节点可能尚未挂载。
**解决**：`fields().exec()` 回调中判断 `!res[0].node` 时 `setTimeout(() => this._initCanvas(), 200)` 重试。**教训：Canvas 2D API 节点获取有竞态，必须做降级重试。**

### 22. scorer v2 节奏=起音+时值双指标

**现象**：原节奏分只用 DTW 对齐后的时值比率，抢拍/拖拍惩罚弱。
**根因**：`scorer.js` v1 的 `rhythmErrorMs` 基于 DTW 对齐的序列位置而非绝对起音差。
**解决**：v2.0 改为 `rhythmScore = onsetWeight × onsetPoints + (1-onsetWeight) × durPoints`，onset 经全局 tempoScale 校正。**教训：节奏评估必须同时看"是否在拍子上"（起音差）和"唱了多久"（时值差）。**

### 23. scroll-view 不设高度导致 Canvas 纵向被裁剪

**现象**：钢琴卷帘和音高曲线的 `scroll-view` 内 Canvas 高度 ~600px，但实际只显示一小截。
**根因**：`scroll-view` 没有显式 `height`，不会自动撑开到子元素高度，默认高度可能只有视口高度。
**解决**：`<scroll-view style="height: {{canvasHeight}}px;">`，让容器高度匹配 Canvas。**教训：scroll-view 必须显式指定高度，不能依赖内容撑开。**

### 24. 双 Canvas 冻结标签实现固定列

**现象**：钢琴卷帘横向滚动时左侧音名标签跟着跑。
**根因**：单 Canvas 方案下所有内容都在滚动区内。
**解决**：主 Canvas 画网格+音块（scroll-view 内），标签 Canvas 绝对定位覆盖左侧（`position: absolute; z-index: 2`），白色背景遮住主 Canvas 的空白区。**两个 Canvas 查询必须合并到一个 `createSelectorQuery` 中，否则异步回调时序不一致导致标签 Canvas 未就绪。****教训：多 Canvas 叠加方案必须同步初始化，异步分离会导致绘制时序错乱。**

### 25. vocal-pitch-bar Y 轴方向：实时跟随 vs 静态对比

**现象**：静态钢琴卷帘高音在上（标准），但实时音高条用同样方向用户不适应。
**根因**：实时滚动的音高条（上下固定范围）更像瀑布图，低音在上/高音在下更符合从上往下读的直觉。
**解决**：`_midiToY` 改用 `ratio * h` 映射，标签从上往下读 F3→A5。**教训：实时跟随类视图与静态对比图可以有不同的 Y 轴约定。**

### 26. 评分结果组件抽离与多页复用

**现象**：练习页和教师回放页各自内联评分结果 UI（分数头、维度条、总结文字、钢琴卷帘），样式重复两套（`.dimension-scores` vs `.detail-scores`）。
**解决**：抽离 `vocal-score-result` 组件，`compact` 模式适配教师端嵌入式展示，`showPianoRoll`/`showActions` 控制可选区块。组件内部注册 `vocal-piano-roll` 子组件，两页各只需 ~6 行标签。
**教训：UI 复用的粒度是"业务区块"而非"基础控件"——评分结果这种跨页面业务语义一致的区块天然适合组件化。**

### 27. 云函数测试面板 base64 图片输入超限

**现象**：`admin-import-questions` 导入谱面图时报 `InternalError`，每批 2 张 base64 PNG 约 137KB。
**根因**：云函数测试面板对输入 JSON 有隐式大小限制（约 100KB），超过后报内部错误而非明确超限提示。
**解决**：将 ASSET_BATCH_SIZE 从 2 降为 1，每批 ~70KB 顺利通过。40 张图分 40 次导入。**教训：云函数测试面板不是 API 网关，base64 大文件应走云存储直传或分批更细。**

### 28. 实时音高条在视唱练习中并非必要

**现象**：vocal-pitch-bar 在录音时显示实时音高条，但视唱练习用户关注的是唱完后的评分结果而非录音中的实时反馈。
**决策**：从练习页移除该组件，保留在组件目录备用。同时移除 `enablePitch`、`bind:pitch`、`onPitch` 及所有 `selectComponent('#pitchBar')` 调用。
**教训：非核心实时反馈可能分散注意力——视唱场景下，录音±节拍器已足够，评分结果才是用户焦点。**

### 29. 变速评分：传 practiceTempo 而非 tempoScale

**现象**：练习页支持调速后，评分需感知用户练习速度，否则节奏分全扣。
**设计决策**：不传比率传绝对值 `practiceTempo`，云函数用 `{ ...scoreSpec, tempo: practiceTempo }` 重算参考时间线。DTW 对齐和 scorer 逻辑零改动。**教训：调整参考基准比修改评分公式更简单——让用户数据和参考数据在同一坐标系下，后续一切自然成立。**

### 30. 付费版解除 3 秒限制后的优化

**现象**：升级付费版后，云函数不再受 3 秒硬超时约束。
**优化**：录音采样率 11025→22050Hz，编码比特率 32000→64000，YIN hopSize 32→23ms。文件大一倍但云函数超时从 3s→60s 完全覆盖。22050Hz 是甜点——44100Hz 收益递减且文件偏大。下采样步骤实际被跳过（录音即目标采样率）。**教训：免费版的激进降采样策略在付费版可安全回退，优先提升采样率而非增加算法复杂度。**

### 31. X/8 拍 MIDI tick 转 scoreSpec 需 beatScale

**现象**：3/8、6/8 拍的 MIDI 转 scoreSpec 后，`startBeat` 数值仅为预期的一半，导致参考时长显示过短（如 16 小节 3/8 只显示 6s）。
**根因**：MIDI 文件 tick 始终以四分音符为单位（与拍号无关），而 X/8 拍的"拍"是八分音符。`toScoreSpec` 中 `startBeat = n.startTick / ppq` 得到的是四分音符拍数，对 3/8 来说一个八分音符 = 0.5 个四分音符。
**解决**：`beatScale = denom / 4`（3/8→2，6/8→2，4/4→1），`startBeat = (n.startTick / ppq) * beatScale`，使 `startBeat` 以拍号分母音符为单位。**教训：MIDI 的时间单位为四分音符 tick，与拍号无关——必须根据 denom 做单位换算。batch 数据变更后需重新导入数据库以覆盖旧 scoreSpec。**

### 32. X/8 拍参考时长与节拍器速度分离

**现象**：beatScale 修复后 3/8 拍参考时长翻倍（如 tempo=60 时 48s），但用户希望时长再翻一倍（48s→96s），而且节拍器速度要和参考时长使用不同的速度。
**根因**：X/8 拍有"原始速度"和"节拍器速度"两个概念——scoreSpec.tempo=60 是八分音符速度，但节拍器显示 120 BPM（2x）。`beatMs = 60000 / tempo` 直接用哪个 tempo 决定时长。
**解决**：参考时长用原始速度 `q.scoreSpec.tempo`（60）计算得到 48s；节拍器仍用 `displayTempo`（120）运行。客户端 `loadQuestionDetail` 直接用 `scoreSpecToRefNotes(q.scoreSpec)` 而非 effectiveSpec，`onTempoBlur` 中 X/8 拍 `refTempo = val / 2`。**教训：X/8 拍存在两套速度坐标系——显示速度（节拍器）和参考速度（时长计算），两者需明确分离，不能混用。**

### 33. X/8 拍云函数评分的双坐标系对齐

**现象**：云函数中 refNotes 用原始速度（60），userNotes 是用户按节拍器（120）演唱的实际时间，两者时间尺度差一倍，DTW 对齐和节奏评分全部错乱。
**根因**：用户实际演唱速度 = 节拍器速度（120 BPM），但参考音符用原始速度（60 BPM）展开，时间轴差 2 倍。
**解决**：云函数中 X/8 拍 `refTempo = displayTempo / 2` 计算参考，同时将 `userNotes` 的 `startMs/endMs/durationMs` 按 `tempoScale = displayTempo / refTempo` 等比缩放到参考坐标系。DTW 和 scorer 逻辑零改动。**教训：多坐标系场景下，让用户数据和参考数据通过等比缩放进入同一坐标系，比修改评分公式更简单可靠。**

### 34. Canvas 最大宽度限制导致渲染失败

**现象**：换慢速（如 60 BPM）后评分正常但钢琴卷帘（MIDI 视图）不显示，"加载对比图…" 一直转圈。默认速度（120 BPM）正常。
**根因**：微信小程序 Canvas 2D 有隐式宽度上限约 4096px，超过后 Canvas 节点不渲染。参考时长翻倍后：96s × 0.08px/ms = 7,756px 远超限制。
**解决**：`vocal-piano-roll` 组件中 `PX_PER_MS` 从固定常量改为动态缩放。当 `totalMs * 0.08 > 内容区最大宽度` 时，自动压缩时间轴比例：`pxPerMs = contentMaxW / totalMs`，Canvas 宽度始终 ≤ 3500px。**教训：Canvas 在不同设备上有尺寸上限（iOS ~4096px，Android 更低），长时长内容必须做动态缩放，不能硬编码 px/ms。**

### 35. 回归测试脚手架的设计原则

**现象**：X/8 拍和 4/4 拍共用同一套评分管线，但之前的回归测试只有 4/4 用例，X/8 变速问题未被覆盖。
**设计**：创建 `data/vocal-golden/manifest.json` 回归测试清单，支持 `generate: perfect/offkey/silent` 或 `wavFile` 两种 WAV 来源，每个用例配置 `expected` 断言区间。`tools/test-vocal-score.js` 自动读取并逐项执行。**教训：评分算法变更后必须同时测试 4/4 和 X/8 两类拍号，尤其是变速场景——两类拍号的 tempoScale 逻辑路径不同，一个回归通过不代表另一个正确。**

## 踩坑记录（Phase 1 题库维护实战）

### 36. Excel 红色/黄色标记驱动批量修正

**现象**：题库 Excel 中用户用红色标记要删除的行、黄色标记修改过的单元格，需批量处理 7 个工作表共 63 行红色删除 + 若干黄色修改保留。
**方案**：用 openpyxl 遍历所有工作表的 `cell.fill.start_color.rgb` 检测填充色，`FFFF0000` 为红色行加入删除列表，`FFFFFF00` 为黄色行记录到 `_r.txt` 人工确认。**关键：`ws.iter_rows(min_row=2)` 必须遍历所有 sheet（`wb.worksheets`），不能只处理 `wb.active`。**
**教训：openpyxl 的 fill 检测在不同 Excel 版本间可能不一致（有的返回索引色、有的返回 RGB），优先用 `start_color.rgb` 并做字符串包含判断（`'FF0000' in rgb`）。**

### 37. ABCD 选项顺序批量修正

**现象**：题库 Excel 中选项列顺序被打乱（如 A 列内容到了 C 列），需要把标签和内容整体移回正确位置，但标签内容保持跟随。
**方案**：Python 读取 A~D 四列内容 → 检测标签前缀（A. / B. / C. / D.）→ 若位置不对（如 B 列内容以 "C." 开头）则按标签重排。非 ABCD 标签的文本（如题目 stem）所在行跳过。遍历所有 worksheet。
**教训：选项标签是"身份"而非"位置"——重排逻辑应以标签内容匹配为主，而非假设列位置对应。**

### 38. CloudBase CLI 部署交互确认无 `--yes` 标志

**现象**：`npx cloudbase fn deploy --force` 仍弹出交互式确认"是否使用默认配置?"，无法在脚本中全自动。
**解决**：用 `{ echo y; echo y; } | npx cloudbase fn deploy <name>` 管道应答两个确认提示。**教训：微信 CloudBase CLI 的 `--force` 只跳过部分确认，不是完整的非交互模式。**

### 39. 云函数 timeout 需两处配置

**现象**：`admin-clear-questions` 批量删除超时（15s），但 config.json 已设 timeout: 60。
**根因**：`cloudbaserc.json` 中的 `functions[].timeout` 和 `config.json` 中的 `timeout` 是两层配置，CLI 部署时以 cloudbaserc.json 为准覆盖 config.json。漏改 cloudbaserc.json → 实际 timeout 仍为默认 15s。
**解决**：两处都改为 60 秒。cloudbaserc.json 中给 `admin-clear-questions` 和 `admin-import-questions` 添加 `timeout: 60` 条目。
**教训：云函数配置有两层——cloudbaserc.json（部署清单）和 config.json（函数本地配置），修改 timeout 必须两边同步。**

### 40. 批量删除云函数设计：keepPrefixes 数组

**现象**：乐理题（TY-GD-*）需全部删除，但要保留视唱（VOC-GD-*）和练耳（EAR-GD-*）。原 `keepPrefix` 只支持单个字符串。
**解决**：扩展 `admin-clear-questions` 入参：`keepPrefixes: string[]`，与 `keepPrefix` 合并为 `prefixes` 数组做过滤。保留向下兼容（`keepPrefix` 单字符串仍可用）。
**教训：删除类云函数的"保留条件"用数组而非单值——题库前缀种类会随 Phase 增加，单值设计必然返工。**

### 41. 逐条删除 vs 批量删除的性能权衡

**现象**：514 道乐理题逐条 `.doc(id).remove()`，每次调用一次数据库 API，15 秒内删不完。
**根因**：微信云 SDK 没有 `where({ id: _.in([...]) }).remove()` 批量删除能力。
**解决**：timeout 提升到 60 秒后足够逐条删除。另外分两次执行降低风险：先 dryRun 确认范围，再执行实际删除。
**教训：云数据库批量操作受 SDK 能力限制，大批量时优先提升 timeout 而非寻找 SDK 不支持的功能。**

### 42. 考点树 JSON/JS 双文件同步

**现象**：前端乐理考点树存在两个文件——`topic-tree.json`（数据源）和 `topic-tree.js`（CommonJS 导出），修改需同步。
**解决**：删除综合题后同时更新两个文件。**教训：同一数据的多份副本必须在每次修改后全量同步，最好有构建脚本统一生成。**

### 43. Python 控制台中文乱码

**现象**：Windows 下 Python `print()` 输出中文在终端显示乱码，影响 Excel 处理结果的即时查看。
**解决**：将结果写入 UTF-8 文件（`_r.txt`），再用 Read 工具或编辑器查看。**教训：Windows + Python + 中文输出是不可靠组合，调试信息走文件输出更稳定。**

### 44. storage-get-url 云函数 API 变更需同步所有调用方

**现象**：`storage-get-url` 云函数从 `{ fileID }` 单文件改为同时支持 `{ fileList }` 数组后，响应格式从 `{ data: { tempFileURL } }` 变为 `{ data: { files: [{ fileID, tempFileURL }] } }`。`score-view.js` 和 `ear-training-practice.js` 仍用旧格式解析，导致 `body.data.tempFileURL` 为 undefined，图片加载失败。
**解决**：所有调用方统一做新旧兼容——优先取 `files[0].tempFileURL`，降级取 `tempFileURL`。`callCloud` 工具函数返回 `body.data`（即 `{ files: [...] }`），调用方需感知这一层包装。
**教训：云函数 API 响应格式变更时，必须全局搜索所有调用方同步更新——`score-view`、`ear-training-practice`、`exam-result` 三个调用方可能用不同的方式解析响应（直接 `wx.cloud.callFunction` vs `callCloud` 封装），逐一套件验证。**

### 45. 练耳图片已含题目无需重复显示 stem

**现象**：练耳题的谱面图片（PNG）已经包含了完整的题目文字，练习页和答案页却还显示了 `stem` 文本，造成信息重复。
**解决**：练习页和答案页对所有练耳题隐藏 `stem`，用 `subject` 而非 `type` 判断：`wx:if="{{item.subject !== 'ear_training'}}"`。因为练耳有两种题型（`fill_blank` 和 `single_choice`），按 `type` 过滤会遗漏。乐理题不受影响。
**教训：练耳题的信息载体是谱面图片+音频，不需要文字题干。过滤条件应基于 `subject`（学科）而非 `type`（题型），因为同一学科可能有多种题型。**

### 46. 练耳填空/选择答题模式约定

**现象**：练耳填空题误将答案拆成逐字母数组（如 `["M","T","R","J","L"]`），导致 WXML 渲染出 5 个独立输入框，与用户预期的一个空填多个字母的模式不符。
**正确模式**：
- **填空题 (`fill_blank`)**：整个答案为一个输入框，用户在一个空里连续输入所有字母。answer 格式：`["MTRJL"]`（单元素数组）。
- **选择题 (`single_choice`)**：标准 A/B/C/D 选项，用户点击选择。answer 格式：`["A"]`。
**教训：练耳题型的信息输入模式与乐理不同——填空题不是逐空拆分，而是一个空填完整音名序列。导入题库时 answer 数组始终为单元素。后续所有填空题（音程 2 音名、和弦 3 音名、单音 5 音名等）统一只用一个输入框，不按音数拆分多空。**

### 47. iOS 静音模式导致音频无声

**现象**：真机调试时，手机静音开关打开后，练耳音频播放和视唱标准音（WebAudio 合成）均无声。
**根因**：微信默认遵守系统静音开关，`InnerAudioContext` 和 `WebAudioContext` 在静音模式下不发声。
**解决**：
- `app.js` 启动时全局设置 `wx.setInnerAudioOption({ obeyMuteSwitch: false, mixWithOther: true })`，影响所有 `InnerAudioContext`
- `wx.createWebAudioContext({ obeyMuteSwitch: false })` 用于节拍器（`metronome.js`）和标准音（`vocal-practice.js`）
**教训：音频类功能必须显式设置 `obeyMuteSwitch: false`，否则 iOS 静音模式会导致全部音频播放失效。此设置要求基础库 ≥2.3.0（InnerAudio）/ ≥3.0.0（WebAudio），低版本优雅忽略。**

### 48. 免费版云函数 3 秒超时的查询优化策略

**现象**：`stats-user-profile` 云函数在免费版（3 秒硬超时）下始终超时，5 次顺序数据库查询（users→wrong_book→attempts→questions→topic-tree）耗尽了时间配额。
**根因**：每次 `db.collection().where().get()` 都是独立的网络往返，5 次串行 = 5 次 RTT，加上 where 条件复杂（`_.and` + `_.or` 可能被 SDK 静默忽略）。
**解决**：1) where 条件简化，不加多余的 orderBy/field 过滤；2) 不相关的查询用 `Promise.all` 并行发出；3) 数据拆分逻辑搬到 JS 层（如按 subject 分 theory/ear_training/vocal），减少数据库查询次数；4) 所有查询加 `.limit()` 防止扫描全表。最终从 5 次查询减为 2 次并行 + 1 次条件查询。**教训：免费版云函数的核心瓶颈是数据库 RTT 次数而非计算量——用 Promise.all 并行 + JS 层后处理替代多次串行查询。升级付费版后这些优化仍然受益（降低延迟）。**

### 49. 小程序审核：声纹信息需独立授权协议

**现象**：小程序审核不通过——视唱录音功能涉及收集、使用和存储用户声纹信息，但仅有微信系统级 `scope.record` 权限声明，没有独立的《声纹授权协议》弹窗，审核方要求明确告知收集目的、方式和用途并取得用户主动同意。

**根因**：项目中只有 `app.json → permission.scope.record.desc`（系统权限描述文字）和 `vocal-recorder._requestAuth()`（微信原生授权调用），缺少进入视唱功能前的自定义协议弹窗。声纹属于生物特征信息，微信审核对声纹信息要求独立协议，仅靠系统 `scope.record` 不足以过审。

**解决**：
1. 新建 `components/privacy-agreement/` 组件：全屏遮罩弹窗，内含《声纹授权协议》四章（收集范围、使用目的与方式、存储与安全、用户权利），用户点击"同意并继续"才写入 `vocal_privacy_agreed` storage
2. `vocal-practice.js` 的 `onLoad` 中检查 storage：已授权正常加载题目，未授权则显示协议弹窗；用户拒绝则 toast + 返回上一页
3. `profile` 页面新增"撤回声纹授权"入口：`wx.showModal` 确认后 `wx.removeStorageSync('vocal_privacy_agreed')`
4. 样式注意点：弹窗 `.privacy-text` 必须加 `word-break: break-all; overflow-wrap: break-word`，否则 WXML `<text>` 组件长行不自动换行导致右侧文字被裁切

**教训：涉及生物特征（声纹、人脸等）的小程序，必须在系统权限弹窗之前加独立的授权协议弹窗，明确告知收集目的、方式、用途和用户权利，并支持用户随时撤回授权。仅靠 `app.json` 中的 permission desc 和 `wx.authorize` 不足以通过审核。** 授权状态用 `wx.setStorageSync` 持久化，避免每次进入页面都弹窗骚扰用户。

## 采坑记录（Phase 3 审核合规）

### 50. <text> 组件过长文本不换行致右侧裁剪

**现象**：`privacy-agreement` 弹窗中 `<text>` 组件的协议文本超出弹窗宽度，最右边的字看不见。

**根因**：微信小程序 `<text>` 组件在 `scroll-view` 内默认不会自动断词换行，长文本撑破父容器宽度，`overflow: hidden` 裁剪掉右侧内容。

**解决**：`.privacy-text` 添加 `word-break: break-all; overflow-wrap: break-word`；`.privacy-body` 添加 `box-sizing: border-box; overflow-x: hidden`；`.privacy-dialog` 添加 `box-sizing: border-box`。

**教训：小程序 `<text>` 组件的文本换行行为与 web `<span>` 不同——长连续文本不会自动折行，必须显式设置 `word-break`。凡超过一行的文本区域都应预设这两个属性，避免在弹窗、卡片等固定宽度容器中出现裁剪。**

## 踩坑记录（管理后台与小程序联调）2026-07-04

### 51. admin-web 云函数调用时 OPENID 为空导致 401

**现象**：管理后台布置作业、查看视唱回放等操作返回 401（未登录/未授权），但 `admin-web-check-auth` 正常。

**根因**：`assignment-create` / `vocal-review-list` 等云函数只用 `cloud.getWXContext().OPENID` 鉴权，但 admin-web 通过 CloudBase JS SDK（`@cloudbase/js-sdk`）调用云函数，不经过微信上下文，OPENID 恒为空。`admin-web-check-auth` 之所以能工作，是因为**前端主动传入 `event.uid`**（CloudBase auth 登录后获取），云函数优先使用 `event.uid` 查找用户。

**解决**：
1. 管理后台 `callFunction()` 自动从 `auth.getLoginState()` 获取 CloudBase UID，注入到每次云函数调用
2. 所有需要鉴权的云函数统一改为三级回退：`event.uid` → `cloud.getCloudbaseContext().uid` → `cloud.getWXContext().OPENID`
3. 用户查询统一使用 `$or: [{ openid: uid }, { cloudbaseUid: uid }]` 双通道匹配

**教训：CloudBase 有两种调用路径——微信小程序端（wx-server-sdk，有 OPENID）和管理后台端（js-sdk，只有 CloudBase auth UID）。所有云函数的鉴权逻辑必须同时兼容两条路径，优先接受前端传入的 `event.uid`，再从服务端上下文回退。** 新增云函数时参照 `admin-web-check-auth` 的鉴权模板，不要只写 OPENID 单一来源。

### 52. admin-web 创建用户的 openid 是占位符，小程序登录无法匹配

**现象**：管理后台创建的用户（如"姚"），在小程序端登录后看不到作业——学生端首页"待完成作业"显示为空。

**根因**：`admin-web-create-user` 给用户设置的 `openid` 是 `'web_' + username`（如 `web_yao`），这是占位符而非真实微信 OPENID。小程序 `auth-login` 用真实微信 OPENID 查询用户时找不到匹配 → 自动创建**第二条**用户记录（`role: student`，`realName: '微信用户'`，`classCode: DEMO001`）→ 新记录的班级是 DEMO001 而非正确的 C01 → 查不到作业。

**双端身份体系差异**：

| | 管理后台 | 小程序 |
|---|---|---|
| 认证方式 | CloudBase 用户名/密码 | 微信 OPENID |
| 用户标识 | `cloudbaseUid` | `openid`（真实 oXXX） |
| 创建 role | admin / teacher | student |
| openid 值 | `web_用户名`（占位符） | `oXXXX...`（真实） |

**解决**：
1. `auth-login` 增加 CloudBase UID 匹配回退 + openid 自动回填（打通双端身份）
2. `admin-web-list-users` 新增返回 `openid` / `cloudbaseUid` 字段
3. `admin-web-update-user` 支持编辑 `openid` 字段
4. 管理后台学生管理页展示 openid、支持搜索和编辑
5. 操作流程：让用户打开小程序 → 管理后台学生页顶部出现最新"微信用户" → 编辑其姓名和班级

**教训：`admin-web-create-user` 仅创建 admin/teacher 角色，不能创建 student。学生账号只能通过小程序 `auth-login` 自动注册。管理后台创建的用户若需在小程序端使用，必须手动将其 `openid` 设置为真实微信 OPENID，实现身份关联。**

### 53. Windows + Git SSH 路径空格导致 `git push` 失败

**现象**：`git push` 到 GitHub 时报 `E:Program: command not found`。

**根因**：Git for Windows 的 SSH 安装在 `E:\Program Files\Git\usr\bin\ssh.exe`，路径含空格。MSYS2 bash 的路径转换未正确处理空格。

**解决**：`GIT_SSH_COMMAND="ssh" git push`，利用 bash PATH 中已有的 `/usr/bin/ssh`。

**教训：Windows 环境下 git 操作涉及 SSH 时，如果路径含空格，优先使用 `GIT_SSH_COMMAND` 环境变量指定正确的 SSH 命令。**

### 54. GitHub 在中国被墙，SSH 端口通常可用

**现象**：`gh auth login` OAuth 流程无法连接 GitHub（HTTPS 443 端口被封）。

**根因**：中国网络环境对 GitHub HTTPS API 阻断，但 SSH（22 端口）通常未被封。

**解决**：使用 SSH 协议推送（`git@github.com:user/repo.git`），配合 `GIT_SSH_COMMAND="ssh"` 确保路径正确。

**教训：国内环境优先配置 Git SSH remote 而非 HTTPS，避免依赖 OAuth/HTTPS API 认证。**

---

## 当前项目进度（2026-06-28）

### 全局
- 付费版已开通，云函数 timeout 最高 90s，`cloudbaserc.json` 中 39 个云函数全部注册完毕
- 登录流程已简化：移除绑定页面，新用户自动分配 DEMO001 机构/班级、试用会员（50 题限额）、role=student
- `practice-log` 云函数新增，练习会话写入 attempts 集合（记录 subject/durationSeconds/score/totalScore/questionCount）
- **个人页昵称编辑**：`<input type="nickname" />` 点击后微信自动弹出真实昵称，确认后保存到 `realName` 字段（`user-update-profile` 云函数）
- **会员闭环系统已搭建（暂未启用）**：试用配额消耗、限额拦截、付费到期检查、管理后台手动修改，通过 `MEMBERSHIP_ENABLED = false` 和 `features.js membership: false` 双开关控制

### Phase 1 乐理
- 题库 405 道（TY-GD-1~250 + TY-GD-301~550），5 个考点板块，功能完整
- 2026-06-23 第二次全量清洗：删综合题、选项 key 重赋值、TY-GD-308 答案修正
- 工具链：`fix-theory-questions.js` / `export-theory-xlsx.js` / `sync-theory-cloud.js`

### Phase 2 练耳
- 前端完备：考点选择 + 练习页（图片+音频+填空/选择）+ 答案回看
- 已导入 30 题（AA/AB/BA），剩余 16 个考点待导入
- 错题本已支持练耳：图片显示 + 音频播放 + 按学科分 tab（全部/乐理/练耳）
- 薄弱考点已拆分乐理/练耳分别展示

### Phase 3 视唱
- 已上线，496 题 VOC-GD-0101~0496（C大调/F大调/G大调）
- 第7批（320~379号，60题，F大调30+G大调30）已通过 CLI 批量导入，60 张谱面 PNG 上传云存储
- 第8批（380~496号，117题，F大调60+C大调27+G大调30）已通过 CLI 批量导入，难度从 DOCX 文件提取，117 张谱面 PNG 上传云存储
- 评分管道稳定，前端组件完备，回归测试脚手架就绪

### 管理后台教师端功能（2026-06-28 完成）

管理员现在在 admin-web 即可执行教师端核心操作，无需切换到手机小程序。

**新增页面：**

| 页面 | 路由 | 功能 |
|------|------|------|
| 作业管理 | `#/assignments` | 按班级筛选作业列表、新建作业弹窗（选班级/试卷/标题/截止日期） |
| 视唱回放 | `#/vocal-review` | 按班级查看学生视唱录音列表、播放录音、展开评分详情（音准/节奏/等级） |

**新增云函数：**

| 云函数 | 用途 |
|--------|------|
| `admin-web-list-assignments` | 按 classCode 查询作业列表，关联 papers 集合返回标题/学科 |
| `admin-web-list-papers` | 查询试卷列表供下拉选择（paperId + title + subject） |

**复用云函数：** `assignment-create`（已支持 admin）、`vocal-review-list`（已支持 admin）、`storage-get-url`

**前端文件：**
- `admin-web/src/pages/Assignments.jsx` + `Assignments.module.css`
- `admin-web/src/pages/VocalReview.jsx` + `VocalReview.module.css`
- `admin-web/src/App.jsx` — 新增 2 个路由
- `admin-web/src/components/AdminLayout.jsx` — 侧边栏新增「作业管理」「视唱回放」

部署方式：`npm run build` → `npx cloudbase hosting deploy dist/`

### 个人页统计
- `stats-user-profile` 云函数已优化（2 次并行查询 + 1 次条件查询）
- 统计按学科拆分：乐理练习/乐理正确率/练耳练习/练耳正确率/错题数
- 已移除累计得分和练习时长
- 薄弱考点按乐理/练耳分别显示 top 5，不同颜色进度条

### 会员系统（已搭建，暂未启用）

**数据模型：** `users` 集合中 `memberType`（trial/none/org_paid/self_paid）、`trialQuestions`（试用剩余题数）、`memberExpireAt`（付费到期时间）

**自动消耗入口（3 个云函数，各自由 `MEMBERSHIP_ENABLED` 开关控制）：**

| 云函数 | 扣减量 | 触发场景 |
|--------|--------|---------|
| `practice-log` | 1 | 乐理/练耳练习集交卷 |
| `vocal-score` | 1 | 视唱录音评分成功 |
| `attempt-submit` | answers.length | 模考/作业整卷提交 |

**会员检查逻辑：**
- `org_paid` / `self_paid`：检查 `memberExpireAt` 是否过期 → 过期拦截，有效放行不扣减
- `trial`：检查 `trialQuestions > 0` → 用完拦截，放行则递减
- `none`：拦截（未激活）
- 开关关闭时跳过全部检查

**管理后台：** `admin-web-update-user` 云函数支持修改 `memberType` / `trialQuestions` / `memberExpireAt`，`Students.jsx` 编辑弹窗有对应表单字段

**小程序端：** 个人页 `membership` 开关开启后显示会员状态卡片（试用/付费/到期警告）

**启用步骤：**
1. 三个云函数 `MEMBERSHIP_ENABLED` → `true`，重新部署
2. `features.js` `membership` → `true`，上传小程序

### 微信支付接入方案（待执行）

> 状态：方案已定，待项目成熟后执行。前置条件是企业主体小程序 + 微信支付商户号。

**推荐方案：CloudBase 集成中心**（免手动处理 API 签名和证书）

**前置条件：**

| 条件 | 说明 |
|------|------|
| 企业主体小程序 | 个人小程序不支持微信支付，必须企业认证 |
| 微信支付商户号 | pay.weixin.qq.com 开通，需对公账户 |
| 小程序关联商户号 | 小程序后台 → 微信支付 → 关联 |

**接入步骤：**
1. CloudBase 控制台 → 集成中心 → 微信支付 → 填入商户号/APIv3密钥/证书等 7 项凭证
2. 小程序端通过 `wx.cloud.callHTTPFunction` 调集成中心自动生成的 HTTP 云函数下单
3. `wx.requestPayment` 拉起支付
4. 支付回调自动验签解密 → 业务钩子更新 `memberType` / `memberExpireAt`

**PPT2 需新增的文件：**

| 文件 | 说明 |
|------|------|
| `miniprogram/pages/membership/` | 会员购买页（套餐展示 + 购买按钮） |
| `cloudfunctions/membership-list-plans/` | 套餐列表查询（价格/时长从配置读取） |

下单和回调云函数由集成中心自动生成，无需手写。会员消耗云函数（practice-log/vocal-score/attempt-submit）无需改动。

**支付回调处理要点：**
- 幂等校验：先查订单是否已处理，避免重复加会员
- 核对金额：防止篡改
- 更新 users：`memberType → 'self_paid'`，`memberExpireAt → 购买天数后`
- 写入 orders 集合：记录交易流水

**套餐参考：**

| 套餐 | 价格 | 天数 |
|------|------|------|
| 月卡 | ¥19.9 | 30 |
| 季卡 | ¥49.9 | 90 |
| 年卡 | ¥149 | 365 |

## 下一步（优先级排序）

1. **练耳题库继续导入** — BB（音程性质）起，逐考点准备 JSON 批次 + 云函数导入
2. **练耳交卷评分** — exam-submit 云函数需适配练耳填空/选择题型
3. **教师端数据分析** — 班级薄弱考点统计、作业布置
4. **练耳板块开放** — 移除灰显占位，启用练耳练习入口

