我来帮你分析 growthactivity 项目。首先让我查看一下项目的结构。

---

## 项目概述

**growthactivity** 是小红书的一个增长活动**Monorepo**项目，用于管理多个增长营销活动的前端代码。这是一个基于 Lerna + Yarn Workspaces 管理的多包仓库。

---

## 项目结构

```
growthactivity/
├── packages/
│   ├── all-might/              # 全场景裂变活动
│   ├── game-deepspace/         # 恋与深空活动
│   ├── game-eggparty-pidanjie/ # 蛋仔派对活动
│   └── shared/                  # 共享模块（核心）
├── lerna.json                   # Lerna 配置
├── package.json                 # 根 package.json
└── formula.config.js            # Formula 构建工具配置
```

---

## 核心功能

### 1. **all-might（全场景裂变活动）**

- 通用裂变活动框架
- 邀请好友功能
- 任务系统
- 奖品发放
- 邀请记录
- 弹幕、浮窗等互动组件
- 报名/签到功能

### 2. **game-deepspace（恋与深空）**

- IP 联名活动
- 任务卡片系统
- 抽奖功能
- 邀请助力
- 奖品兑换
- 双列笔记展示
- 内容创作功能

### 3. **game-eggparty-pidanjie（蛋仔派对）**

- IP 联名活动
- 直播 banner
- 抽奖系统
- 邀请功能
- 笔记展示

### 4. **shared（共享核心模块）**

这是整个项目的核心，提供了：

- **基础配置**：auth、http、global 配置
- **通用组件**：Modal、NavBar、NoteItem、TaskList、AddressModal、Banner 等
- **工具函数**：分享、打开 App、环境检测、URL 处理、复制、日期格式化等
- **服务层**：用户、任务、奖品、团队等通用 API 封装
- **类型定义**：通用 TypeScript 类型
- **初始化 setup**：统一的应用启动逻辑

---

## 技术栈

| 分类 | 技术 |
| --- | --- |
| **包管理** | Lerna + Yarn Workspaces |
| **框架** | Vue 3 + TypeScript |
| **构建工具** | @xhs/formula-cli（小红书内部工具） |
| **状态管理** | Vue 3 Composition API (Composables) |
| **UI 组件** | @xhs/reds-h5（小红书 H5 设计系统） |
| **业务组件** | @xhs/onix-*（Onix 组件市场） |
| **微前端** | setup.micro（支持微前端架构） |
| **图片懒加载** | vue-lazyload |
| **监控埋点** | @xhs/apm-insight, @xhs/protobuf-vincent-tracker |
| **分享功能** | @xhs/ozone-share |
| **轮播** | swiper |

---

## 优势分析

### 1. **Monorepo 架构设计优秀**

- 代码复用率高，shared 包提供了大量可复用的组件和工具
- 统一的依赖管理，避免版本冲突
- 独立的版本发布（lerna.json 配置了 independent 版本）
- 便于团队协作，不同活动可以并行开发

### 2. **微前端支持**

- 提供 `setup.micro` 和 `setup` 两种初始化方式
- 支持独立部署和嵌入到其他应用中
- 灵活的集成方式

### 3. **完善的工程化**

- Git hooks 配置
- Lerna 版本管理和发布流程
- Formula 构建工具集成
- 统一的代码规范（ESLint）

### 4. **丰富的内部生态集成**

- 深度集成小红书技术栈（launcher、reds、onix、ozone 等）
- 完善的埋点和监控体系
- 统一的设计系统，保证 UI 一致性
- 丰富的 Onix 业务组件库

### 5. **优秀的代码组织**

- Composables 模式复用逻辑
- 清晰的目录结构（components、composables、config、consts、pages、services、types、utils）
- TypeScript 类型定义完善
- 共享层设计合理，避免重复造轮子

### 6. **性能优化**

- 图片懒加载（vue-lazyload）
- WebP 格式自动转换
- 组件懒加载

---

## 劣势/待改进点

### 1. **依赖管理问题**

