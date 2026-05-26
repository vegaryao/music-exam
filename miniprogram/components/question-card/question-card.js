Component({
  properties: {
    question: { type: Object, value: null },
    selected: { type: Array, value: [] },
    mode: { type: String, value: 'answer' },
  },

  methods: {
    onTapOption(e) {
      if (this.data.mode === 'review') return;

      const key = e.currentTarget.dataset.key;
      const question = this.data.question;
      const selected = this.data.selected;
      if (!question) return;

      let next = [];

      if (question.type === 'multiple_choice') {
        const set = new Set(selected);
        if (set.has(key)) set.delete(key);
        else set.add(key);
        next = [...set];
      } else if (question.type === 'true_false') {
        next = [key];
      } else {
        next = [key];
      }
      this.triggerEvent('select', { selected: next });
    },
  },
});
