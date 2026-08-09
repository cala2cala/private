# ChildGrowthCurve 技术方案（一期本地存储 + 二期云端兼容）

微信小程序个人开发者可以拿到 openid，个人小程序无法直接获取用户的真实手机号。

第一期本地存储，第二期上远端数据库。

---

## 一、整体架构设计

### 1.1 分层架构

```
┌─────────────────────────────────────────────┐
│              UI 层（Pages）                  │
│  index / records / profile / 新增子页面      │
└─────────────┬───────────────────────────────┘
              │ 调用
┌─────────────▼───────────────────────────────┐
│           Service 层（业务逻辑）             │
│  childService / recordService / ...         │
└─────────────┬───────────────────────────────┘
              │ 调用（通过抽象接口）
┌─────────────▼───────────────────────────────┐
│        Repository 抽象层（关键！）           │
│  IChildRepository / IRecordRepository / ... │
│  → 定义统一接口，一期/二期各自实现           │
└──────┬───────────────────────┬──────────────┘
       │ 一期实现               │ 二期实现
┌──────▼──────────┐   ┌────────▼──────────────┐
│ LocalRepository │   │ CloudRepository       │
│ (wx.storage)    │   │ (Supabase/云开发)     │
└─────────────────┘   └───────────────────────┘
```

**核心思想**：通过 Repository 抽象层隔离存储实现，UI 和业务逻辑层完全不感知底层是本地还是云端。二期只需新增 `CloudRepository` 实现类，无需改动上层代码。

### 1.2 代码目录规划

```
miniprogram/
├── utils/
│   ├── store.js              # 现有文件，重构为薄封装
│   ├── uuid.js               # Child/GrowthRecord UUID 生成器（纯 JS 实现，无需 npm 包）
│   ├── date.js               # 日期/月龄计算工具
│   ├── percentile.js         # 百分位计算算法
│   └── validator.js          # 数据校验工具
├── repositories/
│   ├── interface.js          # Repository 接口定义（抽象基类）
│   ├── local/
│   │   ├── index.js          # LocalRepository 统一入口
│   │   ├── child.js          # IChildRepository 本地实现
│   │   ├── record.js         # IRecordRepository 本地实现
│   │   └── settings.js       # ISettingsRepository 本地实现
│   └── cloud/                # 二期新增，目录结构与 local/ 一致
│       ├── index.js
│       ├── child.js
│       └── ...
├── services/
│   ├── child.js              # 孩子档案业务逻辑
│   ├── record.js             # 生长记录业务逻辑（含百分位解读）
│   ├── importExport.js       # 导入导出业务
│   └── sync.js               # 二期：同步服务
├── standards/
│   ├── who.js                # WHO 2006 标准数据
│   ├── cn2022.js             # 中国2022版标准数据
│   └── index.js              # 标准数据统一入口
└── pages/
    ├── index/                # 首页（曲线展示+解读）
    ├── records/              # 记录列表
    ├── record-edit/          # 新增：记录编辑页（录入/修改）
    ├── child-edit/           # 新增：孩子档案编辑页（添加/修改）
    ├── child-switch/         # 新增：多孩切换选择页
    ├── import-export/        # 新增：导入导出页
    └── profile/              # 个人中心
```

---

## 二、数据模型设计（云端兼容核心）

### 2.1 设计原则

| 原则 | 说明 |
|------|------|
| **主键策略：User 用 openid，Child/Record 用 UUID** | User.id = 微信 openid（二期直接赋值，一期用占位符 `local_user_1`）；Child.id / GrowthRecord.id = 标准 UUID v4（纯 JS 生成，零依赖，跨云厂商、跨数据库全局唯一） |
| **三时间戳 + 软删除** | `createdAt` / `updatedAt` / `deletedAt`，支持增量同步和数据恢复 |
| **同步元数据** | `syncStatus` / `syncedAt`，二期用于差量同步 |
| **所属权字段** | `userId` 关联 openid，二期多用户隔离直接用 |
| **不依赖自增ID** | 所有关联用 UUID 或 openid，避免本地/云端、跨云厂商 ID 冲突 |
| **字段类型一致性** | 日期统一用 ISO 字符串 `YYYY-MM-DD`，时间戳用 `Date.now()` 毫秒数 |

