# 09 — API 接口文档

> 当前版本为纯本地存储，无远程 API。以下为内部 Service 和 Repository 的接口文档。

---

## ChildService（`services/child.js`）

### `childService.list(userId?)` → `Child[]`

获取用户的所有孩子列表。

### `childService.get(id)` → `Child | null`

根据孩子 ID 获取详情。

### `childService.getCurrent(userId?)` → `Child | null`

获取当前选中孩子。如果未设置，自动选第一个孩子。

### `childService.setCurrent(childId, userId?)` → `Child`

切换当前孩子。

### `childService.create(input, userId?)` → `{ ok, data?, errors? }`

创建孩子档案。

**input 参数**:
| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| name | string | ✅ | 孩子昵称 |
| gender | 'male' | 'female' | ✅ | 性别 |
| birthday | string (YYYY-MM-DD) | ✅ | 出生日期 |
| birthHeight | number | ❌ | 出生身高(cm)，范围 20-70 |
| birthWeight | number | ❌ | 出生体重(kg)，范围 0.5-10 |
| birthHead | number | ❌ | 出生头围(cm)，范围 20-50 |
| avatar | string | ❌ | 头像 URL |
| note | string | ❌ | 备注 |

**返回**:
```json
// 成功
{ "ok": true, "data": { "id": "uuid", "name": "...", ... } }
// 失败
{ "ok": false, "errors": ["请填写孩子昵称", "请选择性别"] }
```

### `childService.update(id, patch)` → `{ ok, data?, errors? }`

更新孩子信息，`patch` 中只需传要更新的字段。

### `childService.remove(id, opts?)` → `boolean`

删除孩子。`opts.hard = true` 为硬删除，默认软删除。

### `childService.getAgeText(child, atDate?)` → `string`

获取孩子年龄文本（如 "2岁3个月"）。

### `childService.getAgeMonths(child, atDate?)` → `number`

获取孩子月龄。

### `childService.getAgeDays(child, atDate?)` → `number`

获取孩子日龄。

---

## RecordService（`services/record.js`）

### `recordService.listByChild(childId)` → `Record[]`

获取孩子的所有记录（按日期降序）。

### `recordService.listByDateRange(childId, from, to)` → `Record[]`

按日期范围查询记录。

### `recordService.get(id)` → `Record | null`

获取单条记录。

### `recordService.getLatest(childId)` → `Record | null`

获取最新一条记录。

### `recordService.create(childId, input)` → `{ ok, data?, errors? }`

创建生长记录。

**input 参数**:
| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| date | string (YYYY-MM-DD) | ✅ | 测量日期 |
| height | number | 至少一项 | 身高(cm)，范围 30-180 |
| weight | number | 至少一项 | 体重(kg)，范围 0.5-120 |
| head | number | ❌ | 头围(cm)，范围 20-80 |
| note | string | ❌ | 备注 |

### `recordService.bulkCreate(childId, records[])` → `Record[]`

批量创建记录。

### `recordService.update(id, patch)` → `{ ok, data?, errors? }`

更新记录。

### `recordService.remove(id)` → `boolean`

删除记录（软删除）。

### `recordService.calcBmi(height, weight)` → `number | null`

计算 BMI = weight / (height/100)^2。

### `recordService.calcAgeTextAt(child, recordDate)` → `string`

计算记录时孩子年龄文本。

### `recordService.calcSummary(child, latest, standardKey)` → `Summary`

计算首页摘要信息。

**返回结构**:
```json
{
  "bmi": 16.5,
  "metrics": [
    {
      "key": "height",
      "label": "身高",
      "value": "75.5",
      "unit": "CM",
      "percentile": 68.3,
      "evaluation": "中等",
      "badge": "P68",
      "badgeType": "percentile"
    }
  ],
  "insight": {
    "tags": ["身高正常", "体重正常"],
    "body": "孩子身高体重均在正常范围内...",
    "tip": "建议每1-3个月测量一次"
  }
}
```

---

## Repository（`repositories/interface.js` → `repositories/local/index.js`）

### 用户操作

| 方法 | 说明 |
|------|------|
| `repos.getCurrentUserId()` | 返回 `'local-user'` |
| `repos.getUser()` | 获取当前用户信息 |
| `repos.updateUser(patch)` | 更新用户信息 |

### 孩子操作

| 方法 | 说明 |
|------|------|
| `repos.child.list(userId)` | 列出未删除的孩子 |
| `repos.child.get(id)` | 获取单个孩子 |
| `repos.child.create(userId, data)` | 创建孩子（自动生成 id, createdAt） |
| `repos.child.update(id, patch)` | 更新孩子（自动更新 updatedAt, dirty） |
| `repos.child.softDelete(id)` | 软删除（设置 isDeleted） |
| `repos.child.hardDelete(id)` | 硬删除（从数组移除） |
| `repos.child.listDirty()` | 列出所有标记为 dirty 的数据 |
| `repos.child.markSynced(ids)` | 标记为已同步 |

### 记录操作

| 方法 | 说明 |
|------|------|
| `repos.record.listByChild(childId)` | 按孩子列出记录 |
| `repos.record.listByDateRange(childId, from, to)` | 按日期范围查询 |
| `repos.record.get(id)` | 获取单条记录 |
| `repos.record.getLatest(childId)` | 获取最新记录 |
| `repos.record.create(recordData)` | 创建记录 |
| `repos.record.bulkCreate(records[])` | 批量创建 |
| `repos.record.update(id, patch)` | 更新记录 |
| `repos.record.softDelete(id)` | 软删除 |

### 设置操作

| 方法 | 说明 |
|------|------|
| `repos.settings.get(userId)` | 获取设置 |
| `repos.settings.upsert(userId, patch)` | 创建或更新设置 |

---

## Validator（`utils/validator.js`）

### `validateChild(input)` → `{ ok, errors }`

校验孩子数据。

### `validateRecord(input)` → `{ ok, errors }`

校验记录数据。

---

## Percentile（`utils/percentile.js`）

### `calcPercentile(standardData, ageDays, value)` → `{ percentile, zScore, evaluation } | null`

计算测量值的百分位和评估。

### `calcCurvePoints(standardData)` → `{ p3, p15, p50, p85, p97 }`

计算标准曲线数据点。

---

## Standards（`standards/index.js`）

### `getStandard(standardKey, metric, gender)` → `{ standard, metric, gender, lmsRows }`

获取标准 LMS 数据。`standardKey`: `'WHO'` | `'CN2022'`，`metric`: `'height'` | `'weight'` | `'head'`。
