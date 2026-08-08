const app = getApp();
const store = require('../../utils/store');

Page({
  data: {
    statusBarHeight: 20,
    isLoggedIn: false,
    child: null,
    records: []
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
    var isLoggedIn = !!state.isLoggedIn;

    if (!isLoggedIn) {
      this.setData({ isLoggedIn: false, child: null, records: [] });
      return;
    }

    var child, records;
    if (app && app.$child && app.$record) {
      child = app.$child.getCurrent();
      records = child ? app.$record.list(child.id) : [];
    } else {
      child = store.getCurrentChild();
      records = store.getRecords();
    }
    this.setData({ isLoggedIn: true, child: child, records: records });
  },

  onGoLogin() {
    wx.switchTab({ url: '/pages/profile/profile' });
  },

  onAddRecord() {
    if (!this.data.child) {
      wx.showToast({ title: '请先创建孩子档案', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/record-edit/record-edit' });
  },

  onSelectChild() {
    wx.navigateTo({ url: '/pages/child-switch/child-switch' });
  },

  onTapRecord(e) {
    var id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/record-edit/record-edit?id=' + id });
  }
});
