var KEY_USER = 'cgc:user:v1';
var KEY_CHILDREN = 'cgc:children:v1';
var KEY_RECORDS = 'cgc:records:v1';
var KEY_SETTINGS_PREFIX = 'cgc:settings:v1:';
var KEY_INDEX_RECORDS_BY_CHILD_PREFIX = 'cgc:index:records_by_child:';
var KEY_INDEX_CHILDREN_BY_USER = 'cgc:index:children_by_user';
var KEY_PREFIX_ID_COUNTER = 'cgc:id_counter:';

var storage = require('../../utils/storage');
var uuid = require('../../utils/uuid');
var dateUtil = require('../../utils/date');

var LOCAL_USER_ID = 'local_user_1';

function _now() {
  return Date.now();
}

function _ensureUserInit() {
  var user = storage.get(KEY_USER, null);
  if (!user) {
    user = {
      id: LOCAL_USER_ID,
      openid: null,
      unionid: null,
      nickname: null,
      avatarUrl: null,
      isLoggedIn: false,
      language: 'zh-CN',
      theme: 'system',
      createdAt: _now(),
      updatedAt: _now(),
      deletedAt: null,
      syncStatus: 'local',
      syncedAt: null
    };
    storage.set(KEY_USER, user);
  }
  return user;
}

function _loadMap(key) {
  var obj = storage.get(key, null);
  if (!obj || typeof obj !== 'object') return {};
  return obj;
}

function _saveMap(key, map) {
  return storage.set(key, map);
}

function _loadArray(key) {
  var arr = storage.get(key, null);
  if (!Array.isArray(arr)) return [];
  return arr;
}

function _saveArray(key, arr) {
  return storage.set(key, arr);
}

function getCurrentUserId() {
  var user = _ensureUserInit();
  return user.id;
}

function getUser() {
  return _ensureUserInit();
}

function updateUser(patch) {
  var user = _ensureUserInit();
  var next = Object.assign({}, user, patch, { updatedAt: _now() });
  storage.set(KEY_USER, next);
  return next;
}

function listChildren(userId) {
  var uid = userId || getCurrentUserId();
  var childrenMap = _loadMap(KEY_CHILDREN);
  var list = [];
  Object.keys(childrenMap).forEach(function (id) {
    var c = childrenMap[id];
    if (c && c.userId === uid && !c.deletedAt) list.push(c);
  });
  list.sort(function (a, b) {
    return a.createdAt - b.createdAt;
  });
  return list;
}

function getChild(id) {
  if (!id) return null;
  var map = _loadMap(KEY_CHILDREN);
  var c = map[id];
  if (!c || c.deletedAt) return null;
  return c;
}

function createChild(userId, data) {
  var uid = userId || getCurrentUserId();
  var map = _loadMap(KEY_CHILDREN);
  var now = _now();
  var child = Object.assign({}, data, {
    id: uuid.v4(),
    userId: uid,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
    syncedAt: null
  });
  map[child.id] = child;
  _saveMap(KEY_CHILDREN, map);

  var childIds = _loadArray(KEY_INDEX_CHILDREN_BY_USER + ':' + uid);
  if (childIds.indexOf(child.id) < 0) {
    childIds.push(child.id);
    _saveArray(KEY_INDEX_CHILDREN_BY_USER + ':' + uid, childIds);
  }
  return child;
}

function updateChild(id, patch) {
  var map = _loadMap(KEY_CHILDREN);
  if (!map[id]) return null;
  map[id] = Object.assign({}, map[id], patch, {
    updatedAt: _now(),
    syncStatus: 'dirty'
  });
  _saveMap(KEY_CHILDREN, map);
  return map[id];
}

function softDeleteChild(id) {
  var map = _loadMap(KEY_CHILDREN);
  if (!map[id]) return false;
  map[id].deletedAt = _now();
  map[id].syncStatus = 'dirty';
  _saveMap(KEY_CHILDREN, map);
  return true;
}

function hardDeleteChild(id) {
  var map = _loadMap(KEY_CHILDREN);
  if (!map[id]) return false;
  delete map[id];
  _saveMap(KEY_CHILDREN, map);
  return true;
}

