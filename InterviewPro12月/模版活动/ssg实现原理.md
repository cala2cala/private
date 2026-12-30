一句话概括：**SSG 和 SSR 用的是同一套 Vue SSR 渲染技术，区别只在"renderToString 什么时候被调用、谁来调用、产物怎么部署"**。

---

## 一、共同基础：Vue SSR 渲染管线

两者共享完全相同的渲染代码：

```ts
// render.ts —— SSR 和 SSG 共用的核心
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import App from './App.vue'

export async function renderToStringBySchema(schema: PageSchema): Promise<string> {
  const app = createSSRApp(App)
  app.provide('schema', schema)

  // 同一份组件代码，在 Node 端执行，输出 HTML 字符串
  const html = await renderToString(app)

  return `<!DOCTYPE html><html><head>
    <style>${renderThemeCSS(schema.theme)}</style>
  </head><body>
    <div id="app">${html}</div>
    <script>window.__SCHEMA__=${JSON.stringify(schema)}</script>
    <script src="/client.js"></script>   <!-- 客户端 hydrate 用 -->
  </body></html>`
}
```

关键点：`renderToString` 是纯函数式调用——**给它 schema，它还你 HTML**。SSR 和 SSG 都调它，只是调用时机不同。

---

## 二、SSR 实现：请求时渲染

### 流程

```
用户请求 /activity?id=123
    ↓
Node 服务收到请求
    ↓
按 id 读数据库 → 拿 schema
    ↓
调用 renderToStringBySchema(schema)  —— 每次请求都现算
    ↓
返回 HTML 给浏览器
    ↓
浏览器加载 client.js → hydrate → 交互可用
```

### 服务端代码

```ts
// server.ts —— 常驻 Node 服务
import express from 'express'
import { renderToStringBySchema } from './render'
import { loadSchemaById } from './db'

const server = express()

server.get('/activity', async (req, res) => {
  const id = req.query.id as string

  // 每次请求都实时渲染
  const schema = await loadSchemaById(id)
  const html = await renderToStringBySchema(schema)

  res.setHeader('Content-Type', 'text/html')
  res.end(html)
})

server.listen(3000)
```

### 本质

服务端是一个**常驻进程**，每个请求都执行一遍 `renderToString`。想拿最新数据、想按用户 cookie 做个性化都可以在这次渲染里完成。代价是需要运维 Node 服务、每次请求有渲染开销。

---

## 三、SSG 实现：构建时渲染

### 流程

```
活动发布时（构建阶段）
    ↓
遍历所有已发布活动的 id
    ↓
逐个 loadSchema(id) → renderToStringBySchema(schema)
    ↓
把 HTML 写成文件：dist/activity/123.html
    ↓
部署 static 目录到 CDN
    ↓
用户请求 /activity?id=123 → CDN 直接返回 123.html（零计算）
```

### 构建脚本

```ts
// build-ssg.ts —— 只在发布时跑一次
import fs from 'node:fs/promises'
import path from 'node:path'
import { renderToStringBySchema } from './render'
import { loadAllPublishedSchemas } from './db'

async function build() {
  const activities = await loadAllPublishedSchemas()  // [{id, schema}, ...]

  await fs.mkdir('dist/activity', { recursive: true })

  for (const { id, schema } of activities) {
    const html = await renderToStringBySchema(schema)
    // 每个活动预渲染成一个独立静态文件
    await fs.writeFile(`dist/activity/${id}.html`, html)
  }

  console.log(`生成了 ${activities.length} 个静态页面`)
}

build()
```

### 统一链接兼容

你之前要求所有活动访问同一个链接规则 `/activity?id=123`，CDN 层做 rewrite 即可：

```nginx
# /activity?id=123 → /activity/123.html
location = /activity {
  rewrite ^/activity\?id=(\d+)$ /activity/$1.html last;
}
```

用户感知不变，实际命中静态文件。

### 本质

**把 SSR 的渲染结果提前算好、缓存成文件**。部署后不需要任何 Node 服务，CDN 直接吐文件。

---

## 四、核心区别

| 维度 | SSR | SSG |
|---|---|---|
| `renderToString` 调用时机 | 每次用户请求时 | 构建/发布时，一次 |
| 服务端 | 常驻 Node 服务 | 无，纯静态文件 |
| 数据时效 | 每次渲染读最新数据 | 构建时的快照 |
| 个性化首屏 | 容易（读请求里的 cookie/user） | 难（静态文件对所有用户一样） |
| 首屏延迟 | 含服务端渲染时间 | 文件直出，最快 |
| 更新生效 | 实时 | 需重新构建/发布 |
| 部署 | Node 服务器 + 运维 | CDN / OSS，成本极低 |
| 扛流量 | 需扩容服务 | CDN 天然扛 |
| 渲染代码 | 两者共用同一份 `render.ts` | 两者共用同一份 `render.ts` |

---

## 五、映射到我们的活动平台

| 方案 | 实现方式 | 适用判断 |
|---|---|---|
| **SSR** | `/activity?id=123` → Node 实时 render | 活动数据频繁变、需要按用户个性化首屏 |
| **SSG** | 发布时生成 `123.html` → CDN | 活动发布后短期不变、流量集中、追求首屏 |

活动页的典型特征——**发布后配置基本不变、活动期间流量集中爆发、转化对首屏敏感**——正是 SSG 的最佳场景。所以选 SSG。

---

## 六、中间形态（了解即可）

- **ISR（增量静态再生）**：首次访问时生成并缓存，后续直接返回缓存，定期过期重生成。Next.js 的打法，兼顾静态速度和一定动态性。
- **按需重新构建**：活动配置变更时，只重新 render 那一个 id 的 HTML，不全量重建。我们平台发布单个活动时天然可以这么做。

---

## 总结

```
SSR = 请求时 render → 返回动态 HTML
SSG = 构建时 render → 返回静态 HTML 文件
两者 = 同一套 Vue SSR 渲染代码，只是调用时机和部署方式不同
```

活动页选 SSG：发布时预渲染，用户访问时 CDN 直接吐文件，首屏最快、运维最轻。

方案已完整。回复 **"开始实现"**，我按最终方案落地代码。