我完整读一下两个文件，做一次精确对比。
两个文件都读完了，下面做精确对比。

## 相同之处

| 维度 | 内容 |
|---|---|
| 框架 | 都是 `Koa` + `koa-router`，同一套 HTTP 服务骨架 |
| 路由 | 三个路由**完全一致**：`/client/:file`（静态托管）、`/^\/(detail\/\d+)?$`（SSR 渲染）、`POST /rum/collect`（RUM 接收） |
| 静态托管逻辑 | `/client/:file` 的读文件、`ctx.type` 判断、流式返回、`404` 处理**逐字相同** |
| 错误处理 | 渲染失败都返回 `500` + `SSR Error` |
| 渲染管线 | 都走 `render(url)` → `handleResponse(html, initialSSRState, {channel})` |
| 模块系统 | 都是 CommonJS（`.cjs`），`require` 加载 |

## 不同之处

### 1. 是否参与编译（最核心区别）

| | `dev.cjs` | `index.cjs` |
|---|---|---|
| webpack | ✅ 引入 `webpack`，`watchCompiler` 实时编译 client+server | ❌ 完全不碰 webpack |
| 产物来源 | 自己编译生成 `dist/` | **要求 `dist/` 已存在**（你得先 `npm run build`） |
| 启动前提 | 无，直接 `npm run dev` | 必须先 `npm run build`，否则 `require` 不到 entry-server 报错 |

### 2. 加载 server 模块的方式（热更新关键）

```72:77:server/dev.cjs
async function loadServerModules() {
  purgeServerCache()                       // 清 require 缓存
  const entry = require(path.resolve(SERVER_DIR, 'entry-server.js'))
  ...
}
```
- **`dev.cjs`**：每次请求都 `purgeServerCache()` 清掉 `dist/server` 的 require 缓存，再重新 `require`——**拿到最新编译产物**，这是热更新核心。
- **`index.cjs`**：第 7-8 行**启动时一次性** `require` 到顶层常量，之后所有请求都用这一个引用，不会重新加载。

### 3. 就绪锁（只 dev 有）

- **`dev.cjs`**：有 `ready`/`waitReady()`/`markDone()` 闸门（第 17-63 行）。因为 watch 随时在重编译，请求进来若正在编译就 `await waitReady()` 挂起，等 `done` 后再响应，避免读到"写入中途"的半截文件。
- **`index.cjs`**：无此机制——产物是稳定的文件，不存在"编译中途"问题。

### 4. CSS 注入参数

- **`dev.cjs`**：第 100-104 行 `render(url)` 解构只有 `html, initialSSRState, renderTime`，**没传 `css`**。
- **`index.cjs`**：第 29 行解构出 `css` 并传给 `handleResponse`（第 32 行）。

⚠️ **这是个不一致点**：`dev.cjs` 没接收 `css`，意味着 dev 模式下组件样式**可能没内联**（依赖浏览器端 `client.js` 注入样式）。之前我们只修了 `index.cjs` 的 CSS 链路，dev 漏了。

### 5. 请求 URL 取值

- **`dev.cjs`**：第 95 行 `const url = ctx.url`（含 query）→ 支持 `?template=video`。
- **`index.cjs`**：第 27 行 `const url = ctx.path`（**不含 query**）→ 生产模式下 `?template=video` **不生效**！

⚠️ **这又是一个不一致 bug**：你之前专门修过"用 ctx.url 别用 ctx.path 丢 query"，dev 改对了，但 `index.cjs` 用的还是 `ctx.path`，导致生产环境视频模板触发不了。

### 6. 端口与启动方式

| | `dev.cjs` | `index.cjs` |
|---|---|---|
| 默认端口 | `8080` | `3000` |
| 启动 | `async start()` + `Promise.all(watchCompiler)` 后才 listen | 直接 `app.listen`（同步启动） |
| 失败处理 | `start().catch` → `process.exit(1)` | 无兜底 |

## 总结表

| | `dev.cjs`（开发） | `index.cjs`（生产） |
|---|---|---|
| 编译 | 实时 watch | 不编译（读 dist） |
| 热更新 | ✅ 清缓存重载 | ❌ 启动即固定 |
| 就绪锁 | ✅ 有 | ❌ 无 |
| `?template=` | ✅ ctx.url | ❌ ctx.path（bug） |
| CSS 内联 | ❌ 没传 css（bug） | ✅ 已修 |
| 端口 | 8080 | 3000 |

两个文件主体重复度高（路由、静态托管几乎一样），但 **dev 漏了 CSS 修复、index 漏了 query 修复**——正好各自缺一块。要不要我把这两个 bug 补齐，让 dev 和 start 行为一致？