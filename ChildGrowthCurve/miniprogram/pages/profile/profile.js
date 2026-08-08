const app = getApp();
const store = require('../../utils/store');

Page({
  data: {
    statusBarHeight: 20,
    isLoggedIn: false,
    child: null,
    avatarUrl: '',
    nickname: '',
    hasLoginInfo: false
  },

  onLoad() {
    const sys = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 });
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 });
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
      child: child,
      avatarUrl: (state.user && state.user.avatarUrl) || '',
      nickname: (state.user && state.user.nickname) || ''
    });
  },

  onChooseAvatar(e) {
    const { avatarUrl } = e.detail;
    this.setData({ avatarUrl, hasLoginInfo: true });
  },

  onNicknameInput(e) {
    var val = e.detail.value;
    this.setData({ nickname: val, hasLoginInfo: !!val || !!this.data.avatarUrl });
  },

  onLogin() {
    var self = this;
    var avatarUrl = this.data.avatarUrl;
    var nickname = this.data.nickname;

    if (!avatarUrl && !nickname) {
      wx.showToast({ title: '请先选择头像和昵称', icon: 'none' });
      return;
    }

    store.login({ avatarUrl, nickname });
    this.refresh();
    wx.showToast({ title: '登录成功', icon: 'success' });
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
