"use client";

import { publicReadme } from "./preview";
import type { ReadmeResponse } from "./types";

const API_BASE = "https://api.github.com";
const README_CANDIDATES = [
  "README.md",
  "readme.md",
  "Readme.md",
  "README.MD",
  "README.rst",
  "README",
  "README.txt",
];
const MAX_README_CHARS = 500_000;
const MAX_README_BYTES = 2_000_000;
const API_TIMEOUT_MS = 20_000;
const RAW_TIMEOUT_MS = 12_000;
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const readmeCache = new Map<string, ReadmeResponse>();

export class ReadmeError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "ReadmeError";
    this.status = status;
  }
}

function splitRepo(fullName: string): { owner: string; name: string } {
  if (!REPO_PATTERN.test(fullName) || fullName.includes("..")) {
    throw new ReadmeError("仓库名不合法", 400);
  }
  const [owner, name] = fullName.split("/");
  return { owner, name };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ReadmeError("读取 README 超时，请稍后再试", 504);
    }
    throw new ReadmeError("连接 GitHub 失败，请检查网络后再试", 502);
  } finally {
    clearTimeout(timer);
  }
}

function decodeBase64(content: string): string {
  const clean = content.replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function resultFromText(
  text: string,
  fullName: string,
  filename: string,
): ReadmeResponse {
  const byteLength = new TextEncoder().encode(text).byteLength;
  const truncatedBytes = byteLength > MAX_README_BYTES;
  let finalText = text;

  if (truncatedBytes) {
    // Trim on a UTF-8 safe boundary after re-decoding the allowed byte range.
    const bytes = new TextEncoder().encode(text).slice(0, MAX_README_BYTES);
    finalText = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }

  const truncatedChars = finalText.length > MAX_README_CHARS;
  const markdown = truncatedChars ? finalText.slice(0, MAX_README_CHARS) : finalText;

  return {
    markdown,
    filename,
    truncated: truncatedBytes || truncatedChars,
    sourceUrl: `https://github.com/${fullName}#readme`,
  };
}

async function requestReadmeViaApi(
  owner: string,
  name: string,
  fullName: string,
  token: string | null,
): Promise<ReadmeResponse | null> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.raw+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/readme`,
      { headers },
      API_TIMEOUT_MS,
    );
  } catch {
    return null; // callers still try the raw host
  }

  if (response.status === 404) {
    return {
      markdown: null,
      filename: null,
      truncated: false,
      sourceUrl: `https://github.com/${fullName}#readme`,
    };
  }
  if (!response.ok) return null;

  try {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const data = (await response.json()) as {
        content?: string;
        encoding?: string;
        name?: string;
      };
      if (data.encoding === "base64" && data.content) {
        return resultFromText(decodeBase64(data.content), fullName, data.name ?? "README");
      }
      return null;
    }
    return resultFromText(await response.text(), fullName, "README");
  } catch {
    return null;
  }
}

async function requestReadmeViaRaw(
  owner: string,
  name: string,
  fullName: string,
): Promise<ReadmeResponse> {
  for (const filename of README_CANDIDATES) {
    const url = `https://raw.githubusercontent.com/${owner}/${name}/HEAD/${encodeURIComponent(filename)}`;
    let response: Response;
    try {
      response = await fetchWithTimeout(url, {}, RAW_TIMEOUT_MS);
    } catch (error) {
      // The raw host is often blocked/slow; if the API did not work either, surface it.
      if (error instanceof ReadmeError) throw error;
      throw new ReadmeError("连接 GitHub 失败，请检查网络后再试", 502);
    }

    if (response.status === 404) continue;
    if (!response.ok) {
      throw new ReadmeError(`读取 README 失败（HTTP ${response.status}）`, 502);
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_README_BYTES) {
      const partial = new TextDecoder("utf-8", { fatal: false }).decode(
        arrayBuffer.slice(0, MAX_README_BYTES),
      );
      return { ...resultFromText(partial, fullName, filename), truncated: true };
    }
    const text = new TextDecoder("utf-8", { fatal: false }).decode(arrayBuffer);
    return resultFromText(text, fullName, filename);
  }

  return {
    markdown: null,
    filename: null,
    truncated: false,
    sourceUrl: `https://github.com/${fullName}#readme`,
  };
}

/** Read a public README, preferring the GitHub API and falling back to raw.githubusercontent.com. */
export async function getReadme(
  fullName: string,
  token?: string | null,
): Promise<ReadmeResponse> {
  const cached = readmeCache.get(fullName);
  if (cached) return cached;

  const { owner, name } = splitRepo(fullName);
  if (typeof window !== "undefined" && !navigator.onLine) {
    const text = await publicReadme(fullName).catch(() => null);
    if (text) return resultFromText(text, fullName, "README.md");
    throw new ReadmeError("此项目的 README 尚未缓存，请联网后重试。");
  }
  let result = await requestReadmeViaApi(owner, name, fullName, token ?? null);
  if (!result) {
    result = await requestReadmeViaRaw(owner, name, fullName);
  }

  readmeCache.set(fullName, result);
  return result;
}

/** 文档路径已由阅读器校验。只从当前仓库读取，令牌不发往 raw 域名。 */
export async function getLinkedDocument(fullName: string, path: string, token: string | null) {
  splitRepo(fullName);
  const key = `${fullName}/${path}`;
  const cached = readmeCache.get(key);
  if (cached) return cached;
  const response = await fetchWithTimeout(
    `${API_BASE}/repos/${fullName}/contents/${path}`,
    { headers: {
      Accept: "application/vnd.github.raw+json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    } },
    API_TIMEOUT_MS,
  ).catch(() => null);
  const result = response?.ok ? response : await fetchWithTimeout(
    `https://raw.githubusercontent.com/${fullName}/HEAD/${path}`, {}, RAW_TIMEOUT_MS,
  );
  if (!result.ok) throw new ReadmeError("无法读取这份文档，请重试或返回原文。", result.status);
  const data = resultFromText(await result.text(), fullName, path);
  data.sourceUrl = `https://github.com/${fullName}/blob/HEAD/${path}`;
  readmeCache.set(key, data);
  return data;
}
