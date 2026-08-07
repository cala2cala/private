function calcAgeMonths(birthday, atDate) {
  if (!birthday) return 0;
  var birth = new Date(String(birthday).replace(/-/g, '/'));
  var ref = atDate
    ? new Date(String(atDate).replace(/-/g, '/'))
    : new Date();
  var months =
    (ref.getFullYear() - birth.getFullYear()) * 12 +
    (ref.getMonth() - birth.getMonth());
  if (ref.getDate() < birth.getDate()) months -= 1;
  return months < 0 ? 0 : months;
}

function calcAgeDays(birthday, atDate) {
  if (!birthday) return 0;
  var birth = new Date(String(birthday).replace(/-/g, '/'));
  birth.setHours(0, 0, 0, 0);
  var ref = atDate
    ? new Date(String(atDate).replace(/-/g, '/'))
    : new Date();
  ref.setHours(0, 0, 0, 0);
  var ms = ref.getTime() - birth.getTime();
  var days = Math.floor(ms / (24 * 3600 * 1000));
  return days < 0 ? 0 : days;
}

function formatAgeMonths(months) {
  var years = Math.floor(months / 12);
  var rem = months % 12;
  if (months <= 0) return '0个月';
  if (years <= 0) return months + '个月';
  if (rem === 0) return years + '岁';
  return years + '岁' + rem + '个月';
}

function calcAgeText(birthday) {
  return formatAgeMonths(calcAgeMonths(birthday));
}

function calcAgeTextAt(birthday, atDate) {
  return formatAgeMonths(calcAgeMonths(birthday, atDate));
}

function todayIso() {
  var d = new Date();
  var m = d.getMonth() + 1;
  var day = d.getDate();
  return (
    d.getFullYear() + '-' +
    (m < 10 ? '0' : '') + m + '-' +
    (day < 10 ? '0' : '') + day
  );
}

function isValidDate(str) {
  if (!str || typeof str !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  var d = new Date(str.replace(/-/g, '/'));
  return !isNaN(d.getTime());
}

module.exports = {
  calcAgeMonths: calcAgeMonths,
  calcAgeDays: calcAgeDays,
  formatAgeMonths: formatAgeMonths,
  calcAgeText: calcAgeText,
  calcAgeTextAt: calcAgeTextAt,
  todayIso: todayIso,
  isValidDate: isValidDate
};
