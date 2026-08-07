var dateUtil = require('../utils/date');
var validator = require('../utils/validator');
var standards = require('../standards/index');
var percentile = require('../utils/percentile');

function calcBmi(height, weight) {
  if (!height || !weight) return null;
  var m = Number(height) / 100;
  var w = Number(weight);
  if (m <= 0 || w <= 0) return null;
  var bmi = w / (m * m);
  return Math.round(bmi * 10) / 10;
}

function RecordService(repos, childService) {
  this.repos = repos;
  this.childService = childService;
}

RecordService.prototype.list = function (childId, opts) {
  return this.repos.record.listByChild(childId, opts);
};

RecordService.prototype.listByDateRange = function (childId, startDate, endDate) {
  return this.repos.record.listByDateRange(childId, startDate, endDate);
};

RecordService.prototype.get = function (id) {
  return this.repos.record.get(id);
};

RecordService.prototype.getLatest = function (childId) {
  return this.repos.record.getLatest(childId);
};

RecordService.prototype.add = function (childId, input, userId) {
  var uid = userId || this.repos.getCurrentUserId();
  var child = this.childService.get(childId);
  if (!child) return { ok: false, errors: ['孩子档案不存在'] };
  var payload = Object.assign({}, input || {});
  payload.date = input.date || dateUtil.todayIso();
  payload.height = input.height != null && input.height !== '' ? Number(input.height) : null;
  payload.weight = input.weight != null && input.weight !== '' ? Number(input.weight) : null;
  payload.head = input.head != null && input.head !== '' ? Number(input.head) : null;
  payload.note = input.note || null;
  var v = validator.validateRecord(payload);
  if (!v.ok) return { ok: false, errors: v.errors };
  var ageMonths = dateUtil.calcAgeMonths(child.birthday, payload.date);
  var ageDays = dateUtil.calcAgeDays(child.birthday, payload.date);
  var bmi = calcBmi(payload.height, payload.weight);
  var data = Object.assign({}, payload, {
    childId: childId,
    ageMonths: ageMonths,
    ageDays: ageDays,
    bmi: bmi,
    source: input.source || 'manual'
  });
  var record = this.repos.record.create(uid, data);
  return { ok: true, data: record };
};

RecordService.prototype.bulkImport = function (records, userId) {
  var uid = userId || this.repos.getCurrentUserId();
  var list = [];
  var errors = [];
  var self = this;
  (records || []).forEach(function (input, idx) {
    var child = input.childId ? self.childService.get(input.childId) : null;
    if (!child) {
      errors.push('第' + (idx + 1) + '条：孩子不存在');
      return;
    }
    var date = input.date || dateUtil.todayIso();
    if (!dateUtil.isValidDate(date)) {
      errors.push('第' + (idx + 1) + '条：日期错误');
      return;
    }
    var ageMonths = dateUtil.calcAgeMonths(child.birthday, date);
    var ageDays = dateUtil.calcAgeDays(child.birthday, date);
    var h = input.height != null && input.height !== '' ? Number(input.height) : null;
    var w = input.weight != null && input.weight !== '' ? Number(input.weight) : null;
    if (!h && !w && !input.head) {
      errors.push('第' + (idx + 1) + '条：身高/体重/头围至少一项');
      return;
    }
    list.push({
      id: input.id,
      childId: child.id,
      date: date,
      ageMonths: ageMonths,
      ageDays: ageDays,
      height: h,
      weight: w,
      head: input.head != null && input.head !== '' ? Number(input.head) : null,
      bmi: calcBmi(h, w),
      note: input.note || null,
      source: input.source || 'import',
      createdAt: input.createdAt || Date.now(),
      updatedAt: input.updatedAt || Date.now()
    });
  });
  if (errors.length) return { ok: false, errors: errors };
  var results = this.repos.record.bulkCreate(uid, list);
  return { ok: true, data: results, skipped: list.length - results.length };
};

RecordService.prototype.update = function (id, patch) {
  if (!id) return { ok: false, errors: ['缺少记录ID'] };
  var existing = this.repos.record.get(id);
  if (!existing) return { ok: false, errors: ['记录不存在'] };
  var child = this.childService.get(existing.childId);
  if (!child) return { ok: false, errors: ['关联的孩子档案已不存在'] };
  var merged = Object.assign({}, existing, patch || {});
  var v = validator.validateRecord(merged);
  if (!v.ok) return { ok: false, errors: v.errors };
  var clean = {};
  var needsRecalc = false;
  ['date', 'note', 'source'].forEach(function (k) {
    if (patch && patch[k] !== undefined) {
      clean[k] = patch[k];
      if (k === 'date') needsRecalc = true;
    }
  });
  ['height', 'weight', 'head'].forEach(function (k) {
    if (patch && patch[k] !== undefined) {
      clean[k] = patch[k] != null && patch[k] !== '' ? Number(patch[k]) : null;
      needsRecalc = true;
    }
  });
  if (needsRecalc) {
    var d = clean.date || existing.date;
    var h = clean.height != null ? clean.height : existing.height;
    var w = clean.weight != null ? clean.weight : existing.weight;
    clean.ageMonths = dateUtil.calcAgeMonths(child.birthday, d);
    clean.ageDays = dateUtil.calcAgeDays(child.birthday, d);
    clean.bmi = calcBmi(h, w);
  }
  var updated = this.repos.record.update(id, clean);
  return { ok: true, data: updated };
};

