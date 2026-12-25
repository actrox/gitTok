"use client";

import { languageColor } from "./languages";
import type { AuthState, FeedResponse, FeedTab, GitHubProfile, Repo, RepoSource } from "./types";

const API_BASE = "https://api.github.com";
const CACHE_PREFIX = "gittok.feed.v5:";
const CACHE_TTL_MS = 10 * 60 * 1000;
const PARTIAL_CACHE_TTL_MS = 2 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;
const SEARCH_PER_PAGE = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type ListTab = Exclude<FeedTab, "recommend">;

interface Rule {
  label: string;
  description: string;
  ruleLabel: string;
  createdDays: number;
  pushedDays: number | null;
  source: RepoSource;
}

const RULES: Record<ListTab, Rule> = {
  daily: {
    label: "日榜",
    description: "近 30 天新建、近期有更新，按 star 数排序",
    ruleLabel: "30 天内新建 · 近期活跃",
    createdDays: 30,
    pushedDays: 2,
    source: "search",
  },
  weekly: {
    label: "周榜",
    description: "近 90 天新建、7 天内有更新，按 star 数排序",
    ruleLabel: "90 天内新建 · 7 天活跃",
    createdDays: 90,
    pushedDays: 7,
    source: "search",
  },
  monthly: {
    label: "月榜",
    description: "近 365 天新建、30 天内有更新，按 star 数排序",
    ruleLabel: "1 年内新建 · 30 天活跃",
    createdDays: 365,
    pushedDays: 30,
    source: "search",
  },
  new: {
    label: "新榜",
    description: "近 7 天新建，按 star 数排序",
    ruleLabel: "7 天内新建",
    createdDays: 7,
    pushedDays: null,
    source: "new",
  },
};

export type GitHubErrorKind = "auth" | "rate-limit" | "network" | "invalid" | "unknown";

export class GitHubApiError extends Error {
  readonly status: number;
  readonly kind: GitHubErrorKind;
  readonly resetAt: number | null;

  constructor(
    message: string,
    status = 0,
    kind: GitHubErrorKind = "unknown",
    resetAt: number | null = null,
  ) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
    this.kind = kind;
    this.resetAt = resetAt;
  }
}

interface SearchItem {
  full_name: string;
  name: string;
  owner?: { login?: string; avatar_url?: string } | null;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  topics?: string[];
  created_at: string | null;
  html_url: string;
  default_branch?: string | null;
}

interface CachedFeed {
  value: FeedResponse;
  expiresAt: number;
}

function upgradedAvatar(owner: string, raw?: string | null): string {
  if (raw) {
    try {
      const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
      url.searchParams.set("s", "160");
      return url.toString();
    } catch {
      // fall through to the stable avatar endpoint
    }
  }
  return `https://avatars.githubusercontent.com/${encodeURIComponent(owner)}?s=160`;
}

function daysAgoDate(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);
}

function queryFor(rule: Rule): string {
  if (rule.source === "discovery") {
    // 固定公开查询，不把用户本地的兴趣标签和浏览历史传给 GitHub。
    return `is:public archived:false stars:50..2000 created:>=${daysAgoDate(180)} pushed:>=${daysAgoDate(14)}`;
  }
  const parts = [`created:>=${daysAgoDate(rule.createdDays)}`];
  if (rule.pushedDays !== null) parts.push(`pushed:>=${daysAgoDate(rule.pushedDays)}`);
  parts.push("stars:>3");
  return parts.join(" ");
}

function headersFor(token?: string | null): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new GitHubApiError("请求 GitHub 超时了，请检查网络后再试。", 0, "network");
    }
    throw new GitHubApiError("连接 GitHub 失败，请检查网络后再试。", 0, "network");
  } finally {
    window.clearTimeout(timer);
  }
}

