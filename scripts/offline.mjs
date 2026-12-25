import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

// 每次构建只打包当前页面需要的同源资源，GitHub API、令牌和翻译请求均不经过此缓存。
const html = readFileSync("out/index.html", "utf8");
const version = createHash("sha256").update(html).digest("hex").slice(0, 16);
const files = ["./", "manifest.webmanifest", ...readdirSync("out/icons").map(name => "icons/" + name),
  ...readdirSync("out/_next/static", { recursive: true })
    .filter(name => /\.(js|css|woff2?)$/.test(name)).map(name => "_next/static/" + name.replaceAll("\\", "/"))];

writeFileSync("out/sw.js", `
const root = self.registration.scope;
const prefix = "gittok-shell-" + root + "-";
const version = prefix + "${version}";
const files = new Set(${JSON.stringify(files)}.map(path => new URL(path, root).href));
self.addEventListener("install", event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll([...files])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith(prefix) && name !== version)
    .map(name => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && url.pathname === new URL(root).pathname) {
    event.respondWith(fetch(request).catch(() => caches.open(version).then(cache => cache.match(root))));
  } else if (files.has(url.href)) {
    event.respondWith(caches.open(version).then(async cache => (await cache.match(request)) || fetch(request)));
  }
});
`);
