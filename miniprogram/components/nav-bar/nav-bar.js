Component({
  properties: {
    title: { type: String, value: '' },
    showBack: { type: Boolean, value: true }
  },
  data: {
    statusBarHeight: 20,
    navBarHeight: 44
  },
  lifetimes: {
    attached() {
      const info = wx.getSystemInfoSync();
      this.setData({
        statusBarHeight: info.statusBarHeight,
        navBarHeight: 44
      });
    }
  },
  methods: {
    onBack() {
      wx.navigateBack({ delta: 1 });
    }
  }
});
