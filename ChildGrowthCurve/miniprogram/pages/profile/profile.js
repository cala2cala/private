const app = getApp();
const store = require('../../utils/store');

Page({
  data: {
    statusBarHeight: 20,
    isLoggedIn: true,
    child: null
  },

  onLoad() {
    const sys = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 });
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 });
    }
    this.refresh();
  },

  refresh() {
    var state = store.getState();
    var child;
    if (app && app.$child) {
      child = app.$child.getCurrent();
    } else {
      child = store.getCurrentChild();
    }
    this.setData({
      isLoggedIn: !!state.isLoggedIn,
      child: child
    });
  },

  onLogin() {
    store.setLoggedIn(true);
    this.refresh();
    wx.showToast({ title: '已登录（本地演示）', icon: 'none' });
  },

  onLogout() {
    store.setLoggedIn(false);
    this.refresh();
  },

  onToast(e) {
    const title = e.currentTarget.dataset.title || '敬请期待';
    wx.showToast({ title: title, icon: 'none' });
  }
});