> ID 生成规则示例：
> - User.id → 二期 = 微信 `openid`（如 `oAbCdEf1234567890`）；一期本地占位：`local_user_1`
> - Child.id → UUID v4：`'a1b2c3d4-1234-5678-9abc-def012345678'`
> - GrowthRecord.id → UUID v4：`'f8e7d6c5-aaaa-bbbb-cccc-123456789abc'`
> - UUID 用纯 JS 函数实现（约 20 行），不依赖 npm，直接写在 `utils/uuid.js` 里。

### 2.2 数据实体定义

#### （1）User（用户表）

```typescript
interface User {
  id: string;                    // 二期=微信openid，一期='local_user_1'
  openid: string | null;         // 二期=同上，一期=null
  unionid: string | null;        // 二期预留
  nickname: string | null;       // 微信昵称
  avatarUrl: string | null;      // 微信头像
  language: 'zh-CN' | 'en';      // 界面语言
  theme: 'light' | 'dark' | 'system';
  createdAt: number;             // 创建时间戳(ms)
  updatedAt: number;             // 更新时间戳
  deletedAt: number | null;      // 软删除时间，null=未删除
  syncStatus: 'local' | 'dirty' | 'synced'; // 同步状态
  syncedAt: number | null;       // 上次同步到云端的时间
}
```

#### （2）Child（孩子档案表）

```typescript
interface Child {
  id: string;                    // UUID v4，纯 JS 生成
  userId: string;                // 所属用户 ID，关联 User.id (= openid)
  name: string;                  // 昵称
  gender: 'male' | 'female';     // 性别
  birthday: string;              // 出生日期 YYYY-MM-DD
  birthHeight: number | null;    // 出生身高(cm)，允许小数
  birthWeight: number | null;    // 出生体重(kg)
  birthHead: number | null;      // 出生头围(cm) - 可选扩展
  avatar: string | null;         // 头像本地路径或URL
  note: string | null;           // 备注（过敏史/早产等）
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  syncStatus: 'local' | 'dirty' | 'synced';
  syncedAt: number | null;
}
```

#### （3）GrowthRecord（生长记录表）

```typescript
interface GrowthRecord {
  id: string;                    // UUID v4，纯 JS 生成
  childId: string;               // 关联 Child.id
  userId: string;                // 冗余字段，便于二期按用户查询
  date: string;                  // 记录日期 YYYY-MM-DD
  ageMonths: number;             // 记录时月龄（冗余，避免每次重算）
  ageDays: number;               // 记录时天数（WHO标准按天更精确）
  height: number | null;         // 身高(cm)，保留1位小数
  weight: number | null;         // 体重(kg)
  head: number | null;           // 头围(cm)
  bmi: number | null;            // BMI（冗余存储，查询方便）
  note: string | null;           // 备注（咳嗽/餐后等）
  source: 'manual' | 'import' | 'batch'; // 数据来源
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  syncStatus: 'local' | 'dirty' | 'synced';
  syncedAt: number | null;
}
```

**唯一约束**（二期数据库层加）：`(child_id, date)` 唯一，避免同一天对同一孩子录入多条重复记录。

#### （4）Settings（用户设置表）

```typescript
interface Settings {
  id: string;                    // 固定：'settings_' + userId
  userId: string;
  standard: 'WHO' | 'CN2022';    // 当前默认标准
  currentChildId: string | null; // 当前选中的孩子
  lastExportAt: number | null;   // 上次导出时间
  lastBackupRemindAt: number | null; // 上次备份提醒时间
  createdAt: number;
  updatedAt: number;
}
```

#### （5）PercentileCache（百分位缓存表 - 可选，加速查询）

```typescript
interface PercentileCache {
  id: string;
  recordId: string;              // 关联 GrowthRecord.id
  standard: 'WHO' | 'CN2022';
  metric: 'height' | 'weight' | 'head' | 'bmi';
  percentile: number;            // 百分位值 0-100
  percentileBand: 'P3' | 'P15' | 'P50' | 'P85' | 'P97' | 'OTHER';
  evaluation: 'normal' | 'low' | 'high'; // 评价
  calculatedAt: number;          // 计算时间，标准数据更新后可重算
}
```

