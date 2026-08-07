const KEY = 'cgc_store_v1'

const defaultState = {
  isLoggedIn: true,
  currentChildId: 'child_1',
  children: [
    {
      id: 'child_1',
      name: '小芽儿',
      birthday: '2021-08-15',
      birthHeight: 50,
      birthWeight: 3.2,
      gender: 'female',
      avatar: '/assets/images/avatar-child.jpg'
    }
  ],
  records: [
    {
      id: 'r1',
      childId: 'child_1',
      date: '2023-10-20',
      ageMonths: 27,
      height: 92.0,
      weight: 13.5,
      head: 48.0
    },
    {
      id: 'r2',
      childId: 'child_1',
      date: '2023-09-15',
      ageMonths: 26,
      height: 91.8,
      weight: 12.9,
      head: 48.8
    },
    {
      id: 'r3',
      childId: 'child_1',
      date: '2023-08-10',
      ageMonths: 25,
      height: 90.5,
      weight: 12.5,
      head: 48.5
    }
  ],
  standard: 'WHO'
}

function init() {
  try {
    const raw = wx.getStorageSync(KEY)
    if (!raw) {
      wx.setStorageSync(KEY, defaultState)
    }
  } catch (e) {
    wx.setStorageSync(KEY, defaultState)
  }
}

function getState() {
  try {
    return wx.getStorageSync(KEY) || defaultState
  } catch (e) {
    return defaultState
  }
}

function setState(next) {
  wx.setStorageSync(KEY, next)
  return next
}

function update(patch) {
  const state = { ...getState(), ...patch }
  return setState(state)
}

function getCurrentChild() {
  const state = getState()
  return state.children.find((c) => c.id === state.currentChildId) || null
}

function getRecords() {
  const state = getState()
  return (state.records || [])
    .filter((r) => r.childId === state.currentChildId)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

function getLatestRecord() {
  const list = getRecords()
  return list[0] || null
}

function calcAgeMonths(birthday, atDate) {
  if (!birthday) return 0
  const birth = new Date(birthday.replace(/-/g, '/'))
  const ref = atDate
    ? new Date(String(atDate).replace(/-/g, '/'))
    : new Date()
  let months =
    (ref.getFullYear() - birth.getFullYear()) * 12 +
    (ref.getMonth() - birth.getMonth())
  if (ref.getDate() < birth.getDate()) months -= 1
  return months < 0 ? 0 : months
}

function formatAgeMonths(months) {
  const years = Math.floor(months / 12)
  const rem = months % 12
  if (years <= 0) return `${months}个月`
  if (rem === 0) return `${years}岁`
  return `${years}岁${rem}个月`
}

function calcAgeText(birthday) {
  return formatAgeMonths(calcAgeMonths(birthday))
}

function calcAgeTextAt(birthday, atDate) {
  return formatAgeMonths(calcAgeMonths(birthday, atDate))
}

function calcBmi(height, weight) {
  if (!height || !weight) return null
  const m = height / 100
  return Math.round((weight / (m * m)) * 10) / 10
}

function setLoggedIn(isLoggedIn) {
  return update({ isLoggedIn: !!isLoggedIn })
}

function clearRecordsForDemo() {
  const state = getState()
  return setState({ ...state, records: [] })
}

function restoreDemoData() {
  return setState({ ...defaultState })
}

module.exports = {
  init,
  getState,
  update,
  getCurrentChild,
  getRecords,
  getLatestRecord,
  calcAgeText,
  calcAgeTextAt,
  calcBmi,
  setLoggedIn,
  clearRecordsForDemo,
  restoreDemoData
}
