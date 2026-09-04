markdown预览：在vscode，Cmd + Shift + V (Mac)，由Markdown Preview Enhanced 实现，预览效果好看。

块注释（用 /* */ 或 <!-- --> 包裹）


## 导出简历
### 带分页的方法
打印友好，电脑上阅览不太友好，被固定分页了。
制作方法：
1. 预览md，右键点击导出离线HTML。HTML上加上这个样式：
<style>
@media print {
  @page { margin-top: 8mm; margin-bottom: 8mm; margin-left: 15mm; margin-right: 15mm; size: A4; }
  body { margin: 0; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  img, table, .card, section { break-inside: avoid; }
  a { color: inherit; text-decoration: none; }
}
</style>
点击打印，去掉页眉和页脚，保存。


### 不带分页的方法
是一张图片，电脑上阅览更方便，但是打印不友好。