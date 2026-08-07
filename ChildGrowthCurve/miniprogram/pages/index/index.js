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
    standardKey: 'WHO',
    recordAgeText: '',
    metrics: [],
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
    const bmi = latest ? store.calcBmi(latest.height, latest.weight) : null
    this.setData({
      hasRecords: !!latest,
      child,
      ageText: child ? store.calcAgeText(child.birthday) : '',
      latest,
      bmi,
      recordAgeText:
        latest && child ? store.calcAgeTextAt(child.birthday, latest.date) : '',
      metrics: this.buildMetrics(latest, bmi),
      standardKey: state.standard === 'CN' ? 'CN' : 'WHO'
    })
  },

  buildMetrics(latest, bmi) {
    if (!latest) return []
    const fmt = (n) => (Number(n) % 1 === 0 ? String(n) : Number(n).toFixed(1))
    return [
      {
        key: 'height',
        label: '身高',
        value: fmt(latest.height),
        unit: 'CM',
        badge: 'P75',
        badgeType: 'percentile',
        icon: '/assets/icons/metric-height.svg'
      },
      {
        key: 'weight',
        label: '体重',
        value: fmt(latest.weight),
        unit: 'KG',
        badge: 'P50',
        badgeType: 'percentile',
        icon: '/assets/icons/metric-weight.svg'
      },
      {
        key: 'head',
        label: '头围',
        value: fmt(latest.head),
        unit: 'CM',
        badge: 'P60',
        badgeType: 'percentile',
        icon: '/assets/icons/metric-head.svg'
      },
      {
        key: 'bmi',
        label: 'BMI',
        value: bmi != null ? fmt(bmi) : '--',
        unit: '指数',
        badge: '正常',
        badgeType: 'status',
        icon: '/assets/icons/metric-bmi.svg'
      }
    ]
  },

  onMetricTap(e) {
    this.setData({ metric: e.currentTarget.dataset.metric })
  },

  onStandardTap(e) {
    const next = e.currentTarget.dataset.standard
    if (!next || next === this.data.standardKey) return
    store.update({ standard: next })
    this.setData({ standardKey: next })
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
