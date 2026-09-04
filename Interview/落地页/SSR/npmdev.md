第 87 行：

```87:87:server/dev.cjs
ctx.body = fs.createReadStream(file)
```

## 逐段解释

- **`fs.createReadStream(file)`**：Node 的 `fs` 模块方法，创建一个**可读流（Readable Stream）**来读取 `file`（即 `dist/client/client.js` 这类打包产物文件）。它不会一次性把文件读进内存，而是**边读边传**，适合大文件、省内存。
- **`ctx.body = ...`**：Koa 里设置响应体。Koa 原生支持把 **Stream** 作为 `ctx.body`，会自动把它 pipe 到 HTTP 响应里，并帮你设置好 `Transfer-Encoding: chunked`、关闭流等。

## 为什么用流而不是 `fs.readFileSync`

两种都能返回文件内容，区别：

| 方式 | 行为 |
|---|---|
| `fs.readFileSync(file)` | 一次性把整个文件读进内存，再整段返回 |
| `fs.createReadStream(file)`（这里用的） | 流式分块传输，内存占用低，尤其对 `client.js` 这种较大静态资源更优 |

对静态资源托管，流式是更标准、更省内存的做法。

## 上下文串联

```84:87:server/dev.cjs
const file = path.resolve(CLIENT_DIR, ctx.params.file)
if (fs.existsSync(file)) {
  ctx.type = path.extname(file) === '.js' ? 'application/javascript' : 'text/plain'
  ctx.body = fs.createReadStream(file)
}
```

整体逻辑：浏览器请求 `/client/client.js` → 拼出真实文件路径 → 文件存在则设好 `Content-Type`（`application/javascript`）→ 用流把文件内容作为响应体返回。这行就是"**把打包好的 client.js 以流的形式发给浏览器**"，让页面能加载并 hydrate。

## 一句话

这行用**文件流**把 `dist/client/` 下的静态资源（如 `client.js`）流式返回给浏览器，是 Koa 托管静态文件的标准写法，省内存且对流原生支持。

这 3 个路由不是凭空定的，是从**你的业务需求 + SSR 运行机理**推导出来的。逐个说来源。

## 1. `/client/:file`（第 82-91 行）—— 浏览器端 JS 的加载地址

**来源：HTML 里写了什么，就要有对应的路由去服务它。**

回看 `handleResponse.ts` 注入的这行：
```html
<script type="module" src="/client/client.js"></script>
```
浏览器拿到 SSR 的 HTML 后，会按 `src="/client/client.js"` 发请求。如果服务端没有 `/client/...` 这个路由，浏览器就 404、页面无法 hydrate。**所以 `/client/:file` 是为匹配这个 script 的 URL 而存在的**——它是"产物注入路径"和"静态托管路由"的一一对应，不是独立决定的。

同理，`index.cjs`（生产）里也加了同样的 `/client/:file`，因为 HTML 里那个 script src 不变。

## 2. `/^\/(detail\/\d+)?$/` + `/rum/collect`（第 93-117 行）—— 业务页面 + 埋点位

**来源：你的路由表和 RUM 设计。**

- **页面路由**：`src/router.ts` 里定义了页面，比如 `/`（首页）、`/detail/:id`（详情页）。dev 这里是把"首页和详情页"合并成一个正则 `^\/(detail\/\d+)?$`——匹配 `/` 或 `/detail/123`，其余路径不归 SSR 管。它对应 `entry-server.ts` 里 `router.push(url)` 能匹配到的那些页面。
  - 注意这里**用 `ctx.url`（含 query）** 而非 `ctx.path`，就是为了让 `?template=video` 这种参数能进 `Layout.prefetch` 决定渲染哪个模板（这是之前修过的坑）。
- **`/rum/collect`（第 114 行）**：来自 `src/rum/webVitals.ts` 里客户端采集完 FCP/LCP 后，往 `/rum/collect` 上报。服务端必须有个接收端点（返回 204），否则上报请求 404。这对应 sem 的 eaglet 埋点端点，是你一开始架构里就规划的"RUM 点位"。

## 总结：判断"要监听哪些路径"的方法

不是猜的，而是**顺着数据流反推**：

| 路由 | 决定它的上游 |
|---|---|
| `/client/:file` | HTML 里 `<script src="/client/client.js">` 的注入路径 |
| `/` 和 `/detail/:id` | `src/router.ts` 里注册的页面路由 |
| `/rum/collect` | 客户端 `webVitals.ts` 上报的 URL |

**规律**：SSR 服务端要"回声"所有浏览器会主动请求的 URL——HTML 里引用的资源、页面路由、埋点上报。每多一个浏览器会发的请求，服务端就得有对应路由接住，否则就 404。

如果你后续加了新页面（比如 `/user/:id`），`src/router.ts` 加了路由，这里的正则也要扩展（或改成更通用的 `.*` 全交给 SSR 匹配），否则新页面会 404。需要我把它改成"未匹配静态资源时全部交给 SSR"的兜底写法吗？


