这个问题值得查 qiankun 源码确认，不能凭记忆。`__INJECTED_PUBLIC_PATH_BY_QIANKUN__` 是 qiankun 注入的，我去 node_modules 里找它的赋值逻辑。
包在，刚才搜索被 .gitignore 拦了。直接读 qiankun 源码确认注入逻辑。
找到注入源头了。继续看 `defaultGetPublicPath` 的实现和 qiankun 注入 `window` 的位置。
找到 `defaultGetPublicPath` 的精确算法了。现在找 qiankun 把它赋给 window 的位置。
关键在 `_addons.default(global, assetPublicPath)`。看 addons 的注入实现。
找到了 `runtimePublicPath.js`。读完整实现，看 publicPath 参数从哪传入。
源码链路完整了。最后确认 `getEntryUrl` 开发时拼出的 entry 确切格式。
源码链路全部确认了。给你一个源码级答案：

## 直接答案

`__INJECTED_PUBLIC_PATH_BY_QIANKUN__` 的值是：

```
http://<你访问主应用用的 hostname>:<子应用端口>/
```

以 atreus-push 为例，就是 **`http://localhost:8080/`**（注意**末尾带斜杠**）。如果你用局域网 IP 或别的域名访问主应用，它会动态变成 `http://192.168.x.x:8080/`——**不是写死的 localhost**。

## 完整链路（源码实证）

**第 1 步：entry 是动态拼出来的**
```1:5:/Users/liqiuhui/gitlab/kratosjr/packages/kratosjr-main/src/config/micro.config.ts
const getEntryUrl = (entry: string, port: string) => (
  process.env.BUILD_ENV === 'development'
    ? `http://${window.location.hostname}:${port}`
    : entry
)
```
开发时 entry = `http://localhost:8080`（hostname 跟随浏览器当前访问主应用的域名）。

**第 2 步：qiankun 用这个 entry 算 publicPath**
```98:105:/Users/liqiuhui/gitlab/kratosjr/node_modules/import-html-entry/lib/utils.js
var _URL = new URL(entry, location.href),
    origin = _URL.origin,
    pathname = _URL.pathname;

var paths = pathname.split('/'); // 移除最后一个元素

paths.pop();
return "".concat(origin).concat(paths.join('/'), "/");
```
代入 `http://localhost:8080`：`pathname='/'` → `split('/')` 得到 `['','']` → `pop()` 掉一个 → `join('/')` = `''` → 返回 `'http://localhost:8080' + '' + '/'` = **`http://localhost:8080/`**。

**第 3 步：注入到 window（或沙箱代理）**
```20:27:/Users/liqiuhui/gitlab/kratosjr/node_modules/qiankun/lib/addons/runtimePublicPath.js
return {
  beforeLoad: function beforeLoad() {
    return (0, _tslib.__awaiter)(this, void 0, void 0, ...
      global.__INJECTED_PUBLIC_PATH_BY_QIANKUN__ = publicPath;
```
qiankun 在子应用 `beforeLoad` 阶段把 `assetPublicPath`（就是第 2 步算出的值）写到 `global` 上。

**第 4 步：setup.micro.ts 读它**
```27:27:/Users/liqiuhui/gitlab/kratosjr/packages/shared/setup.micro.ts
if (process.env.BUILD_ENV === 'development') __webpack_public_path__ = window.__INJECTED_PUBLIC_PATH_BY_QIANKUN__
```
于是 `__webpack_public_path__ = 'http://localhost:8080/'`，webpack 异步加载 chunk 时拼接：`'http://localhost:8080/' + 'src_pages_xxx_chunk.js'` = `http://localhost:8080/src_pages_xxx_chunk.js` —— **正好命中子应用 devServer**。

## 三个容易忽略的细节

1. **末尾斜杠不是装饰**：`http://localhost:8080` + `chunk.js` = `http://localhost:8080chunk.js`（错的）；`http://localhost:8080/` + `chunk.js` = 正确路径。所以这个值永远以 `/` 结尾。

2. **跟随 hostname 是刻意的**：用 `window.location.hostname` 拼 entry，是为了手机局域网调试——手机访问 `http://192.168.x.x:1388` 时，子应用 entry 自动变成 `http://192.168.x.x:8080`，无需改配置。如果写死 `localhost`，手机就加载不到子应用了。

3. **生产对比**：生产 entry 是相对路径 `/micro/atreus/push`，按同一算法算出来是 `https://<域名>/micro/atreus/`（pop 掉了最后一段 `push`）——这个值本身是错的，所以 `setup.micro.ts` 才只在 `development` 时赋值。生产靠的是构建产物的 publicPath 自洽，不依赖这个注入值。

## 面试版一句话

> 它就是 qiankun 根据子应用 entry 算出来的**子应用真实资源根地址**：开发时是 `http://<当前hostname>:<端口>/`（比如 `http://localhost:8080/`），由 qiankun 在 `beforeLoad` 时注入，赋值给 webpack 的 `__webpack_public_path__` 后，异步 chunk 就按这个根地址去加载，解决了"子应用 JS 被注入主应用页面执行、chunk 却在自己 devServer"的路径错位。

这个机制已经够深了，如果面试被问到"qiankun 注入的 publicPath 和构建时 publicPath 的关系"，就把第 2 步的算法（origin + pathname 去尾段 + `/`）讲出来，基本就没人能追问了。