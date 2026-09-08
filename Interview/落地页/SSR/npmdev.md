SSRState 从服务端到浏览器端的传递,本质是**「序列化进 HTML 的内联 `<script>`,再在浏览器里反序列化回全局变量」**。下面按完整链路讲,每一步都对应你已看过的代码。

---

## 完整传递链路

### ① 服务端:render() 产出 initialSSRState

`entry-server.ts:44-50` 把数据随 render 结果返回:

```44:50:src/entry-server.ts
  return {
    html: appHtml,
    css,
    initialSSRState,   // ← 按组件名归桶的 ssrStore
    renderTime,
    notFound,
  }
```

### ② 服务端:交给 handleResponse 拼进 HTML

`dev.cjs:119-125`(index.cjs 同理)把 `initialSSRState` 传给 `handleResponse`:

```119:125:server/dev.cjs
    const { html, initialSSRState, renderTime, css, notFound } = await render(url)
    const full = handleResponse(html, initialSSRState, {
      channel: ...,
      css,
    })
```

### ③ 关键:序列化成内联 script(`handleResponse.ts`)

HTML 模板里预置了一个占位(`handleResponse.ts:23`):

```23:23:src/ssr/handleResponse.ts
    <script>window.__INITIAL_SSR_STATE__ = /* __SSR_STATE__ */ {};</script>
```

`handleResponse` 用 `JSON.stringify` 把对象替换进去(`handleResponse.ts:65`):

```65:65:src/ssr/handleResponse.ts
    .replace('/* __SSR_STATE__ */ {}', JSON.stringify(initialSSRState).replace(/</g, '\\u003c'))
```

最终 HTML 里变成:

```html
<script>window.__INITIAL_SSR_STATE__ = {"Layout":{"pageConfig":{...}},"Home":{"list":[...]}};</script>
```

⚠️ **安全细节**:`.replace(/</g, '\\u003c')` 把数据里的 `<` 转义成 `\u003c`。这是 SSR 的**标准防 XSS 手段**——防止数据里出现 `</script>` 提前闭合 script 标签、注入恶意代码。

### ④ 浏览器:HTML 落地,全局变量已就绪

浏览器拿到这段 HTML 后,`<script>` 立刻执行,`window.__INITIAL_SSR_STATE__` 就被赋值好。此时页面还没加载 client.js,但**数据已经躺在 window 上**了。

### ⑤ 浏览器:entry-client.ts 取回数据

`entry-client.ts:8-10` 读取并灌进 ssrStore:

```8:10:src/entry-client.ts
if (window.__INITIAL_SSR_STATE__) {
  Object.assign(ssrStore, window.__INITIAL_SSR_STATE__)
}
```

### ⑥ 浏览器:组件通过 mixin 领回自己的那份

`main.ts:27-32` 的全局 mixin 在组件 `created` 时,按 `name` 从 ssrStore 取数:

```27:32:src/main.ts
    created() {
      const name = (this.$options.name as string) || ''
      if (ssrStore[name]) {
        Object.assign(this, ssrStore[name])
      }
    },
```

---

## 用一张图串起来

```
服务端 (Node)
  prefetch 算数据
    → ssrStore = { Layout:{...}, Home:{...}, Detail:{...} }
    → handleResponse: JSON.stringify(ssrStore) 塞进 <script>
    → 返回 HTML(含 window.__INITIAL_SSR_STATE__ = {...})
                              │
              HTTP 响应体(纯字符串)
                              │
浏览器
  HTML 解析 → <script> 执行 → window.__INITIAL_SSR_STATE__ 有了
  client.js 加载 → entry-client.ts: Object.assign(ssrStore, window.__...)
                  → mixin created(): ssrStore[name] → 组件实例
```

---

## 核心要点

1. **不是走接口/网络请求**,而是「数据序列化进 HTML 字符串」,随首屏响应一起到达——这是 SSR 数据注水(serialize-deserialize)的标准做法,也叫 **"data bootstrapping"**。
2. **载体是 `window` 上的全局变量**(`window.__INITIAL_SSR_STATE__`),不是 cookie/localStorage,因为它只服务首屏、体积随页面变化。
3. **必须转义 `<`**(步骤③),否则数据里的特殊字符可能破坏 HTML 结构或引入 XSS。
4. 这样组件在浏览器端 `created` 时拿到的数据,**和服务端渲染时用的是同一份**,所以 hydrate 时 DOM 完全一致,不会闪、不报错。

等价 sem 里的 `app.ssr.store` / launcher 的 `window.__INITIAL_STATE__` 机制,原理完全一样——只是变量名和注入位置不同。

一句话:**服务端把 `initialSSRState` 用 `JSON.stringify` 塞进一个内联 `<script>` 设成 `window.__INITIAL_SSR_STATE__`,浏览器端 `entry-client.ts` 读回灌进 ssrStore,组件经 mixin 取用——全程靠「HTML 字符串携带 + 全局变量中转」完成传递,不发额外请求。**