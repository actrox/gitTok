import type { Repo } from "./types";

const ignored = /badges?|shields\.io|logo|avatar|sponsor|donat|advert|buymeacoffee|stargazer|star-history|favicon|icon[.\-_]|\.svg\b|赞助|广告/i;
const demo = /screenshot|preview|demo|showcase|interface|截图|演示|预览/i;

/** 只解析图片标记，不把未经清洗的 README 插进页面。 */
export function previewUrls(markdown: string, repo: Pick<Repo, "fullName" | "defaultBranch">) {
  const raw = "https://raw.githubusercontent.com/" + repo.fullName + "/HEAD/";
  const candidates = new Map<string, number>();
  const content = markdown.slice(0, 100000).replace(/```[\s\S]*?```/g, "");
  const images = /!\[([^\]\n]*)\]\(<?([^\s)>]+)|<img\b[^>]{1,1500}>/gi;
  for (const match of content.matchAll(images)) {
    const source = match[2] ?? match[0].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!source || ignored.test(match[0])) continue;
    try {
      const url = new URL(source.replace(/^\.?(?:\/)(?!\/)/, ""), raw);
      if (url.protocol !== "https:" || url.username || url.password || url.port) continue;
      if (url.hostname === "github.com" && url.pathname.includes("/blob/")) {
        url.hostname = "raw.githubusercontent.com";
        url.pathname = url.pathname.replace("/blob/", "/");
      }
      const attachment = url.hostname === "github.com" && url.pathname.startsWith("/user-attachments/assets/");
      if (!attachment && !["raw.githubusercontent.com", "user-images.githubusercontent.com"].includes(url.hostname)) continue;
      if (!attachment && !/\.(png|jpe?g|webp|gif|avif)$/i.test(url.pathname)) continue;
      const score = (demo.test(match[0]) ? 4 : 0) + (/\.gif$/i.test(url.pathname) ? 2 : 0);
      candidates.set(url.href, score);
    } catch { /* 忽略损坏的图片链接 */ }
  }
  return [...candidates].sort((a,b) => b[1] - a[1]).slice(0, 4).map(([url]) => url);
}

// 与页面缓存分开淘汰，只存匿名请求取得的公开文档和图片。
async function publicAsset(url: string, type: "readme" | "image") {
  let cache: Cache | undefined;
  try {
    cache = await window.caches?.open("gittok-public-" + type + "-v1");
  } catch { /* 私密浏览模式下直接读取网络 */ }
  const hit = await cache?.match(url);
  const age = Date.now() - Number(hit?.headers.get("saved-at"));
  if (hit && (!navigator.onLine || age < 6 * 3600000)) return hit.blob();
  if (!navigator.onLine) return null;
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(9000) });
  const limit = type === "image" ? 5_000_000 : 1_000_000;
  if (!response.ok || Number(response.headers.get("content-length")) > limit) return null;
  // 部分 GitHub 资源没有 Content-Length，读取时也限制大小。
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: BlobPart[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value.slice());
  }
  const blob = new Blob(chunks, { type: response.headers.get("content-type") || "" });
  if (blob.size > limit || (type === "image" && !/^image\/(png|jpeg|gif|webp|avif)/i.test(blob.type))) return null;
  if (cache) {
    try {
      await cache.put(url, new Response(blob, { headers: { "saved-at": String(Date.now()) } }));
      const keys = await cache.keys();
      const max = type === "image" ? 16 : 36;
      await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map(key => cache.delete(key)));
    } catch { /* 空间不足时仍展示本次结果 */ }
  }
  return blob;
}

export async function publicReadme(fullName: string) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) return null;
  const url = "https://raw.githubusercontent.com/" + fullName + "/HEAD/README.md";
  const file = await publicAsset(url, "readme");
  return file?.text();
}

export async function previewBlob(repo: Repo, offset: number) {
  const markdown = await publicReadme(repo.fullName);
  if (!markdown) return null;
  const urls = previewUrls(markdown, repo);
  for (const url of urls.slice(offset)) {
    const image = await publicAsset(url, "image").catch(() => null);
    if (image) return { image, next: urls.indexOf(url) + 1 };
  }
  return null;
}
