# GitTok 使用指南

[返回首页](../README.md)

## README 与全文翻译

- **读取**：优先通过 GitHub API 获取 README，失败时回退 `raw.githubusercontent.com`；应用内上限为 **500,000 字符 / 2 MB**，常见 README 不会在应用内截断
- **渲染**：支持 Markdown、GFM 表格/任务列表和 GitHub 返回的 HTML，图片与相对链接会改成绝对地址；脚本、iframe 等危险内容会被过滤
- **翻译**：README 正文会提取成纯文本后分段发送到 MyMemory，最多 **100,000 字符**；翻译时显示“第 X/Y 段”进度，代码块和图片不翻译、不展示
- **断点续翻**：已经翻译成功的段落会缓存在当前会话；遇到超时或额度用完，会展示已翻译部分，并出现“继续翻译”按钮
- **额度**：MyMemory 有每日额度限制。可在右上角账号设置（“翻译额度”）里填写 MyMemory 邮箱，或用 `NEXT_PUBLIC_MYMEMORY_EMAIL` 构建。构建时配置的地址会出现在公开资源中，额度以 MyMemory 实际规则为准
- **安全性**：应用内不执行 README 中的脚本；含 iframe、交互组件等内容的 README 仍可能无法完全在应用内呈现

## 链接行为（APK）

- README 里的链接、卡片的 “GitHub” 按钮、账号设置里的 GitHub 页面等，只要域名是 `github.com` / `*.github.com` / `githubusercontent.com` 及其子域，就在 **应用内的 GitHub 浏览层**打开（顶部有返回和关闭按钮）
- 这个浏览层里继续点击 GitHub 站内链接，仍然留在应用内；点击站外链接才会交给系统默认浏览器
- 应用内点击站外链接会直接交给系统浏览器，而不是留在网页视图里
- GitHub 的 ZIP / Release 下载链接、以及 README 里的下载链接交给系统浏览器处理
- README 内同一页面的 `#标题` 锚点会在当前 README 中滚动，不再新开窗口
- 网页版没有内嵌 GitHub 浏览层，GitHub 链接和站外链接都会在新标签页中打开
- 内置 GitHub 浏览层使用独立 WebView，登录状态与系统浏览器里的 GitHub 不共享；读取公开页面不需要登录

## 下载项目

项目卡片操作栏的下载图标或 README 详情右上角的下载按钮会打开：

`https://github.com/{owner}/{repo}/archive/refs/heads/{default_branch}.zip`

APK 中该链接由系统浏览器接管下载，App 内没有下载进度管理，也不会把 ZIP 保存在应用内。

## 数据备份

“我 Star 的项目”面板底部：

- **导出数据**：网页版下载 JSON；APK 会写入缓存文件并调起系统分享面板，可保存到文件 / 网盘
- **导入数据**：选择之前导出的 JSON，做合并导入
- 备份包含：Star 缓存、Fork/Watch 状态、翻译缓存、项目评论、旧版本遗留的本地互动数据
- **不包含**：GitHub Token、账号资料
- 导入会校验结构、URL 和评论屏蔽词；不合法项目/评论会被跳过