---

## 三、Repository 抽象层设计

### 3.1 接口定义（repositories/interface.js）

```javascript
// 抽象基类，一期二期都实现这些方法
class IChildRepository {
  async list(userId, opts) {}            // 查询列表（含分页/过滤）
  async get(id) {}                       // 按ID查询单条
  async create(data) {}                  // 创建（自动填 createdAt/syncStatus）
  async update(id, patch) {}             // 更新（自动填 updatedAt/syncStatus='dirty'）
  async softDelete(id) {}                // 软删除（设置 deletedAt）
  async hardDelete(id) {}                // 物理删除（二期慎用）
  async listDirty(userId) {}             // 二期：列出所有待同步的
  async markSynced(ids, syncedAt) {}     // 二期：标记已同步
}

class IRecordRepository {
  async listByChild(childId, opts) {}    // 按孩子ID查记录，支持日期范围
  async get(id) {}
  async create(data) {}
  async update(id, patch) {}
  async softDelete(id) {}
  async listByDateRange(childId, startDate, endDate) {}
  async getLatest(childId) {}
  async listDirty(userId) {}
  async markSynced(ids, syncedAt) {}
  async bulkCreate(records) {}           // 导入时批量创建
}

class ISettingsRepository {
  async get(userId) {}
  async upsert(userId, patch) {}         // 更新或插入
}

// 导出工厂函数，通过配置切换一期/二期实现
function createRepositories(backend = 'local') {
  if (backend === 'local') {
    return {
      child: require('./local/child'),
      record: require('./local/record'),
      settings: require('./local/settings'),
    };
  } else if (backend === 'cloud') {
    return { /* 二期实现 */ };
  }
  throw new Error('Unknown backend: ' + backend);
}
```

### 3.2 一期本地存储实现要点

- **Storage Key 分表**：不再使用单一 `cgc_store_v1` 大对象，而是分 key 存储，避免大对象读写性能问题：
  - `cgc:user:v1` → User 对象
  - `cgc:children:v1` → `{ [childId]: Child }` Map 结构
  - `cgc:records:v1` → `{ [recordId]: GrowthRecord }` Map 结构
  - `cgc:settings:v1:{userId}` → Settings

- **索引冗余**：额外维护反向索引（如 `cgc:index:records_by_child:{childId}` → `[recordId1, recordId2]`），避免每次全表扫描。

- **读写封装**：所有 wx.storage 操作走 `utils/storage.js` 封装，统一 try-catch，加容量监控（接近 10MB 上限时提示用户导出备份）。

---

## 四、Service 层业务逻辑

### 4.1 RecordService 核心流程

```javascript
// services/record.js
class RecordService {
  constructor(repos, standards) {
    this.recordRepo = repos.record;
    this.childRepo = repos.child;
    this.standards = standards; // WHO + CN2022
  }

  // 录入一条新记录
  async addRecord(userId, childId, input) {
    // 1. 校验输入（身高范围、日期合理性等）
    this._validateInput(input);

    // 2. 查孩子档案，计算月龄和天数
    const child = await this.childRepo.get(childId);
    const { ageMonths, ageDays } = calcAge(child.birthday, input.date);

    // 3. 计算 BMI
    const bmi = calcBmi(input.height, input.weight);

    // 4. 组装数据（自动生成 UUID v4 + 时间戳）
    //    UUID 生成器：utils/uuid.js（纯 JS 实现，~20 行，零依赖）
    const record = {
      id: uuid.v4(),             // UUID v4：如 a1b2c3d4-xxxx-xxxx-xxxx-xxxxxxxxxxxx
      userId,
      childId,
      date: input.date,
      ageMonths,
      ageDays,
      height: input.height ?? null,
      weight: input.weight ?? null,
      head: input.head ?? null,
      bmi,
      note: input.note ?? null,
      source: 'manual',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'local',
      syncedAt: null,
    };

    // 5. 持久化
    return this.recordRepo.create(record);
  }

  // 计算某条记录在某标准下的百分位
  calcPercentile(record, metric, standardKey) {
    const std = this.standards[standardKey];
    // 性别 + 月龄/天数 查标准表，用插值算法算百分位
    return std.lookup(record.gender, record.ageDays, metric, record[metric]);
  }

  // 生成首页解读文案
  generateInsight(child, latestRecord, standardKey) {
    // 基于各指标百分位组合，生成评价标签和文字
    return { tags: [...], body: '...', tip: '...' };
  }
}
```

