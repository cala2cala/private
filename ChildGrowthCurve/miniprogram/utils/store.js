var localRaw = require('../repositories/local/index');
var dateUtil = require('./date');
var RecordService = require('../services/record');

function _getApp() {
  return typeof getApp === 'function' ? getApp() : null;
}

function init() {
  try {
    var app = _getApp();
    if (!app || !app.$repos) {
      localRaw.getUser();
    }
  } catch (e) {}
}

function getState() {
  var userId = localRaw.getCurrentUserId();
  var user = localRaw.getUser();
  var settings = localRaw.getSettings(userId);
  var children = localRaw.listChildren(userId);
  var records = [];
  children.forEach(function (c) {
    records = records.concat(localRaw.listRecordsByChild(c.id));
  });
  return {
    user: user,
    isLoggedIn: !!(user && user.isLoggedIn),
    currentChildId: settings ? settings.currentChildId : null,
    children: children,
    records: records,
    standard: settings ? settings.standard : 'WHO'
  };
}

function setState(next) {
  console.warn('[store.setState] 已废弃，改用 repositories/* 或 services/*');
  return next;
}

function update(patch) {
  if (!patch) return getState();
  if (patch.standard) {
    var userId = localRaw.getCurrentUserId();
    localRaw.upsertSettings(userId, { standard: patch.standard });
  }
  if (patch.isLoggedIn !== undefined) {
    localRaw.updateUser({ isLoggedIn: !!patch.isLoggedIn });
  }
  return getState();
}

function getCurrentChild() {
  var app = _getApp();
  if (app && app.$child) return app.$child.getCurrent();
  var userId = localRaw.getCurrentUserId();
  var settings = localRaw.getSettings(userId);
  if (settings && settings.currentChildId) {
    var c = localRaw.getChild(settings.currentChildId);
    if (c) return c;
  }
  var list = localRaw.listChildren(userId);
  return list[0] || null;
}

function getRecords() {
  var app = _getApp();
  if (app && app.$record) {
    var cur = getCurrentChild();
    if (!cur) return [];
    return app.$record.list(cur.id);
  }
  var cur = getCurrentChild();
  if (!cur) return [];
  return localRaw.listRecordsByChild(cur.id);
}

function getLatestRecord() {
  var list = getRecords();
  return list[0] || null;
}

var calcAgeMonths = dateUtil.calcAgeMonths;
var formatAgeMonths = dateUtil.formatAgeMonths;
var calcAgeText = dateUtil.calcAgeText;
var calcAgeTextAt = dateUtil.calcAgeTextAt;
var calcBmi = RecordService.prototype.calcBmi;

function setLoggedIn(isLoggedIn) {
  localRaw.updateUser({ isLoggedIn: !!isLoggedIn });
  return getState();
}

function login(_a) {
  var a = _a || {};
  localRaw.updateUser({ isLoggedIn: true, nickname: a.nickname || null, avatarUrl: a.avatarUrl || null });
  return getState();
}

function clearRecordsForDemo() {
  var userId = localRaw.getCurrentUserId();
  var children = localRaw.listChildren(userId);
  children.forEach(function (c) {
    var recs = localRaw.listRecordsByChild(c.id);
    recs.forEach(function (r) {
      localRaw.softDeleteRecord(r.id);
    });
  });
  return getState();
}

function restoreDemoData() {
  var userId = localRaw.LOCAL_USER_ID;
  var user = localRaw.getUser();
  var existing = localRaw.listChildren(userId);
  if (!existing.length) {
    var child = localRaw.createChild(userId, {
      name: '小芽儿',
      birthday: '2021-08-15',
      birthHeight: 50,
      birthWeight: 3.2,
      birthHead: 34,
      gender: 'female',
      avatar: '/assets/images/avatar-child.jpg',
      note: ''
    });
    localRaw.upsertSettings(userId, { currentChildId: child.id });
    var records = [
      { childId: child.id, date: '2023-10-20', height: 92.0, weight: 13.5, head: 48.0, source: 'manual' },
      { childId: child.id, date: '2023-09-15', height: 91.8, weight: 12.9, head: 48.8, source: 'manual' },
      { childId: child.id, date: '2023-08-10', height: 90.5, weight: 12.5, head: 48.5, source: 'manual' }
    ];
    localRaw.bulkCreateRecords(userId, records);
  } else {
    localRaw.listChildren(userId).forEach(function (c) {
      var cmap = localRaw.getAllChildrenMap();
      if (cmap[c.id]) { cmap[c.id].deletedAt = null; localRaw.replaceAllChildrenMap(cmap); }
    });
    var rmap = localRaw.getAllRecordsMap();
    Object.keys(rmap).forEach(function (rid) {
      rmap[rid].deletedAt = null;
    });
    localRaw.replaceAllRecordsMap(rmap);
  }
  return getState();
}

module.exports = {
  init: init,
  getState: getState,
  setState: setState,
  update: update,
  getCurrentChild: getCurrentChild,
  getRecords: getRecords,
  getLatestRecord: getLatestRecord,
  calcAgeMonths: calcAgeMonths,
  formatAgeMonths: formatAgeMonths,
  calcAgeText: calcAgeText,
  calcAgeTextAt: calcAgeTextAt,
  calcBmi: calcBmi,
  setLoggedIn: setLoggedIn,
  login: login,
  clearRecordsForDemo: clearRecordsForDemo,
  restoreDemoData: restoreDemoData
};