- 根 package.json 和子包都有依赖，可能存在版本不一致
- shared 包的依赖被其他包重复依赖
- 部分依赖版本固定过死（如 `@xhs/launcher: "3.10.0"`）

### 2. **文档不足**

- README 过于简单，只有基本的启动命令
- 缺少架构设计文档
- 缺少组件使用说明
- 缺少开发规范文档

### 3. **测试覆盖不足**

- 只有 shared 包有一个简单的测试文件
- 缺少单元测试
- 缺少 E2E 测试

### 4. **代码质量问题**

- 部分代码有注释掉的遗留代码（如 all-might/index.ts:20-21）
- 缺少错误边界处理
- 部分魔法数字未提取为常量

### 5. **构建和部署**

- CI/CD 流程依赖分支名约定（`<package-name>/<feature-name>`），不够灵活
- 没有看到自动化测试集成到 CI

### 6. **可维护性**

- 部分子包可能存在重复逻辑
- 缺少代码风格统一工具（如 Prettier）
- 没有看到性能监控和告警机制

---

## 与 fegrowthanswer 对比

| 维度 | fegrowthanswer | growthactivity |
| --- | --- | --- |
| **架构** | 单包应用 | Monorepo 多包 |
| **功能** | 专注答题活动 | 多种活动类型 |
| **代码复用** | 低 | 高（shared 包） |
| **状态管理** | Pinia | Composables |
| **微前端** | 不支持 | 支持 |
| **适用场景** | 单一活动 | 多个活动并行 |

---

## 总结

**growthactivity** 是一个**架构设计优秀、工程化完善**的增长活动 Monorepo 项目。它通过 shared 共享层实现了代码的高度复用，支持微前端架构，适合管理多个增长营销活动。

### 核心亮点：

1. **Monorepo + shared 共享层**：最大化代码复用
2. **微前端支持**：灵活的部署和集成方式
3. **完善的内部生态集成**：深度整合小红书技术栈
4. **优秀的代码组织**：Composables + 清晰的目录结构

### 改进建议：

1. 完善文档和测试覆盖
2. 优化依赖管理
3. 增强错误处理和监控
4. 引入代码格式化工具（Prettier）

这个项目非常适合作为增长营销活动的基座，能够快速支撑新活动的开发和上线。

好的，让我详细分析这几个性能优化点的具体实现。

## 1. 图片懒加载和 WebP 自动转换

让我先看一下 shared 包中的实现：

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/shared/setup.ts

现在让我看看项目中是如何实际使用这些优化的：

toolName: search_by_regex

status: success

query: v-lazy

toolName: search_by_regex

status: success

query: lazy-component

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/all-might/src/components/NoteItem.vue

让我看看组件懒加载的使用：

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/all-might/src/pages/Entry.vue

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/all-might/src/config/routes.config.ts

好的，现在让我详细分析这三个性能优化点：

---

## 一、图片懒加载（vue-lazyload）

### 实现位置

`packages/shared/setup.ts:38-49`

```jsx
app.vm.use(vueLazy, {
  lazyComponent: true,  // 同时开启组件懒加载
  filter: {
    webp(listener, options) {
      if (!options.supportWebp) return
      const isCDN = /picasso-static.xiaohongshu.com/
      if (isCDN.test(listener.src)) {
        listener.src += '?imageView2/1/format/webp'
      }
    },
  },
})
```

### 实际使用示例

`packages/all-might/src/components/NoteItem.vue:9`

```
<img v-lazy="noteItem?.image" class="recomment-img img-style">
```

### 工作原理

- 使用 `v-lazy` 指令替代 `src`
- 图片只有在进入视口（viewport）时才开始加载
- 可以配置加载中的占位图、错误图等

### 优势

1. **减少初始加载流量**：只加载用户可见区域的图片
2. **提升首屏渲染速度**：减少并发请求数
3. **节省用户流量**：对于长列表页面效果显著

---

## 二、WebP 格式自动转换

### 实现位置

同样在 `packages/shared/setup.ts:40-47` 的 filter 中

