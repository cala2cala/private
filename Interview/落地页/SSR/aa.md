**直接回答:不会。** 打包出来的 HTML **只会渲染 `templatePage` 指定的那一个模板**,不会把所有模板都渲染进 HTML。

---

## 为什么只会渲染一个

关键在 `Layout.vue:14` 的渲染写法:

```14:14:src/containers/Layout.vue
      <component :is="templatePage" :data="templateData" />
```

`<component :is="templatePage">` 是**动态组件,单槽位**——运行时只实例化 `templatePage` 这个字符串对应的那一个组件。

而 `templatePage` 的值由 `ServerFetch`(`Layout.vue:46-118`)决定,**一次请求只返回一个**:

```49:59:src/containers/Layout.vue
  if (route.name === 'NotFound') return { templatePage: 'NotFoundTemplate', ... }
  const tpl = query.template || 'normal'
  const templatePage = tpl === 'video' ? 'VideoTemplate' : 'NormalTemplate'
```

所以渲染时 `templatePage` 是 `'NormalTemplate'` / `'VideoTemplate'` / `'NotFoundTemplate'` 三者之一 → **只渲染那一个**进入 HTML 字符串。

`Layout.vue:25-26` 的 import + `components` 注册(`122-126`):

```25:26:src/containers/Layout.vue
import NormalTemplate from './NormalTemplate.vue'
import VideoTemplate from './VideoTemplate.vue'
```

这只是**「登记可用组件」**,让 `<component :is="...">` 的字符串能解析到对应组件,**不代表两个都渲染**。

---

## 你真正可能混淆的点:「打包」≠「渲染」

这里要区分两层:

| 层级 | 两个模板都包含吗 | 说明 |
|---|---|---|
| **JS 打包产物**(`dist/client/client.js`) | ✅ 都包含 | 因为 `import` 是静态的,webpack 把两个组件都打进 bundle |
| **渲染出的 HTML 字符串** | ❌ 只一个 | `<component :is>` 只实例化 `templatePage` 那一个 |

所以:
- **打包时**:两个模板的 JS 确实都进了 `client.js`(这就是你担心「会不会都打进去」的点——是的,JS 都打了,但 HTML 不渲染)。
- **渲染时**:HTML 里只有被选中的那个模板的 DOM。

---

## 为什么这里选择「都打进 bundle」(而不是按需)

`sem` 真实架构是**组件级脚本 CDN 按需加载**(`scripts` 里声明、按路由外链)。而 semssr 的简化版把两个模板**静态 import 全量打进 bundle**,目的是:

- 浏览器端用户切换 `?template=normal` ↔ `?template=video` 时,客户端已具备两个模板的 hydrate 能力,**无需再按需拉取 chunk**。

代价:client.js 体积变大(两个模板的渲染逻辑都在里面)。这是「用体积换切换零延迟」的取舍。

---

## 什么情况下会「真的渲染多个」(反例对照)

如果 `Layout` 不用 `<component :is>`,而是这样写:

```vue
<NormalTemplate v-if="templatePage==='NormalTemplate'" />
<VideoTemplate v-if="templatePage==='VideoTemplate'" />
```

那依然只渲染一个(`v-if` 只激活一个)。只有当误用 `<VideoTemplate v-show="...">`(或没有 `v-if`)时,两个才会**同时存在于 DOM**。本项目用的是 `<component :is>`,不存在这个问题。

---

**一句话**:`Layout.vue:25-26` 把两个模板都 import 进 bundle 了,所以 **JS 产物里确实包含两个模板的代码**;但渲染时 `<component :is="templatePage">` 单槽位只实例化一个,**HTML 只会出现被选中的那一个模板**,不会全部渲染。

**是的,你记得没错。** 这就是 SSR 里「**按需渲染 / 按需加载**」的核心优化——只把当前路由真正需要的模板内容(及其脚本/样式)放进返回的 HTML,其余不背。

下面把它拆成两层,并说清怎么落到你的 semssr 上。

---

## 一、你记的优化,本质是「只渲染需要的,不渲染/不加载多余的」

