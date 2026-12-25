我按「一个请求从进来到页面显示」的实际执行顺序,给你一条阅读路线。为保证行号准确,我先核对几个关键文件的当前状态。
给你一条**按实际执行顺序**的阅读路线。核心是抓住「两条线」:服务端产出 HTML(首屏直出) → 浏览器 hydrate(激活交互)。

---

## 主线:一个请求从进来到页面显示

### 第 1 站:服务入口 `server/dev.cjs:112-134`

先看兜底路由(整条链路的起点):

```112:129:server/dev.cjs
router.get(/(.*)/, async (ctx) => {
  const url = ctx.url
  await waitUntilReady()
  const { render, handleResponse } = await loadServerModules()
  const { html, initialSSRState, renderTime, css, notFound } = await render(url)
  const full = handleResponse(html, initialSSRState, { channel: ..., css })
  ctx.status = notFound ? 404 : 200
  ctx.body = full
})
```

**看完要明白**:服务端只做三件事——`render(url)` 拿数据 → `handleResponse` 拼 HTML → 返回。其余(编译、缓存)都是基础设施。

> 前面的 `1-91` 行(编译/就绪闸门/清 require 缓存)第一遍**跳过**,那是 dev 热更新机制,不影响理解渲染。

---

### 第 2 站:渲染编排 `src/entry-server.ts`(全文 50 行,重点读)

这是**整个 SSR 的灵魂**:

1. `createApp()` 拿到 app/router/ssrStore
2. `router.push(url)` + `isReady()` — 定位路由
3. `collectRoutePrefetch()` — 收集数据
4. `renderToString(app)` — 组件树→HTML 字符串
5. 读 `style.css`、`notFound` 判定

**看完要明白**:HTML 是这一步"算"出来的,不是现成的模板。

---

### 第 3 站:应用工厂 `src/main.ts:10-36`

```10:16:src/main.ts
export function createApp() {
  const app = createSSRApp(Layout)
  const router = createRouter({
    history: isSSR ? createMemoryHistory() : createWebHistory(),
    routes,
  })
```

**看三处**:
- 根组件是 `Layout`(不是路由组件)
- 服务端/浏览器端只差 `history` 一个点(同构的关键)
- `ssrStore` + 全局 mixin(`24-33`)——组件按 name 领数据的机制

---

### 第 4 站:路由表 `src/router.ts`(全文 16 行)

只有一条通配路由 `/:pathMatch(.*)*` → Layout。**看完要明白**:路由层面"什么都没决定",具体渲染啥交给下一步。

---

### 第 5 站:数据与模板决策 `src/containers/Layout.vue`(重点)

这是你上次改造的核心,分四块看:

- `TEMPLATE_MAP` — URL 参数→组件名映射表
- `resolveTemplateKey()` — 从 query/path 解析出 key
- `ServerFetch()` — 按 key 选 `templatePage`、预取 `templateData`、给 `notFound`
- 模板 `<component :is="templatePage" :data="templateData" />` — 动态渲染

**看完要明白**:`?template=video` 或 `/video` → key=`video` → `VideoTemplate` → 预取视频数据 → 直出。这就是"页面怎么出来的"最核心的一环。

---

### 第 6 站:prefetch 收集 `src/main.ts:41-56`

```45:53:src/main.ts
const matched = router.currentRoute.value.matched || []
const components = matched.map((r) => r.components?.default || r.component).filter(Boolean)
for (const comp of components) {
  if (typeof comp.prefetch === 'function') {
    const data = await comp.prefetch(router.currentRoute.value)
    const name = (comp.name as string) || comp.__name || 'Anonymous'
    ssrStore[name] = data || {}       // ← 按组件名归桶
  }
}
```

**看完要明白**:第 5 站 `ServerFetch` 的返回值,在这里被塞进 `ssrStore['Layout']`,这就是 `initialSSRState`。

---

### 第 7 站:拼 HTML `src/ssr/handleResponse.ts:11-66`

看 HTML 模板(`11-26`)的 4 个占位符,和 `61-65` 的替换:

```61:65:src/ssr/handleResponse.ts
  return HTML_SHELL.replace('/* __INLINE_CSS__ */', fullCss)
    .replace('<!--__APP_HTML__-->', appHtml)
    .replace('/* __SSR_STATE__ */ {}', JSON.stringify(initialSSRState).replace(/</g, '\\u003c'))
    ...
```

**看完要明白**:最终 HTML = 壳 + 内联CSS + 第2站的 html + 序列化的 state。浏览器拿到的就是这份字符串。

---

