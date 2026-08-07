var STORAGE_WARN_MB = 8;
var TOTAL_MB_LIMIT = 10;

function _calcSizeMb(obj) {
  try {
    var s = JSON.stringify(obj);
    return (s.length * 2) / 1024 / 1024;
  } catch (e) {
    return 0;
  }
}

function get(key, fallback) {
  try {
    var raw = wx.getStorageSync(key);
    if (raw === '' || raw === null || raw === undefined) {
      return fallback !== undefined ? fallback : null;
    }
    return raw;
  } catch (e) {
    console.error('[storage] get failed', key, e);
    return fallback !== undefined ? fallback : null;
  }
}

function set(key, value) {
  try {
    wx.setStorageSync(key, value);
    return true;
  } catch (e) {
    console.error('[storage] set failed', key, e);
    if (e && String(e.errMsg || '').indexOf('exceed') >= 0) {
      try {
        wx.showModal({
          title: '存储空间不足',
          content:
            '本地数据量较大（接近 ' +
            TOTAL_MB_LIMIT +
            'MB 上限），建议先到"个人中心 → 导入导出"备份数据后再继续使用。',
          showCancel: false
        });
      } catch (err) {}
    }
    return false;
  }
}

function remove(key) {
  try {
    wx.removeStorageSync(key);
    return true;
  } catch (e) {
    return false;
  }
}

function getInfo() {
  try {
    var info = wx.getStorageInfoSync();
    return {
      keys: info.keys || [],
      currentSize: info.currentSize || 0,
      limitSize: info.limitSize || TOTAL_MB_LIMIT * 1024,
      currentMb: (info.currentSize || 0) / 1024,
      isNearLimit: (info.currentSize || 0) / 1024 >= STORAGE_WARN_MB
    };
  } catch (e) {
    return {
      keys: [],
      currentSize: 0,
      limitSize: TOTAL_MB_LIMIT * 1024,
      currentMb: 0,
      isNearLimit: false
    };
  }
}

module.exports = {
  get: get,
  set: set,
  remove: remove,
  getInfo: getInfo,
  STORAGE_WARN_MB: STORAGE_WARN_MB,
  TOTAL_MB_LIMIT: TOTAL_MB_LIMIT
};