```jsx
filter: {
  webp(listener, options) {
    if (!options.supportWebp) return  // 检查浏览器是否支持 WebP
    const isCDN = /picasso-static.xiaohongshu.com/
    if (isCDN.test(listener.src)) {
      listener.src += '?imageView2/1/format/webp'  // 添加 WebP 参数
    }
  },
}
```

### 另一个手动使用示例

`packages/all-might/src/pages/Entry.vue:286-288`

```jsx
src: `${item.coverUrl}?imageView2/1/format/webp/q/80`,
icon: `${item?.coverImages?.[1]}?imageView2/1/format/webp/q/50`,
```

### 工作原理

1. **特性检测**：先检查浏览器是否支持 WebP 格式
2. **CDN 识别**：只对小红书 CDN 的图片进行转换
3. **URL 参数**：通过 `?imageView2/1/format/webp` 告诉 CDN 返回 WebP 格式
4. **质量控制**：还可以通过 `/q/80` 控制图片质量（80%）

### 优势

1. **体积更小**：WebP 比 JPEG 小 25-35%，比 PNG 小 45%
2. **质量相近**：在相同视觉质量下，文件体积大幅减小
3. **优雅降级**：不支持 WebP 的浏览器自动使用原图

### 收益估算

假设一张图片原本是 100KB JPEG：

- WebP 格式约 65-75KB
- 节省 25-35% 流量
- 对于图片密集型活动，这个优化非常可观

---

## 三、组件懒加载

### 方式一：lazy-component 指令（vue-lazyload 提供）

`packages/all-might/src/pages/Entry.vue:70-79`

```
<lazy-component>
  <div class="note-list">
    <NoteList
      v-if="pageStausIsOnline"
      ref="noteListRef"
      :data="noteList"
      @loadmore="handleLoadMoreNoteList"
    />
  </div>
</lazy-component>
```

**特点**：组件进入视口时才渲染

---

### 方式二：defineAsyncComponent（Vue 3 原生）

`packages/all-might/src/pages/Entry.vue:171`

```jsx
const Overview = defineAsyncComponent(() => import('../components/Widget/Overview.vue'))
```

**特点**：

- 组件代码会被分割成单独的 chunk
- 只有在组件被使用时才加载
- 可以配合 Suspense 使用

---

### 方式三：路由懒加载（动态 import）

`packages/all-might/src/config/routes.config.ts:18`

```jsx
component: () => import('../pages/Entry.vue'),
```

**特点**：

- 路由级别的代码分割
- 访问该路由时才加载对应的页面代码
- 大幅减少首屏包体积

---

## 四、综合效果分析

### 优化链路

```
用户访问页面
    ↓
1. 路由懒加载 → 只加载当前页面代码
    ↓
2. 组件懒加载 → 只渲染首屏组件
    ↓
3. 图片懒加载 → 只加载可见图片
    ↓
4. WebP 转换 → 图片体积更小
```

### 性能收益

| 优化项 | 首屏加载 | 流量消耗 | 内存占用 |
| --- | --- | --- | --- |
| 路由懒加载 | ⬇️ 大幅减少 | ⬇️ 减少 | ⬇️ 减少 |
| 组件懒加载 | ⬇️ 减少 | ⬇️ 减少 | ⬇️ 减少 |
| 图片懒加载 | ⬇️ 大幅减少 | ⬇️ 大幅减少 | ⬇️ 减少 |
| WebP 转换 | ⬇️ 减少 | ⬇️ 大幅减少 | - |

### 实际场景效果

对于一个典型的增长活动页面（有大量笔记图片）：

**优化前**：

- 首屏加载 20 张图片，每张 100KB = 2MB
- 页面 JS 包 500KB

**优化后**：

- 首屏只加载 5 张可见图片，每张 70KB WebP = 350KB
- 路由懒加载，首屏 JS 只加载 200KB
- **总节省约 80% 流量**

---

## 五、待改进点

虽然项目已经做了这些优化，但还有提升空间：

