const app = getApp();
const store = require('../../utils/store');

Page({
  data: {
    statusBarHeight: 20,
    isLoggedIn: false,
    hasRecords: false,
    child: null,
    ageText: '',
    latest: null,
    bmi: null,
    metric: 'height',
    standardKey: 'WHO',
    recordAgeText: '',
    metrics: [],
    insight: null
  },

  /* ---- 缓存引用 ---- */
  _child: null,
  _activeMetric: 'height',
  _activeStandard: 'WHO',

  onLoad: function () {
    var sys = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 });
  },

  onShow: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 });
    }
    this.refresh();
  },

  /* ========== 数据加载 ========== */

  refresh: function () {
    var self = this;
    var state = store.getState();
    var isLoggedIn = !!state.isLoggedIn;

    if (!app || !app.$child || !app.$record) {
      self._legacyRefresh(isLoggedIn);
      return;
    }

    if (!isLoggedIn) {
      self._child = null;
      self.setData({ isLoggedIn: false, hasRecords: false, child: null });
      return;
    }

    var child = app.$child.getCurrent();
    if (!child) {
      self._child = null;
      self.setData({ isLoggedIn: true, hasRecords: false, child: null });
      return;
    }

    var latest = child ? app.$record.getLatest(child.id) : null;
    var settings = app.$repos ? app.$repos.settings.get() : {};
    var standardKey = (settings && settings.standard) || 'WHO';

    var ageText = app.$child.getAgeText(child);
    var recordAgeText = latest && child ? app.$record.calcAgeTextAt(child, latest.date) : '';
    var summary = app.$record.calcSummary(child, latest, standardKey);

    self._child = child;
    self._activeMetric = self.data.metric || 'height';
    self._activeStandard = standardKey;

    self.setData({
      isLoggedIn: true,
      hasRecords: !!latest,
      child: child,
      ageText: ageText,
      latest: latest,
      bmi: summary.bmi,
      recordAgeText: recordAgeText,
      metrics: summary.metrics,
      insight: summary.insight,
      standardKey: standardKey
    });
  },

  _legacyRefresh: function (isLoggedIn) {
    var store = require('../../utils/store');
    var state = store.getState();
    isLoggedIn = isLoggedIn !== undefined ? isLoggedIn : !!state.isLoggedIn;

    if (!isLoggedIn) {
      this._child = null;
      this.setData({ isLoggedIn: false, hasRecords: false, child: null });
      return;
    }

    var child = store.getCurrentChild();
    var latest = store.getLatestRecord();
    var standardKey = state.standard === 'CN' ? 'CN' : 'WHO';
    var bmi = latest ? store.calcBmi(latest.height, latest.weight) : null;
    var ageText = child ? store.calcAgeText(child.birthday) : '';
    var recordAgeText = latest && child ? store.calcAgeTextAt(child.birthday, latest.date) : '';
    var metrics = this._buildMetrics(latest, bmi);

    this._child = child;

    this.setData({
      isLoggedIn: true,
      hasRecords: !!latest,
      child: child,
      ageText: ageText,
      latest: latest,
      bmi: bmi,
      recordAgeText: recordAgeText,
      metrics: metrics,
      standardKey: standardKey,
      insight: { tags: [], body: '使用新版服务后可查看智能解读', tip: '请使用 app.$child 和 app.$record 初始化' }
    });
  },

  _buildMetrics: function (latest, bmi) {
    if (!latest) return [];
    var fmt = function (n) { return (Number(n) % 1 === 0 ? String(n) : Number(n).toFixed(1)); };
    return [
      { key: 'height', label: '身高', value: fmt(latest.height), unit: 'CM', badge: '--', badgeType: 'percentile', icon: '/assets/icons/metric-height.svg' },
      { key: 'weight', label: '体重', value: fmt(latest.weight), unit: 'KG', badge: '--', badgeType: 'percentile', icon: '/assets/icons/metric-weight.svg' },
      { key: 'head', label: '头围', value: fmt(latest.head), unit: 'CM', badge: '--', badgeType: 'percentile', icon: '/assets/icons/metric-head.svg' },
      { key: 'bmi', label: 'BMI', value: bmi != null ? fmt(bmi) : '--', unit: '指数', badge: '--', badgeType: 'status', icon: '/assets/icons/metric-bmi.svg' }
    ];
  },

  /* ========== 交互：切换指标 / 标准 ========== */

  onMetricTap: function (e) {
    var metric = e.currentTarget.dataset.metric;
    if (!metric || metric === 'bmi' || metric === this._activeMetric) return;

    this._activeMetric = metric;
    this.setData({ metric: metric });
  },

  onStandardTap: function (e) {
    var next = e.currentTarget.dataset.standard;
    if (!next || next === this._activeStandard) return;

    this._activeStandard = next;
    this.setData({ standardKey: next });

    if (app && app.$repos) {
      app.$repos.settings.upsert(null, { standard: next });
    }

    this.refresh();
  },

  onSelectChild: function () {
    wx.navigateTo({ url: '/pages/child-switch/child-switch' });
  },

  onAddRecord: function () {
    wx.switchTab({ url: '/pages/records/records' });
  },

  onToggleEmpty: function () {
    var latest;
    if (app && app.$record) {
      var child = app.$child.getCurrent();
      latest = child ? app.$record.getLatest(child.id) : null;
    } else {
      var store = require('../../utils/store');
      latest = store.getLatestRecord();
    }
    if (latest) {
      var store = require('../../utils/store');
      store.clearRecordsForDemo();
    } else {
      var store2 = require('../../utils/store');
      store2.restoreDemoData();
    }
    this.refresh();
  },

  onGoLogin: function () {
    wx.switchTab({ url: '/pages/profile/profile' });
  }
});
