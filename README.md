# Heny Wiki

[打开知识库](https://heny114514.github.io/HenyWiki/) · [索引契约](https://github.com/Heny114514/obsidianNotes/blob/main/.github/wiki/README.md)

使用 Node.js 24。运行 `npm ci` 和 `npm run dev` 开发。运行 `npm test` 与 `npm run build` 验证。推送 main 后由 GitHub Actions 发布到 Pages。更换仓库名称时修改 vite.config.ts 的 base。

## 数据与隐私

- 前台每 60 秒检查一次版本，按分钟轮换 versions/0.json 到 versions/9.json（内容与 version.json 相同），避免依赖 Raw 对查询参数的缓存处理，后台和离线时暂停。切回标签页、重新联网或间隔至少 15 秒重新聚焦时补查。支持 Web Locks 的同源标签页可复用 15 秒内的检查结果。失败时逐步退避至 16 分钟，点击目录底部的同步按钮可用独立分支地址和时间戳强制检查。旧版本不会覆盖已加载的新版。Actions 排队和 GitHub Raw 缓存可能延迟更新。
- 目录、搜索、反链和图谱以 indexSha 固定版本。正文与内嵌图片只读取目录中的路径，以 sourceSha 下载。当前文章与内嵌附件准备完成后切换快照。浏览器按文件路径和 blob SHA 保留缓存，旧缓存不自动清理。离线时已加载应用可使用缓存，并未提供离线启动保证。
- 搜索在首次打开时下载全文并在 Worker 分词。快捷键为 ⌘K 或 Ctrl+K。收藏、历史、滚动位置和偏好保存在浏览器本地。清除站点数据可移除这些记录和 IndexedDB 缓存。
- 最近更新由笔记仓库按 Git 历史生成 recent.json，使用 UTC 日期。读取失败时显示本地检测到的变化或精选。浏览器与 Pages 构建均无需请求 GitHub 提交 API。
- HTML 经过白名单清洗，保留合并表格、换行、答题区等结构，过滤脚本、内联样式和事件属性。复杂嵌套、块引用定位及部分 LaTeX 宏可能不兼容。PDF 提供下载。外部图片及未收录附件不会自动请求。发布过滤不能隐藏源仓库中的公开文件。

## 浏览器验证

本机安装 Chrome，构建后运行 `npm run preview`。另开终端运行 `node tests/updates.js` 验证模拟更新及回滚，或运行 `node tests/live.js` 验证真实索引、中文搜索、图谱和手机深链接。后者依赖公开笔记内容，可传入部署后的站点根地址作为参数。

## Obsidian 阅读与打印

阅读页依据 Phycat 0.3.7 和 Style Settings 适配。白井黑子主题的明暗配色保存在 src/palette.css，排版与打印规则在 src/phycat.css。如需用本地 Phycat 配色覆盖白井黑子主题，可运行 `node sync-theme.mjs "/path/to/vault/.obsidian"` 重新生成颜色文件。脚本只导出列出的颜色值。部署不依赖本地 Vault，也不会自动同步主题配置。

支持六级标题、换行、标记高亮、可折叠 Callout、合并单元格、代码着色和表格内行内公式。公式继续由 KaTeX 渲染。浏览器打印使用 A4 纵向、10 mm 边距和 81% 内容缩放。打印对话框建议保留 100% 缩放，关闭浏览器自带页眉页脚。支持页边距盒的浏览器会显示页码。答题区只在打印时显示，四档原始高度为 25、45、70、105 mm。

运行预览后可用 `node tests/render.js` 测试主题、富文本和打印样式。
