sem 已经做了不少优化,先说清楚「已经做了什么」,再说「还能优化什么」——不然会重复造轮子。

---

## 一、sem 已经做的优化(别动)

| 机制 | 代码位置 | 作用 |
|---|---|---|
| 组件级 `scripts`/`styles` 按需外链 | `handleResponse.js:67-86` | 只注入被匹配组件声明的资源 |
| 按 channel 条件加载 swiper | `handleResponse.js:115-120` | 特定渠道才加载 |
| `splitChunks` 抽公共包 | `formula.server.config.js:90-103` | `minChunks:10` 抽 vendor |
| CSS/JS 内联避免请求阻塞 | `handleResponse.js:123-130` | 首屏快 |
| manifest 映射 hash 文件 | `formula.server.config.js:55-59` | 支持缓存 |

---

## 二、还能优化的(按收益从大到小)

### 1. `chunk.js` 从内联改为 CDN 外链 —— 收益最大

**现状**(`handleResponse.js:107-112`):
```js
const scriptsFiles = ['chunk']
scriptsFiles.map(f => files.pushScript(f, 'file'))  // 'file' = 读文件内容内联
```

`chunk.js` 每次请求都整段塞进 HTML,**浏览器无法缓存**(每个页面重新下载)。而 `chunk` 内容是 `initParams/download/lazyload/eaglet/swiper` 这些控制器逻辑,根本不影响首屏渲染。

**改法**:用 `'cdn'` 类型外链:
```js
files.pushScript('chunk', 'cdn')  // → <script src="//fe-static.../chunk.<hash>.js">
```
配合 `getCdnFilePath()`(`initFiles.js:72`)从 manifest 拿带 hash 的 URL,加长期强缓存。首屏 HTML 立刻瘦一大截,且跨页面复用缓存。

> 只把**真正影响首屏的微小运行时**留在内联,`chunk` 这种纯交互逻辑全部外链。

### 2. `main` + `layout` CSS 从全量内联改为「关键内联 + 其余外链」

**现状**(`handleResponse.js:123-130`):
```js
const stylesFiles = ['main']
stylesFiles.push('layout')
stylesFiles.map(f => files.pushStyles(f, 'file'))  // 全量内联
```
连注释都写着「对照组 默认内联全部的 css」——说明这本来就是个实验对照组。

**改法**:
- 抽**首屏关键 CSS**(Header/Layout 骨架)内联,保证首屏不闪;
- 其余(如页面级 `tpl-*` 样式)按模板外链 CDN;
- 结合下面第 3 点,做到**只注入当前模板的 CSS**。

### 3. 让组件真正声明 `scripts`/`styles`(机制有了但没用起来)

`handleResponse.js:67-86` 遍历 `initialSSRState` 收集 `scripts`/`styles` 的机制是现成的,但我核查过——**当前 sem 的 prefetch 返回值里根本没有 `scripts`/`styles` 字段**,所以这个按需机制形同虚设,实际注入全靠 `handleResponse` 里那几行硬编码。

**改法**:让不同模板的 `ServerFetch` 在返回值里声明自己的资源:
```js
return {
  templateName: 'Page18',
  scripts: ['zepto', 'swiper'],   // ← 该模板才需要
  styles: ['page18.css'],
  pageConfig,
  ...
}
```
这样 `handleResponse` 自动只注入当前模板的,不用在钩子里写一堆 `if (channel === ...)`。

### 4. 精简注入 HTML 的 `initialSSRState`

launcher renderer 把整个 `app.ssr.store` 序列化进 `window.__INITIAL_SSR_STATE__`(`renderer/index.js:10-12`)。但 store 里混着两类数据:
- **hydrate 必需**:组件业务字段(`noteList`/`pageConfig` 等)
- **仅服务端用**:`scripts`/`styles`/`templateName`/`templatePage`(handleResponse 收集完就没用了)

**改法**:注入前把「仅服务端用」的字段剔除:
```js
const clientState = Object.fromEntries(
  Object.entries(app.ssr.store).map(([name, data]) => {
    const { scripts, styles, templateName, templatePage, ...rest } = data
    return [name, rest]
  })
)
```
笔记列表如果 20 条,序列化后好几 KB,剔除元数据能省一点是一点。

### 5. `index.ejs` 里的 zepto 按条件引入

`index.ejs:19` 无条件引 zepto CDN,但并非所有模板都用 zepto。可以移到 `handleResponse` 的组件 `scripts` 声明里,按模板/渠道注入。

---

## 三、优先级建议

| 优先级 | 优化 | 收益 | 风险 |
|---|---|---|---|
| 1 | `chunk.js` 外链 + 强缓存 | HTML 瘦一大截,跨页复用 | 多一次请求(CDN 可接受) |
| 2 | CSS 关键内联 + 模板级外链 | HTML/渲染双优化 | 要拆 CSS,工作量中等 |
| 3 | 补齐组件 `scripts/styles` 声明 | 按需注入真正生效 | 低,改 prefetch 返回值 |
| 4 | 精简 state 元数据 | 省几 KB | 低 |
| 5 | zepto 按需 | 省一个请求 | 低 |

---

**一句话**:sem 的 HTML 优化核心是**把「内联的 chunk/CSS」改成「带 hash 的 CDN 外链 + 强缓存」**,并把「组件级按需注入」机制真正用起来——现在那套机制是空转的。改完 HTML 体积下降,且资源能被浏览器跨页面缓存,比单纯内联更优。

