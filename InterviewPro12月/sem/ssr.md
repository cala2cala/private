你已懂 CSR,那我从 CSR 出发,用「**同一棵组件树,换一个执行环境**」这条主线讲 SSR 原理。全程用你 semssr 的代码做锚点。

---

## 一、先对齐:CSR 做了什么(你已知的)

```
浏览器请求 /
  → 服务端返回一个几乎空的 HTML:<div id="app"></div> + <script src="client.js">
  → 浏览器下载 JS
  → createApp(...).mount('#app')   ← Vue 在浏览器里创建组件树、生成 DOM、绑事件
  → 用户看到内容(JS 执行完才有内容)
```

**本质**:HTML 只是个空壳,内容由浏览器里的 JS **运行时生成**。

---

## 二、SSR 只改了一件事:把「生成 DOM」这一步挪到服务端

服务端跑同样的 Vue 代码,但**不操作 DOM**(Node 里没有 DOM),而是把组件树**渲染成字符串**:

```ts
const app = createSSRApp(Layout)   // 同一棵组件树
router.push(url)                   // 定位路由
const html = await renderToString(app)   // ← 组件树 → HTML 字符串,不碰 DOM
```

这一步叫 **renderToString**。于是服务端返回给浏览器的 HTML **自带完整内容**:

```html
<div id="app"><div class="layout"><h1>semssr</h1>...真实内容...</div></div>
```

用户**不用等 JS 下载执行**就能看到首屏(这就是 SSR 的核心价值:首屏快 + SEO 友好)。

---

## 三、关键难题:服务端渲染出的 HTML 是「死的」

服务端只输出字符串,它没有浏览器环境,**没法绑事件、没法响应点击**。所以浏览器拿到 HTML 后,还必须再跑一遍 Vue,把这段静态 DOM「**激活**」成活的应用——这个动作叫 **hydrate(注水/激活)**:

```ts
// entry-client.ts(浏览器里执行)
app.mount('#app')   // 在 SSR 场景下 = hydrate
```

⚠️ `mount` 在 SSR 下不是重新创建 DOM,Vue 会检测到 `#app` 里已有内容,**复用已有 DOM**,只补上事件监听和响应式。这就是为什么叫「激活」而非「渲染」。

---

## 四、同构(Isomorphic):一套代码两端跑的秘诀

难点来了:**同一份 Vue 代码,既要在 Node 跑(renderToString),又要在浏览器跑(mount)**。怎么做到?

你的 `main.ts` 里的 `createApp()` 工厂就是答案:

```ts
export function createApp() {
  const app = createSSRApp(Layout)                          // 两端同一个 app
  const router = createRouter({
    history: isSSR ? createMemoryHistory() : createWebHistory(),  // ← 唯一分叉点
    routes,
  })
  return { app, router, ssrStore }
}
```

**两端只在一个点分叉:history**
- 服务端没有 `window.location` → 用 `createMemoryHistory()`(虚拟 URL)
- 浏览器有地址栏 → 用 `createWebHistory()`

其余组件、路由表、store 逻辑**完全共用**。这就是「同构」——一次编写,两端执行。

> 服务端入口手动 `router.push(url)` 告诉路由「当前请求的是哪个 URL」;浏览器端路由自动从地址栏读。这也是你之前问 `entry-server.ts:13-14` 那段的原因。

---

## 五、数据怎么到组件:**prefetch 归桶 + state 注水**

这是 SSR 与 CSR 最大的流程差异。CSR 里组件自己在 `created/mounted` 里发请求;SSR 里**服务端必须先取完数据,才能渲染出有内容的 HTML**:

```
服务端:
  router.push(url) → 匹配到页面组件
  → 调组件的 prefetch() 拿数据
  → 按组件名归桶: ssrStore['Layout'] = {...}, ssrStore['Home'] = {...}
  → renderToString 时组件从 ssrStore 拿到数据 → 渲染进 HTML
  → 把 ssrStore 序列化进 HTML:
     <script>window.__INITIAL_SSR_STATE__ = {...}</script>
```

浏览器 hydrate 时,从 `window.__INITIAL_SSR_STATE__` 把数据读回来,灌进自己的 `ssrStore`,组件 `created` 里通过全局 mixin 按 name 领回数据 → **不会重复发请求**,且 DOM 与服务端完全一致(不会触发 hydrate 不匹配警告)。

这套「服务端 prefetch → 归桶 → 序列化注入 → 客户端回灌」就是你之前逐行问过的 `initialSSRState` 机制,本质是 **把服务端算好的数据随 HTML "快递" 给浏览器**。

---

## 六、一次 SSR 请求的完整时序(你的 semssr 全景)

```
浏览器 GET /detail/42
   │
   ▼
Koa 服务(dev.cjs / index.cjs)
   ├─ /client/:file 静态路由先匹配(不匹配则继续)
   └─ catch-all 路由 router.get(/(.*)/) 兜底
        │
        ▼
   render(url)                          ← entry-server.ts
        ├─ createApp() → 新 app/router/ssrStore(请求隔离!)
        ├─ router.push(url) + await isReady()
        ├─ Layout.prefetch() → ssrStore['Layout']
        ├─ collectRoutePrefetch() → 匹配组件数据归桶
        ├─ renderToString(app) → appHtml 字符串
        ├─ fs.readFileSync('style.css') → CSS(SSR 样式不会自动出来)
        └─ return { html, css, initialSSRState, ... }
        │
        ▼
   handleResponse(html, initialSSRState, { css })
        → 拼 HTML 壳:内联 CSS + appHtml + <script>state</script> + /client/client.js
        │
        ▼
   ctx.body = 完整 HTML   ← 用户此时已能看到内容
        │
        ▼
浏览器解析 HTML → 下载 client.js → 执行 entry-client.ts
        → 取回 __INITIAL_SSR_STATE__ → app.mount('#app') hydrate → webVitals()
```

---

## 七、三个必须记住的原理性约束

1. **请求隔离**:Node 是单线程长驻进程,不能把 app/store 放模块全局(否则多请求互相污染)。所以 `createApp()` 是**工厂函数,每请求调一次**,生成独立实例。你之前问「全局变量会不会被覆盖」答案就在这。

2. **服务端没有浏览器 API**:`window`/`document`/`localStorage` 在服务端不存在,所以路由用 memory history、数据用 Redis/接口、CSS 靠 `MiniCssExtractPlugin` 抽成文件再手动内联——这些都是「适配无 DOM 环境」的产物。

3. **两端渲染结果必须一致**:服务端渲染的 DOM 与浏览器 hydrate 出来的 DOM 结构必须一致,否则 Vue 会报不匹配警告、甚至重新渲染(白做)。所以数据必须靠 `initialSSRState` 精准同步。

---

## 八、一句话总结

> **SSR = 把 CSR 里「浏览器用 JS 生成 DOM」这一步,提前在服务端用 `renderToString` 做成 HTML 字符串直出(首屏快、SEO 好);再用「同构」保证一套代码两端跑,用「hydrate」在浏览器把静态 HTML 激活成交互应用,用「prefetch 归桶 + state 注水」让两端数据一致、不重复请求。**

CSR 是「先给壳,JS 后填内容」;SSR 是「服务端先把内容填好给出去,JS 到达后只负责『激活』」。这是两者唯一的本质差异,其余机制(同构、hydrate、注水)都是围绕这个差异衍生出来的配套方案。