const store = require('../../utils/store')

Page({
  data: {
    statusBarHeight: 20,
    child: null,
    records: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 })
    }
    this.refresh()
  },

  refresh() {
    this.setData({
      child: store.getCurrentChild(),
      records: store.getRecords()
    })
  },

  onAddRecord() {
    wx.showToast({ title: '添加记录（演示）', icon: 'none' })
  }
})
