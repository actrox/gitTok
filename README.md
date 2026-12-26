# GitTok

**像刷短视频一样刷 GitHub。** 上下滑动，每次看一个开源项目。遇到感兴趣的工具，点开 README 看中文译文，再决定要不要 Star。

[界面预览](#界面预览) · [本地运行](#本地运行) · [使用指南](docs/usage.md) · [部署与发布](docs/releasing.md) · [MIT 许可](LICENSE)

| 版本 | 如何使用 |
| --- | --- |
| 网页版 | [在线体验 GitTok](https://actrox.github.io/gitTok/) · 无需登录即可浏览和搜索。 |
| Android 版 | [下载 v1.4.0 正式版 APK](https://github.com/actrox/gitTok/releases/download/v1.4.0/GitTok-1.4.0.apk) · Android 8.0 及以上 · [版本说明与校验值](https://github.com/actrox/gitTok/releases/tag/v1.4.0) |

Android 版启动或回到前台时会检查 GitHub 最新正式版，发现新版会询问是否下载。安装需要在系统中确认。当前安装包为完整源码构建的 1.4.0（构建号 6）。从 1.3.0 或 1.4.0 初版升级请手动下载安装。

## 界面预览

![桌面版 GitTok，中央是项目卡片，两侧显示操作提示和榜单信息](shots/feature-home.png)

<details>
<summary>查看手机端和分类筛选</summary>

<p>
  <img src="shots/feature-mobile.png" alt="手机端项目卡片" width="30%">
  <img src="shots/feature-categories.png" alt="按领域或语言筛选" width="30%">
</p>
</details>

截图使用演示数据。

## 从哪里开始

- **随便逛逛**　手机上下滑动，电脑用滚轮或方向键。推荐页会参考你在本机 Star 过的项目，优先展示语言或主题相近的内容。
- **找个工具**　试试搜索 `language:rust cli` 或 `topic:self-hosted`，再按最佳匹配、Star 数、Fork 数或更新时间排序。已选分类也会用于搜索。
- **读懂项目**　打开 README 查看文档、表格和图片。长文分段翻译，中断后可在当前会话继续。想动手试试，可以直接下载默认分支的 ZIP。
- **管理项目**　连接 GitHub 后可直接 Star、Fork 或 Watch。支持双击收藏和查看浏览历史，在「项目库」里可以导出或合并导入 JSON 备份。

## 榜单怎么算

GitTok 通过 GitHub Search API 查找至少有 4 个 Star 的仓库，按 Star 总数降序排列。各榜单的时间范围如下。

| 榜单 | 创建时间 | 最近一次推送 |
| --- | --- | --- |
| 日榜 | 近 30 天 | 近 2 天 |
| 周榜 | 近 90 天 | 近 7 天 |
| 月榜 | 近 365 天 | 近 30 天 |
| 新榜 | 近 7 天 | 不限 |

推荐页会混合周榜、新榜、月榜及近期活跃的小项目，结合浏览、收藏和兴趣设置调整顺序。以上排名与 GitHub Trending 的统计口径不同。卡片上的「日均」按 Star 总数除以项目创建天数估算。

## 账号与隐私

GitTok 是纯静态应用。获取新项目、搜索和翻译需要联网，已缓存的内容可离线查看。客户端直接请求 GitHub。头像和文档图片可能来自第三方站点。

- **登录可选。** 在账号设置里粘贴 [GitHub 个人访问令牌](https://github.com/settings/personal-access-tokens/new)（PAT）。建议设置较短的有效期，按需授权。Star、Fork 和 Watch 会操作真实账号，能否执行取决于令牌权限及仓库设置。
- **只在可信设备上登录。** 网页版将令牌明文保存在浏览器的 `localStorage`，Android 版使用 Android Keystore 管理的密钥加密保存。备份不含令牌，但包含项目记录，请妥善保管。
- **翻译由 MyMemory 提供。** 使用翻译时，待译文本和可选的翻译邮箱会发送给 MyMemory。请勿翻译敏感内容。

## 本地运行

使用 Node.js 24 和 npm。在项目根目录运行以下命令，然后打开 [localhost:3000](http://localhost:3000)。

```bash
npm ci
npm run dev
```

项目基于 Next.js、React 和 TypeScript，Android 版通过 Capacitor 封装同一套页面。静态构建输出到 `out/`。运行浏览器测试还需要 Python 3 和 Playwright Chromium。

```bash
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

[部署网页版与构建 Android 安装包](docs/releasing.md) · [反馈问题](https://github.com/actrox/gitTok/issues)
