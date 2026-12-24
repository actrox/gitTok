import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

// Optional sub-path when hosted under GitHub Pages, e.g. /gittok.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
const asset = (path: string) => `${basePath}${path}`;

export const metadata: Metadata = {
  title: "GitTok · 像刷短视频一样刷 GitHub",
  description:
    "纯静态、无服务器的 GitHub 项目信息流：日榜、周榜、月榜、新榜，喜欢、不感兴趣、收藏、分享和一键翻译。数据直接从 GitHub 读取。",
  applicationName: "GitTok",
  manifest: asset("/manifest.webmanifest"),
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GitTok",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: asset("/icons/icon.svg"), type: "image/svg+xml", sizes: "any" },
      { url: asset("/icons/icon-192.png"), sizes: "192x192", type: "image/png" },
      { url: asset("/icons/icon-512.png"), sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: asset("/icons/apple-icon.png"), sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#05060a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
