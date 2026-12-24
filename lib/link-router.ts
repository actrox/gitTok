"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";

interface LinkRouterPlugin {
  openGitHub(options: { url: string }): Promise<void>;
  openExternal(options: { url: string }): Promise<void>;
}

const LinkRouter = registerPlugin<LinkRouterPlugin>("LinkRouter");

export type LinkTarget = "github" | "download" | "external";

function isGitHubHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "github.com" ||
    host.endsWith(".github.com") ||
    host === "githubusercontent.com" ||
    host.endsWith(".githubusercontent.com")
  );
}

/**
 * GitHub.com and GitHub-owned hosts are handled by the in-app GitHub browser.
 * GitHub file downloads are handed to the system browser, everything else
 * (including ordinary websites) goes to the system browser.
 */
export function classifyLink(raw: string): LinkTarget | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!isGitHubHost(url.hostname)) return "external";

  const path = url.pathname.toLowerCase();
  if (
    /\.(zip|tar\.gz|tgz)$/.test(path) ||
    path.includes("/archive/refs/") ||
    path.includes("/releases/download/")
  ) {
    return "download";
  }
  return "github";
}

export async function openGitHubInApp(url: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await LinkRouter.openGitHub({ url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function openExternalInBrowser(url: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await LinkRouter.openExternal({ url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