### 第 8 站:浏览器激活 `src/entry-client.ts`(全文 17 行)

```8:15:src/entry-client.ts
if (window.__INITIAL_SSR_STATE__) {
  Object.assign(ssrStore, window.__INITIAL_SSR_STATE__)   // 取回数据
}
router.isReady().then(() => {
  app.mount('#app')   // hydrate
  webVitals()
})
```

**看完要明白**:浏览器不重新请求数据,只把服务端算好的 state 灌回自己的 `ssrStore`,再 `mount`(hydration)激活 DOM。闭环完成。

---

## 支线(第一遍可跳过,第二遍补)

| 支线 | 文件 | 何时看 |
|---|---|---|
| webpack 双产物 | `webpack.base/client/server.config.js` | 想搞懂 dist 目录怎么来的 |
| 编译/热更新 | `dev.cjs:14-91` | 想搞懂 waiters、清 require 缓存 |
| 缓存层 | `src/services/redis.ts`、`src/routes/index.ts` | 想复刻 sem 的 Redis 缓存 |
| RUM 打点 | `src/rum/webVitals.ts` | 想看性能采集 |

---

## 最小闭环(只记 5 个文件)

如果只记一条链,记这 5 个,按序看:

```
dev.cjs(112-129) → entry-server.ts → main.ts(10-36,41-56)
→ Layout.vue → handleResponse.ts → entry-client.ts
```

---

## 动手验证的建议

光读容易绕,配合这招最直观:

1. **在 `dev.cjs:119` 打 console.log**:打印 `html` 前 200 字,看服务端算出的 HTML 长啥样
2. **在 `Layout.vue` 的 `ServerFetch` 里打 log**:打印 `key` 和 `templatePage`,看参数怎么变成模板
3. **浏览器 F12 → Elements**:对比"查看网页源代码"(服务端返回的原始 HTML,已有内容)和 Elements(hydrate 后的 DOM)
4. **curl 对比**:`curl localhost:8080/video` 看原始 HTML,确认内容已在里面(SEO/首屏的关键证据)

按这条线走一遍,你就能回答那个最终问题:**"页面的每一个字,是从哪个文件的哪一行冒出来的"**。需要我陪你针对某一站深入展开吗?


**不对,HTML 不会包含这些组件的内容,不是冗余 HTML。** 我分两层说清。

## 1. HTML 层:只渲染一个(不冗余)

`Layout.vue:27-30` 的 import + `components` 注册,只是**「登记可用组件」**,让 `<component :is="templatePage">` 的字符串能解析到组件。真正渲染时:

```14:14:src/containers/Layout.vue
      <component :is="templatePage" :data="templateData" />
```

这是**单槽位动态组件**,一次只实例化 `templatePage` 指定的那一个。而 `templatePage` 由 `ServerFetch` 根据 URL 参数算出,一次请求只有一个值:

- `/video` → `templatePage='VideoTemplate'` → HTML 里只有视频模板的 DOM
- `/` → `templatePage='NormalTemplate'` → HTML 里只有笔记流的 DOM

**证据**:之前验证时 `curl localhost:8080/video`,输出里只有「SSR 实战」(VideoTemplate),没有「发现页」(NormalTemplate)也没有「笔记 A」(Home)——因为那三个根本没被渲染进 HTML。

## 2. 你混淆的是「JS bundle 冗余」,不是「HTML 冗余」

| 层面 | 四个组件都在吗 | 结论 |
|---|---|---|
| **HTML 字符串**(服务端返回) | ❌ 只有一个 | 不冗余 ✅ |
| **`dist/client/client.js`**(JS 包) | ✅ 四个代码全打进去 | 这是真冗余 |

你担心的「冗余」如果指**浏览器下载的代码体积**,那确实存在——静态 import 让四个模板的代码都进了 bundle,访问 `/video` 时用户也下载了 Home/Detail/Normal 的渲染逻辑(只是没执行)。

---

## 3. 如果要消除「bundle 冗余」

之前聊过的方案——把静态 import 改成异步组件:

```js
import { defineAsyncComponent } from 'vue'
const Home = defineAsyncComponent(() => import('./Home.vue'))
const VideoTemplate = defineAsyncComponent(() => import('./VideoTemplate.vue'))
```

效果:
- HTML 渲染**不变**(还是只有一个模板)
- 四个模板变成独立 chunk,访问 `/video` 只下载视频模板的代码

但对 demo 来说,四个组件总共几十行,拆 chunk 反而多几次请求,收益不大。**真实项目组件成百上千时,这才值得做。**

---