我读一下这段完整的 `watchCompiler` 函数，把上下文补齐再解释。
好，结合完整上下文解释 `compiler.hooks.done.tap(...)`。

## 拆成三块看

```49:49:server/dev.cjs
compiler.hooks.done.tap(`done-${name}`, (stats) => handleStats(name, null, stats))
```

### 1. `compiler.hooks.done`
`compiler` 是 webpack 编译实例。`hooks` 是它暴露的**生命周期钩子集合**（你提到的"compiler 有很多 hooks"）。`done` 是其中一个钩子，**在每次编译成功完成时触发**（watch 模式下每改一次文件就触发一次）。

### 2. `.tap(...)`
`tap` 是 webpack Tapable 插件系统的注册方法——往这个钩子上**挂一个监听函数**。名字来自"水龙头/分接"，语义就是"接上这个钩子"。

- 第一个参数 `` `done-${name}` `` 是**这个 tap 的名字**（只是个标识，`done-client` / `done-server`），方便调试和取消注册，无功能影响。
- 第二个参数是**回调函数**：编译完成时 webpack 会调用它，并传入 `stats`（本次编译的统计对象，含是否出错、产物信息等）。

对应地还有 `.tapAsync` / `.tapPromise`（处理异步回调），这里用同步的 `.tap` 就够了。

### 3. 回调里做什么
```js
(stats) => handleStats(name, null, stats)
```
编译一完成就调 `handleStats`，把 `name`（'client' 或 'server'）和 `stats` 传进去——`handleStats` 会检查有没有错误，没有就调 `markDone(name)` 翻开"就绪闸门"。

## 为什么这里要用 `done.tap` 还要 `compiler.watch` 的回调？

注意第 49 行（钩子）和第 50 行（`watch` 回调）**都调用了 `handleStats`**，看似重复，其实分工不同：

- **第 50 行 `watch` 的回调**：只在 `watch()` 被首次调用、拿到 `(err, stats)` 时触发一次，主要用来 `resolve()` 让 `start()` 的 `Promise.all` 知道"watch 已挂上、可以 listen 了"。
- **第 49 行 `done.tap`**：在**后续每一次**重编译完成时持续触发（watch 模式下文件改动→重新编译→`done` 触发）。这是热更新的关键——它保证每次重编译后都更新 `clientDone`/`serverDone` 闸门，让新的请求等到最新产物就绪。

简单说：**`watch` 回调 = 启动时告诉进程"我挂上了"；`done.tap` = 之后每次编译完都通知"我又编译好了"**。

## 一句话

`compiler.hooks.done.tap(...)` 就是**往 webpack"编译完成"这个事件上挂一个监听器**：每次（含热更新时的每次重编译）编译成功，就执行回调去标记该 compiler 已就绪，从而控制请求何时放行最新代码。


## 一句话回答 这是个好问题，正好厘清 `dev` 和 `start` 的定位。


**`npm start` 是「生产模式」**：在你（或 CI）已经跑过 `npm run build` 把代码打包成 `dist/` 之后，用它启动服务去加载那些打包产物。它的前提就是 **dist 已存在且是最新的**。

`npm dev` 是「开发模式」：webpack 在内存/watch 里实时编译，改代码不重启就生效，**不依赖也不读 dist**（你本地写代码时用它）。

## 两者对比

| | `npm run dev` | `npm start` |
|---|---|---|
| 脚本 | `node server/dev.cjs` | `node server/index.cjs` |
| 编译方式 | webpack `watch` 实时编译到 `dist/`（内存感） | **不编译**，直接 `require('./dist/server/...')` |
| 前提 | 无，改完即生效 | **必须先 `npm run build`** |
| 用途 | 本地开发、热更新 | 服务器/生产环境跑打包后的代码 |
| 端口 | 8080 | 3000（可 `PORT=` 覆盖） |

## 你问的"在服务器打包好代码后运行吗"

**是的，正是这个流程。** 典型生产部署链路：

```
服务器上拉代码
  → npm install
  → npm run build      # 产出 dist/（server + client）
  → npm start          # 启动服务，加载 dist/ 对外提供服务
```

`npm start` 自己**不会打包**，它假设你已经 build 过了。如果 `dist/` 不存在或过期，start 会报错或跑旧代码（这也是为什么之前我每次改完源码都要先 rebuild 再 start）。

## 一个容易踩的点

你本地现在习惯用 `npm dev`，这没问题。但如果你想在**本地验证生产效果**（比如"打包后的页面长啥样"、CSS 内联对不对、性能），就得走 `build` + `start` 这条线，而不是 `dev`——因为 dev 的 webpack watch 和 start 读 dist 是两个独立通道，dev 跑着不代表 dist 是最新的。

所以记忆点：**dev = 写代码时；start = 给别人/线上跑打包成果时（先 build）。**

需要我把这个启动说明补进 README，或者给 `package.json` 加个 `start:prod`/`prestart` 自动 build 的钩子吗？