1. **图片尺寸优化**：没有看到根据容器大小自动裁剪图片（如 `?imageView2/2/w/200`）
2. **优先级控制**：首屏图片可以用 `loading="eager"`，非首屏用 `lazy`
3. **预加载策略**：可以对即将进入视口的图片进行预加载
4. **更细粒度的代码分割**：可以按功能模块进一步分割代码

总体来说，这个项目的性能优化做得相当不错！

好问题！让我用最直白的方式总结一下 **shared 包到底干了啥**。

---

# shared 包核心作用总结

## 一句话概括

**shared 包就是增长活动的「公共工具箱」，把所有活动都要用的东西统一封装起来，大家共用。**

---

## 具体干了这 8 件大事

### 1. **帮你把应用跑起来**

```
setup.ts / setup.micro.ts
```

- ✅ 初始化 Vue 应用
- ✅ 配置路由
- ✅ 配置 HTTP 请求
- ✅ 支持两种模式：独立运行 OR 微前端嵌入

---

### 2. **帮你做性能优化**

```
图片懒加载 + WebP 自动转换
```

- ✅ 图片只在滚到屏幕时才加载
- ✅ 自动把图片转成 WebP（体积小 30%）
- ✅ 省流量、加载快

---

### 3. **给你一堆现成的 UI 组件**

```
20+ 个通用组件
```

- ✅ **弹窗**：Modal、抽奖结果、奖品结果
- ✅ **笔记**：NoteItem、NoteList、双列笔记流
- ✅ **导航**：NavBar、带分享的 NavOpt
- ✅ **其他**：Loading、Offline、地址填写、兑换码...

**好处**：不用每个活动都重新写一遍弹窗！

---

### 4. **帮你搞定多平台分享**

```
share.ts
```

支持 8 种分享渠道：

- 📱 站内好友
- 💬 微信好友
- 🟢 朋友圈
- 🐧 QQ 好友
- 🟡 QQ 空间
- 📢 微博
- 💾 保存图片
- 📋 复制链接

**好处**：不用每个活动都去接微信、QQ 的 SDK！

---

### 5. **帮你做埋点上报**

```
report.ts
```

30+ 个预设埋点：

- 📊 PV/UV 统计
- 👆 点击事件
- 👁️ 曝光事件
- 📤 分享事件
- 📝 笔记相关...

**好处**：不用每个活动都去查埋点文档！

---

### 6. **帮你封装好 API 请求**

```
services/ 目录
```

- ✅ 用户信息
- ✅ 任务相关（完成任务、获取任务状态）
- ✅ 奖品相关
- ✅ 分享相关（获取分享码、助力）
- ✅ 团队相关

**好处**：不用每个活动都去写一遍请求代码！

---

### 7. **给你一堆工具函数**

```
utils/ 目录（25+ 个）
```

- 🧭 环境检测（开发/测试/正式）
- 📱 判断是不是小红书 App
- 🔗 URL 处理
- 📅 日期格式化
- 📋 复制到剪贴板
- 🚪 打开小红书 App
- ...

---

### 8. **给你统一的构建配置**

```
formula.default.config.js
```

- ✅ Webpack 配置
- ✅ UMD 打包（支持微前端）
- ✅ Stylus/PostCSS
- ✅ 路径别名
- ✅ 自动导入

**好处**：每个子包不用重复写构建配置！

---

## 用图理解

```
┌─────────────────────────────────────────┐
│          活动 A (all-might)             │
├─────────────────────────────────────────┤
│  直接用：                                │
│  • Modal 弹窗                            │
│  • 分享功能                              │
│  • 埋点上报                              │
│  • API 请求                              │
└──────────────┬──────────────────────────┘
               │
               │ 复用
               ↓
┌─────────────────────────────────────────┐
│         shared 公共工具箱                │
├─────────────────────────────────────────┤
│  📦 组件库 (20+)                        │
│  📤 分享功能 (8种)                       │
│  📊 埋点上报 (30+)                       │
│  🔌 API 封装                             │
│  🛠️  工具函数 (25+)                       │
│  ⚡ 性能优化                             │
└──────────────┬──────────────────────────┘
               │
               │ 复用
               ↓
┌─────────────────────────────────────────┐
│         活动 B (game-deepspace)          │
├─────────────────────────────────────────┤
│  同样直接用：                             │
│  • Modal 弹窗                            │
│  • 分享功能                              │
│  • ...                                   │
└─────────────────────────────────────────┘
```