---

## 五、生长标准数据与百分位算法

### 5.1 需要用户提供的原始标准数据

请按以下清单准备 WHO 2006 版和中国2022版的标准数据（你已有表格的话直接给我，或者发文件/截图我来解析）：

#### 数据表清单（共 12 份，按「标准 × 性别 × 指标」切分）

| 序号 | 标准 | 性别 | 指标 | 建议文件名 | 年龄范围 |
|------|------|------|------|-----------|---------|
| 1 | WHO 2006 | 男 | 身高(cm) | `who_boys_height.json` | 0 ~ 5 岁（可扩展到 19 岁） |
| 2 | WHO 2006 | 女 | 身高(cm) | `who_girls_height.json` | 同上 |
| 3 | WHO 2006 | 男 | 体重(kg) | `who_boys_weight.json` | 同上 |
| 4 | WHO 2006 | 女 | 体重(kg) | `who_girls_weight.json` | 同上 |
| 5 | WHO 2006 | 男 | 头围(cm) | `who_boys_head.json` | 0 ~ 5 岁 |
| 6 | WHO 2006 | 女 | 头围(cm) | `who_girls_head.json` | 同上 |
| 7 | 中国2022 | 男 | 身高(cm) | `cn2022_boys_height.json` | 0 ~ 7 岁 |
| 8 | 中国2022 | 女 | 身高(cm) | `cn2022_girls_height.json` | 同上 |
| 9 | 中国2022 | 男 | 体重(kg) | `cn2022_boys_weight.json` | 同上 |
| 10 | 中国2022 | 女 | 体重(kg) | `cn2022_girls_weight.json` | 同上 |
| 11 | 中国2022 | 男 | 头围(cm) | `cn2022_boys_head.json` | 同上（如官方有提供） |
| 12 | 中国2022 | 女 | 头围(cm) | `cn2022_girls_head.json` | 同上（如官方有提供） |

#### 你可以提供的两种数据格式（二选一，推荐 LMS 更精确）

**格式 A — 百分位数值表（你现有的表格大概率是这个）**

每行包含 6 列：年龄天数/月数 + P3 + P15 + P50 + P85 + P97

```
ageDays, P3,  P15,  P50,  P85,  P97
0,       46.1, 48.0, 49.9, 51.8, 53.7
30,      50.8, 52.8, 54.7, 56.7, 58.6
90,      57.6, 59.8, 61.4, 63.6, 65.3
...
```

采样密度建议：
- 0 ~ 3 个月：**每天**或**每周**一行（前几个月变化快）
- 3 个月 ~ 2 岁：**每月**一行
- 2 岁以上：**每 3 个月**一行即可

插值算法会自动填充间隔，不用太密。

**格式 B — LMS 参数表（更精确，推荐）**

如果你有官方的 L（偏度）、M（中位数）、S（变异系数）参数，直接给 LMS 三列，我可以用 Box-Cox 幂指数变换公式算出 **任意百分位**（比如 P23.5），比固定 5 条百分位线更灵活。

```
ageDays, L,      M,      S
0,       1.0,    49.9,   0.038
30,      1.0,    54.7,   0.037
...
```

不管哪种格式，直接把 Excel/CSV/截图丢给我，我来转换成代码里需要的 JSON 文件。

### 5.2 标准数据代码结构

转换后的代码内统一结构：

```javascript
// standards/who_boys_height.js
module.exports = {
  standard: 'WHO',               // 'WHO' | 'CN2022'
  metric: 'height',              // 'height' | 'weight' | 'head'
  gender: 'male',                // 'male' | 'female'
  ageUnit: 'day',                // 用天数对齐，避免月长度不一致
  // 如果是格式 A（百分位表）：
  rows: [
    [0,   46.1, 48.0, 49.9, 51.8, 53.7],  // [ageDays, P3, P15, P50, P85, P97]
    [30,  50.8, 52.8, 54.7, 56.7, 58.6],
    // ...
  ]
  // 如果是格式 B（LMS 表）：
  // lmsRows: [[0, 1.0, 49.9, 0.038], ... ]
};
```