RecordService.prototype.remove = function (id, opts) {
  if (!id) return false;
  if (opts && opts.hard === true) {
    this.repos.record.hardDelete && this.repos.record.hardDelete(id);
  } else {
    this.repos.record.softDelete(id);
  }
  return true;
};

RecordService.prototype.calcBmi = calcBmi;

RecordService.prototype.calcAgeTextAt = function (child, date) {
  if (!child) return '';
  return dateUtil.calcAgeTextAt(child.birthday, date);
};

/**
 * 计算单条记录在给定标准下的百分位
 * @param {Object} child - 孩子档案
 * @param {Object} record - 生长记录
 * @param {string} standardKey - 'WHO' | 'CN2022'
 * @returns {Object} { height: {}, weight: {}, head: {} }
 */
RecordService.prototype.calcPercentile = function (child, record, standardKey) {
  if (!child || !record || !record.ageDays) return null;
  var stdKey = standardKey || 'WHO';
  var result = {};
  ['height', 'weight', 'head'].forEach(function (metric) {
    var val = record[metric];
    if (val == null || val <= 0 || !child.gender) {
      result[metric] = null;
      return;
    }
    var std = standards.getStandard(stdKey, metric, child.gender);
    if (!std) {
      result[metric] = null;
      return;
    }
    var pct = percentile.calcPercentile(std, record.ageDays, val);
    result[metric] = pct;
  });
  return result;
};

/**
 * 生成指标解读文案
 * @param {Object} pctResult - calcPercentile 的返回值
 * @param {Object} bmi - BMI 值
 * @returns {Object} { tags: [], body: '', tip: '' }
 */
RecordService.prototype.generateInsight = function (pctResult, bmi) {
  var tags = [];
  var parts = [];
  if (!pctResult) {
    return { tags: [], body: '暂无数据，请先添加生长记录。', tip: '定期记录宝宝的身高、体重和头围，系统将为您生成专业的生长评估。' };
  }

  if (pctResult.height) {
    var hPct = pctResult.height.percentile;
    var hText = hPct >= 85 ? '身高优秀' : hPct >= 50 ? '身高中上' : hPct >= 15 ? '身高中等' : '身高偏矮';
    tags.push({ text: hText, type: hPct >= 50 ? 'primary' : 'muted' });
    if (hPct >= 85) parts.push('身高生长趋势非常好，处于同龄宝宝的前' + Math.round(hPct) + '%水平');
    else if (hPct >= 50) parts.push('身高处于同龄宝宝的中上水平，生长趋势良好');
    else if (hPct >= 15) parts.push('身高处于正常范围');
    else parts.push('身高略低于同龄平均水平，建议关注生长趋势');
  }

  if (pctResult.weight) {
    var wPct = pctResult.weight.percentile;
    var wText = wPct >= 85 ? '体重偏重' : wPct >= 50 ? '体重达标' : wPct >= 15 ? '体重正常' : '体重偏轻';
    tags.push({ text: wText, type: wPct >= 15 && wPct <= 85 ? 'primary' : 'muted' });
    if (wPct >= 85) parts.push('体重略高于平均水平，注意均衡饮食');
    else if (wPct >= 15) parts.push('体重增长平稳，在正常范围');
    else parts.push('体重偏轻，建议加强营养');
  }

  if (pctResult.head) {
    var hdPct = pctResult.head.percentile;
    var hdText = hdPct >= 15 && hdPct <= 85 ? '头围正常' : '头围关注';
    tags.push({ text: hdText, type: hdPct >= 15 && hdPct <= 85 ? 'primary' : 'muted' });
  }

  var body = parts.length ? parts.join('。') + '。' : '各项指标均在正常范围内，宝宝生长状况良好。';
  var tip = '建议每1-3个月测量一次，持续追踪生长曲线。春夏季节多户外活动，有助于骨骼发育。';

  if (bmi != null && (bmi < 14 || bmi > 18)) {
    tip = 'BMI指数偏离正常范围，建议咨询儿科医生。' + tip;
  }

  return { tags: tags, body: body, tip: tip };
};

/**
 * 获取首页完整摘要（指标卡片 + 百分位 + 解读）
 */