**一句话**:`Layout.vue:27-30` 的 import 让四个组件都进 **JS bundle**(体积冗余),但 `<component :is>` 单槽位只渲染一个进 **HTML**(内容不冗余)。你之前看到的「渲染页面」是 HTML,它干净得很;冗余的是浏览器下载的 JS,不是页面内容。

**值得拆,但先搞清「拆什么」——你现在真正的冗余不在 JS,而在 CSS。**

## 1. 30 个组件静态 import 的代价

假设每个模板组件 2~5KB 源码,30 个就是 **60~150KB**,webpack 打包后连带运行时、依赖,主 bundle 可能膨胀 **200~400KB**。用户访问 `/video` 只用一个模板,却下载了另外 29 个的渲染逻辑。

这个量级下,拆成 `defineAsyncComponent` 是值得的:主 bundle 只留壳 + Layout,30 个模板变独立 chunk,用到才加载。

## 2. 但更大的坑:CSS 现在是**全量内联**的

这才是「冗余 HTML」的真正来源,而且你项目里已经存在:

```28:28:webpack.server.config.js
    new MiniCssExtractPlugin({ filename: 'style.css' }),
```

**所有 `.vue` 的 scoped CSS 抽进同一个 `style.css`** → `entry-server.ts:34-35` 整个读出来 → `handleResponse.ts:59-64` 全部内联进 `<head>`。

结果:**30 个模板 → 每个页面的 HTML 都塞进 30 个模板的 CSS**。这是真实的冗余 HTML,比 JS 冗余更浪费(HTML 每请求都下载,且无法单独缓存)。

## 3. 建议的拆分优先级

| 优先级 | 拆什么 | 收益 | 做法 |
|---|---|---|---|
| **高** | CSS 按模板拆 | HTML 体积直接下降,各模板 CSS 可独立缓存 | 每个模板单独 CSS 文件,或用 sem 的做法——组件声明 `styles` 字段,`handleResponse` 只注入当前模板的 |
| **中** | JS 按模板拆 | 主 bundle 变小,首屏 JS 快 | `defineAsyncComponent(() => import(...))` |
| **低** | 数据预取 | 你已做到(ServerFetch 只取当前模板数据) | ✅ 已完成 |

**CSS 比 JS 更值得拆**:JS 拆了只是省下载,浏览器还能异步补;CSS 全内联是**每请求都传、且阻塞渲染**的。

## 4. SSR 场景拆异步组件的注意点

如果做 JS 拆分,有三处要留意:

- **SSR 会 await 异步组件**:Vue3 `renderToString` 遇到 `defineAsyncComponent` 会等 loader resolve,所以服务端渲染不会输出空壳——但要确保 loader 在 Node 端也能跑(别在组件顶层访问 `window`)。
- **`templatePage` 要映射到异步组件对象**:现在 `:is="templatePage"` 传字符串靠 `components` 解析,`defineAsyncComponent` 返回的对象注册进去后,字符串解析照常工作,不用改模板。
- **hydration 一致性**:客户端也要能同步 resolve 同一个组件,否则会 mismatch。两端共用 `main.ts` 的 `createApp`,这点天然满足。

## 5. 什么时候**不**值得

- 30 个模板**都很小**(每个 < 1KB)且访问分布均匀(每个都被访问到)→ 拆了反而多 30 个请求,总字节没省。
- 模板之间**共享大量代码** → webpack 会抽公共 chunk,拆了收益打折。
- 是**内部工具/低频页面** → 首屏那几百 KB 无所谓,别增加架构复杂度。

## 结论

**30 个模板值得拆,但先拆 CSS(收益最大),再拆 JS。** 你的 `style.css` 全量内联是当前最该改的点——它让每个页面都背着 30 个模板的样式。JS 拆成异步组件顺手做,但别指望它解决 HTML 体积问题。

要我帮你把 CSS 改成「按模板注入」吗?这是仿 sem `handleResponse.js` 里 `styles` 字段机制的做法,改完你就能在 curl 的结果里直观看到 HTML 体积下降。

我先用你项目里的**真实产物**讲清 CSS 现在去了哪里,再说怎么按模板拆。
这就是最直观的证据:`style.css` 3.4KB,里面**同时有** `tpl-normal`(4处)、`tpl-video`(8处)、`layout__`(3处)。注意它日期是 `Aug 27`——因为组件 CSS 没变过,所以没重编译覆盖。

---

## 一、CSS 现在被打包去了哪里(完整流向)