它针对两个层面,**你项目目前只做到了第一层**:

| 层面 | 含义 | semssr 现状 |
|---|---|---|
| **HTML 内容层** | 返回的 HTML 里只含当前页面用到的模板 DOM | ✅ 已做到(`<component :is="templatePage">` 只实例化一个) |
| **资源/JS 层** | 不需要的模板**代码**不进首屏 bundle、不进 HTML 外链 | ❌ 没做到(两个模板都静态 import,全进 `client.js`) |

所以你说的「把不需要的模板内容去掉」,在**内容层**已经成立;真正的优化空间在**资源层**——现在两个模板的渲染逻辑都打进了 `dist/client/client.js`,用户访问 `/?template=normal` 时,`VideoTemplate` 的代码也被下载了(虽然没渲染)。

---

## 二、这恰好是 sem 的真实做法(component 级按需)

回顾我前面讲过的 sem `orbit/handleResponse.js`:它遍历 `ret.initialSSRState`,**只注入被匹配组件声明的 `scripts`/`styles`**(`handleResponse.js:67-86`):

```67:84:sem/src/orbit/handleResponse.js
  Object.keys(ret.initialSSRState).map(componentsName => {
    const { scripts = [], styles = [], templatePage = '' } = componentsData
    scripts.map(script => files.pushScript(script, 'link'))   // 仅当前组件声明的
    styles.map(style => files.pushStyles(style, 'link'))
  })
```

也就是说:**哪个组件被路由匹配,它的外链脚本/样式才进 HTML**。没匹配的组件,既不渲染、也不加载。这就是「减少 HTML 体积」的落地方式——HTML 不背任何无用外链标签。

---

## 三、怎么应用到你的 semssr(具体改法)

当前 `Layout.vue:25-26` 是静态 import:

```25:26:src/containers/Layout.vue
import NormalTemplate from './NormalTemplate.vue'
import VideoTemplate from './VideoTemplate.vue'
```

改成**异步组件 + 动态 import**,让两个模板各自成为独立 chunk:

```js
import { defineAsyncComponent } from 'vue'
const NormalTemplate = defineAsyncComponent(() => import('./NormalTemplate.vue'))
const VideoTemplate = defineAsyncComponent(() => import('./VideoTemplate.vue'))
```

效果:
- **SSR 渲染**:`<component :is="templatePage">` 仍只渲染一个模板,HTML 不含另一个 DOM(不变)。
- **客户端 bundle**:`VideoTemplate` 不再塞进主 `client.js`,而是独立 chunk;用户访问 normal 页时**不会下载 video 模板的代码**。
- **hydrate**:用到时才按需 fetch 对应 chunk,首屏 JS 体积下降。

> 注意:`components` 注册部分(`Layout.vue:122-126`)保持原样即可,`defineAsyncComponent` 返回的仍是一个组件。

---

## 四、再进一步:把「按需」延伸到资源注入

如果你想完全复刻 sem 的「HTML 只带需要的资源」,可以让模板组件自己声明 `scripts`/`styles`,并在 `handleResponse` 里按 `initialSSRState` 只注入命中的——这正是 sem `handleResponse.js` 那套 `pushScript(script,'link')` 的逻辑。这样 HTML 里**既没有多余模板 DOM,也没有多余外链脚本**。

---

## 五、权衡

- 懒加载 chunk 会让「首次切到该模板」多一次网络请求(但首屏更快、主包更小)。
- 对 semssr 这种只有两个模板的 demo,收益有限;但**当成百上千个模板/组件时,这是标配优化**——也是 sem 之所以要这么做的原因。

---

**一句话**:你记的优化真实存在,叫「按需渲染/按需加载」。你的项目在 **HTML 内容层**已通过 `<component :is>` 做到只含一个模板;缺的是**资源层**——把 `Layout.vue:25-26` 改成 `defineAsyncComponent(() => import(...))`,让未用模板的代码不进首屏 bundle,HTML 体积与首屏 JS 同步下降,这正是 sem 通过「组件级按需注入」实现的效果。