已读完核心文件(`src/services/redis.ts`、`src/config/redis.config.ts`、`src/services/note.ts`、`src/services/config.ts`、`src/containers/Layout.ts`、`src/command/version.ts`)。下面系统分析 sem 的 Redis 使用。

---

## 一、整体定位:SSR 接口缓存层

Redis 在 sem 里**不是做会话/队列,而是「下游接口结果缓存」**——把笔记/群组/配置类接口(调 `burdock`/`pages.xiaohongshu.com`)的响应缓存起来,降低后端压力和接口耗时。这是 SSR 首屏性能的关键一环。

---

## 二、连接管理 — `RedisClass`(`redis.ts:17-104`)

```26:33:sem/src/services/redis.ts
  constructor() {
    this.max = REDIS_MAX
    this.clients = []
    this.currentEnv = !!process.env.BROWSER   // 浏览器端不连
    if (!this.currentEnv) {
      this.client = this.createConnect()
    }
  }
```

- **单例**:`export const redis = new RedisClass()`(`redis.ts:107`),全进程一个连接。
- **环境守卫**:`process.env.BROWSER` 为真(说明在浏览器端跑)则不创建连接——SSR 只在 Node 侧用 Redis。
- **连接参数按环境切换**(`createConnect` + `redis.config.ts` 的 `REDIS_URL`):dev/sit 指向 `10.4.44.243:20327`,production 指 `127.0.0.1:20037`(注意 `timeout` 仅 50ms,很激进)。
- **容错重连**:`clearConnect()`(`redis.ts:100-103`)在出错时 `disconnect()` 后重建连接。
- ⚠️ **`REDIS_MAX=1` 与 `this.clients=[]` 是死代码**——注释说「选取空闲 socket」,但实际 `getRedis()` 永远只返回 `this.client` 单连接,没有真正池化。

---

## 三、核心缓存封装(四个导出函数)

### 1. `getRedisCache` — 主缓存读穿(`redis.ts:121-148`)

```121:148:sem/src/services/redis.ts
export const getRedisCache = async (fn, key, time = 60*2*60, nocache = false) => {
  const isNeedOpenCache = defaultRedisCacheFlag && !nocache   // 双闸门
  if (isNeedOpenCache) {
    keyValue = await redis.getValue(key)
    if (keyValue) return JSON.parse(keyValue)   // 命中直接返回
  }
  const responseData = await fn(keyValue)        // 穿透调用原接口
  if (isNeedOpenCache) {
    await redis.setValue(key, JSON.stringify({ ...responseData }), time)  // 回写
  }
  return responseData
}
```

标准的 **Cache-Aside(读穿 + 回写)**:先查缓存 → 命中返回 → 未命中查源接口 → 回写缓存。

### 2. `getRedisCacheNew` — 带状态校验回写(`redis.ts:181-215`)

```208:213:sem/src/services/redis.ts
  const { status = 200 } = responseData
  if (isNeedOpenCache && status === 200) {        // 仅 200 才写
    const formateResponse = typeof responseData !== 'string' ? JSON.stringify({ ...responseData.data }) : responseData
    await redis.getRedis()?.setex(key, time, formateResponse)
  }
```

相比 V1,它**只缓存 `status===200` 的成功响应**,避免把错误页/异常写进缓存污染后续请求(README 里说的「状态校验回写」)。但注意:它回写的是 `responseData.data` 而不是整个 `responseData`,返回也只 `return responseData.data`——与 `getRedisCache` 返回整个对象的行为**不一致**,调用方需注意。

### 3. `setRedisCache` / `getRedisKey` / `setValue`

- `setRedisCache`(`redis.ts:157`):强制刷新缓存(无视命中),用于主动更新。
- `getRedisKey`(`redis.ts:173`):仅读不写,受 `defaultRedisCacheFlag` 守卫。
- `setValue`(顶层,`redis.ts:163`):对外直接写,`time` 默认 2h。

---

## 四、缓存 Key 设计(`redis.config.ts`)

所有 key 都带 `sem_` 前缀 + 业务维度命名,避免冲突:

```26:51:sem/src/config/redis.config.ts
groupInfoKey(groupId, noteId?, openid?)   → sem_groupinfo_${groupId}_${noteId}_${openid}
noteKey(keyword, noteIds, size, preferVideo, taxonomy1Name?) → sem_noteinfo_...
hotNotekey(taxonomy2Name)  → sem_hotnote_...
noteSearchByTitle(noteId, size) → sem_searchBytitle_...
keywordIdKey(channel, keywordId) → sem_keywordId_...
autoVersionKey = 'sem_app_version'
bulletCommentKey(searchKey) → sem_bulletComment_...
```

