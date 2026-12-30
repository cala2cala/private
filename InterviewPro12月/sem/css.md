我查清楚「哪一步决定 CSS 合并成单文件」——这其实是 webpack 的默认行为 + 项目结构共同导致的,而不是某行显式配置。先给你看证据。
现在我能准确回答了。

## 答案:不是某一行显式配置,是「MiniCssExtractPlugin 按 entry 聚合 + 只有一个 entry 含 CSS」两件事共同决定的

### 关键证据(刚跑的构建日志)

```
css/main.4b332a1.css  (name: main)        ← 只有 main 一个 CSS 文件
js/main.3d61b68.js    (name: main)
js/chunk.f932688.js   (name: chunk)       ← chunk 没有对应 CSS
```

**`chunk` entry 完全没有 CSS 产物**,所以全网只有一个 `main.css`。

---

### 第一步:webpack 的 MiniCssExtractPlugin「**按 entry 聚合**」

`formula`(内部封装,项目里看不到源码)内部用了 `mini-css-extract-plugin`,行为是:**把每个 entry 依赖图里所有模块的 CSS,抽取到「以该 entry 命名」的一个文件**。filename 形如 `css/[name].[hash].css`。

- `main` entry → `css/main.<hash>.css`
- `chunk` entry → 如果它有 CSS,会是 `css/chunk.<hash>.css`

这一步是**默认行为**,不需要项目里写任何配置。我在 `node_modules` 全文搜 `MiniCssExtractPlugin` 找不到明面配置(它藏在 formula 内部),但产物命名 `css/main.<hash>.css` 和日志里的 `css/mini-extract` 字样就是铁证。

### 第二步:项目结构决定了「main entry 的依赖图包含所有组件 CSS」

`src/index.ts`(main entry)→ `import { routes } from './config/routes.config'` → routes 引用 `Layout.vue` → `Layout.vue:32 import template from './Pages'` → `Pages/index.ts:1-25` **静态 import 全部 24 个 Page** → 每个 Page.vue 的 `<style>` 都进入 main 的依赖图。

```
src/index.ts (main entry)
  └─ Layout.vue
       └─ Pages/index.ts → 24 个 Page.vue (各含 <style>)
            └─ 还有 40+ 公共组件(各含 <style>)
```

MiniCssExtractPlugin 看到 main 依赖图里有 62 个组件的 scoped CSS,就把它们**全部塞进同一个 `main.css`**。

### 第三步:chunk entry 没有任何 CSS

`src/controller/index.ts`(chunk entry)只 import 7 个纯 JS 文件(initParams/download/lazyload...),我 grep 过——**没有 import 任何 `.vue`/`.css`/`.styl`**。所以 chunk 依赖图里没有 CSS,自然不产出 `chunk.css`。

---

## 完整因果链

```
1. formula 内部: MiniCssExtractPlugin 按 entry 抽 CSS,filename 用 [name]
   ↓
2. main entry 静态 import 全部 62 个含样式的组件
   → 这些组件的 CSS 全进 main 的依赖图
   ↓
3. 打包: main 的所有 CSS → 一个文件 css/main.4b332a1.css (136KB)
        chunk 没 CSS → 无 chunk.css
   ↓
4. manifest.json: "main.css" → "public/css/main.4b332a1.css"
   ↓
5. initFiles.js 读 manifest → 把这份 136KB 读进内存
   ↓
6. handleResponse.js:123-130 整份内联进 HTML 的 <head>
```

---

## 对比你的 semssr(看得见配置)

你的 semssr 里这一步是**明文可见**的:

```28:28:webpack.server.config.js
    new MiniCssExtractPlugin({ filename: 'style.css' }),
```

`filename: 'style.css'` 是**写死的固定名**——所有 CSS 必进这一个文件。而 sem 用 `formula` 封装,filename 是默认的 `[name].[hash].css`,因为只有一个 entry 有 CSS,所以结果等价:只有一个 CSS 文件。

---

**一句话**:没有哪一行代码写「把所有 CSS 合并到一个文件」。是 formula 内部的 `MiniCssExtractPlugin` **按 entry 聚合 CSS**(默认行为),加上 sem 的 `main` entry 静态 import 了全部 62 个含样式的组件、`chunk` entry 不含任何 CSS,结果就只有一个 `css/main.4b332a1.css`(136KB),再被 `handleResponse` 整份内联进 HTML。




