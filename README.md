# Heny Wiki

[打开知识库](https://heny114514.github.io/HenyWiki/) · [索引契约](https://github.com/Heny114514/obsidianNotes/blob/main/.github/wiki/README.md)

使用 Node.js 24。运行 `npm ci` 和 `npm run dev` 开发。运行 `npm test` 与 `npm run build` 验证。推送 main 后由 GitHub Actions 发布到 Pages。更换仓库名称时修改 vite.config.ts 的 base。

## 数据与隐私

- 前台每 120 秒检查一次 version.json，标签页重新可见时补查。失败时逐步退避至 16 分钟，目录底部可以手动重试。GitHub Raw 的 CDN 可能延迟更新。
- 目录、搜索、反链和图谱以 indexSha 固定版本。正文与内嵌图片只读取目录中的路径，以 sourceSha 下载。当前文章与内嵌附件准备完成后切换快照。浏览器按文件路径和 blob SHA 保留缓存，旧缓存不自动清理。离线时已加载应用可使用缓存，并未提供离线启动保证。
- 搜索在首次打开时下载全文并在 Worker 分词。快捷键为 ⌘K 或 Ctrl+K。收藏、历史、滚动位置和偏好保存在浏览器本地。清除站点数据可移除这些记录和 IndexedDB 缓存。
- 最近更新取自公开提交记录。匿名 API 受限时使用本地检测到的变化和部署时生成的文件版本日期，可能不完整。无日期时显示精选。构建日期清单只输出文件 SHA 和日期。
- 原始 HTML 不渲染。复杂嵌套、块引用定位及部分 LaTeX 宏可能不兼容。PDF 提供下载。外部图片及未收录附件不会自动请求。发布过滤不能隐藏源仓库中的公开文件。

## 浏览器验证

本机安装 Chrome，构建后运行 `npm run preview`。另开终端运行 `node tests/updates.js` 验证模拟更新及回滚，或运行 `node tests/live.js` 验证真实索引、中文搜索、图谱和手机深链接。后者依赖公开笔记内容，可传入部署后的站点根地址作为参数。