要不要我把其中某一项(比如 `chunk.js` 外链)按 sem 现有代码写出具体改法?


——————————
我重新读 `handleResponse.js` 全文,并核实 `scripts`/`styles` 到底从哪来、当前有没有组件真的声明了。
核实完成。「按需外链」的机制本身是通的,但**当前 sem 项目并没有真正用起来**——我分三层讲清。

---

## 一、「按需」的根源:`initialSSRState` 里只包含被匹配的组件

这是整套机制成立的前提。launcher renderer 的流程(`node_modules/@xhs/launcher/src/renderer/index.js:67-109`):

```
router.onReady → getMatchedComponents()    ← 只拿本次路由匹配到的组件
  → 逐个调 component.prefetch()
  → 按组件 name 归桶:app.ssr.store[components[i].name] = ssrState
```

所以 `ret.initialSSRState` 的 key **天然就是「本次被匹配的组件列表」**。没被匹配的组件,它的 prefetch 根本不会被调用,也不会出现在 `initialSSRState` 里。

`handleResponse.js:67` 遍历 `Object.keys(ret.initialSSRState)`,等于遍历「本次匹配的组件」——**「按需」不需要额外判断,遍历到的就是需要的**。

---

## 二、遍历后怎么变成外链标签

```67:86:sem/src/orbit/handleResponse.js
  Object.keys(ret.initialSSRState).map(componentsName => {
    const componentsData = ret.initialSSRState[componentsName]
    const {
      scripts = [], styles = [], templateName = '', templatePage = '',
      pageConfig = {},
    } = componentsData
    ...
    scripts.map(script => {
      files.pushScript(script, 'link')     // ← 外链
    })
    styles.map(style => {
      files.pushStyles(style, 'link')      // ← 外链
    })
```

关键点:

1. **数据来自组件的 prefetch 返回值**:`scripts`/`styles` 是组件自己在 prefetch 里声明的数组,默认值是空数组(`:70`)。
2. **`'link'` 类型生成外链标签**,由 `FileStore` 实现:

```17:18:sem/src/orbit/handleResponse.js
    } else if (type === 'link') {
      current = `<link href="${content}" rel="stylesheet" />`
```
```31:32:sem/src/orbit/handleResponse.js
    } else if (type === 'link') {
      current = `<script src="${content}" defer></script>`
```

对比另外两种类型:`'file'` 是 `getLoadedFile()` 读文件内容**内联**成 `<script>...</script>`(`:28`),`'cdn'` 是拼 `STATIC_URL` 走 CDN(`:16`/`:30`)。这里用的是 `'link'`——**直接把组件声明的 URL 当外链地址**,不走 manifest、不内联。

3. **最后统一注入**(`handleResponse.js:132-133`):

```132:133:sem/src/orbit/handleResponse.js
  ret.html = ret.html.replace(/<\/body>/, m => files.getScript() + m)
    .replace(/<\/head>/, m => files.getStyles() + m)
```

`FileStore` 把收集的标签 `join('')` 后,用正则塞进 HTML 的 `</head>`/`</body>` 前。

---

## 三、现状:机制是空转的(我上一轮说的「形同虚设」,核实无误)

我搜索了整个 `src` 目录(`scripts:` / `styles:` 模式),**没有任何组件声明这两个字段**。`Layout.ts:193-206` 的 prefetch 实际返回值是:

```193:206:sem/src/containers/Layout.ts
  return {
    templatePage, urlQuerys, pageConfig, noteList, dish, userInfo,
    topicMap, globalConfig, exps, expsList, globalInfo, bulletCommentKeyword,
  }
```

没有 `scripts`,没有 `styles`。所以 `handleResponse.js:77-84` 那两个 `map`,实际遍历的是空数组,**什么都没注入**。

当前 HTML 里真正的外链只有 `handleResponse.js:115-120` 那段按 channel 硬编码的 swiper:

```115:120:sem/src/orbit/handleResponse.js
  const matched = ['shenma', 'baidufeeds', 'sougou', 'baidu'].indexOf(channel) > -1
  if (matched) {
    files.pushScript(commonScripts.swiper, 'link')
    files.pushStyles(commonStyles.swiper, 'link')
  }
```

---

## 四、怎么真正用起来

让模板组件在 prefetch 返回值里声明自己的资源即可,机制就自动生效:

```js
return {
  templateName: 'Page18',
  pageConfig,
  noteList,
  scripts: ['//cdn.example.com/zepto.min.js'],   // 该模板才需要
  styles:  ['//cdn.example.com/page18.css'],
}
```

`handleResponse` 遍历到这个组件桶 → 取出两个数组 → `pushScript(...,'link')` → 生成外链 `<script src>` / `<link href>` → 正则注入 HTML。没匹配到的组件,桶不存在,资源自然不注入。

---

**一句话总结**:「按需」靠的是 `initialSSRState` 只含被匹配组件(launcher renderer 归桶时决定的),`handleResponse:67-86` 从每个组件桶里取它自己声明的 `scripts`/`styles` 数组,用 `'link'` 类型生成外链标签,最后正则注入 HTML。机制完备,但**当前 sem 的 prefetch 返回值里没有这两个字段,所以按需注入实际是空转**,真正生效的只有按 channel 硬编码的 swiper。