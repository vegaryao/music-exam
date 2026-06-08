/**
 * vocal-score-result · 视唱评分结果展示组件
 *
 * 展示总分/等级、音准+节奏维度分、评审总结、可选的钢琴卷帘对比图和操作按钮。
 * 练习页和教师回放页共用。
 */
Component({
  properties: {
    autoScore: { type: Object, value: {} },
    totalMs: { type: Number, value: 0 },
    showPianoRoll: { type: Boolean, value: true },
    showActions: { type: Boolean, value: false },
    retriesLeft: { type: Number, value: 0 },
    compact: { type: Boolean, value: false },
  },

  methods: {
    onRetry() {
      this.triggerEvent('retry');
    },
    onNext() {
      this.triggerEvent('next');
    },
  },
});