**问题**:`noteKey` 里 `taxonomy1Name` 为 `undefined` 时会拼成字面量 `undefined`(`sem_noteinfo_kw_ids_10_undefined_false`),且 `preferVideo` 是 boolean 直接拼字符串。功能可用但 key 可读性差、易产生「同名不同值」的歧义 key。

---

## 五、调用方分布

| 调用处 | 缓存内容 | key / TTL |
|---|---|---|
| `services/config.ts` | 下载区/话题/全局配置 | `sem_down_load_area` 等,12h |
| `services/note.ts` | 群组信息 | `groupInfoKey`,10min |
| `services/note.ts` | 笔记列表 | `noteKey`,2h |
| `services/note.ts` | 标题搜笔记 | `noteSearchByTitle`,2h |
| `services/note.ts` | 弹幕评论 | `bulletCommentKey`(`getRedisCacheNew`),2h |
| `containers/Layout.ts` | keywordId(真/假闪投判定) | `keywordIdKey`,2h |
| `containers/Layout.ts` | App 版本 | `autoVersionKey`(直接 `getRedisKey`) |
| `command/version.ts` | **主动写版本** | `setValue(autoVersionKey, ..., -1)`(-1=不过期) |

注意 `Layout.ts:53-54` 的 `getDownLoadAreaConfig(nocache)` / `getTopicList(nocache)` 把 URL 的 `nocache` 参数透传下去——这是**运营/调试用的紧急绕过缓存开关**。

---

## 六、双闸门灰度机制(你之前问过的 `redis.ts:106-110`)

```105:110:sem/src/services/redis.ts
let defaultRedisCacheFlag = false
export const redis = new RedisClass()
if (!process.env.BROWSER) {
  defaultRedisCacheFlag = true
}
```

**关键澄清(回应你之前的疑问)**:
- 这是**模块级变量,在文件被 require 时执行一次**,不是「每个请求来了先改 false 再改 true」。
- 模块只加载一次 → 赋值一次 → 之后所有请求共享同一个 `true`(Node 侧)。**不存在请求间互相覆盖的问题**(上次讨论的全局变量污染在这里不会发生,因为它只在初始化时写一次,运行期只读)。
- 真正的「运行时开关」是第二道闸门 `nocache`(每个请求 URL 参数传入),叠加 `defaultRedisCacheFlag` 构成**双 flag 控制**(见 `redis.ts:127`)。这正对应 README 说的「实验期间双闸门灰度」。

---

## 七、容错设计(亮点)

- **异常不阻断主链路**:`getValue/setValue` 各自 `try/catch`,出错 `console.error` + `clearConnect()` 并 return 默认值(`''`/`false`)。
- **回写失败不影响返回**:`getRedisCache` 里 `await redis.setValue(...)` 即便抛错,前面 `responseData` 已拿到,最终仍 `return responseData`——缓存是「尽力而为」的增强,不是硬依赖。

---

## 八、隐患与可改进点

1. **`getRedisCache` 的 `JSON.parse` 无保护**(`redis.ts:136`):缓存值若损坏(非 JSON),`JSON.parse` 抛错会**让整个 `getRedisCache` reject**,而 `getRedisCacheNew`(196-202 行)有 try/catch——两版不一致,前者更脆弱。
2. **`REDIS_MAX`/`clients` 死代码**:声称多 socket 选择,实际单连接,且无连接池。production `timeout:50ms` 极易触发超时→频繁 `clearConnect` 重连,高并发下可能抖动。
3. **`getRedisCacheNew` 返回语义不一致**:返回 `responseData.data`,而 `getRedisCache` 返回整个对象。调用 `getBulletCommentList` 拿到的是 `.data` 内的 `{list}`,别的拿到的是 `{list}` 外层——接口契约不统一,易踩坑。
4. **key 含 `undefined`/`boolean` 字面量**(见第四节),建议统一 `String(x ?? '')` 并规范。
5. **`setValue` 的 `clearConnect` 竞态**:重连期间若有并发请求,会拿到 `undefined` client(`getRedis()` 返回 `this.client`,重建完成前为 undefined),导致该次读/写静默跳过。
6. **无缓存击穿/雪崩防护**:热点 key(如 `autoVersionKey`)过期瞬间大量请求穿透到源接口;也无 `SET NX` 互斥重建。

---

**一句话总结**:
sem 的 Redis 是**「SSR 下游接口结果缓存层」**,通过 `getRedisCache`(读穿+回写)与 `getRedisCacheNew`(仅 200 回写)两个封装,配合 `sem_` 前缀的业务 key,缓存群组/笔记/配置/版本等数据;用 `defaultRedisCacheFlag`(加载期一次性设)与 `nocache`(请求级)构成**双闸门灰度**,异常时降级为直连源接口不阻断渲染。值得补强的是 `getRedisCache` 的 parse 容错、连接池/超时策略、两版返回语义统一,以及缓存击穿防护。