---

## 核心价值

| 没有 shared | 有了 shared |
| --- | --- |
| 每个活动都写一遍弹窗 | 直接 `<Modal />` |
| 每个活动都接微信分享 | 直接 `shareLink()` |
| 每个活动都查埋点文档 | 直接 `setMetaExpore()` |
| 每个活动都写 API 请求 | 直接 `getShareUserInfo()` |
| 重复代码一大堆 | 代码只写一次 |

---

## 总结

**shared 包 = 增长活动的「基础设施」**

就像建房子：

- shared 包就是「地基、水电、门窗」
- 每个活动只要在上面「装修」就行
- 不用每次都重新打地基！

这就是为什么 growthactivity 要用 Monorepo + shared 包的原因——**最大化复用，避免重复造轮子**！

好的，让我列出所有的活动组件（子包）。

toolName: file_search

status: success

file_pattern: */package.json

现在让我逐个查看这些活动包的详细信息：

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/all-might/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/game-deepspace/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/game-eggparty/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/game-honor/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/game-eggparty-pidanjie/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/politics-safetymonth/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/promotion-traffic/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/promotion-landing/package.json

toolName: view_files

status: success

filePath: /Users/liqiuhui/gitlab/growthactivity/packages/mix-test/package.json

好的，现在给你完整的活动组件列表！

---

# growthactivity 所有活动组件列表

## 一、IP 联名游戏活动（4 个）

| 包名 | 活动名称 | 版本 | 说明 |
| --- | --- | --- | --- |
| `game-deepspace` | 恋与深空心动季 | 1.0.11 | 恋与深空 IP 联名活动 |
| `game-eggparty` | 蛋仔派对 | 1.2.8 | 蛋仔派对 IP 联名活动 |
| `game-eggparty-pidanjie` | 蛋仔派对-皮蛋节 | 2.0.4 | 蛋仔派对皮蛋节特别版 |
| `game-honor` | 王者荣耀 | 1.0.18 | 王者荣耀 IP 联名活动 |

---

## 二、通用裂变活动（1 个）

| 包名 | 活动名称 | 版本 | 说明 |
| --- | --- | --- | --- |
| `all-might` | 全场景裂变活动 | 1.0.18 | "One for All" 通用裂变框架（1分钱好货市集等） |

---

## 三、政务活动（1 个）

| 包名 | 活动名称 | 版本 | 说明 |
| --- | --- | --- | --- |
| `politics-safetymonth` | 政务-生产安全月 | 1.0.39 | 生产安全月活动（使用 echarts 图表） |

---

## 四、推广相关活动（2 个）

| 包名 | 活动名称 | 版本 | 说明 |
| --- | --- | --- | --- |
| `promotion-traffic` | 小红推广中间页 | 1.0.0 | 推广中间页 |
| `promotion-landing` | 小红推广落地页 | 1.0.0 | 推广落地页 |

---

## 五、测试/其他（2 个）

| 包名 | 说明 |
| --- | --- |
| `mix-test` | 混合测试包 |
| `shared` | 共享核心模块（不是活动） |

---

# 完整架构图

```
growthactivity (Monorepo)
│
├── 🔧 shared (共享核心)
│
├── 🎮 IP 联名游戏活动 (4个)
│   ├── game-deepspace (恋与深空)
│   ├── game-eggparty (蛋仔派对)
│   ├── game-eggparty-pidanjie (蛋仔派对-皮蛋节)
│   └── game-honor (王者荣耀)
│
├── 🔄 通用裂变活动 (1个)
│   └── all-might (全场景裂变)
│
├── 🏛️ 政务活动 (1个)
│   └── politics-safetymonth (生产安全月)
│
├── 📣 推广活动 (2个)
│   ├── promotion-traffic (推广中间页)
│   └── promotion-landing (推广落地页)
│
└── 🧪 测试/其他 (2个)
    ├── mix-test (混合测试)
    └── shared (核心共享)
```

