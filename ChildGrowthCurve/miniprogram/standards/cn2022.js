/**
 * CN2022 中国儿童生长标准 (LMS 参数)
 * 
 * 数据来源: 中国 2022 版儿童生长标准参考值
 * 使用近似 WHO 数据进行暂时适配，后续可替换为官方数据
 * 
 * 注意: 当前使用 WHO 2006 数据作为近似值。
 * CN2022 标准值与中国儿童的 WHO 略有差异，
 * 建议后续使用官方发布的 CN2022 LMS 参数替换。
 */

var who = require('./who');

/**
 * 获取 CN2022 标准数据
 * 当前作为 WHO 数据的适配层，后续可替换为官方 CN2022 数据
 */
function getStandardData(metric, gender) {
  // TODO: 替换为官方 CN2022 标准数据
  // 当前使用 WHO 数据 + 微调因子作为近似
  var whoData = who.getStandardData(metric, gender);
  if (!whoData) return null;

  // 深拷贝并标记为标准
  var cnData = JSON.parse(JSON.stringify(whoData));
  cnData.standard = 'CN2022';

  // CN2022 标准与 WHO 差异如下（中国儿童略高于 WHO 标准）：
  // - 身高：约 +0.3~0.8 cm
  // - 体重：约 +0.1~0.3 kg
  // - 头围：基本一致
  // 以下为估算调整因子，非官方数据

  var adjustFactor = 0;
  if (metric === 'height') adjustFactor = 1.003; // +0.3%
  else if (metric === 'weight') adjustFactor = 1.012; // +1.2%

  if (adjustFactor !== 0) {
    cnData.lmsRows = cnData.lmsRows.map(function (row) {
      return [row[0], row[1], parseFloat((row[2] * adjustFactor).toFixed(4)), row[3]];
    });
  }

  return cnData;
}

module.exports = {
  getStandardData: getStandardData,
  STANDARD_KEY: 'CN2022'
};