RecordService.prototype.calcSummary = function (child, latest, standardKey) {
  if (!child || !latest) return { metrics: [], pctResult: null, insight: null, curve: null };

  var stdKey = standardKey || 'WHO';
  var bmi = calcBmi(latest.height, latest.weight);
  var pctResult = this.calcPercentile(child, latest, stdKey);
  var insight = this.generateInsight(pctResult, bmi);

  function fmt(n) {
    if (n == null) return '--';
    var num = Number(n);
    return num % 1 === 0 ? String(num) : num.toFixed(1);
  }

  function pctBadge(pct) {
    if (!pct) return { text: '--', type: 'percentile' };
    return { text: 'P' + Math.round(pct.percentile), type: 'percentile' };
  }

  function bmiEval(bmiVal) {
    if (bmiVal == null) return { text: '--', type: 'status' };
    if (bmiVal < 14) return { text: '偏瘦', type: 'status' };
    if (bmiVal <= 17) return { text: '正常', type: 'status' };
    if (bmiVal <= 18) return { text: '偏胖', type: 'status' };
    return { text: '超重', type: 'status' };
  }

  var metrics = [
    {
      key: 'height', label: '身高', value: fmt(latest.height), unit: 'CM',
      icon: '/assets/icons/metric-height.svg',
      badge: pctResult && pctResult.height ? 'P' + Math.round(pctResult.height.percentile) : '--',
      badgeType: 'percentile',
      pctResult: pctResult ? pctResult.height : null
    },
    {
      key: 'weight', label: '体重', value: fmt(latest.weight), unit: 'KG',
      icon: '/assets/icons/metric-weight.svg',
      badge: pctResult && pctResult.weight ? 'P' + Math.round(pctResult.weight.percentile) : '--',
      badgeType: 'percentile',
      pctResult: pctResult ? pctResult.weight : null
    },
    {
      key: 'head', label: '头围', value: fmt(latest.head), unit: 'CM',
      icon: '/assets/icons/metric-head.svg',
      badge: pctResult && pctResult.head ? 'P' + Math.round(pctResult.head.percentile) : '--',
      badgeType: 'percentile',
      pctResult: pctResult ? pctResult.head : null
    },
    {
      key: 'bmi', label: 'BMI', value: bmi != null ? fmt(bmi) : '--', unit: '指数',
      icon: '/assets/icons/metric-bmi.svg',
      badge: bmiEval(bmi).text, badgeType: 'status', pctResult: null
    }
  ];

  // 生成图表曲线数据
  var metricKey = 'height';
  if (pctResult && pctResult.weight && latest.weight && !latest.height) metricKey = 'weight';
  if (pctResult && pctResult.head && latest.head && !latest.height && !latest.weight) metricKey = 'head';

  var curve = null;
  if (child.gender) {
    var std = standards.getStandard(stdKey, metricKey, child.gender);
    if (std) {
      curve = percentile.calcCurvePoints(std);
      curve.metricKey = metricKey;
    }
  }

  return {
    metrics: metrics,
    pctResult: pctResult,
    insight: insight,
    curve: curve,
    bmi: bmi
  };
};

/**
 * 获取指定指标的生长曲线数据（包含孩子所有记录点）
 */
RecordService.prototype.getChartData = function (child, metric, standardKey) {
  if (!child || !child.gender) return null;
  var stdKey = standardKey || 'WHO';
  var std = standards.getStandard(stdKey, metric, child.gender);
  if (!std) return null;

  var curve = percentile.calcCurvePoints(std);
  curve.metricKey = metric;

  // 获取孩子的所有记录作为数据点
  var records = null;
  try {
    records = this.repos.record.listByChild(child.id);
  } catch (e) {
    records = [];
  }

  var points = (records || []).map(function (r) {
    if (r[metric] == null || r[metric] <= 0 || r.ageDays == null) return null;
    var pct = percentile.calcPercentile(std, r.ageDays, r[metric]);
    return {
      date: r.date,
      ageDays: r.ageDays,
      ageMonths: r.ageMonths,
      value: r[metric],
      percentile: pct ? pct.percentile : null
    };
  }).filter(function (p) { return p !== null; })
    .sort(function (a, b) { return a.ageDays - b.ageDays; });

  return { curve: curve, points: points };
};

RecordService.prototype.formatMetrics = function (latest, bmi) {
  if (!latest) return [];
  function fmt(n) {
    if (n == null) return '--';
    var num = Number(n);
    return num % 1 === 0 ? String(num) : num.toFixed(1);
  }
  return [
    { key: 'height', label: '身高', value: fmt(latest.height), unit: 'CM', icon: '/assets/icons/metric-height.svg' },
    { key: 'weight', label: '体重', value: fmt(latest.weight), unit: 'KG', icon: '/assets/icons/metric-weight.svg' },
    { key: 'head', label: '头围', value: fmt(latest.head), unit: 'CM', icon: '/assets/icons/metric-head.svg' },
    { key: 'bmi', label: 'BMI', value: bmi != null ? fmt(bmi) : '--', unit: '指数', icon: '/assets/icons/metric-bmi.svg' }
  ];
};

module.exports = RecordService;
