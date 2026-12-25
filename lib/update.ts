import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { openExternalInBrowser } from "./link-router";

const repository = "actrox/gitTok";
const stable = /^v?(\d+)\.(\d+)\.(\d+)$/;

interface Release {
  tag_name: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: { name: string; state: string }[];
}

/** 只接受正式版本和固定仓库的配套安装包，不使用响应中的任意跳转地址。 */
export function findUpgrade(installed: string, release: Release) {
  const current = stable.exec(installed);
  const next = stable.exec(release.tag_name);
  if (!current || !next || release.draft || release.prerelease) return null;
  const difference = [1, 2, 3].map(i => Number(next[i]) - Number(current[i])).find(n => n !== 0);
  if (!difference || difference < 0) return null;
  const version = next.slice(1).join(".");
  const name = `GitTok-${version}.apk`;
  if (!release.assets?.some(asset => asset.name === name && asset.state === "uploaded")) return null;
  return { version, url: `https://github.com/${repository}/releases/download/${release.tag_name}/${name}` };
}

let checking = false;
let downloaded = "";

/** 冷启动和回到前台时检查。离线、超时、限流都不阻塞浏览。 */
export async function checkUpdate() {
  if (Capacitor.getPlatform() !== "android" || checking || !navigator.onLine) return;
  checking = true;
  try {
    const { version } = await App.getInfo();
    const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
      credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return;
    const upgrade = findUpgrade(version, await response.json());
    if (!upgrade || document.hidden || downloaded === upgrade.version) return;
    if (window.confirm(`发现 GitTok ${upgrade.version}（当前 ${version}）。\n是否打开浏览器下载新版 APK？下载后请确认安装。`)) {
      await openExternalInBrowser(upgrade.url);
      downloaded = upgrade.version;
    }
  } catch {
    // 更新服务不可用时，下一次打开应用再检查。
  } finally {
    checking = false;
  }
}