---

# 活动分类统计

| 分类 | 数量 | 活动列表 |
| --- | --- | --- |
| **IP 联名** | 4 | 恋与深空、蛋仔派对×2、王者荣耀 |
| **通用裂变** | 1 | all-might |
| **政务** | 1 | 生产安全月 |
| **推广** | 2 | 中间页、落地页 |
| **测试** | 1 | mix-test |
| **共享层** | 1 | shared |
| **总计** | **10** | - |

---

# 活动特点总结

## 1. **IP 联名类**

- 特点：使用大量 Onix 组件，有抽奖、邀请、任务系统
- 技术：`@xhs/onix-*` 组件、`shared` 共享层

## 2. **通用裂变类**

- 特点：灵活配置，可复用多种裂变玩法
- 技术：Lottie 动画、Swiper 轮播

## 3. **政务类**

- 特点：使用 ECharts 图表，更偏向数据展示
- 技术：ECharts、定制化 UI

## 4. **推广类**

- 特点：简单的落地页/中间页，引导用户
- 技术：轻量级，主要是展示型页面

这就是 growthactivity 里所有的活动组件！

好的，我理解你想要的是 **shared 包里的 UI 组件**列表，让我详细列出来！

---

# shared 包所有 UI 组件完整列表32个

## 一、弹窗/浮层类组件（7 个）

| 组件名 | 路径 | 功能 |
| --- | --- | --- |
| `Modal` | `components/common/Modal.vue` | 通用弹窗容器（Teleport 到 body） |
| `ModalParent` | `components/Modal/ModalParent.vue` | 弹窗父组件 |
| `LotteryResultModal` | `components/Modal/LotteryResultModal.vue` | 抽奖结果弹窗 |
| `PrizeResultModal` | `components/Modal/PrizeResultModal.vue` | 奖品结果弹窗 |
| `createModal` | `components/Modal/createModal.ts` | 弹窗创建工具函数 |
| `SheetDefault` | `components/Sheet/SheetDefault.vue` | 底部弹窗默认样式 |
| `createBottomSheets` | `components/Sheet/createBottomSheets.ts` | 底部弹窗创建工具 |

---

## 二、导航/标题类组件（5 个）

| 组件名 | 路径 | 功能 |
| --- | --- | --- |
| `Nav` | `components/common/Nav.vue` | 通用导航 |
| `NavBar` | `components/common/NavBar.vue` | 导航栏 |
| `NavOpt` | `components/common/NavOpt.vue` | 带分享/关闭按钮的导航栏 |
| `FirstLevelHeader` | `components/FirstLevelHeader.vue` | 一级标题头 |
| `guideModal` | `components/guideModal.vue` | 引导弹窗 |

---

## 三、笔记/内容类组件（4 个）

| 组件名 | 路径 | 功能 |
| --- | --- | --- |
| `NoteItem` | `components/common/NoteItem.vue` | 笔记卡片（支持 v-lazy 懒加载） |
| `NoteList` | `components/NoteList.vue` | 笔记列表 |
| `DualColNotes` | `components/Notes/DualColNotes.vue` | 双列笔记流 |
| `RankList` | `components/RankList.vue` | 排行榜 |

---

## 四、分享/保存类组件（3 个）

| 组件名 | 路径 | 功能 |
| --- | --- | --- |
| `ShareSave` | `components/common/ShareSave.vue` | 分享保存组件 |
| `ShareSaveV2` | `components/common/ShareSaveV2.vue` | 分享保存组件 V2 |
| `RedeemCode` | `components/common/RedeemCode.vue` | 兑换码组件 |
| `RedeemCode` | `components/RedeemCode.vue` | 兑换码组件（副本） |

---

## 五、表单/地址类组件（2 个）

