# 部署与发布

网页和 Android 共用源码，构建路径不同。GitHub Pages 项目站点使用 `/gitTok`，Android 安装包使用根路径。两者请分别构建。

## 首次上传

- 将源码推送到 [actrox/gitTok](https://github.com/actrox/gitTok) 的 `main` 分支。保留 `.github/workflows/`、`.gitignore`、`.env.example`、`public/.nojekyll` 和 Gradle Wrapper。
- 提交前检查文件列表。不要上传真实环境变量、签名密钥、密码、构建目录、APK 或旧源码压缩包。手动拖放文件时也要检查这些内容。
- 等待 Web CI 通过。它会运行类型检查、单元测试、静态构建和浏览器测试。浏览器测试模拟了 GitHub 接口，发布前仍需验证真实账号操作。

## 发布在线版

1. 在 [Pages 设置](https://github.com/actrox/gitTok/settings/pages) 中将 **Source** 设为 **GitHub Actions**。
2. 打开 [Deploy GitTok to Pages](https://github.com/actrox/gitTok/actions/workflows/pages.yml)，选择 **Run workflow**，使用 `main` 分支。后续更新也需手动运行。
3. 打开部署任务返回的网址。默认预计为 `https://actrox.github.io/gitTok/`。用手机和桌面浏览器检查首次加载、刷新、搜索、README、图标和翻译。
4. 验证通过后，把 [README](../README.md) 的「在线站点待部署」替换为实际链接，并填入仓库 About 的 Website。

本地验证子路径时，在 PowerShell 中执行以下命令，再将 `out/` 的内容挂载到静态服务器的 `/gitTok/` 路径。

```powershell
$env:NEXT_PUBLIC_BASE_PATH = '/gitTok'
npm run build
Remove-Item Env:NEXT_PUBLIC_BASE_PATH
```

部署到域名根目录时留空该变量。所有 `NEXT_PUBLIC_*` 值对访问者可见，公开构建请留空翻译邮箱。若在同一域名下托管多个项目，网页存储会在同源页面间共享。建议使用独立域名，尤其是允许用户输入令牌时。

## 构建 Android 正式包

当前配置为 `com.gittok.app`，版本 `1.3.0`，versionCode 为 `4`。先确认此版本是否已分发。若已分发，更新前递增 versionCode，并同步修改 Android 版本名、package.json 和锁文件中的项目版本。

1. 准备 Node.js 24、JDK 21、Android SDK Platform 37 和 Build-Tools 37.0.0。在项目根目录运行 `npm ci`。
2. 参考 [签名模板](../android/keystore.properties.example) 在本机创建 `android/keystore.properties`，配置密钥路径、别名和密码。更新已有安装必须沿用原签名密钥。单独备份密钥和密码。
3. 确认环境和 `.env*` 中未设置 Pages 子路径。在项目根目录执行以下命令。

```powershell
npm run android:sync
.\android\gradlew.bat -p android assembleRelease
```

macOS 或 Linux 可在同步后执行 `cd android && sh gradlew assembleRelease`。缺少签名配置时构建出的未签名包不可作为正式版发布。

## 验证并发布 APK

在项目根目录运行以下命令，确保 Android Build-Tools 中的 `apksigner` 已加入 PATH。示例版本号请随实际版本更新。

```powershell
$apk = 'android/app/build/outputs/apk/release/app-release.apk'
apksigner verify --verbose --print-certs $apk
Get-FileHash $apk -Algorithm SHA256
```

- 对照上个版本核验签名证书。用真机检查全新安装、覆盖升级、登录与退出、搜索、翻译、外链、返回键、备份导入和导出。使用测试账号及可控仓库验证 Star、Fork、Watch。
- 从已验证的源码提交创建 [Release 草稿](https://github.com/actrox/gitTok/releases/new)，标签如 `v1.3.0`。上传对应的已签名 APK，文件名如 `GitTok-1.3.0.apk`。GitHub 会提供标签源码，无需另传旧 ZIP。
- 发布说明写明主要功能、最低系统 Android 8.0、已知限制和最终 APK 的 SHA-256。测试版勾选 **Pre-release**。完成验证后再发布正式版。
- 从发布页重新下载并核对哈希，再把 README 的 Android 入口改成 [最新正式版](https://github.com/actrox/gitTok/releases/latest)。