async function errorFromResponse(response: Response): Promise<GitHubApiError> {
  let message = "";
  try {
    const data = (await response.json()) as { message?: unknown };
    if (typeof data.message === "string") message = data.message;
  } catch {
    // The error body may not be JSON.
  }

  if (response.status === 401) {
    return new GitHubApiError("GitHub 登录已失效，请重新连接账号。", 401, "auth");
  }

  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    const resetHeader = response.headers.get("x-ratelimit-reset");
    const resetAt = resetHeader ? Number(resetHeader) * 1000 : null;
    const isRateLimit =
      response.status === 429 || remaining === "0" || /rate limit/i.test(message);

    if (isRateLimit) {
      let resetHint = "";
      if (resetAt && Number.isFinite(resetAt)) {
        const time = new Date(resetAt).toLocaleTimeString("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
        });
        resetHint = ` 大约会在 ${time} 恢复。`;
      }
      return new GitHubApiError(
        `GitHub 接口限流了。${resetHint}不登录时搜索接口每分钟只能请求 10 次；连接 GitHub 账号后可以提升到 30 次。`,
        403,
        "rate-limit",
        resetAt,
      );
    }
    return new GitHubApiError(message || "GitHub 拒绝了这次请求，请稍后再试。", 403, "unknown");
  }

  if (response.status === 422) {
    return new GitHubApiError(
      message ? `搜索条件被 GitHub 拒绝了：${message}` : "搜索条件被 GitHub 拒绝了，请稍后再试。",
      422,
      "invalid",
    );
  }

  return new GitHubApiError(
    message || `GitHub 接口返回异常（HTTP ${response.status}），请稍后再试。`,
    response.status,
    "unknown",
  );
}

function mapRepo(item: SearchItem, index: number, rule: Rule): Repo {
  const owner = item.owner?.login ?? item.full_name.split("/")[0];
  const name = item.name ?? item.full_name.split("/")[1];
  const fullName = item.full_name ?? `${owner}/${name}`;
  const createdAt = item.created_at ?? null;
  const ageMs = createdAt ? Date.now() - Date.parse(createdAt) : Number.NaN;
  const ageDays = Number.isFinite(ageMs) ? Math.max(1, Math.floor(ageMs / DAY_MS)) : null;

  return {
    id: fullName.toLowerCase(),
    owner,
    name,
    fullName,
    description: item.description?.trim() || null,
    language: item.language ?? null,
    languageColor: languageColor(item.language),
    stars: item.stargazers_count ?? 0,
    forks: item.forks_count ?? 0,
    topics: (item.topics ?? []).slice(0, 6),
    createdAt,
    ageDays,
    url: item.html_url ?? `https://github.com/${fullName}`,
    avatarUrl: upgradedAvatar(owner, item.owner?.avatar_url),
    rank: index + 1,
    listLabel: rule.label,
    ruleLabel: rule.ruleLabel,
    defaultBranch: item.default_branch ?? null,
    source: rule.source,
  };
}

async function fetchList(
  tab: ListTab,
  auth: AuthState | null,
  categoryQuery = "",
  page = 1,
  rule = RULES[tab],
): Promise<FeedResponse> {
  const url = new URL(`${API_BASE}/search/repositories`);
  url.searchParams.set("q", [queryFor(rule), categoryQuery].filter(Boolean).join(" "));
  url.searchParams.set("sort", rule.source === "discovery" ? "updated" : "stars");
  url.searchParams.set("order", "desc");
  url.searchParams.set("per_page", String(SEARCH_PER_PAGE));
  if (page > 1) url.searchParams.set("page", String(page));

  const response = await request(url.toString(), {
    headers: headersFor(auth?.token),
  });
  if (!response.ok) throw await errorFromResponse(response);

  const data = (await response.json()) as { items?: SearchItem[] };
  const items = Array.isArray(data.items) ? data.items : [];

  return {
    tab,
    label: rule.label,
    description: rule.description,
    items: items.map((item, index) => mapRepo(item, index + (page - 1) * SEARCH_PER_PAGE, rule)),
    fetchedAt: new Date().toISOString(),
    fromCache: false,
  };
}

