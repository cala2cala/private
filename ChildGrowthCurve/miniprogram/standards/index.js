/**
 * 标准数据入口
 * 统一管理 WHO 和 CN2022 儿童生长标准数据
 */

var who = require('./who');
var cn2022 = require('./cn2022');

var STANDARDS = {
  'WHO': who,
  'CN2022': cn2022
};

/**
 * 获取指定标准的 LMS 数据
 * @param {string} standardKey - 'WHO' | 'CN2022'
 * @param {string} metric - 'height' | 'weight' | 'head'
 * @param {string} gender - 'male' | 'female'
 * @returns {{ standard: string, metric: string, gender: string, lmsRows: Array }} 标准数据
 */
function getStandard(standardKey, metric, gender) {
  if (!STANDARDS[standardKey]) return null;
  return STANDARDS[standardKey].getStandardData(metric, gender);
}

/**
 * 获取所有可用标准列表
 */
function listStandards() {
  return Object.keys(STANDARDS).map(function (key) {
    return { key: key, label: key === 'WHO' ? 'WHO 标准' : '中国标准' };
  });
}

/**
 * 根据标准 key 获取可读名称
 */
function getStandardLabel(key) {
  var map = { 'WHO': 'WHO 标准', 'CN2022': '中国 2022 标准' };
  return map[key] || key;
}

module.exports = {
  getStandard: getStandard,
  listStandards: listStandards,
  getStandardLabel: getStandardLabel,
  WHO_KEY: 'WHO',
  CN2022_KEY: 'CN2022'
};
