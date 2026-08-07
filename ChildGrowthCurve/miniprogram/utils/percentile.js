/**
 * 百分位/百分等级计算
 * 
 * 基于 WHO LMS (Lambda-Mu-Sigma) 方法实现
 * 
 * LMS 方法:
 *   - Z-score = ((value/M)^L - 1) / (L × S)  当 L ≠ 0
 *   - Z-score = ln(value/M) / S               当 L = 0
 *   - 百分位 = Φ(Z) × 100   (Φ 为标准正态累积分布函数)
 * 
 * 反向计算 (由百分位求值):
 *   - Z = Φ^(-1)(百分位/100)   (Φ^(-1) 为标准正态分位数函数)
 *   - value = M × (1 + L × S × Z)^(1/L)  当 L ≠ 0
 *   - value = M × exp(S × Z)              当 L = 0
 */

/* ≈ 标准正态累积分布函数的近似公式 (Abramowitz & Stegun) */
function _cdf(z) {
  var a1 = 0.254829592;
  var a2 = -0.284496736;
  var a3 = 1.421413741;
  var a4 = -1.453152027;
  var a5 = 1.061405429;
  var p = 0.3275911;
  var sign = z < 0 ? -1 : 1;
  var x = Math.abs(z) / Math.sqrt(2);
  var t = 1 / (1 + p * x);
  var erf = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

/* ≈ 标准正态分位数函数 (Rank 3.4) */
function _ppf(p) {
  var c0 = 2.515517;
  var c1 = 0.802853;
  var c2 = 0.010328;
  var d1 = 1.432788;
  var d2 = 0.189269;
  var d3 = 0.001308;
  if (p <= 0 || p >= 1) return p <= 0 ? -Infinity : Infinity;
  var pp = p <= 0.5 ? p : 1 - p;
  var t = Math.sqrt(Math.log(1 / (pp * pp)));
  var z = t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t);
  return p <= 0.5 ? -z : z;
}

/**
 * 通过线性插值从 LMS 表中获取指定日龄的 L、M、S 参数
 * @param {Array} lmsRows - [[ageDays, L, M, S], ...]
 * @param {number} ageDays - 目标日龄
 * @returns {{ L: number, M: number, S: number } | null}
 */
function _interpolateLms(lmsRows, ageDays) {
  if (!lmsRows || lmsRows.length === 0) return null;
  if (ageDays <= lmsRows[0][0]) {
    return { L: lmsRows[0][1], M: lmsRows[0][2], S: lmsRows[0][3] };
  }
  var last = lmsRows[lmsRows.length - 1];
  if (ageDays >= last[0]) {
    return { L: last[1], M: last[2], S: last[3] };
  }
  for (var i = 0; i < lmsRows.length - 1; i++) {
    var lo = lmsRows[i];
    var hi = lmsRows[i + 1];
    if (ageDays >= lo[0] && ageDays <= hi[0]) {
      var ratio = (ageDays - lo[0]) / (hi[0] - lo[0]);
      return {
        L: lo[1] + (hi[1] - lo[1]) * ratio,
        M: lo[2] + (hi[2] - lo[2]) * ratio,
        S: lo[3] + (hi[3] - lo[3]) * ratio
      };
    }
  }
  return { L: last[1], M: last[2], S: last[3] };
}

/**
 * 计算测量值在 LMS 标准中的 Z-score
 * @param {number} value - 测量值
 * @param {number} L - Box-Cox 偏度
 * @param {number} M - 中位数
 * @param {number} S - 变异系数
 * @returns {number} Z-score
 */
function calcZScore(value, L, M, S) {
  if (L === 0) {
    return Math.log(value / M) / S;
  }
  return (Math.pow(value / M, L) - 1) / (L * S);
}

/**
 * 通过 Z-score 反推该百分位对应的测量值
 * @param {number} percentile - 百分位 (0-100)
 * @param {number} L - Box-Cox 偏度
 * @param {number} M - 中位数
 * @param {number} S - 变异系数
 * @returns {number} 对应测量值
 */
function percentileToValue(percentile, L, M, S) {
  var z = _ppf(percentile / 100);
  if (L === 0) {
    return M * Math.exp(S * z);
  }
  return M * Math.pow(1 + L * S * z, 1 / L);
}

/**
 * 计算某个测量值在指定标准数据中的百分位
 * @param {{ lmsRows: Array }} standardData - 标准 LMS 数据
 * @param {number} ageDays - 孩子日龄
 * @param {number} value - 测量值
 * @returns {{percentile: number, zScore: number, evaluation: string} | null}
 */
function calcPercentile(standardData, ageDays, value) {
  if (!standardData || !standardData.lmsRows || value == null || value <= 0) return null;
  var lms = _interpolateLms(standardData.lmsRows, ageDays);
  if (!lms) return null;
  var z = calcZScore(value, lms.L, lms.M, lms.S);
  var pct = _cdf(z) * 100;

  // 医学评估分级
  var evalText;
  if (pct < 3) evalText = '偏下';
  else if (pct < 15) evalText = '中下';
  else if (pct < 85) evalText = '中等';
  else if (pct < 97) evalText = '中上';
  else evalText = '偏上';

  return {
    percentile: _round(pct, 1),
    zScore: _round(z, 2),
    evaluation: evalText
  };
}

/**
 * 根据标准数据计算指定百分位曲线上的值
 * 返回用于绘制曲线的数组: [{ ageDays, ageMonths, value }, ...]
 * @param {{ lmsRows: Array }} standardData - 标准 LMS 数据
 * @returns {{ p3: Array, p15: Array, p50: Array, p85: Array, p97: Array }}
 */
function calcCurvePoints(standardData) {
  if (!standardData || !standardData.lmsRows) return null;

  var ages = standardData.lmsRows;
  var curves = { p3: [], p15: [], p50: [], p85: [], p97: [] };
  var targets = [3, 15, 50, 85, 97];

  for (var i = 0; i < ages.length; i++) {
    var row = ages[i];
    var ageDays = row[0];
    var lms = { L: row[1], M: row[2], S: row[3] };

    for (var k = 0; k < targets.length; k++) {
      var pct = targets[k];
      var key = 'p' + pct;
      var val = percentileToValue(pct, lms.L, lms.M, lms.S);
      curves[key].push({
        ageDays: ageDays,
        ageMonths: parseFloat((ageDays / 30.4375).toFixed(1)),
        value: _round(val, pct === 50 ? 2 : 1)
      });
    }
  }
  return curves;
}

function _round(v, d) {
  var f = Math.pow(10, d);
  return Math.round(v * f) / f;
}

module.exports = {
  calcPercentile: calcPercentile,
  calcCurvePoints: calcCurvePoints,
  calcZScore: calcZScore,
  percentileToValue: percentileToValue,
  _interpolateLms: _interpolateLms
};
