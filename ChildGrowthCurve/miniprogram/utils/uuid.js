function v4() {
  if (
    typeof crypto !== 'undefined' &&
    crypto.getRandomValues &&
    /\[native code\]/.test(String(crypto.getRandomValues))
  ) {
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var h = [];
    for (var i = 0; i < 16; i++) h.push((b[i] < 16 ? '0' : '') + b[i].toString(16));
    return (
      h[0] + h[1] + h[2] + h[3] + '-' +
      h[4] + h[5] + '-' +
      h[6] + h[7] + '-' +
      h[8] + h[9] + '-' +
      h[10] + h[11] + h[12] + h[13] + h[14] + h[15]
    );
  }
  var d = Date.now();
  if (typeof performance !== 'undefined' && performance.now) {
    d += performance.now() * 1000;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    var r = (d + Math.random() * 16) % 16 | 0;
    d = Math.floor(d / 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

module.exports = { v4: v4 };
