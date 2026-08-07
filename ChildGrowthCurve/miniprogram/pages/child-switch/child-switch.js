const app = getApp();

Page({
  data: {
    statusBarHeight: 20,
    children: [],
    currentChildId: null
  },

  onLoad() {
    const sys = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 });
    this.refresh();
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    var children = [];
    var current = null;
    if (app && app.$child) {
      children = app.$child.list();
      current = app.$child.getCurrent();
    }
    this.setData({
      children: children,
      currentChildId: current ? current.id : null
    });
  },

  onBack() {
    wx.navigateBack();
  },

  onSelectChild(e) {
    var id = e.currentTarget.dataset.id;
    if (!id) return;
    if (app && app.$child) app.$child.setCurrent(id);
    this.setData({ currentChildId: id });
    wx.showToast({ title: '已切换', icon: 'success', duration: 800 });
    wx.navigateBack();
  },

  onAddChild() {
    wx.navigateTo({ url: '/pages/child-edit/child-edit' });
  },

  onEditChild(e) {
    var id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/child-edit/child-edit?id=' + id });
  }
});