### 5.3 百分位计算流程

1. **定位区间**：根据 `ageDays` 找到标准表中前后两行
2. **线性插值**：对 P3/P15/P50/P85/P97（或 LMS 参数）在年龄维度插值，得到该精确年龄下的参考值
3. **计算所处百分位**：将孩子测量值与 5 条参考线（或 LMS 反算百分位）比较，得到 0~100 的具体百分位数字
4. **评价映射**：
   - P3 ~ P97 之间 → `normal`（正常）
   - < P3 → `low`（偏低，建议关注）
   - > P97 → `high`（偏高，建议关注）

---

## 六、导入导出设计

### 6.1 导出格式（JSON）

```json
{
  "schemaVersion": 1,
  "exportedAt": 1723000000000,
  "appVersion": "1.0.0",
  "user": { "id": "...", "nickname": "..." },
  "children": [
    { "id": "...", "name": "小芽儿", "gender": "female", "...": "..." }
  ],
  "records": [
    { "id": "...", "childId": "...", "date": "2024-08-01", "height": 95.5, "...": "..." }
  ]
}
```

**导入策略**：按 `id` 去重，本地已有则保留（或让用户选择"覆盖"），没有则新增。导入后所有记录 `syncStatus='dirty'`，二期会自动同步到云端。

### 6.2 CSV 格式

表头：`child_name,date,height_cm,weight_kg,head_cm,note`

---

## 七、二期云端迁移方案

### 7.1 云厂商与技术栈选型（二期开发时再决定，按便宜的来）

**选型原则**：不锁定特定云厂商，二期开发前对比「阿里云 vs 腾讯云」当时的活动价，选总成本更低的。因为后端 API 层做了 Repository 抽象，换云厂商只需改 `cloud/` 目录里的 HTTP 请求地址和 SDK 初始化，上层代码零改动。

> **排除方案**：微信云开发（成本随量上涨很快，初期免费但扩量后贵）、Supabase（海外节点，延迟+合规+付费不方便）

#### 方案 A：轻量应用服务器 + 自建 PostgreSQL（最便宜，强烈推荐）

一台轻量应用服务器（2核2G 起步）跑 Node.js + PostgreSQL，**个人项目月均 15~30 元**，是所有方案里性价比最高的。

| 层级 | 阿里云（价格参考，以实际活动为准） | 腾讯云（价格参考，以实际活动为准） |
|------|------------------------------------|------------------------------------|
| **应用服务器** | 轻量应用服务器 Lighthouse 2核2G 40G SSD：新用户包年 **30~50 元/年**；后续续费约 **30 元/月** | 轻量应用服务器 Lighthouse 同配置：新用户活动价 **99 元/年左右**；续费约 **30 元/月** |
| **数据库** | 直接装在同一台轻量服务器上的 PostgreSQL（Docker 部署，0 额外成本）；后期用户多了再迁 PolarDB 或 RDS | 同阿里云方案，轻量服务器内 Docker 跑 PostgreSQL |
| **对象存储** | OSS 对象存储：标准型 0.12 元/GB/月，每月 40GB 新用户免费 | COS 对象存储：标准型 0.118 元/GB/月，每月 10GB 免费 |
| **认证鉴权** | 服务器里用 Node.js 直接调 `jscode2session`，0 成本 | 同左 |
| **数据同步** | 客户端 push/pull 到服务器 REST API | 同左 |

> **轻量方案月度成本（用户 < 1000 人）**：服务器（≈10~25元/月，新用户包年更划算）+ OSS/COS（≈1~2元/月）≈ **10~30 元/月**

服务器端技术栈建议：Node.js（Express/Fastify）+ PostgreSQL + Docker Compose 一键部署，运维量极小。

#### 方案 B：Serverless 云函数 + Serverless PostgreSQL（次优，免运维但略贵）

如果不想碰服务器运维，用云函数 + Serverless 数据库。初期可能免费或极低价，但量大时成本曲线比轻量服务器陡。

