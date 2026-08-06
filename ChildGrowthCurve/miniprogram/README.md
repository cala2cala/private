# ChildGrowthCurve 微信小程序

根据 Figma 设计稿 1:1 还原的儿童生长曲线小程序（Growth Tracker）。

## 设计稿

https://www.figma.com/design/3CArkrgoYEfKPQEqBfOc7s/Untitled?node-id=0-1

包含页面：

| 页面 | 状态 |
|------|------|
| 首页 | 有数据 / 空状态 |
| 记录 | 时间轴列表 |
| 个人中心 | 已登录 / 未登录 |

## 打开方式

1. 安装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 选择「导入项目」，目录指向本仓库根目录 `ChildGrowthCurve`
3. AppID 可使用测试号或 `touristappid`
4. 编译后即可预览三个 Tab 页面

## 项目结构

```
ChildGrowthCurve/
├── project.config.json
└── miniprogram/
    ├── app.js / app.json / app.wxss
    ├── custom-tab-bar/          # 自定义底部导航（胶囊选中态）
    ├── pages/
    │   ├── index/               # 首页
    │   ├── records/             # 成长记录
    │   └── profile/             # 个人中心
    ├── assets/                  # 从 Figma 导出的图标与图片
    └── utils/store.js           # 本地演示数据
```

## 演示交互

- 首页右上角铃铛：切换「有数据 / 空状态」
- 个人中心「退出登录 / 立即登录」：切换登录态
- 其余按钮为占位提示（本地一期）

## 设计令牌

- 主色 `#94AF9F`
- 深主色 `#4B6456`
- 背景 `#F8FAF8`
- 设计宽度 390px → `rpx = px * 750 / 390`
