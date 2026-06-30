Component({
  properties: {
    visible: { type: Boolean, value: false },
  },

  methods: {
    onAgree() {
      wx.setStorageSync('vocal_privacy_agreed', true);
      this.triggerEvent('agree');
    },

    onDisagree() {
      this.triggerEvent('disagree');
    },
  },
});
