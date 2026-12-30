首先打开package.json文件看到本地运行的脚本：    "dev": "node server/dev.cjs"。OK，我们去看看这个文件内容。

获取webpack.client.config.js和webpack.server.config.js文件。
koa-router对静态文件和打点服务进行处理。兜底的/(.*)/进入SSR服务。

启动服务，等待webpack根据webpack.server.config.js打包，等待webpack根据webpack.client.config.js打包。都打包完后，监听对应端口。

koa的请求来了，进入处理：
1. 首先等待确认webpack都打包完了。
2. 清除require.cache换成，实现热更新
3. 拿到打包文件下的render方法，根据URL渲染出html, initialSSRState, renderTime, css等
4. 由handleResponse替换对应的内容到HTML里，返回给浏览器

这就是SSR的整个流程。

在浏览器侧，浏览器渲染返回的HTML，并请求对应的脚本，进行hydrate。在返回的HTML里定义了window.__INITIAL_SSR_STATE__从而达到全局实用的目的。其他组件激活后直接使用这份数据。

然后线上服务器运行就更简单了，不需要等webpack打包了，不需要热更新，直接执行第3/4步就行。