export const RECOMMEND_SOURCES = ["discovery", "monthly", "weekly", "new"] as const;

/** 轮流补充新鲜小项目和热门项目，周榜与新榜首页已经在首屏加载。 */
export async function fetchMoreRecommendations(cursor: number, auth: AuthState | null, query: string) {
  const source = RECOMMEND_SOURCES[cursor % RECOMMEND_SOURCES.length];
  const page = Math.floor(cursor / RECOMMEND_SOURCES.length) + (source === "weekly" || source === "new" ? 2 : 1);
  const feed = source === "discovery"
    ? await fetchList("monthly", auth, query, page, {
        label: "新发现", description: "近期活跃的小项目", ruleLabel: "近半年创建 · 50–2000 Star",
        createdDays: 180, pushedDays: 14, source: "discovery",
      })
    : await fetchList(source, auth, query, page);
  // 每个查询最多取 33 个完整页，避免越过搜索结果上限。
  return { items: feed.items, exhausted: feed.items.length < SEARCH_PER_PAGE || page >= 33 };
}

function interleave(weekly: Repo[], fresh: Repo[]): Repo[] {
  const seen = new Set<string>();
  const merged: Repo[] = [];
  const max = Math.max(weekly.length, fresh.length);
  for (let index = 0; index < max; index += 1) {
    const weeklyRepo = weekly[index];
    if (weeklyRepo && !seen.has(weeklyRepo.id)) {
      seen.add(weeklyRepo.id);
      merged.push(weeklyRepo);
    }
    const freshRepo = fresh[index];
    if (freshRepo && !seen.has(freshRepo.id)) {
      seen.add(freshRepo.id);
      merged.push(freshRepo);
    }
  }
  return merged;
}

async function fetchRecommend(
  auth: AuthState | null,
  categoryQuery = "",
): Promise<FeedResponse> {
  const [weekly, fresh] = await Promise.allSettled([
    fetchList("weekly", auth, categoryQuery),
    fetchList("new", auth, categoryQuery),
  ]);

  if (weekly.status === "rejected" && fresh.status === "rejected") {
    const reasons = [weekly.reason, fresh.reason];
    const authError = reasons.find(
      (reason): reason is GitHubApiError => reason instanceof GitHubApiError && reason.kind === "auth",
    );
    if (authError) throw authError;
    const reason = reasons.find((item): item is Error => item instanceof Error);
    throw reason ?? new GitHubApiError("推荐榜单暂时不可用，请稍后再试。", 0, "unknown");
  }

  const weeklyRepos = weekly.status === "fulfilled" ? weekly.value.items : [];
  const freshRepos = fresh.status === "fulfilled" ? fresh.value.items : [];
  const items = interleave(weeklyRepos, freshRepos);

  let notice: string | undefined;
  if (weekly.status === "rejected") notice = "周榜暂时没拉到，先看新榜。";
  else if (fresh.status === "rejected") notice = "新榜暂时没拉到，先看周榜。";
  else if (items.length === 0) notice = "推荐榜单暂时没有项目，换个榜单看看吧。";

  return {
    tab: "recommend",
    label: "推荐",
    description: "周榜 + 新榜交叉推荐",
    items,
    fetchedAt: new Date().toISOString(),
    fromCache: false,
    ...(notice ? { notice } : {}),
  };
}

function readCache(tab: FeedTab, categoryId: string, allowStale = false): FeedResponse | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${categoryId}:${tab}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedFeed;
    if (!parsed || typeof parsed.expiresAt !== "number") return null;
    if (!parsed.value || parsed.value.tab !== tab || !Array.isArray(parsed.value.items)) return null;
    if (!allowStale && parsed.expiresAt <= Date.now()) return null;
    return { ...parsed.value, fromCache: true };
  } catch {
    return null;
  }
}