function listRecordsByChild(childId, opts) {
  if (!childId) return [];
  var idxKey = KEY_INDEX_RECORDS_BY_CHILD_PREFIX + childId;
  var ids = _loadArray(idxKey);
  var recordsMap = _loadMap(KEY_RECORDS);
  var list = [];
  ids.forEach(function (rid) {
    var r = recordsMap[rid];
    if (r && !r.deletedAt) {
      if (opts && opts.startDate && r.date < opts.startDate) return;
      if (opts && opts.endDate && r.date > opts.endDate) return;
      list.push(r);
    }
  });
  list.sort(function (a, b) {
    if (a.date === b.date) return b.createdAt - a.createdAt;
    return a.date < b.date ? 1 : -1;
  });
  if (opts && typeof opts.limit === 'number' && opts.limit > 0) {
    list = list.slice(0, opts.limit);
  }
  return list;
}

function listRecordsByDateRange(childId, startDate, endDate) {
  return listRecordsByChild(childId, { startDate: startDate, endDate: endDate });
}

function getRecord(id) {
  if (!id) return null;
  var map = _loadMap(KEY_RECORDS);
  var r = map[id];
  if (!r || r.deletedAt) return null;
  return r;
}

function getLatestRecord(childId) {
  var list = listRecordsByChild(childId, { limit: 1 });
  return list[0] || null;
}

function _pushRecordIndex(childId, recordId) {
  var idxKey = KEY_INDEX_RECORDS_BY_CHILD_PREFIX + childId;
  var ids = _loadArray(idxKey);
  if (ids.indexOf(recordId) < 0) {
    ids.push(recordId);
    _saveArray(idxKey, ids);
  }
}

function _removeRecordIndex(childId, recordId) {
  var idxKey = KEY_INDEX_RECORDS_BY_CHILD_PREFIX + childId;
  var ids = _loadArray(idxKey);
  var next = ids.filter(function (x) { return x !== recordId; });
  if (next.length !== ids.length) _saveArray(idxKey, next);
}

function createRecord(userId, data) {
  var uid = userId || getCurrentUserId();
  var map = _loadMap(KEY_RECORDS);
  var now = _now();
  var record = Object.assign({}, data, {
    id: uuid.v4(),
    userId: uid,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
    syncedAt: null
  });
  map[record.id] = record;
  _saveMap(KEY_RECORDS, map);
  _pushRecordIndex(record.childId, record.id);
  return record;
}

function bulkCreateRecords(userId, records) {
  var uid = userId || getCurrentUserId();
  var map = _loadMap(KEY_RECORDS);
  var now = _now();
  var childIndexUpdates = {};
  var results = [];
  records.forEach(function (data) {
    var record = Object.assign({}, data, {
      id: data.id && typeof data.id === 'string' && data.id.length > 10 ? data.id : uuid.v4(),
      userId: uid,
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now,
      deletedAt: data.deletedAt || null,
      syncStatus: data.syncStatus || 'dirty',
      syncedAt: data.syncedAt || null
    });
    if (!map[record.id]) {
      map[record.id] = record;
      if (!childIndexUpdates[record.childId]) childIndexUpdates[record.childId] = [];
      childIndexUpdates[record.childId].push(record.id);
      results.push(record);
    } else if (record.updatedAt >= map[record.id].updatedAt) {
      map[record.id] = record;
      if (!childIndexUpdates[record.childId]) childIndexUpdates[record.childId] = [];
      childIndexUpdates[record.childId].push(record.id);
      results.push(record);
    }
  });
  _saveMap(KEY_RECORDS, map);
  Object.keys(childIndexUpdates).forEach(function (childId) {
    var idxKey = KEY_INDEX_RECORDS_BY_CHILD_PREFIX + childId;
    var ids = _loadArray(idxKey);
    childIndexUpdates[childId].forEach(function (rid) {
      if (ids.indexOf(rid) < 0) ids.push(rid);
    });
    _saveArray(idxKey, ids);
  });
  return results;
}

function updateRecord(id, patch) {
  var map = _loadMap(KEY_RECORDS);
  if (!map[id]) return null;
  var oldChildId = map[id].childId;
  map[id] = Object.assign({}, map[id], patch, {
    updatedAt: _now(),
    syncStatus: 'dirty'
  });
  var newChildId = map[id].childId;
  if (oldChildId !== newChildId) {
    _removeRecordIndex(oldChildId, id);
    _pushRecordIndex(newChildId, id);
  }
  _saveMap(KEY_RECORDS, map);
  return map[id];
}

