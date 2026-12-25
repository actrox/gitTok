import type { Repo } from "./types";

/** 只在阅读器内打开当前仓库的 Markdown，其他站点保留原来的链接行为。 */
export function documentPath(href: string, repo: Repo): string | null {
  try {
    const url = new URL(href);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const [owner, name, ...segments] = url.pathname.slice(1).split("/").map(decodeURIComponent);
    if (`${owner}/${name}`.toLowerCase() !== repo.fullName.toLowerCase()) return null;
    if (url.hostname === "github.com" && ["blob", "raw"].includes(segments[0])) {
      segments.shift();
    } else if (url.hostname !== "raw.githubusercontent.com") return null;
    if (segments[0] === "refs" && segments[1] === "heads") segments.splice(0, 2);
    const branch = (repo.defaultBranch || "HEAD").split("/");
    if (segments[0] === "HEAD") segments.shift();
    else if (branch.every((part, i) => part === segments[i])) segments.splice(0, branch.length);
    else return null;
    if (segments.some(part => !part || part === "." || part === ".." || /[\\/]/.test(part))) return null;
    const path = segments.map(encodeURIComponent).join("/");
    return /\.(md|markdown|mdown)$/i.test(path) ? path : null;
  } catch {
    return null;
  }
}

/** 优先选择仓库作者维护的简体中文版本，找不到再使用机器翻译。 */
export function chineseDocument(container: HTMLElement, repo: Repo) {
  for (const link of container.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const path = documentPath(link.href, repo);
    if (!path) continue;
    const label = (link.textContent || link.querySelector("img")?.alt || "").trim();
    if (/^(?:🇨🇳\s*)?(?:简体中文|中文(?:版|文档)?|简中|Chinese|Simplified Chinese|zh[-_]?CN)$/i.test(label)
      || /(?:^|[._/-])(?:zh(?:[-_]?cn|[-_]?hans)?|cn)(?:[._/-]|$)/i.test(path)) return path;
  }
  return null;
}