可以,而且这正是让方案更干净的关键——**构建阶段就能把「组件名 ↔ 哈希 ↔ CSS 文件」三者关联起来,产出一张 manifest**,运行时直接查表,不用从 HTML 反向猜。

---

## 有两条路可以关联

### 路线 A:用 webpack 插件在构建时生成 manifest(推荐)

自己写一个 plugin,在 `compilation` 阶段遍历所有 module,从 Vue SFC 的 style module 里同时拿到**组件名**和**scoped 哈希**,写成一张表。

Vue SFC 的 style module 的 resource query 长这样:

```
NormalTemplate.vue?vue&type=style&index=0&scoped=11ac1314&lang.css
```

- 组件名:从路径 `NormalTemplate.vue` 取
- 哈希:`scoped=11ac1314` → 对应 DOM 上的 `data-v-11ac1314`

plugin 逻辑(伪代码):

```js
class CssManifestPlugin {
  apply(compiler) {
    compiler.hooks.compilation.tap('CssManifestPlugin', compilation => {
      compilation.hooks.afterOptimizeChunks.tap('CssManifestPlugin', chunks => {
        const manifest = {}
        for (const chunk of chunks) {
          for (const m of chunk.modulesIterable) {
            const n = m.nameForCondition() || ''
            if (!n.includes('.vue') || !n.includes('type=style')) continue
            const comp = n.match(/([^/\\]+)\.vue/)?.[1]
            const hash = n.match(/scoped=([a-z0-9]+)/)?.[1]
            if (comp && hash) manifest[comp] = { hash, cssFile: `css/${hash}.css` }
          }
        }
        // 输出 dist/server/css-manifest.json
        compilation.assets['css-manifest.json'] = {
          source: () => JSON.stringify(manifest, null, 2),
          size: () => JSON.stringify(manifest).length,
        }
      })
    })
  }
}
```

产出:

```json
{
  "NormalTemplate": { "hash": "11ac1314", "cssFile": "css/11ac1314.css" },
  "VideoTemplate":  { "hash": "8f3c2d1e", "cssFile": "css/8f3c2d1e.css" },
  "Home":           { "hash": "a1b2c3d4", "cssFile": "css/a1b2c3d4.css" }
}
```

这样**组件名、哈希、CSS 文件**三者一一对应,构建时就固定了。

### 路线 B:用 `WebpackManifestPlugin` 拿 chunk→文件映射

`WebpackManifestPlugin` 默认产出 chunk name → hash 文件名的映射。如果你的 splitChunks 用组件名作 chunk name(如 `css-NormalTemplate`),manifest 直接是:

```json
{ "css-NormalTemplate.css": "css/css-NormalTemplate.a1b2.css" }
```

但**它拿不到 scoped 哈希**——manifest 里的 hash 是 webpack 的内容 hash,不是 `data-v-*`。运行时要匹配 HTML 还是得有 `data-v` 对应关系。所以**路线 A 更完整**。

---

## 关联起来后,运行时怎么用

`handleResponse` 启动时读 `css-manifest.json`,就有两种取 CSS 的方式:

### 方式 1:按 HTML 里的 `data-v` 哈希查表(推荐,自动覆盖子组件)

```
manifest 反查: hash → cssFile
从 html 提取 data-v-* → 查 manifest → 取对应 CSS 文件 → 合并 inline
```

因为 manifest 里每条都有 `hash`,运行时天然能反查,不用维护额外映射。

### 方式 2:按组件名查表(需要知道本次渲染了哪些组件)

```
ServerFetch 返回 templatePage/templateName
→ 从 manifest 按组件名取 CSS 文件
→ 但模板的子组件(Modal/VideoContainer)也要算进去,得再传一个「用到的组件列表」
```

这种方式要求 `initialSSRState` 里声明「用了哪些组件」,sem 就是靠 `scripts/styles` 字段这么做的。但**你不想动 .vue 和 prefetch**,所以方式 1 更省事。

---

## 对你之前方案的影响

之前说的「splitChunks 按 `scoped=哈希` 命名 chunk」已经隐含了关联——文件名就是哈希。加 manifest 只是**额外把组件名也写进去**,好处:

1. **可读/可调试**:看到 `css-manifest.json` 就知道哪个组件对应哪个哈希文件
2. **不依赖文件名约定**:运行时查表而不是猜文件名
3. **语义化**:按组件名取 CSS 成为可能(若以后想在 prefetch 里声明)

