const { callCloudWithToast } = require('../../utils/request');

Page({
  data: {
    topicId: '',
    questions: [],
    currentIndex: 0,
    selected: [],
    answers: {},
    answeredCount: 0,
    loading: true,
    submitting: false,
  },

  onLoad(options) {
    this._sessionStart = Date.now();
    const source = options.source || '';
    const topicId = options.topicId || '';
    this.setData({ topicId, source });
    if (source === 'wrongbook') {
      this.loadWrongQuestions();
    } else {
      this.loadQuestions();
    }
  },

  /** 从 answers 恢复当前题已选 */
  syncSelected() {
    const q = this.data.questions[this.data.currentIndex];
    const cur = q ? (this.data.answers[q.id] || []) : [];
    this.setData({ selected: cur });
  },

  async loadWrongQuestions() {
    this.setData({ loading: true });
    try {
      const app = getApp();
      const ids = (app && app.globalData && app.globalData.wrongPracticeIds) || [];
      app.globalData.wrongPracticeIds = null;

      if (!ids.length) {
        this.setData({ loading: false });
        wx.showToast({ title: '暂无错题', icon: 'none' });
        return;
      }

      const questions = [];
      for (const id of ids) {
        try {
          const q = await callCloudWithToast('question-get', { id });
          if (q && q.id) questions.push(q);
        } catch (_) { /* 单题失败跳过 */ }
      }

      if (!questions.length) {
        this.setData({ loading: false });
        wx.showToast({ title: '题目已失效', icon: 'none' });
        return;
      }

      const answers = {};
      questions.forEach((q) => { answers[q.id] = []; });

      this.setData({ questions, currentIndex: 0, answers, loading: false });
      this.syncSelected();
      wx.showToast({ title: `共 ${questions.length} 道错题`, icon: 'none' });
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  async loadQuestions() {
    this.setData({ loading: true });
    try {
      const params = {
        page: 1,
        pageSize: 200,
      };
      // 限定乐理科目，避免混入视唱题
      params.subject = 'theory';
      if (this.data.topicId) {
        params.topicId = this.data.topicId;
      }
      const list = await callCloudWithToast('question-list', params);
      // 打乱后取 20 题，确保每次打开的题不同
      const all = this.shuffle(list && list.list || []);
      const questions = all.slice(0, 20);
      const answers = {};
      questions.forEach((q) => { answers[q.id] = []; });

      this.setData({
        questions,
        answers,
        currentIndex: 0,
        loading: false,
      });
      this.syncSelected();
      if (!questions.length) {
        wx.showToast({ title: '该考点暂无题目', icon: 'none' });
      }
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  onTapOption(e) {
    const key = e.currentTarget.dataset.key;
    const q = this.data.questions[this.data.currentIndex];
    if (!q) return;

    let cur = this.data.answers[q.id] || [];
    let next = [];
    if (q.type === 'multiple_choice') {
      const set = new Set(cur);
      if (set.has(key)) set.delete(key);
      else set.add(key);
      next = [...set];
    } else {
      next = [key];
    }
    const update = {};
    update[`answers.${q.id}`] = next;
    update.selected = next;
    this.setData(update);
    this.updateAnsweredCount();
  },

  goPrev() {
    if (this.data.currentIndex <= 0) return;
    this.setData({ currentIndex: this.data.currentIndex - 1 });
    this.syncSelected();
  },

  goNext() {
    if (this.data.currentIndex >= this.data.questions.length - 1) return;
    this.setData({ currentIndex: this.data.currentIndex + 1 });
    this.syncSelected();
  },

  jumpTo(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ currentIndex: idx });
    this.syncSelected();
  },

  updateAnsweredCount() {
    let n = 0;
    Object.values(this.data.answers).forEach((a) => {
      if (a && a.length) n++;
    });
    this.setData({ answeredCount: n });
  },

  /** 交卷：全部做完一次性判分 + 看答案 */
  async submitAll() {
    if (this.data.submitting) return;
    const questions = this.data.questions;
    if (!questions.length) return;

    const unanswered = questions.filter(
      (q) => !this.data.answers[q.id] || !this.data.answers[q.id].length
    ).length;

    if (unanswered > 0) {
      const res = await new Promise((r) =>
        wx.showModal({
          title: '确认交卷',
          content: `还有 ${unanswered} 题未作答，确定交卷吗？`,
          success: (s) => r(s.confirm),
        })
      );
      if (!res) return;
    }

    this.setData({ submitting: true });
    wx.showLoading({ title: '提交中…', mask: true });

    const isWrongBook = this.data.source === 'wrongbook';
    let score = 0;
    let totalScore = 0;
    const details = [];

    // 防御：如果所有题目都无 answer 字段，说明 question-list 云函数未部署
    const hasAnswers = questions.some((q) => q.answer && q.answer.length);
    if (!hasAnswers) {
      wx.hideLoading();
      this.setData({ submitting: false });
      wx.showModal({
        title: '数据异常',
        content: '题目答案数据缺失，请联系管理员部署 question-list 云函数。',
        showCancel: false,
      });
      return;
    }

    questions.forEach((q) => {
      const userAnswer = this.data.answers[q.id] || [];
      // answer 字段依赖 question-list 云函数返回，未部署时为空数组导致全部判错
      if (!q.answer || !q.answer.length) {
        console.warn(`[theory-practice] q.answer 为空: ${q.id}，请确认 question-list 云函数已部署`);
      }
      const correct = [...(q.answer || [])].sort().join(',') === [...userAnswer].sort().join(',');
      const qScore = q.score || 2;
      totalScore += qScore;
      if (correct) score += qScore;

      details.push({
        questionId: q.id,
        userAnswer,
        correct,
        correctAnswer: q.answer,
        score: correct ? qScore : 0,
        maxScore: qScore,
        stem: q.stem,
        options: q.options,
        type: q.type,
        analysis: q.analysis || '',
      });

      // 错题管理：错题模式答对移除；普通模式答错加入错题本
      if (isWrongBook && correct) {
        wx.cloud.callFunction({
          name: 'wrongbook-remove',
          data: { questionId: q.id },
        }).catch(() => {});
      } else if (!isWrongBook && !correct) {
        wx.cloud.callFunction({
          name: 'practice-submit',
          data: { questionId: q.id, userAnswer },
        }).catch(() => {});
      }
    });

    wx.hideLoading();

    // 记录练习时长
    const durationSeconds = Math.round((Date.now() - this._sessionStart) / 1000);
    wx.cloud.callFunction({
      name: 'practice-log',
      data: { subject: 'theory', durationSeconds, score, totalScore, questionCount: questions.length },
    }).catch(() => {});

    const app = getApp();
    app.globalData.examReview = {
      paperId: isWrongBook ? 'wrongbook' : 'theory-practice',
      paperTitle: isWrongBook ? '错题练习' : '乐理练习',
      score,
      totalScore,
      details,
    };
    wx.redirectTo({
      url: `/pages/exam-result/exam-result?paperId=${isWrongBook ? 'wrongbook' : 'theory-practice'}&score=${score}&totalScore=${totalScore}`,
    });
  },
});