```
src/containers/*.vue 的 <style scoped>
   │
   │  webpack 打包时,server 配置用 MiniCssExtractPlugin
   │  webpack.server.config.js:28 → filename: 'style.css'
   ▼
dist/server/style.css        ← 所有组件的 CSS 混在这一个文件里
   │
   │  entry-server.ts:34-35 读整个文件
   ▼
css 字符串 → render() 返回
   │
   │  dev.cjs:120-125 传给 handleResponse
   ▼
handleResponse.ts:59-64 → 拼进 HTML 的 <style>...</style>
   │
   ▼
浏览器收到的 HTML:<head> 里一份完整 style.css 内容
```

**关键点**:`MiniCssExtractPlugin` 的行为是「**把所有被打包的 .vue 里的 `<style>` 抽出来,合并成一个文件**」。它不知道也不关心哪个样式属于哪个模板——webpack 从 `entry-server` 出发,把 Layout import 的所有组件(Normal/Video/Home/Detail)全打包,它们的 CSS 自然全进同一个 `style.css`。

所以每个页面(不管是 `/` 还是 `/video`)拿到的 HTML 都含**全部模板的 CSS**——这就是冗余。

---

## 二、怎么做到「只注入当前模板的 CSS」

核心思路:**别让 webpack 把 CSS 混成一份,而是让每个模板的 CSS 能被单独识别,渲染时只挑当前模板的那份。**

有两种做法:

### 做法 A:component 声明 `styles` 字段(复刻 sem,推荐)

sem 的真实机制就是这招——组件在 prefetch 返回值里声明自己的 `scripts`/`styles`,`handleResponse` 只注入被匹配组件声明的那些。

落到 semssr:

**第 1 步**:把模板的 CSS 从 `.vue` 的 `<style scoped>` 里搬出来,变成可单独引用的字符串:

```
src/containers/styles/normal.css.ts  → export const normalCss = `.tpl-normal...`
src/containers/styles/video.css.ts   → export const videoCss = `.tpl-video...`
```

**第 2 步**:`ServerFetch` 按 key 把对应 CSS 放进返回值:

```js
const templateStyles = {
  normal: normalCss,
  video: videoCss,
  home: homeCss,
  detail: detailCss,
}
return {
  templatePage,
  pageConfig,
  templateData: templateDataByKey[key],
  styles: [templateStyles[key]],   // ← 只带当前模板的 CSS
  layoutCss,                        // ← 公共布局 CSS 永远带
  notFound: false,
}
```

**第 3 步**:`handleResponse` 从 ssrState 里取 styles 注入:

```ts
const styles = initialSSRState.Layout?.styles || []
const fullCss = inlineCss + styles.join('\n')
```

这样 `/video` 的 HTML 里就只有 video 的 CSS,`tpl-normal` 的样式不会再出现。

### 做法 B:每个模板单独 CSS 文件 + 动态 import

让每个模板组件用自己的 CSS 文件,通过 `defineAsyncComponent` 拆成独立 chunk,`MiniCssExtractPlugin` 会按 chunk 产出多个 CSS。但这要维护「模板 key → CSS 文件名」的映射,还要解决 SSR 端同步读取,复杂度更高。

**做法 A 更贴近 sem、更简单、效果一样**,推荐它。

---

## 三、一个要提醒你的点:scoped 属性

现在 CSS 长这样:

```css
.tpl-normal__hero[data-v-11ac1314] { ... }
```

`[data-v-11ac1314]` 是 Vue scoped 加的哈希,渲染出的 DOM 元素上也带这个属性,两者配对才生效。如果你把 CSS 搬成字符串常量,要**保留这个 data-v 属性**(手写上去),否则样式不匹配。

或者更简单:把这些模板 CSS 改成**非 scoped 的全局样式**(类名本身 `tpl-normal__` 前缀已经够独特了,不会冲突),就不用管哈希。

---

## 四、一句话总结

CSS 现在被 webpack 的 `MiniCssExtractPlugin` 抽到 **`dist/server/style.css` 一个文件**,然后被整个读出来内联进每个页面的 HTML,所以 30 个模板的样式全塞进去了。

要只注入当前模板的,就**别依赖那个合并文件**——像 sem 那样让 `ServerFetch` 按模板 key 返回对应的 CSS 字符串,`handleResponse` 只挑这份注入;CSS 从 `<style scoped>` 搬成字符串常量(去掉或保留 data-v 哈希)。

---

要我现在就按做法 A 帮你改吗?改完你可以 `curl localhost:8080/video | grep tpl-normal`,预期是**搜不到**(除非改成 video 模板),直观看到 HTML 体积下降。