| 层级 | 阿里云（Serverless 方案） | 腾讯云（Serverless 方案） |
|------|--------------------------|--------------------------|
| **后端 API** | 函数计算 FC + API 网关：FC 每月 100 万次调用免费，后续 **0.2 元/百万次** | 云函数 SCF + API 网关：SCF 每月 100 万次调用免费，后续同阿里云 |
| **数据库** | PolarDB PostgreSQL（Serverless）：按 ACU 计费，初期冷用量低时 **10~20 元/月** | TencentDB PostgreSQL（Serverless）：同量级 **10~20 元/月** |
| **对象存储** | OSS | COS |
| **认证** | 函数里调 code2Session | 云函数里调 code2Session |

> **Serverless 方案月度成本（用户 < 1000 人）**：FC/SCF（≈0元）+ Serverless DB（≈10~20元/月）+ OSS/COS（≈1~2元/月）≈ **15~25 元/月**

#### 选型建议总结

| 维度 | 方案 A：轻量服务器 + 自建 PG | 方案 B：云函数 + Serverless PG |
|------|------------------------------|--------------------------------|
| **绝对价格（长期）** | ✅ 最便宜，包年可锁价 | ⚠️ 略贵，数据库冷启动+按量计费波动 |
| **运维成本** | ⚠️ 要管服务器，Docker 部署（一次配置即可） | ✅ 免运维，只管写代码 |
| **数据库灵活性** | ✅ 想用什么就装什么，扩展插件自由 | ⚠️ 部分插件/版本受限 |
| **微信登录对接** | 同左，都是 Node 代码调用官方 API | 同左 |
| **推荐优先级** | 🥇 更适合长期的个人项目，省钱 | 🥈 如果确实嫌运维麻烦再选 |

二期开发前再看两个云厂商的新用户活动、红包券情况，**哪个便宜选哪个**。

### 7.2 服务端目录结构（二期；后端仓库独立，或放在 server/ 子目录）

```
server/                        # 后端代码（Node.js）
├── package.json
├── docker-compose.yml         # 方案A：一键起 Node + PostgreSQL + Nginx
├── src/
│   ├── app.js                 # Express/Fastify 入口
│   ├── auth/
│   │   └── wechat.js          # code2Session + 签发 token
│   ├── db/
│   │   ├── index.js           # PostgreSQL 连接池
│   │   └── migrations/        # 建表 SQL 脚本（见7.5）
│   ├── routes/
│   │   ├── user.js            # POST /api/user/login
│   │   ├── child.js           # CRUD 孩子档案
│   │   ├── record.js          # CRUD 生长记录
│   │   └── sync.js            # POST /api/sync/push, /api/sync/pull
│   └── repositories/
│       ├── childPg.js         # PostgreSQL 版 IChildRepository 实现
│       └── recordPg.js        # PostgreSQL 版 IRecordRepository 实现
└── functions/                 # （如果选方案B）FC/SCF 云函数目录
    ├── user_login/
    ├── sync_push/
    └── ...
```

### 7.3 迁移步骤（一期 → 二期平滑升级）

```
步骤 1：用户首次启动新版本小程序
        → wx.login() 拿 code
        → POST 到服务端 /api/user/login
        → 服务端 code2Session 拿 openid
        → 查 users 表 openid 是否存在：不存在则插入；存在则直接返回
        → 返回 { token（JWT或随机串）, userId: openid }
        → 客户端写入 wx.storage：token、userId
        → 客户端升级本地 User.id：从 'local_user_1' 改为真正的 openid
        → 客户端同时把本地所有 Child / GrowthRecord 中的 userId 字段一并刷新为 openid
        → 记录：所有记录 syncStatus = 'dirty'

步骤 2：首次全量同步
        → 扫描本地 Child + GrowthRecord 中 syncStatus != 'synced' 的全部记录
        → 按 50 ~ 100 条/批，POST 到 /api/sync/push（带 token）
        → 服务端接收后按每条 UUID 做 upsert：
            · 数据库里无此 UUID → 直接 INSERT
            · 已有此 UUID → 比较 updatedAt，LWW 取大的更新
        → 返回：成功 id 列表 + 当前服务器时间戳
        → 客户端对成功的 ids 执行 markSynced(ids, syncedAt)

步骤 3：后续增量同步
        → 客户端本地每次 create/update/softDelete
            · 把记录 syncStatus 置为 'dirty'
            · 下次进入首页/记录页时，在后台静默把所有 dirty 的记录 push 上去
        → 个人中心保留一个显眼的「立即同步」按钮
        → 进入个人中心时顺便做一次 sync/pull（根据 lastSyncedAt 拉云端最近改动），实现多端（手机+平板）数据合并
```