function softDeleteRecord(id) {
  var map = _loadMap(KEY_RECORDS);
  if (!map[id]) return false;
  map[id].deletedAt = _now();
  map[id].syncStatus = 'dirty';
  _saveMap(KEY_RECORDS, map);
  return true;
}

function listDirtyChildren(userId) {
  var uid = userId || getCurrentUserId();
  return listChildren(uid).filter(function (c) {
    return c.syncStatus !== 'synced';
  });
}

function listDirtyRecords(userId) {
  var uid = userId || getCurrentUserId();
  var map = _loadMap(KEY_RECORDS);
  var list = [];
  Object.keys(map).forEach(function (id) {
    var r = map[id];
    if (r && r.userId === uid && !r.deletedAt && r.syncStatus !== 'synced') {
      list.push(r);
    }
  });
  return list;
}

function markChildrenSynced(ids, syncedAt) {
  var map = _loadMap(KEY_CHILDREN);
  var ts = syncedAt || _now();
  ids.forEach(function (id) {
    if (map[id]) {
      map[id].syncStatus = 'synced';
      map[id].syncedAt = ts;
    }
  });
  _saveMap(KEY_CHILDREN, map);
}

function markRecordsSynced(ids, syncedAt) {
  var map = _loadMap(KEY_RECORDS);
  var ts = syncedAt || _now();
  ids.forEach(function (id) {
    if (map[id]) {
      map[id].syncStatus = 'synced';
      map[id].syncedAt = ts;
    }
  });
  _saveMap(KEY_RECORDS, map);
}

function getSettings(userId) {
  var uid = userId || getCurrentUserId();
  var key = KEY_SETTINGS_PREFIX + uid;
  var s = storage.get(key, null);
  if (!s) {
    var children = listChildren(uid);
    s = {
      id: 'settings_' + uid,
      userId: uid,
      standard: 'WHO',
      currentChildId: children[0] ? children[0].id : null,
      lastExportAt: null,
      lastBackupRemindAt: null,
      createdAt: _now(),
      updatedAt: _now()
    };
    storage.set(key, s);
  }
  return s;
}

function upsertSettings(userId, patch) {
  var uid = userId || getCurrentUserId();
  var current = getSettings(uid);
  var next = Object.assign({}, current, patch, { updatedAt: _now() });
  var key = KEY_SETTINGS_PREFIX + uid;
  storage.set(key, next);
  return next;
}

function getAllChildrenMap() {
  return _loadMap(KEY_CHILDREN);
}

function getAllRecordsMap() {
  return _loadMap(KEY_RECORDS);
}

function replaceAllChildrenMap(map) {
  _saveMap(KEY_CHILDREN, map);
}

function replaceAllRecordsMap(map) {
  var childrenMap = _loadMap(KEY_CHILDREN);
  Object.keys(childrenMap).forEach(function (cid) {
    var idxKey = KEY_INDEX_RECORDS_BY_CHILD_PREFIX + cid;
    storage.remove(idxKey);
  });
  _saveMap(KEY_RECORDS, map);
  Object.keys(map).forEach(function (rid) {
    var r = map[rid];
    if (r && !r.deletedAt) _pushRecordIndex(r.childId, rid);
  });
}

module.exports = {
  LOCAL_USER_ID: LOCAL_USER_ID,
  getCurrentUserId: getCurrentUserId,
  getUser: getUser,
  updateUser: updateUser,
  listChildren: listChildren,
  getChild: getChild,
  createChild: createChild,
  updateChild: updateChild,
  softDeleteChild: softDeleteChild,
  hardDeleteChild: hardDeleteChild,
  listRecordsByChild: listRecordsByChild,
  listRecordsByDateRange: listRecordsByDateRange,
  getRecord: getRecord,
  getLatestRecord: getLatestRecord,
  createRecord: createRecord,
  bulkCreateRecords: bulkCreateRecords,
  updateRecord: updateRecord,
  softDeleteRecord: softDeleteRecord,
  listDirtyChildren: listDirtyChildren,
  listDirtyRecords: listDirtyRecords,
  markChildrenSynced: markChildrenSynced,
  markRecordsSynced: markRecordsSynced,
  getSettings: getSettings,
  upsertSettings: upsertSettings,
  getAllChildrenMap: getAllChildrenMap,
  getAllRecordsMap: getAllRecordsMap,
  replaceAllChildrenMap: replaceAllChildrenMap,
  replaceAllRecordsMap: replaceAllRecordsMap
};