| 组件名 | 路径 | 功能 |
| --- | --- | --- |
| `AddressModal` | `components/common/AddressModal.vue` | 地址填写弹窗 |
| `BindAccount` | `components/BindAccount/BindAccount.vue` | 绑定账号组件 |
| `createAlert` | `components/BindAccount/createAlert.ts` | 绑定账号弹窗创建工具 |

---

## 六、展示/反馈类组件（7 个）

| 组件名 | 路径 | 功能 |
| --- | --- | --- |
| `Loading` | `components/common/Loading.vue` | 加载动画 |
| `Offline` | `components/common/Offline.vue` | 活动下线页面 |
| `Banner` | `components/common/Banner.vue` | Banner 组件 |
| `ImageModal` | `components/common/ImageModal.vue` | 图片预览弹窗 |
| `Remind` | `components/Remind/Remind.vue` | 提醒组件 |
| `ViewTimeCount` | `components/ViewTimeCount.vue` | 浏览时长计数 |
| `LoadingSkeleton` | (在 all-might 中) | 骨架屏加载 |

---

## 七、业务交互类组件（5 个）

| 组件名 | 路径 | 功能 |
| --- | --- | --- |
| `OnixInvite` | `components/Invite/OnixInvite.vue` | 邀请组件 |
| `TaskButton` | `components/TaskButton.vue` | 任务按钮 |
| `TaskButton` | `components/TaskList/components/TaskButton.vue` | 任务按钮（副本） |
| `Search` | `components/Search.vue` | 搜索组件 |
| `Talk` | `components/Talk.vue` | 对话组件 |

---

## 八、图片/图标类资源（24+ 个）

**位置**：`assets/images/`

| 图标 | 文件名 |
| --- | --- |
| 小红书 Logo | `xhslog.svg`, `bxhslog.svg` |
| 微信相关 | `wxhy.svg`（微信好友）, `pyq.svg`（朋友圈） |
| QQ 相关 | `qqhy.svg`（QQ 好友）, `qqkj.svg`（QQ 空间） |
| 微博 | `wb.svg` |
| 站内好友 | `hy.svg` |
| 对号/错号 | `duihao.svg`, `cuohao.svg` |
| 关闭 | `close.svg` |
| 链接 | `link.svg` |
| 搜索 | `search.svg` |
| 保存图片 | `saveImg.svg` |
| 重置 | `reset.svg` |
| 视频 | `video.svg` |
| 点赞 | `good.svg` |
| 复活 | `fuhuo.svg` |
| 状态点 | `baidian.svg`（白点）, `heidian.svg`（黑点）, `lvdian.svg`（绿点）, `chengdian.svg`（橙点） |
| 分割线 | `line.png` |

---

# 组件分类汇总

| 分类 | 数量 | 组件列表 |
| --- | --- | --- |
| **弹窗/浮层** | 7 | Modal, LotteryResultModal, PrizeResultModal, Sheet, 等 |
| **导航/标题** | 5 | Nav, NavBar, NavOpt, FirstLevelHeader, guideModal |
| **笔记/内容** | 4 | NoteItem, NoteList, DualColNotes, RankList |
| **分享/保存** | 4 | ShareSave, ShareSaveV2, RedeemCode ×2 |
| **表单/地址** | 3 | AddressModal, BindAccount, createAlert |
| **展示/反馈** | 7 | Loading, Offline, Banner, ImageModal, Remind, 等 |
| **业务交互** | 5 | OnixInvite, TaskButton ×2, Search, Talk |
| **图标资源** | 24+ | SVG 图标 |
| **总计** | **60+** | - |

---

# 组件使用示例

```
<template>
  <!-- 弹窗 -->
  <Modal v-model:visible="showModal">
    <div>内容</div>
  </Modal>

  <!-- 导航栏 -->
  <NavOpt :share-config="shareConfig" />

  <!-- 笔记卡片（懒加载） -->
  <NoteItem v-for="note in notes" :note-item="note" />

  <!-- 分享保存 -->
  <ShareSave />

  <!-- 加载 -->
  <Loading v-if="loading" />
</template>
```

这就是 shared 包里所有的 UI 组件！

