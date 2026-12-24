# GitTok

像刷短视频一样刷 GitHub 项目的纯静态 Web 应用：全屏上下滑，刷推荐、日榜、周榜、月榜、新榜，支持 GitHub 原生 Star / Fork / Watch、评论区、带排序的搜索、分类、收藏备份、完整 README 预览和全文翻译。

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

**没有后端，没有 API 路由。** 网页版把所有数据缓存和互动保存在浏览器本地；Android APK 使用 Capacitor 包装同一份页面，并用 Android Keystore 加密保存 GitHub Token。

## 界面预览

下面截图来自自动化测试中的演示数据，只用于展示界面：

![GitTok 桌面端](shots/feature-home.png)

![GitTok 移动端](shots/feature-mobile.png)

![GitTok 评论区](shots/feature-comments.png)

## 功能

- **五份榜单**：推荐、日榜、周榜、月榜、新榜
- **GitHub 原生互动**：Star、Fork、Watch（都通过 GitHub API 写入你的账号）
- **评论区**：每个项目一个本地评论区，支持删除自己的评论；280 字限制；内置基础中英文屏蔽词
- **搜索**：按关键词搜索 GitHub 仓库，支持 `language:rust`、`topic:ai` 等 GitHub 搜索语法；支持最佳匹配 / Star 最多 / Fork 最多 / 最近更新四种排序、加载更多与最近搜索
- **分类筛选**：按领域（AI、Web、移动端、开发工具、安全、自托管、命令行）或语言筛选，并与当前榜单规则叠加
- **下载项目**：卡片右上角和 README 详情里都有 ZIP 下载入口
- **数据备份**：从“我 Star 的项目”面板导出 / 导入 JSON 备份
- **推荐偏好**：你 Star 过的项目会作为偏好信号，在“推荐”里优先排列即将出现的同语言 / 同主题项目
- **全文翻译**：简介和 README 正文分段翻译，显示进度；失败时保留已翻译部分，可继续翻；浏览器直连 MyMemory
- **完整 README 预览**：应用内读取并渲染较长 README，不再有 16k 字符截断；只有超过应用内上限时才需要去 GitHub 看原文件
- **本地收藏**：Star 列表会在本地保留一份缓存，离线也能看到项目基本信息
- **Token 安全存储**：APK 中使用 Android Keystore + AES-GCM 加密；网页版退化为 localStorage
- **可安装**：manifest、图标、主题色
- **GitHub 链接路由（APK）**：GitHub 站内链接在应用内 GitHub 浏览层打开，站外链接交给系统浏览器
- **License**：MIT

## 榜单规则

GitHub 没有公开的 Trending API，因此不抓取 `github.com/trending` 网页，而是直接使用 GitHub Search API：

| 榜单 | 规则 |
| --- | --- |
| 推荐 | 周榜 + 新榜交叉排序，并按你 Star 项目的语言/主题调整后续卡片顺序 |
| 日榜 | 近 30 天新建、近 2 天有更新，按 star 数排序 |
| 周榜 | 近 90 天新建、7 天内有更新，按 star 数排序 |
| 月榜 | 近 365 天新建、30 天内有更新，按 star 数排序 |
| 新榜 | 近 7 天新建，按 star 数排序 |

卡片上的“日均”是 star 总数除以创建天数，不是官方口径的“本周新增 star”。

## GitHub 登录与操作权限

