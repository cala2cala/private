var dateUtil = require('./date');

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isGender(v) {
  return v === 'male' || v === 'female';
}

function isInRange(v, min, max) {
  if (v === null || v === undefined || v === '') return true;
  var n = Number(v);
  if (isNaN(n)) return false;
  return n >= min && n <= max;
}

function validateChild(input) {
  var errors = [];
  if (!isNonEmptyString(input.name)) errors.push('请填写孩子昵称');
  if (!isGender(input.gender)) errors.push('请选择性别');
  if (!dateUtil.isValidDate(input.birthday)) errors.push('请选择正确的出生日期');

  var today = new Date();
  var birth = new Date(String(input.birthday).replace(/-/g, '/'));
  if (!isNaN(birth.getTime()) && birth.getTime() > today.getTime()) {
    errors.push('出生日期不能晚于今天');
  }

  if (!isInRange(input.birthHeight, 20, 70)) errors.push('出生身高范围不合理');
  if (!isInRange(input.birthWeight, 0.5, 10)) errors.push('出生体重范围不合理');
  if (!isInRange(input.birthHead, 20, 50)) errors.push('出生头围范围不合理');

  return { ok: errors.length === 0, errors: errors };
}

function validateRecord(input) {
  var errors = [];
  if (!dateUtil.isValidDate(input.date)) errors.push('请选择记录日期');

  var hasHeight = input.height !== null && input.height !== undefined && input.height !== '';
  var hasWeight = input.weight !== null && input.weight !== undefined && input.weight !== '';
  var hasHead = input.head !== null && input.head !== undefined && input.head !== '';
  if (!hasHeight && !hasWeight && !hasHead) {
    errors.push('身高、体重、头围至少填写一项');
  }

  var today = new Date();
  var d = new Date(String(input.date).replace(/-/g, '/'));
  if (!isNaN(d.getTime()) && d.getTime() > today.getTime()) {
    errors.push('记录日期不能晚于今天');
  }

  if (hasHeight && !isInRange(input.height, 30, 180)) errors.push('身高范围不合理');
  if (hasWeight && !isInRange(input.weight, 0.5, 120)) errors.push('体重范围不合理');
  if (hasHead && !isInRange(input.head, 20, 80)) errors.push('头围范围不合理');

  return { ok: errors.length === 0, errors: errors };
}

module.exports = {
  isNonEmptyString: isNonEmptyString,
  isGender: isGender,
  isInRange: isInRange,
  validateChild: validateChild,
  validateRecord: validateRecord
};
