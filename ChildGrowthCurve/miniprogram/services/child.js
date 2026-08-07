var dateUtil = require('../utils/date');
var validator = require('../utils/validator');

function ChildService(repos) {
  this.repos = repos;
}

ChildService.prototype.list = function (userId) {
  var uid = userId || this.repos.getCurrentUserId();
  return this.repos.child.list(uid);
};

ChildService.prototype.get = function (id) {
  return this.repos.child.get(id);
};

ChildService.prototype.getCurrent = function (userId) {
  var uid = userId || this.repos.getCurrentUserId();
  var settings = this.repos.settings.get(uid);
  if (settings && settings.currentChildId) {
    var c = this.repos.child.get(settings.currentChildId);
    if (c) return c;
  }
  var list = this.list(uid);
  if (!list.length) return null;
  this.setCurrent(list[0].id, uid);
  return list[0];
};

ChildService.prototype.setCurrent = function (childId, userId) {
  var uid = userId || this.repos.getCurrentUserId();
  this.repos.settings.upsert(uid, { currentChildId: childId });
  return this.repos.child.get(childId);
};

ChildService.prototype.create = function (input, userId) {
  var uid = userId || this.repos.getCurrentUserId();
  var v = validator.validateChild(input);
  if (!v.ok) return { ok: false, errors: v.errors };
  var data = {
    name: String(input.name || '').trim(),
    gender: input.gender,
    birthday: input.birthday,
    birthHeight: input.birthHeight != null && input.birthHeight !== '' ? Number(input.birthHeight) : null,
    birthWeight: input.birthWeight != null && input.birthWeight !== '' ? Number(input.birthWeight) : null,
    birthHead: input.birthHead != null && input.birthHead !== '' ? Number(input.birthHead) : null,
    avatar: input.avatar || null,
    note: input.note || null
  };
  var child = this.repos.child.create(uid, data);
  var settings = this.repos.settings.get(uid);
  if (!settings || !settings.currentChildId) {
    this.repos.settings.upsert(uid, { currentChildId: child.id });
  }
  return { ok: true, data: child };
};

ChildService.prototype.update = function (id, patch) {
  if (!id) return { ok: false, errors: ['缺少孩子ID'] };
  var existing = this.repos.child.get(id);
  if (!existing) return { ok: false, errors: ['孩子档案不存在'] };
  var merged = Object.assign({}, existing, patch || {});
  var v = validator.validateChild(merged);
  if (!v.ok) return { ok: false, errors: v.errors };
  var clean = {};
  ['name', 'gender', 'birthday', 'avatar', 'note'].forEach(function (k) {
    if (patch && patch[k] !== undefined) clean[k] = patch[k];
  });
  if (patch && patch.birthHeight !== undefined) {
    clean.birthHeight = patch.birthHeight != null && patch.birthHeight !== '' ? Number(patch.birthHeight) : null;
  }
  if (patch && patch.birthWeight !== undefined) {
    clean.birthWeight = patch.birthWeight != null && patch.birthWeight !== '' ? Number(patch.birthWeight) : null;
  }
  if (patch && patch.birthHead !== undefined) {
    clean.birthHead = patch.birthHead != null && patch.birthHead !== '' ? Number(patch.birthHead) : null;
  }
  var updated = this.repos.child.update(id, clean);
  return { ok: true, data: updated };
};

ChildService.prototype.remove = function (id, opts) {
  if (!id) return false;
  var uid = this.repos.getCurrentUserId();
  if (opts && opts.hard === true) {
    this.repos.child.hardDelete(id);
  } else {
    this.repos.child.softDelete(id);
  }
  var settings = this.repos.settings.get(uid);
  if (settings && settings.currentChildId === id) {
    var list = this.list(uid);
    this.repos.settings.upsert(uid, {
      currentChildId: list[0] ? list[0].id : null
    });
  }
  return true;
};

ChildService.prototype.getAgeText = function (child, atDate) {
  if (!child) return '';
  return dateUtil.calcAgeTextAt(child.birthday, atDate);
};

ChildService.prototype.getAgeMonths = function (child, atDate) {
  if (!child) return 0;
  return dateUtil.calcAgeMonths(child.birthday, atDate);
};

ChildService.prototype.getAgeDays = function (child, atDate) {
  if (!child) return 0;
  return dateUtil.calcAgeDays(child.birthday, atDate);
};

module.exports = ChildService;
