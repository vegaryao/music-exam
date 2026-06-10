const { callCloud } = require('../../utils/request');
const { scoreSpecToRefNotes } = require('../../utils/vocal-score-adapter');

Page({
  data: {
    loading: true,
    question: null,
    questions: [],
    currentIndex: 0,
    topicId: '',
    paperId: '',
    maxRecordSeconds: 90,
    practiceRetries: 3,
    retriesLeft: 3,
    tempFilePath: '',
    durationMs: 0,
    scoring: false,
    autoScore: null,
    uploadProgress: 0,
    isExamMode: false,      // 模拟考模式隐藏标准线
    refNotesMs: [],         // 标准音符（已转毫秒）
    totalMs: 45000,
    countInBars: 1,         // 预备拍小节数
    enableMetronome: true,  // 录制中节拍器开关
    practiceTempo: 60,      // 练习速度（用户可调）
    originalTempo: 60,      // 原始速度（切题恢复）
    checkMode: false,       // 检查模式：列出全部题目图片状态
    checkList: [],          // 检查模式题目列表
    checking: false,        // 正在加载检查列表
  },

  onLoad(options) {
    const topicId = options.topicId || '';
    const paperId = options.paperId || '';
    const timeSignature = options.timeSignature || '';
    const checkMode = options.check === '1';
    this.setData({ topicId, paperId, timeSignature, checkMode });

    if (checkMode) {
      this.loadCheckList();
    } else if (paperId) {
      this.loadPaperQuestions(paperId);
    } else {
      this.loadTopicQuestions();
    }
  },

  /** 检查模式：加载全部视唱题图片状态 */
  async loadCheckList() {
    this.setData({ checking: true });
    try {
      const res = await callCloud('admin-import-questions', { listVocalStatus: true });
      const data = (res && res.data) || res || {};
      const items = data.items || [];
      // 按 ID 排序
      items.sort((a, b) => a.id.localeCompare(b.id));
      this.setData({ checkList: items, checking: false, loading: false });
    } catch (err) {
      console.error('[vocal-practice] loadCheckList 失败:', err);
      this.setData({ checking: false, loading: false });
    }
  },

  /** 检查模式：点击某题查看详情 */
  onCheckItemTap(e) {
    const id = e.currentTarget.dataset.id;
    const idx = parseInt(e.currentTarget.dataset.index);
    this.setData({ checkMode: false, currentIndex: idx, questions: this.data.checkList, loading: true });
    this.loadQuestionDetail(id);
  },

  /** 返回检查列表 */
  backToCheckList() {
    this.setData({ checkMode: true, question: null, autoScore: null, tempFilePath: '', loading: false });
  },

  /** 从试卷加载题目 */
  async loadPaperQuestions(paperId) {
    this.setData({ loading: true });
    try {
      const result = await callCloud('paper-get', { paperId });
      const questions = (result && result.questions) || [];
      if (!questions.length) {
        this.setData({ loading: false });
        wx.showToast({ title: '试卷暂无题目', icon: 'none' });
        return;
      }
      this.setData({ questions, currentIndex: 0, loading: false });
      this.loadQuestionDetail(questions[0].id);
    } catch (err) {
      this.setData({ loading: false });
      wx.showToast({ title: '加载试卷失败', icon: 'none' });
    }
  },

  /** 从考点随机加载题目 */
  async loadTopicQuestions() {
    this.setData({ loading: true });
    try {
      const result = await callCloud('question-list', {
        subject: 'sight_singing',
        topicId: this.data.topicId || undefined,
        timeSignature: this.data.timeSignature || undefined,
        page: 1,
        pageSize: 100,
      });
      const list = result && result.list ? result.list : [];
      if (!list.length) {
        this.setData({ loading: false });
        const hint = this.data.timeSignature
          ? `暂无 ${this.data.timeSignature} 拍视唱题`
          : '该考点暂无视唱题';
        wx.showToast({ title: hint, icon: 'none' });
        return;
      }

      const shuffled = list.sort(() => Math.random() - 0.5);
      this.setData({ questions: shuffled, currentIndex: 0, loading: false });
      this.loadQuestionDetail(shuffled[0].id);
    } catch (err) {
      this.setData({ loading: false });
      console.error('[vocal-practice] loadTopicQuestions 失败:', err);
      wx.showToast({ title: '加载题目失败', icon: 'none' });
    }
  },

  async loadQuestionDetail(id) {
    try {
      const q = await callCloud('question-get', { id });

      // 计算标准音符时间线和模式
      const origTempo = (q.scoreSpec && q.scoreSpec.tempo) || 60;
      // X/8 拍（3/8、6/8）节拍器速度自动翻倍：scoreSpec.tempo=60 → 节拍器 120
      const ts = (q.scoreSpec && q.scoreSpec.timeSignature) || '4/4';
      const [, denom] = ts.split('/').map(Number);
      const displayTempo = denom === 8 ? origTempo * 2 : origTempo;
      // X/8 拍参考时长用原始速度，节拍器用 displayTempo（2x）
      const refData = q.scoreSpec
        ? scoreSpecToRefNotes(q.scoreSpec)
        : { notes: [], totalMs: 45000 };
      const isExamMode = q.examMode === true;

      this.setData({
        question: q,
        maxRecordSeconds: q.maxRecordSeconds || 90,
        practiceRetries: q.practiceRetries || 3,
        retriesLeft: q.practiceRetries || 3,
        autoScore: null,
        tempFilePath: '',
        durationMs: 0,
        isExamMode,
        refNotesMs: refData.notes,
        totalMs: refData.totalMs,
        practiceTempo: displayTempo,
        originalTempo: displayTempo,
      });

    } catch (err) {
      console.error('[vocal-practice] loadQuestionDetail 失败, id:', id, 'err:', err);
      wx.showToast({ title: '题目详情加载失败', icon: 'none' });
    }
  },

  /** 播放标准音 a¹=440Hz（优先 WebAudio 合成，降级本地 WAV） */
  playReference() {
    // 优先使用题目自带的 referenceAudioUrl
    const refUrl = this.data.question && this.data.question.referenceAudioUrl;

    // 方案1：WebAudio API 动态合成 440Hz（无需文件）
    try {
      const audioCtx = wx.createWebAudioContext();
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 440;
      const gain = audioCtx.createGain();
      gain.gain.value = 0.3;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      setTimeout(() => {
        try { osc.stop(); audioCtx.close(); } catch (_) {}
      }, 2000);
      return;
    } catch (_) {
      // WebAudio 不可用，降级 InnerAudioContext
    }

    // 方案2：InnerAudioContext（本地文件或云地址）
    const audio = wx.createInnerAudioContext();
    audio.src = refUrl || '/assets/a1-440.wav';
    audio.onError((err) => {
      console.error('[playReference]', err);
      wx.showToast({ title: '标准音播放失败', icon: 'none' });
    });
    audio.play();
  },

  /** 录音完成回调 */
  onRecordComplete(e) {
    this.setData({
      tempFilePath: e.detail.tempFilePath,
      durationMs: e.detail.durationMs,
    });
  },

  /** 重录回调 */
  onRecordReset() {
    this.setData({ tempFilePath: '', durationMs: 0, autoScore: null });
  },

  /** 提交评分 */
  async submitScore() {
    if (!this.data.tempFilePath) {
      wx.showToast({ title: '请先录制视唱', icon: 'none' });
      return;
    }

    this.setData({ scoring: true, uploadProgress: 0 });
    console.log('[vocal-practice] 开始提交评分, tempFilePath:', this.data.tempFilePath);

    try {
      // 1. 上传录音到云存储
      console.log('[vocal-practice] 开始上传录音...');
      const uploadRes = await this._uploadRecording();
      console.log('[vocal-practice] 上传完成:', JSON.stringify(uploadRes));
      const fileId = uploadRes.fileID;
      if (!fileId) throw new Error('上传未返回 fileID');

      // 2. 调用 vocal-score 云函数评分
      console.log('[vocal-practice] 调用 vocal-score, fileId:', fileId);
      const result = await callCloud('vocal-score', {
        questionId: this.data.question.id,
        fileId,
        durationMs: this.data.durationMs,
        practiceTempo: this.data.practiceTempo,
      });
      console.log('[vocal-practice] vocal-score 返回:', JSON.stringify(result));

      const autoScore = result && result.autoScore ? result.autoScore : result;
      console.log('[vocal-practice] autoScore keys:', Object.keys(autoScore || {}));
      this.setData({
        autoScore,
        scoring: false,
        retriesLeft: this.data.retriesLeft - 1,
      });
    } catch (err) {
      console.error('[vocal-practice] submitScore 失败:', err);
      this.setData({ scoring: false });
      wx.showToast({ title: (err && err.message) || '评分失败，请重试', icon: 'none' });
    }
  },

  /** 上传录音文件 */
  _uploadRecording() {
    return new Promise((resolve, reject) => {
      const uploadTask = wx.cloud.uploadFile({
        cloudPath: `vocal-recordings/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.wav`,
        filePath: this.data.tempFilePath,
        success: resolve,
        fail: reject,
      });
      uploadTask.onProgressUpdate((res) => {
        this.setData({ uploadProgress: res.progress });
      });
    });
  },

  /** 再练一次（同一题重录） */
  retryPractice() {
    this.setData({
      autoScore: null,
      tempFilePath: '',
      durationMs: 0,
    });
  },

  /** 切换节拍器开关 */
  toggleMetronome(e) {
    this.setData({ enableMetronome: e.detail.value });
  },

  /** 速度输入过程中自由更新显示值 */
  onTempoInput(e) {
    const raw = e.detail.value;
    this.setData({ practiceTempo: raw === '' ? '' : parseInt(raw) || raw });
  },

  /** 失焦时校验并应用速度 */
  onTempoBlur(e) {
    const val = parseInt(e.detail.value);
    if (isNaN(val) || val < 30 || val > 200) {
      wx.showToast({ title: '速度范围 30-200 BPM', icon: 'none' });
      this.setData({ practiceTempo: this.data.originalTempo });
      return;
    }
    const q = this.data.question;
    if (!q || !q.scoreSpec) return;
    // X/8 拍参考速度折半：节拍器 120BPM → 参考按 60BPM 计算时长
    const [, denom] = (q.scoreSpec.timeSignature || '4/4').split('/').map(Number);
    const refTempo = denom === 8 ? Math.round(val / 2) : val;
    const adjustedSpec = { ...q.scoreSpec, tempo: refTempo };
    const refData = scoreSpecToRefNotes(adjustedSpec);
    this.setData({
      practiceTempo: val,
      refNotesMs: refData.notes,
      totalMs: refData.totalMs,
    });
  },

  /** 设置预备拍小节数 */
  setCountInBars(e) {
    this.setData({ countInBars: parseInt(e.currentTarget.dataset.bars) || 0 });
  },

  /** 下一题 */
  async nextQuestion() {
    const nextIdx = this.data.currentIndex + 1;
    if (nextIdx >= this.data.questions.length) {
      wx.showToast({ title: '已是最后一题', icon: 'none' });
      return;
    }
    // 重置录音状态
    const recorder = this.selectComponent('#recorder');
    if (recorder) recorder.resetRecord();
    this.setData({
      currentIndex: nextIdx,
      tempFilePath: '',
      durationMs: 0,
      autoScore: null,
    });
    await this.loadQuestionDetail(this.data.questions[nextIdx].id);
  },
});

