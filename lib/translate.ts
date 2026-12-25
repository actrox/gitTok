"use client";

const MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get";
export const MYMEMORY_EMAIL_KEY = "gittok.mymemory.email.v1";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_TRANSLATE_LENGTH = 100_000;
const MAX_CHUNK_BYTES = 420;
const REQUEST_TIMEOUT_MS = 15_000;

interface CacheEntry {
  expires: number;
  value: TranslationResult;
}

interface ChunkCacheEntry {
  expires: number;
  value: string;
}

interface TranslateGlobals {
  __gittokTranslateCache?: Map<string, CacheEntry>;
  __gittokTranslateInflight?: Map<string, Promise<TranslationResult>>;
}

const translateGlobals = globalThis as typeof globalThis & TranslateGlobals;
const cache = (translateGlobals.__gittokTranslateCache ??= new Map<string, CacheEntry>());
const inflight = (translateGlobals.__gittokTranslateInflight ??= new Map<string, Promise<TranslationResult>>());
// Finished chunks stay cached so a quota/timeout failure can be resumed without
// paying for the same MyMemory request again.
const chunkCache = new Map<string, ChunkCacheEntry>();

export class TranslateError extends Error {
  status: number;
  /** Text translated before a mid-way failure. */
  partialText?: string;
  done?: number;
  total?: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "TranslateError";
    this.status = status;
  }
}

export interface TranslationProgress {
  done: number;
  total: number;
}

export interface TranslationResult {
  text: string;
  translated: boolean;
  provider: string;
}

const byteLength = (text: string) => new TextEncoder().encode(text).length;

function hardSplit(text: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const char of Array.from(text)) {
    if (current && byteLength(current + char) > maxBytes) {
      chunks.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Split long text on sentence / paragraph boundaries so each request stays under MyMemory's limit. */
export function splitForTranslation(text: string, maxBytes = MAX_CHUNK_BYTES): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const tokens = normalized
    .split(/(?<=[.!?。！？])\s+|\n{2,}/)
    .map((token) => token.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };

  for (const token of tokens) {
    const pieces = byteLength(token) > maxBytes ? hardSplit(token, maxBytes) : [token];
    for (const piece of pieces) {
      if (!current) {
        current = piece;
      } else if (byteLength(`${current}\n${piece}`) <= maxBytes) {
        current = `${current}\n${piece}`;
      } else {
        flush();
        current = piece;
      }
    }
  }
  flush();
  return chunks;
}

function looksLikeChinese(text: string): boolean {
  const cjk = text.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g)?.length ?? 0;
  const letters = text.match(/[A-Za-z\u3400-\u4dbf\u4e00-\u9fff]/g)?.length ?? 0;
  if (letters === 0) return false;
  return cjk / letters > 0.35;
}

async function translateChunk(chunk: string, target: string): Promise<string> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new TranslateError("当前离线，请联网后再翻译", 503);
  }
  const url = new URL(MYMEMORY_ENDPOINT);
  url.searchParams.set("q", chunk);
  url.searchParams.set("langpair", `autodetect|${target}`);
  let runtimeEmail: string | null = null;
  try {
    runtimeEmail = window.localStorage.getItem(MYMEMORY_EMAIL_KEY);
  } catch {
    runtimeEmail = null;
  }
  const email = runtimeEmail?.trim() || process.env.NEXT_PUBLIC_MYMEMORY_EMAIL?.trim();
  if (email) url.searchParams.set("de", email);

  let response: Response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new TranslateError("翻译服务连接超时，请稍后再试", 504);
    }
    throw new TranslateError("翻译服务连接失败，请检查网络后再试", 502);
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 429) {
    throw new TranslateError("MyMemory 请求过多或额度不足，请稍后重试，或在账号设置中填写翻译邮箱。", 429);
  }
  if (!response.ok) {
    throw new TranslateError(`MyMemory 未能处理请求（HTTP ${response.status}），请稍后重试`, response.status);
  }

  let data: {
    responseData?: { translatedText?: string };
    responseStatus?: string | number;
    quotaFinished?: boolean;
    responseDetails?: string;
  };
  try {
    data = await response.json();
  } catch {
    throw new TranslateError("翻译服务返回了无法解析的结果", 502);
  }

  if (data.quotaFinished || Number(data.responseStatus) === 429) {
    throw new TranslateError("今日免费翻译额度已用完，明天再试", 429);
  }

  const status = Number(data.responseStatus);
  const translated = data.responseData?.translatedText?.trim();
  if ((Number.isFinite(status) && status !== 200) || !translated) {
    throw new TranslateError(data.responseDetails || "MyMemory 没有返回译文，请稍后重试", status >= 400 ? status : 502);
  }
  if (/^MYMEMORY WARNING/i.test(translated)) {
    throw new TranslateError("今日免费翻译额度已用完，明天再试", 429);
  }
  return translated;
}

async function translateChunkCached(chunk: string, target: string): Promise<string> {
  const key = `${target}:\u0000${chunk}`;
  const hit = chunkCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  // 临时网络错误仅重试失败的分段一次，避免限流时反复消耗额度。
  const value = await translateChunk(chunk, target).catch(async error => {
    if (!(error instanceof TranslateError) || ![500, 502, 503, 504].includes(error.status) ||
        (typeof navigator !== "undefined" && navigator.onLine === false)) throw error;
    await new Promise(resolve => setTimeout(resolve, 900));
    return translateChunk(chunk, target);
  });
  chunkCache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
  if (chunkCache.size > 2000) {
    const oldestKey = chunkCache.keys().next().value;
    if (oldestKey) chunkCache.delete(oldestKey);
  }
  return value;
}

async function runTranslation(
  text: string,
  target: string,
  onProgress?: (progress: TranslationProgress) => void,
): Promise<TranslationResult> {
  if (target.startsWith("zh") && looksLikeChinese(text)) {
    return { text, translated: false, provider: "none" };
  }

  const chunks = splitForTranslation(text);
  if (chunks.length === 0) {
    return { text, translated: false, provider: "none" };
  }

  const translatedChunks: string[] = [];
  for (const chunk of chunks) {
    try {
      translatedChunks.push(await translateChunkCached(chunk, target));
      onProgress?.({ done: translatedChunks.length, total: chunks.length });
    } catch (caught) {
      if (caught instanceof TranslateError && translatedChunks.length > 0) {
        const partialError = new TranslateError(
          `${caught.message}（已翻译 ${translatedChunks.length}/${chunks.length} 段）`,
          caught.status,
        );
        partialError.done = translatedChunks.length;
        partialError.total = chunks.length;
        partialError.partialText = translatedChunks.join("\n");
        throw partialError;
      }
      throw caught;
    }
  }

  return {
    text: translatedChunks.join("\n"),
    translated: true,
    provider: "MyMemory",
  };
}

export async function translateText(
  rawText: string,
  target = "zh-CN",
  onProgress?: (progress: TranslationProgress) => void,
): Promise<TranslationResult> {
  const text = rawText.trim();
  if (!text) throw new TranslateError("没有可翻译的内容", 400);
  if (text.length > MAX_TRANSLATE_LENGTH) {
    throw new TranslateError(`一次最多翻译 ${MAX_TRANSLATE_LENGTH} 个字符`, 400);
  }

  const key = `${target}:${text}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const running = inflight.get(key);
  if (running) return running;

  const task = runTranslation(text, target, onProgress)
    .then((value) => {
      cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
      if (cache.size > 600) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, task);
  return task;
}