---

## 改动清单(更新)

| 文件 | 改动 |
|---|---|
| `webpack.server.config.js` | 加 `splitChunks.componentCss` + `MiniCssExtractPlugin.chunkFilename` + 新 plugin(生成 `css-manifest.json`) |
| 新增 `CssManifestPlugin.js` | 构建时遍历 style module,产出「组件名 ↔ 哈希 ↔ 文件」manifest |
| `src/ssr/handleResponse.ts` | 启动读 manifest + CSS 文件字典;请求时从 html 提取哈希查表合并 inline |
| `.vue` / `entry-server.ts` / server 入口 | **不动** |

---

## 一句话回答你的问题

**能,构建阶段用插件遍历 Vue SFC 的 style module,从 resource query 里同时读出组件名(`xxx.vue`)和 scoped 哈希(`scoped=xxx`),生成 `css-manifest.json`,三者就关联好了。** 运行时 `handleResponse` 从 HTML 提取 `data-v-*` 哈希查这张表,取对应 CSS 文件合并成 inline。全程 webpack 原生分包,零 `.vue` 改动。

要我按这个(带 manifest 的版本)实现吗?

对,**路线 B 够用**,我之前说「路线 B 拿不到 scoped 哈希」那个判断是错的——只要换个命名方式就解决了。

---

## 关键修正

路线 B 的 `WebpackManifestPlugin` 产出的是「chunk name → 实际文件」映射(sem 的 manifest 就是 `"main.css" → "public/css/main.4b332a1.css"`)。之前我说它拿不到 `data-v` 哈希,是因为假设 chunk name 用**组件名**。但只要把 **chunk name 改成 scoped 哈希**,manifest 的 key 就天然带哈希了:

```js
// splitChunks 的 name 用 scoped hash,不是组件名
name: (m) => {
  const hit = (m.nameForCondition() || '').match(/scoped=([a-z0-9]+)/)
  return hit ? `css-${hit[1]}` : 'css-global'
}
```

配合:

```js
new MiniCssExtractPlugin({
  filename: 'style.css',
  chunkFilename: 'css/[name].[contenthash:8].css',
})
```

manifest 产出:

```json
{
  "css/css-11ac1314.css": "css/css-11ac1314.a1b2c3d4.css",
  "css/css-8f3c2d1e.css": "css/css-8f3c2d1e.9f8e7d6c.css"
}
```

---

## 运行时怎么用(不需要组件名)

```
1. 从 HTML 提取 data-v-11ac1314
2. 拼出 manifest 的 key:  css/css-11ac1314.css
3. 查 manifest → 实际文件 css/css-11ac1314.a1b2c3d4.css
4. 读文件内容 → 合并进 inline <style>
```

**全程用哈希,组件名从头到尾没参与** —— 所以路线 B 完全够,不需要自定义 plugin 写 `css-manifest.json`。

---

## 甚至可以更简单

`scoped=11ac1314` 这个哈希本身就是 vue-loader 根据组件内容算的——**内容变了哈希就变**,已经是天然的内容寻址。

所以 `chunkFilename` 可以**不叠加 webpack 的 contenthash**:

```js
chunkFilename: 'css/[name].css'   // name 已是 scoped hash,自带内容寻址
```

产出 `css/css-11ac1314.css`,文件名直接等于哈希。这样:
- manifest 都可以省(运行时直接拼 `css/css-${hash}.css` 读文件)
- 当然保留 manifest 更稳妥(文件不存在时不会报错)

---

## 结论

| 之前说的 | 修正 |
|---|---|
| 路线 B 拿不到 scoped 哈希 | ❌ 错。chunk name 用 scoped 哈希就行 |
| 需要自定义 plugin 写 manifest | 不必。WebpackManifestPlugin 够用 |
| 需要组件名关联 | 不需要。运行时只用哈希 |

**路线 B 够用**:`splitChunks` 用 `scoped=xxx` 作 chunk name → `MiniCssExtractPlugin` 产出 `css/css-xxx.css` → `WebpackManifestPlugin` 产出映射 → `handleResponse` 从 HTML 提取 `data-v-xxx` 查表取文件合并 inline。一个插件都不用自己写,零 `.vue` 改动。

要我按这个实现吗?改动:`webpack.server.config.js`(加 splitChunks + ManifestPlugin)+ `handleResponse.ts`(读 manifest + 按哈希合并)。