### 7.4 冲突解决策略

**LWW（Last Write Wins）+ updatedAt 比较**：
- 同一条记录以「更新时间戳最大」的一方为准
- 客户端 push：`if (local.updatedAt >= cloud.updatedAt) 用本地覆盖云端；否则跳过`
- 客户端 pull：`if (cloud.updatedAt >= local.updatedAt) 用云端覆盖本地；否则跳过`
- 孩子档案和生长记录都是单人/单家庭写入为主，LWW 足够简单可靠，不用做复杂的 OT 合并

### 7.5 PostgreSQL 建表语句示例（二期通用，方案 A/B 都适用）

```sql
-- 用户表
CREATE TABLE users (
  id            VARCHAR(64) PRIMARY KEY,   -- 存微信 openid
  openid        VARCHAR(64) UNIQUE NOT NULL,
  unionid       VARCHAR(64),
  nickname      VARCHAR(128),
  avatar_url    TEXT,
  language      VARCHAR(8)  DEFAULT 'zh-CN',
  theme         VARCHAR(8)  DEFAULT 'system',
  created_at    BIGINT NOT NULL,
  updated_at    BIGINT NOT NULL,
  deleted_at    BIGINT
);

-- 儿童档案表
CREATE TABLE children (
  id            UUID PRIMARY KEY,           -- 对应客户端生成的 UUID v4
  user_id       VARCHAR(64) NOT NULL REFERENCES users(id),
  name          VARCHAR(64) NOT NULL,
  gender        SMALLINT NOT NULL CHECK (gender IN (1,2)), -- 1=男 2=女
  birthday      DATE NOT NULL,
  birth_height  NUMERIC(4,1),
  birth_weight  NUMERIC(4,2),
  birth_head    NUMERIC(4,1),
  avatar        TEXT,
  note          TEXT,
  created_at    BIGINT NOT NULL,
  updated_at    BIGINT NOT NULL,
  deleted_at    BIGINT
);
CREATE INDEX idx_children_user_id ON children(user_id);

-- 生长记录表
CREATE TABLE growth_records (
  id            UUID PRIMARY KEY,
  child_id      UUID NOT NULL REFERENCES children(id),
  user_id       VARCHAR(64) NOT NULL REFERENCES users(id),
  record_date   DATE NOT NULL,
  age_months    INTEGER NOT NULL,
  age_days      INTEGER NOT NULL,
  height        NUMERIC(4,1),
  weight        NUMERIC(4,2),
  head          NUMERIC(4,1),
  bmi           NUMERIC(4,1),
  note          TEXT,
  source        SMALLINT NOT NULL DEFAULT 1, -- 1=manual 2=import 3=batch
  created_at    BIGINT NOT NULL,
  updated_at    BIGINT NOT NULL,
  deleted_at    BIGINT
);
-- 同一孩子同一天只能有一条未删除的记录
CREATE UNIQUE INDEX idx_records_child_date
  ON growth_records(child_id, record_date)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_records_user_id ON growth_records(user_id);
CREATE INDEX idx_records_child_id ON growth_records(child_id);

-- 用户设置表
CREATE TABLE settings (
  id                  VARCHAR(128) PRIMARY KEY, -- 'settings:' || user_id
  user_id             VARCHAR(64) NOT NULL REFERENCES users(id),
  standard_key        VARCHAR(16) DEFAULT 'WHO', -- 'WHO' | 'CN2022'
  current_child_id    UUID REFERENCES children(id),
  last_export_at      BIGINT,
  last_backup_remind_at BIGINT,
  created_at          BIGINT NOT NULL,
  updated_at          BIGINT NOT NULL
);
```

---

