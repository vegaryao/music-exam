const { callCloudWithToast } = require('../../../utils/request');

Page({
  data: {
    classes: [],
    classIndex: -1,
    attempts: [],
    loading: true,
    expandedId: '',
  },

  onLoad() {
    this.loadClasses();
  },

  async loadClasses() {
    try {
      const res = await callCloudWithToast('org-list-classes', {});
      const classes = res.classes || [];
      this.setData({
        classes,
        classIndex: classes.length > 0 ? 0 : -1,
        loading: false,
      });
      if (classes.length > 0) {
        this.loadAttempts(classes[0].code);
      }
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  onClassChange(e) {
    const idx = Number(e.detail.value);
    this.setData({ classIndex: idx });
    const cls = this.data.classes[idx];
    if (cls) this.loadAttempts(cls.code);
  },

  async loadAttempts(classCode) {
    this.setData({ loading: true });
    try {
      const res = await callCloudWithToast('vocal-review-list', { classCode });
      this.setData({
        attempts: (res && res.attempts) || [],
        loading: false,
      });
    } catch (err) {
      this.setData({ loading: false });
    }
  },

  toggleExpand(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({
      expandedId: this.data.expandedId === id ? '' : id,
    });
  },

  playRecording(e) {
    const fileId = e.currentTarget.dataset.fileid;
    if (!fileId) {
      wx.showToast({ title: '无录音文件', icon: 'none' });
      return;
    }
    wx.cloud.downloadFile({ fileID: fileId }).then((res) => {
      const audio = wx.createInnerAudioContext();
      audio.src = res.tempFilePath;
      audio.onError((err) => {
        console.error('[playRecording]', err);
        wx.showToast({ title: '播放失败', icon: 'none' });
      });
      audio.play();
    }).catch(() => {
      wx.showToast({ title: '下载录音失败', icon: 'none' });
    });
  },

  /** 格式化时长 */
  fmtDuration(ms) {
    const s = Math.round(ms / 1000);
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return `${min}:${String(sec).padStart(2, '0')}`;
  },

  /** 等级样式名 */
  gradeClass(grade) {
    return `grade-${grade || 'D'}`;
  },
});
