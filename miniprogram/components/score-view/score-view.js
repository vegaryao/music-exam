Component({
  properties: {
    question: { type: Object, value: null },
  },

  computed: {},

  lifetimes: {
    attached() {
      this.setData({
        hasImage: !!(this.data.question && this.data.question.scoreImageUrl),
      });
    },
  },

  observers: {
    'question'(q) {
      this.setData({ hasImage: !!(q && q.scoreImageUrl) });
    },
  },

  methods: {
    onImageError() {
      this.setData({ hasImage: false });
    },
  },
});