function writeCache(tab: FeedTab, categoryId: string, feed: FeedResponse): void {
  if (typeof window === "undefined") return;
  try {
    const ttl = feed.notice ? PARTIAL_CACHE_TTL_MS : CACHE_TTL_MS;
    const entry: CachedFeed = {
      value: { ...feed, fromCache: false },
      expiresAt: Date.now() + ttl,
    };
    window.localStorage.setItem(`${CACHE_PREFIX}${categoryId}:${tab}`, JSON.stringify(entry));
  } catch {
    // Storage may be full or disabled; the in-memory feed still works this session.
  }
}

/** 缓存正在浏览的位置和下一批卡片。不改动联网时使用的榜单缓存。 */
export function cacheOfflineQueue(feed: FeedResponse, items: Repo[], index: number) {
  if (!items[index]) return;
  writeCache("recommend", "offline-all", { ...feed, items: items.slice(index, index + 45) });
}

export interface FetchFeedOptions {
  auth: AuthState | null;
  force?: boolean;
  categoryId?: string;
  categoryQuery?: string;
}

/** Fetch a feed straight from the browser. Falls back to a stale local cache on network errors. */
export async function fetchFeedTab(tab: FeedTab, options: FetchFeedOptions): Promise<FeedResponse> {
  const { auth, force = false, categoryId = "all", categoryQuery = "" } = options;

  if (!force) {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    const cached = readCache(tab, categoryId, offline);
    if (offline && tab === "recommend") {
      const queued = readCache(tab, "offline-" + categoryId, true);
      if (queued?.items.length) return queued;
    }
    if (cached) return cached;
  }

  try {
    const feed =
      tab === "recommend"
        ? await fetchRecommend(auth, categoryQuery)
        : await fetchList(tab, auth, categoryQuery);
    writeCache(tab, categoryId, feed);
    return feed;
  } catch (error) {
    if (!force) {
      const stale = readCache(tab, categoryId, true);
      if (stale) {
        return {
          ...stale,
          notice: "暂时没连上 GitHub，先显示上次缓存的项目。",
        };
      }
    }
    throw error;
  }
}

/** Validate a personal access token and read the public profile attached to it. */
export async function fetchGitHubProfile(token: string): Promise<GitHubProfile> {
  const trimmed = token.trim();
  if (!trimmed) throw new GitHubApiError("请先粘贴 GitHub Token。", 400, "invalid");

  const response = await request(`${API_BASE}/user`, {
    headers: headersFor(trimmed),
  });
  if (!response.ok) {
    const error = await errorFromResponse(response);
    if (error.status === 401) {
      throw new GitHubApiError("Token 无效或已过期，请重新生成一个。", 401, "auth");
    }
    throw error;
  }

  const data = (await response.json()) as {
    login?: string;
    name?: string | null;
    avatar_url?: string;
    html_url?: string;
  };
  if (!data.login) throw new GitHubApiError("GitHub 没有返回账号信息，请稍后再试。", 502, "unknown");

  return {
    login: data.login,
    name: data.name ?? null,
    avatarUrl: upgradedAvatar(data.login, data.avatar_url),
    htmlUrl: data.html_url ?? `https://github.com/${data.login}`,
  };
}

function repoSlug(fullName: string): string {
  const [owner, name] = fullName.split("/");
  if (!owner || !name) throw new GitHubApiError("仓库名不合法。", 400, "invalid");
  return `${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}

function repoApiPath(fullName: string): string {
  return `${API_BASE}/repos/${repoSlug(fullName)}`;
}

async function actionRequest(
  auth: AuthState,
  url: string,
  init: RequestInit = {},
): Promise<void> {
  const response = await request(url, {
    ...init,
    headers: {
      ...headersFor(auth.token),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) throw await errorFromResponse(response);
}

/** Star or unstar the repository as the authenticated GitHub user. */
export async function setRepositoryStar(
  auth: AuthState,
  fullName: string,
  starred: boolean,
): Promise<void> {
  await actionRequest(auth, `${API_BASE}/user/starred/${repoSlug(fullName)}`, {
    method: starred ? "PUT" : "DELETE",
  });
}

/** Fork the repository into the authenticated user's account. */
export async function forkRepository(
  auth: AuthState,
  fullName: string,
): Promise<{ htmlUrl: string; fullName: string }> {
  const response = await request(`${repoApiPath(fullName)}/forks`, {
    method: "POST",
    headers: {
      ...headersFor(auth.token),
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) throw await errorFromResponse(response);
  const data = (await response.json()) as { html_url?: string; full_name?: string };
  return {
    htmlUrl: data.html_url ?? `https://github.com/${data.full_name ?? fullName}`,
    fullName: data.full_name ?? fullName,
  };
}