## 八、一期功能实现清单（按优先级）

### P0 - MVP 必备

| # | 功能模块 | 关联页面 | 说明 |
|---|----------|----------|------|
| 1 | Repository 抽象层 + 本地实现 | utils/repositories/ | 把现有 store.js 迁入并按新数据结构重构 |
| 2 | 孩子档案 CRUD | child-edit + child-switch + profile | 添加/编辑/切换/删除孩子 |
| 3 | 生长记录 CRUD | record-edit + records | 新增/编辑/删除/列表展示记录 |
| 4 | 标准数据 + 百分位算法 | standards/ + utils/percentile.js | WHO 和 CN2022 身高/体重/头围 |
| 5 | 首页曲线渲染 + 指标解读 | index | 按标准绘制 P3/P15/P50/P85/P97 + 孩子数据点 + 百分位解读 |
| 6 | 多标准切换对比 | index 顶部 Segmented Control | WHO / CN2022 切换展示 |

### P1 - 重要功能

| # | 功能模块 | 说明 |
|---|----------|------|
| 7 | JSON 导入导出 | import-export 页 |
| 8 | CSV 导入导出 | 同上，兼容 Excel |
| 9 | BMI 计算 + 曲线 | 首页4卡片完整展示 |
| 10 | 头像上传 + 本地缓存 | profile / child-edit |
| 11 | 数据校验 + 输入友好提示 | 表单页边界情况处理 |

### P2 - 锦上添花

| # | 功能模块 |
|---|----------|
| 12 | 备注字段完善 + 记录来源标记 |
| 13 | 备份提醒（按时间间隔弹出） |
| 14 | 深色模式 + 多语言切换 |
| 15 | 空状态引导完善（和现有UI对应） |

---

## 九、与现有代码的改造对照

| 现有文件 | 改造方案 |
|----------|----------|
| miniprogram/utils/store.js | 大改：拆分为 repositories/local/* 各表实现，现有方法（getCurrentChild / getRecords / calcAgeMonths 等）保留为 Service 层对外快捷方法或迁移到 utils |
| miniprogram/app.js | store.init() 改为 repos.init() + services.init()，全局挂载 app.$repos 和 app.$services |
| miniprogram/pages/index/index.js | buildMetrics() 里的 badge: 'P75' 改为真实调用 recordService.calcPercentile() 的结果 |
| miniprogram/pages/records/records.js | onAddRecord() 跳转到新建的 record-edit 页 |
| miniprogram/pages/profile/profile.js | 各 onToast 按钮接入真实功能（添加孩子跳 child-edit，切换跳 child-switch，导入导出跳对应页） |

---

## 十、风险与注意事项

1. **wx.storage 容量上限 10MB**：按每条记录 300 字节算，可存 ~3 万条，单孩家庭够用。接近阈值时弹提示让用户导出。
2. **标准数据准确性**：WHO 和 CN2022 的数据要从官方文档/权威出版物逐行核对，错误的百分位比没功能更糟。建议你把原始表格发给我，我逐行对照转成 JSON。
3. **UUID 生成**：`utils/uuid.js` 里用纯 JS 实现 RFC 4122 UUID v4（~20 行代码，利用 `crypto.getRandomValues` + 回退 `Math.random`），不依赖 npm 包；全局所有 Child/GrowthRecord 的 ID 生成都走 `uuid.v4()` 统一函数。
4. **一期数据 → 二期迁移**：开发二期时必须写自动化自测用例覆盖：① 升级后本地数据 100% 保留；② User.id 正确从 `local_user_1` 替换为真实 openid；③ 所有 Child/GrowthRecord 的 userId 同步刷新；④ 首次 push 后云端数据与本地逐字段一致。
5. **云厂商锁定规避**：后端服务端代码用纯 Node.js + PostgreSQL + REST API，Repository 模式封装数据库访问，阿里云/腾讯云/自建机房都能跑，不绑定厂商专属 SDK（除了对象存储的 SDK 做一个薄封装）。
6. **轻量服务器 PostgreSQL 备份**：用方案 A 自建 PG 时，一定要开每日自动备份（pg_dump 到 OSS/COS，保留 7~30 天），避免误操作丢数据。
