const store = require('../../utils/store')

Page({
  data: {
    statusBarHeight: 20,
    hasRecords: false,
    child: null,
    ageText: '',
    latest: null,
    bmi: null,
    metric: 'height',
    standard: 'WHO标准',
    insight: {
      tags: [
        { text: '身高均值上', type: 'primary' },
        { text: '体重正常', type: 'muted' }
      ],
      body:
        '小芽儿近期的身高增长趋势非常好，处于同龄宝宝的前25%水平。体重增长平稳，整体BMI属于健康范围。',
      tip: '秋冬季节交替，注意补充维生素D，每天保持1小时以上的户外活动，有助于骨骼更好发育。'
    }
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 })
    }
    this.refresh()
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  refresh() {
    const child = store.getCurrentChild()
    const latest = store.getLatestRecord()
    const state = store.getState()
    this.setData({
      hasRecords: !!latest,
      child,
      ageText: child ? store.calcAgeText(child.birthday) : '',
      latest,
      bmi: latest ? store.calcBmi(latest.height, latest.weight) : null,
      standard: state.standard === 'CN' ? '中国标准' : 'WHO标准'
    })
  },

  onMetricTap(e) {
    this.setData({ metric: e.currentTarget.dataset.metric })
  },

  onStandardTap() {
    const state = store.getState()
    const next = state.standard === 'WHO' ? 'CN' : 'WHO'
    store.update({ standard: next })
    this.setData({ standard: next === 'CN' ? '中国标准' : 'WHO标准' })
  },

  onAddRecord() {
    wx.switchTab({ url: '/pages/records/records' })
  },

  onToggleEmpty() {
    const latest = store.getLatestRecord()
    if (latest) {
      store.clearRecordsForDemo()
    } else {
      store.restoreDemoData()
    }
    this.refresh()
  }
})