登录使用 Personal Access Token。打开 [Fine-grained personal access tokens](https://github.com/settings/personal-access-tokens/new) 生成：

- 只刷榜单：Repository access 选 **Public Repositories (read-only)** 即可。
- 要在应用内 Star / Fork / Watch：Token 需要开启 GitHub 对应的写权限；如果权限不足，应用会提示具体错误。
- 应用不会把 Token 写进备份文件。
- Token 在 APK 中由 `SecureTokenPlugin` 使用 Android Keystore 里的 AES-GCM 密钥加密后保存在应用私有存储；网页版只能保存在 localStorage。
- 在公共设备上使用完请退出登录并清除浏览器 / 应用数据。
- 当前应用没有实现 GitHub OAuth 一键授权；纯静态网页无法安全完成 OAuth 换 Token。

## 评论区说明

评论区目前是**本机评论区**：评论按项目保存在当前设备的 localStorage 中，其他用户看不到。这是在没有服务器的前提下能实现的范围；要做多人共享评论区，需要增加一个共享后端（或类似 Supabase / Firebase / 自建服务）。

屏蔽词是一个本地的基础词表（中英文常见辱骂词及简单变形），发送前会检查；它不能替代完整的内容审核系统。导入的评论也会经过同一套检查。

## 搜索

顶部放大镜打开搜索面板：

- 搜索请求直接调用 `GET /search/repositories`
- 可选排序：**最佳匹配、Star 最多、Fork 最多、最近更新**
- 支持 GitHub 搜索语法，例如 `language:rust cli`、`topic:self-hosted`
- 当前分类会作为附加条件叠加到搜索
- 支持“加载更多”，最近搜索保存在本机

## README 与全文翻译

- **读取**：优先通过 GitHub API 获取 README，失败时回退 `raw.githubusercontent.com`；旧的 16,000 字符 / 80 KB 上限提高到 **500,000 字符 / 2 MB**，常见 README 不会在应用内截断
- **渲染**：支持 Markdown、GFM 表格/任务列表和 GitHub 返回的 HTML，图片与相对链接会改成绝对地址；脚本、iframe 等危险内容会被过滤
- **翻译**：README 正文会提取成纯文本后分段发送到 MyMemory，最多 **100,000 字符**；翻译时显示“第 X/Y 段”进度，代码块和图片不翻译、不展示
- **断点续翻**：已经翻译成功的段落会缓存在当前会话；遇到超时或额度用完，会展示已翻译部分，并出现“继续翻译”按钮，不会从第一段白费重来
- **额度**：MyMemory 匿名免费额度较小。可在右上角账号设置（“翻译额度”）里填写 MyMemory 邮箱，或用 `NEXT_PUBLIC_MYMEMORY_EMAIL` 构建，通常能提高到约每天 5 万字符；额度以 MyMemory 实际规则为准
- **安全性**：应用内不执行 README 中的脚本；含 iframe、交互组件等内容的 README 仍可能无法完全在应用内呈现

## 链接行为（APK）

- README 里的链接、卡片的 “GitHub” 按钮、账号设置里的 GitHub 页面等，只要域名是 `github.com` / `*.github.com` / `githubusercontent.com` 及其子域，就在 **应用内的 GitHub 浏览层**打开（顶部有返回和关闭按钮）
- 这个浏览层里继续点击 GitHub 站内链接，仍然留在应用内；点击站外链接才会交给系统默认浏览器
- 应用内点击站外链接会直接交给系统浏览器，而不是留在网页视图里
- GitHub 的 ZIP / Release 下载链接、以及 README 里的下载链接交给系统浏览器处理
- README 内同一页面的 `#标题` 锚点会在当前 README 中滚动，不再新开窗口
- 网页版没有内嵌 GitHub 浏览层，GitHub 链接和站外链接都会在新标签页中打开（浏览器本身的限制）
- 内置 GitHub 浏览层使用独立 WebView，登录状态与系统浏览器里的 GitHub 不共享；读取公开页面不需要登录

## 下载项目

卡片 CTA 行的下载图标或 README 详情右上角的下载按钮会打开：

`https://github.com/{owner}/{repo}/archive/refs/heads/{default_branch}.zip`

APK 中该链接由系统浏览器接管下载，App 内没有下载进度管理，也不会把 ZIP 保存在应用内。

## 数据备份

“我 Star 的项目”面板底部：

- **导出数据**：网页版下载 JSON；APK 会写入缓存文件并调起系统分享面板，可保存到文件 / 网盘
- **导入数据**：选择之前导出的 JSON，做合并导入
- 备份包含：Star 缓存、Fork/Watch 状态、翻译缓存、项目评论、旧版本遗留的本地互动数据
- **不包含**：GitHub Token、账号资料
- 导入会校验结构、URL 和评论屏蔽词；不合法项目/评论会被跳过

## 本地运行与测试

需要 Node.js 24+（Capacitor 9 要求）。

```bash
npm install
npm run dev          # 本地开发
npm run typecheck
npm test             # Vitest 单元测试
npm run build        # 静态导出到 out/
npm run test:e2e     # Playwright E2E（需要先 build）
npm run preview      # 可选：用静态文件服务器预览 out/
```

E2E 依赖 Python 3 启动静态文件服务器；CI 已在 Ubuntu 上跑通。

### 自动化测试与 CI

- **Vitest 单元测试（25 个）**：评论屏蔽词、推荐排序、备份解析/合并、深链解析、长 README 读取、分段翻译进度与失败续翻、搜索排序参数、GitHub/站外链接分类
- **Playwright E2E**：真实浏览器中 mock GitHub API，覆盖榜单加载、GitHub 原生互动、评论区与屏蔽词、分类、搜索与排序切换、README 打开与全文翻译、备份导出；Playwright 配置支持 Chromium（CI）和 Firefox（本地 E2E_BROWSER=firefox）
- **GitHub Actions**：`.github/workflows/ci.yml` 在 push / pull request 时执行 `npm ci` → typecheck → 单元测试 → 静态构建 → Playwright Chromium E2E，失败时上传 trace
- Android APK 没有放进 CI：发布签名需要仓库外保管 keystore / 密码 secrets；上架还需要 AAB 与上传密钥

## Android 安装包

- 安装包：[GitTok-1.3.0.apk](https://github.com/actrox/gitTok/releases/download/v1.3.0/GitTok-1.3.0.apk)
- 包名：`com.gittok.app`，版本 1.3.0（versionCode 4）
- 最低系统：Android 8.0（API 26），需要系统 Android System WebView
- 权限：仅网络访问
- 竖屏界面；支持原生分享、原生剪贴板、系统返回键关闭弹层、选择文件导入备份
- 签名：keystore 别名与证书 CN 均为 `liar`，APK Signature Scheme v2。**源码包不包含签名 keystore 和真实 `keystore.properties`**；请将签名密钥单独保存在安全位置
- 大小约 2.1 MB；SHA-256：`a2f58b2d1ab0a6f772037fe9813ff23b776a599b9fc780b95c7e391dc9ec76e0`
- 分享文本包含 `gittok://repo/{owner}/{name}` 自定义深链；接收方安装 GitTok 且客户端支持该 scheme 时可直接打开项目（见“已知限制”）

### 重新构建 APK

需要 JDK 21、Android SDK Platform 37、Build-Tools 37.0.0。

```bash
npm run android:sync   # 构建网页并同步到 android/
cd android
./gradlew assembleRelease
```

或者：

```bash
npm run android:apk
```

- 输出：`android/app/build/outputs/apk/release/app-release.apk`
- 签名配置读取 `android/keystore.properties`；密钥在 `android/keystore/gittok-release.keystore`。二者已加入 `.gitignore`，请备份好；**丢失后无法覆盖安装更新**。
- 源码仓库只提供 `android/keystore.properties.example` 模板。没有密钥时 Gradle 仍可构建 release 包，但产物未签名，不能直接安装更新。
- 在 ARM64 Linux/Android 上，Android Gradle Plugin 自带的 x86_64 `aapt2` 可能无法执行，可传入 ARM64 版本：
  `./gradlew assembleRelease -Pandroid.aapt2FromMavenOverride=/path/to/arm64/aapt2`
- Gradle Wrapper 使用官方 Gradle 9.8.2；如果下载超时，可改 `android/gradle/wrapper/gradle-wrapper.properties` 的 `distributionUrl` 为镜像并调大 `networkTimeout`。

## 部署网页版

- 静态托管：把 `out/` 部署到 Cloudflare Pages / Netlify / Vercel / 自己的 Nginx 等
- GitHub Pages 子路径：`NEXT_PUBLIC_BASE_PATH=/<repo> npm run build`，再上传 `out/`；已包含 `.nojekyll`，manifest 使用相对路径
- 环境变量见 `.env.example`（MyMemory 邮箱、Pages 子路径）

## 数据与已知限制

- **Star / Fork / Watch** 需要 GitHub 账号和写权限 Token；真实账号登录链路目前仍依赖你提供 PAT（自动测试使用模拟接口）
- **MyMemory 有每日免费字符额度**：匿名额度较小，长 README 可能仍无法一次性翻完；可填 MyMemory 邮箱提高额度，或等额度恢复后用“继续翻译”接着翻
- **部分 README 依赖 GitHub 交互能力**：脚本、iframe、动态组件会被安全过滤，这类内容仍然只能在 GitHub 上完整呈现
- **评论区不跨设备、不跨用户**；需要共享后端才能做成真正的公共评论区
- **深链是自定义 scheme**：`gittok://repo/owner/name` 不是 HTTPS Universal/App Link。要支持点击普通 HTTPS 链接自动打开 App，需要一个自己可控的域名、部署 `assetlinks.json` 并配置 App Links
- 日/周/月榜是 Search API 近似口径，不是 GitHub 官方 Trending；没有官方“本周新增 star”
- GitHub OAuth 一键登录需要极小的 serverless Token 交换；目前不支持
- 喜欢、不感兴趣、收藏等旧版本地数据已不再用于界面；导入备份时仍会保留
- 搜索、榜单和 README 都依赖网络；没有 Service Worker 离线壳
- 头像和 README 外链图片由浏览器直接加载 GitHub / 第三方图床
- 网页版 Token 仍在 localStorage；只有 APK 使用 Android Keystore
- 未实现 iOS、应用商店 AAB、上架材料、崩溃统计、应用内更新
- Android WebView 真机安装与运行仍需实测（当前验证覆盖构建、签名、清单、网页自动化和 APK 结构）

## 项目结构

```text
app/                     Next.js 静态页面与样式
components/
  GitTokApp.tsx          主状态：榜单、分类、搜索、GitHub 操作、评论、备份、深链
  RepoCard.tsx           全屏项目卡片
  DetailSheet.tsx        README 详情、翻译、下载、README 锚点
  CommentsSheet.tsx      本地评论区
  SearchSheet.tsx        GitHub 搜索面板
  CategorySheet.tsx      分类筛选
  LibrarySheet.tsx       我 Star 的项目与备份
  LoginSheet.tsx         PAT 登录、翻译额度设置
  Avatar.tsx             头像兜底
lib/
  github-client.ts       浏览器直连 GitHub Search / REST API
  categories.ts          分类定义
  comments.ts            评论长度与屏蔽词
  recommend.ts           基于 Star 的推荐排序
  backup.ts              备份导出、解析、合并
  deep-link.ts           自定义深链解析
  link-router.ts         GitHub / 站外链接分类与路由
  secure-token.ts        Keystore / localStorage Token 适配
  readme.ts              README 获取
  translate.ts           MyMemory 翻译
  client.ts / types.ts / hooks
android/                 Capacitor Android 工程
  .../SecureTokenPlugin.java  Android Keystore Token 插件
  .../LinkRouterPlugin.java   原生链接路由插件
  .../GitHubBrowserActivity.java 应用内 GitHub WebView
  .../ExternalBrowser.java    站外链接系统浏览器
  .../keystore.properties.example 签名配置模板
tests/e2e/               Playwright E2E 测试
LICENSE                  MIT License
.github/workflows/ci.yml GitHub Actions CI
```

## 技术栈

- Next.js 16（`output: "export"` 静态导出）
- React 19 + TypeScript
- react-markdown + remark-gfm + rehype-raw/sanitize（README 渲染与安全过滤）
- Capacitor 9 + Android WebView（APK）
- 原生插件：App / Clipboard / Share / Filesystem + 自写 SecureToken
- GitHub Search / REST API
- MyMemory Translation API
- Vitest + Playwright + GitHub Actions

数据来自 GitHub 公开接口，应用本身不收集或上传用户数据（评论、备份和 Token 均留在本机）。

## License

[MIT License](LICENSE) © 2026 liar
