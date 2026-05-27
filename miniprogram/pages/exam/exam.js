const { callCloudWithToast } = require('../../utils/request');

Page({
  data: {
    paperId: '',
    paper: null,
    questions: [],
    answers: {},
    currentIndex: 0,
    remainingSeconds: 0,
    timerText: '',
    loading: true,
    submitted: false,
    result: null,
  },

  _timer: null,

  onLoad(options) {
    const source = options.source || '';
    this.setData({ source });
    if (source === 'wrongbook') {
      this.loadWrongBookExam();
    } else {
      const paperId = options.paperId || 'PAPER-DEMO';
      this.setData({ paperId });
      this.loadPaper();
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

  loadWrongBookExam() {
    const app = getApp();
    const data = (app && app.globalData && app.globalData.wrongPracticeData) || null;
    if (!data || !data.questions || !data.questions.length) {
      wx.showToast({ title: '暂无错题', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
      return;
    }
    app.globalData.wrongPracticeData = null;

    const questions = data.questions;
    const totalScore = questions.reduce((s, q) => s + (q.score || 2), 0);
    const answers = {};
    questions.forEach((q) => { answers[q.id] = []; });

    this.setData({
      paper: { title: '错题练习', durationMinutes: 999 },
      questions: this.shuffle(questions),
      answers,
      remainingSeconds: 999 * 60,
      loading: false,
      source: 'wrongbook',
    });
    this.updateTimerText();
    // 错题模式不启动倒计时
  },

  onUnload() {
    if (this._timer) clearInterval(this._timer);
  },

  async loadPaper() {
    try {
      const res = await callCloudWithToast('paper-get', {
        paperId: this.data.paperId,
        mode: 'exam',
        randomCount: 16,
      });
      const paper = res.paper;
      const questions = res.questions || [];

      const answers = {};
      questions.forEach((q) => { answers[q.id] = []; });

      const isPractice = this.data.source === 'random';
      if (isPractice) paper.title = '随机练习';

      this.setData({
        paper,
        questions: this.shuffle(questions),
        answers,
        remainingSeconds: isPractice ? 999 * 60 : (paper.durationMinutes || 30) * 60,
        loading: false,
      });
      if (!isPractice) this.startTimer();
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  startTimer() {
    this.updateTimerText();
    this._timer = setInterval(() => {
      let sec = this.data.remainingSeconds - 1;
      this.setData({ remainingSeconds: sec });
      this.updateTimerText();
      if (sec <= 0) {
        clearInterval(this._timer);
        this.submitExam();
      }
    }, 1000);
  },

  updateTimerText() {
    const sec = this.data.remainingSeconds;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    this.setData({ timerText: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` });
  },

  onSelect(e) {
    const q = this.data.questions[this.data.currentIndex];
    if (!q) return;
    const update = {};
    update[`answers.${q.id}`] = e.detail.selected;
    this.setData(update);
  },

  onTapOption(e) {
    const key = e.currentTarget.dataset.key;
    const q = this.data.questions[this.data.currentIndex];
    if (!q) return;
    const cur = this.data.answers[q.id] || [];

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
    this.setData(update);
  },

  goPrev() {
    if (this.data.currentIndex > 0) {
      this.setData({ currentIndex: this.data.currentIndex - 1 });
    }
  },

  goNext() {
    if (this.data.currentIndex < this.data.questions.length - 1) {
      this.setData({ currentIndex: this.data.currentIndex + 1 });
    }
  },

  jumpTo(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ currentIndex: idx });
  },

  async submitExam() {
    if (this.data.submitted) return;
    if (this._timer) clearInterval(this._timer);

    const unanswered = this.data.questions.filter(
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
      if (!res) { this.startTimer(); return; }
    }

    this.setData({ submitted: true, loading: true });

    if (this.data.source === 'wrongbook' || this.data.source === 'random') {
      this.submitPracticeMode();
      return;
    }

    wx.showLoading({ title: '提交中…', mask: true });

    try {
      const totalSec = (this.data.paper.durationMinutes || 30) * 60;
      const used = totalSec - this.data.remainingSeconds;
      const answers = this.data.questions.map((q) => ({
        questionId: q.id,
        userAnswer: this.data.answers[q.id] || [],
      }));

      const result = await callCloudWithToast('attempt-submit', {
        paperId: this.data.paperId,
        answers,
        durationSeconds: Math.max(used, 0),
      });

      wx.hideLoading();
      getApp().globalData.examReview = {
        paperId: this.data.paperId,
        paperTitle: this.data.paper.title,
        score: result.score,
        totalScore: result.totalScore,
        details: result.details || [],
      };
      wx.redirectTo({
        url: `/pages/exam-result/exam-result?paperId=${this.data.paperId}&score=${result.score}&totalScore=${result.totalScore}`,
      });
    } catch (err) {
      this.setData({ submitted: false, loading: false });
      wx.hideLoading();
    }
  },

  submitPracticeMode() {
    wx.hideLoading();
    const isWrongBook = this.data.source === 'wrongbook';
    const questions = this.data.questions;
    let score = 0;
    let totalScore = 0;
    const details = [];

    questions.forEach((q) => {
      const userAnswer = this.data.answers[q.id] || [];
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

      // 错题管理：错题模式答对移除；随机模式答错加入错题本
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

    getApp().globalData.examReview = {
      paperId: isWrongBook ? 'wrongbook' : 'random',
      paperTitle: isWrongBook ? '错题练习' : '随机练习',
      score,
      totalScore,
      details,
    };
    wx.redirectTo({
      url: `/pages/exam-result/exam-result?paperId=${isWrongBook ? 'wrongbook' : 'random'}&score=${score}&totalScore=${totalScore}`,
    });
  },
});
