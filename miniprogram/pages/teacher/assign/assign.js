const { callCloudWithToast } = require('../../../utils/request');
const { mockExam } = require('../../../config/features');

const ALL_PAPERS = [
  { id: 'PAPER-DEMO', title: '乐理基础模考（Demo）', mock: true },
  { id: 'PAPER-VOCAL-DEMO', title: '视唱基础模考（Demo）', mock: true },
];

Page({
  data: {
    classes: [],
    classIndex: -1,
    papers: mockExam ? ALL_PAPERS : [],
    paperIndex: mockExam ? 0 : -1,
    dueDate: '',
    dueTime: '23:59',
    submitting: false,
    loading: true,
  },

  onLoad() {
    // 默认截止日期：三天后
    const d = new Date();
    d.setDate(d.getDate() + 3);
    const date = d.toISOString().split('T')[0];
    this.setData({ dueDate: date });
    this.loadClasses();
  },

  async loadClasses() {
    try {
      const res = await callCloudWithToast('org-list-classes', {});
      this.setData({
        classes: res.classes || [],
        classIndex: (res.classes || []).length > 0 ? 0 : -1,
        loading: false,
      });
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  onClassChange(e) {
    this.setData({ classIndex: Number(e.detail.value) });
  },

  onPaperChange(e) {
    this.setData({ paperIndex: Number(e.detail.value) });
  },

  onDateChange(e) {
    this.setData({ dueDate: e.detail.value });
  },

  onTimeInput(e) {
    this.setData({ dueTime: e.detail.value });
  },

  async onSubmit() {
    const { classes, classIndex, papers, paperIndex, dueDate, dueTime } = this.data;
    if (classIndex < 0) {
      wx.showToast({ title: '请选择班级', icon: 'none' });
      return;
    }
    if (paperIndex < 0) {
      wx.showToast({ title: '请选择试卷', icon: 'none' });
      return;
    }

    const cls = classes[classIndex];
    const paper = papers[paperIndex];
    const dueAt = dueDate ? `${dueDate} ${dueTime}` : '';

    this.setData({ submitting: true });
    try {
      await callCloudWithToast('assignment-create', {
        classCode: cls.code,
        paperId: paper.id,
        title: paper.title,
        dueAt: dueAt || undefined,
      });
      wx.showToast({ title: '布置成功', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 1000);
    } catch (err) {
      // handled
    } finally {
      this.setData({ submitting: false });
    }
  },
});