/** Watch or unwatch the repository (GitHub subscription). */
export async function setRepositoryWatch(
  auth: AuthState,
  fullName: string,
  watching: boolean,
): Promise<void> {
  await actionRequest(auth, `${repoApiPath(fullName)}/subscription`, {
    method: watching ? "PUT" : "DELETE",
    ...(watching ? { body: JSON.stringify({ subscribed: true, ignored: false }) } : {}),
  });
}

/** Fetch enough repository metadata to open a repo that arrived through a share/deep link. */
export async function fetchRepoDetails(
  auth: AuthState | null,
  fullName: string,
): Promise<Repo> {
  const response = await request(repoApiPath(fullName), {
    headers: headersFor(auth?.token),
  });
  if (!response.ok) throw await errorFromResponse(response);
  const item = (await response.json()) as SearchItem;
  const rule: Rule = {
    label: "分享",
    description: "",
    ruleLabel: "",
    createdDays: 0,
    pushedDays: null,
    source: "search",
  };
  const repo = mapRepo(
    { ...item, full_name: item.full_name ?? fullName, name: item.name ?? fullName.split("/")[1] },
    0,
    rule,
  );
  return { ...repo, ruleLabel: null };
}

export type RepoSearchSort = "best-match" | "stars" | "forks" | "updated";

export interface RepoSearchPage {
  items: Repo[];
  totalCount: number;
  incomplete: boolean;
}

/** Search GitHub repositories by free text and/or GitHub search qualifiers. */
export async function searchRepositories(
  query: string,
  auth: AuthState | null,
  options?: { categoryQuery?: string; page?: number; sort?: RepoSearchSort },
): Promise<RepoSearchPage> {
  const trimmed = query.trim();
  if (!trimmed) return { items: [], totalCount: 0, incomplete: false };

  const page = Math.max(1, options?.page ?? 1);
  const url = new URL(`${API_BASE}/search/repositories`);
  url.searchParams.set("q", [trimmed, options?.categoryQuery ?? ""].filter(Boolean).join(" "));
  const sort = options?.sort ?? "best-match";
  if (sort !== "best-match") {
    url.searchParams.set("sort", sort);
    url.searchParams.set("order", "desc");
  }
  url.searchParams.set("per_page", String(SEARCH_PER_PAGE));
  url.searchParams.set("page", String(page));

  const response = await request(url.toString(), { headers: headersFor(auth?.token) });
  if (!response.ok) throw await errorFromResponse(response);

  const data = (await response.json()) as {
    total_count?: number;
    incomplete_results?: boolean;
    items?: SearchItem[];
  };
  const items = Array.isArray(data.items) ? data.items : [];
  const rule: Rule = {
    label: "搜索",
    description: "",
    ruleLabel: "",
    createdDays: 0,
    pushedDays: null,
    source: "search",
  };
  const offset = (page - 1) * SEARCH_PER_PAGE;

  return {
    items: items.map((item, index) => {
      const repo = mapRepo(item, index + offset, rule);
      return { ...repo, ruleLabel: null };
    }),
    totalCount: data.total_count ?? items.length,
    incomplete: Boolean(data.incomplete_results),
  };
}
