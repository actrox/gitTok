import { Clipboard } from "@capacitor/clipboard";
import { Capacitor } from "@capacitor/core";
import { translateText, type TranslationProgress } from "./translate";
import type { Repo, TranslateResponse } from "./types";

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

export function hasChinese(text: string | null | undefined): boolean {
  if (!text) return false;
  const cjk = text.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g)?.length ?? 0;
  const letters = text.match(/[A-Za-z\u3400-\u4dbf\u4e00-\u9fff]/g)?.length ?? 0;
  return letters > 0 && cjk / letters > 0.35;
}

export async function requestTranslation(
  text: string,
  target = "zh-CN",
  onProgress?: (progress: TranslationProgress) => void,
): Promise<TranslateResponse> {
  const result = await translateText(text, target, onProgress);
  return {
    text: result.text,
    translated: result.translated,
    provider: result.provider,
  };
}

export async function copyText(text: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Clipboard.write({ string: text });
      return true;
    } catch {
      // Fall through to the web clipboard APIs.
    }
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy copy path
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function truncateAtBoundary(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const slice = text.slice(0, limit);
  const candidates = [
    slice.lastIndexOf("\n"),
    slice.lastIndexOf("。"),
    slice.lastIndexOf("！"),
    slice.lastIndexOf("？"),
    slice.lastIndexOf(". "),
  ];
  const lastBreak = Math.max(...candidates);
  const base = lastBreak > limit * 0.55 ? slice.slice(0, lastBreak + 1) : slice;
  return `${base.trimEnd()}…`;
}

/** Readable plain text for machine translation; code blocks, images and markdown noise are dropped. */
export function markdownToPlain(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/^\s*\|?[\s:|-]+\|.*$/gm, " ")
    .replace(/[\`*_~|>#]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function markdownToPlainExcerpt(markdown: string, limit = 1500): string {
  return truncateAtBoundary(markdownToPlain(markdown), limit);
}

export function repoZipUrl(repo: Repo): string {
  const branch = (repo.defaultBranch ?? "main").split("/").map(encodeURIComponent).join("/");
  return `https://github.com/${repo.fullName}/archive/refs/heads/${branch}.zip`;
}

export function formatShortTime(timestamp: number): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}
