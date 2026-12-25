"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cacheOfflineQueue, fetchMoreRecommendations, RECOMMEND_SOURCES } from "./github-client";
import { buildPreferenceProfile, personalizeRecommend, remember, type Impression, type Signal } from "./recommend";
import type { AuthState, FeedResponse, LibraryState, Repo } from "./types";
import { useStoredState } from "./useStoredState";

import { matchesInterest, type Interests } from "./interests";

interface Options {
  interests: Interests;
  offline: boolean;
  feed?: FeedResponse;
  stars: LibraryState["favorites"];
  index: number;
  active: boolean;
  paused: boolean;
  auth: AuthState | null;
  query: string;
}

const sourceCount = RECOMMEND_SOURCES.length;

interface Deck {
  feed?: FeedResponse;
  items: Repo[];
  locked: number;
  cursor: number;
  emptyPages: number;
  exhausted: number[];
  error: string;
  loading: boolean;
}

function emptyDeck(): Deck {
  return { items: [], locked: -1, cursor: 0, emptyPages: 0, exhausted: [], error: "", loading: false };
}

/** 防止后台标签页和弹窗停留被误判为对当前卡片感兴趣。 */
function useViewingTime(repo: Repo | undefined, index: number, record: (repo: Repo, signal: Signal) => void) {
  const last = useRef<{repo: Repo; index: number; start: number} | null>(null);
  useEffect(() => {
    let seen: number;
    let linger: number;
    function update() {
      clearTimeout(seen);
      clearTimeout(linger);
      const previous = last.current;
      last.current = null;
      if (!repo || document.hidden) return;
      const start = performance.now();
      // 仅向前滑一张才算跳过，忽略快速滚动中掠过的中间帧。
      if (previous && index === previous.index + 1) {
        const elapsed = start - previous.start;
        if (elapsed >= 180 && elapsed < 1200) record(previous.repo, "skip");
      }
      last.current = { repo, index, start };
      seen = window.setTimeout(() => record(repo, "seen"), 1200);
      linger = window.setTimeout(() => record(repo, "linger"), 6000);
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(seen);
      clearTimeout(linger);
      document.removeEventListener("visibilitychange", update);
    };
  }, [repo, index, record]);
}

/** 只修改本机推荐队列，缓存中的原始榜单保留 GitHub 的顺序。 */
export function useRecommendations({feed: source, stars, active, paused, index, auth, query, interests, offline}: Options) {
  const feed = useMemo(() => source && ({
    ...source, items: source.items.filter(repo => !matchesInterest(repo, interests.blocked)),
  }), [source, interests]);
  const [history, setHistory] = useStoredState<Impression[]>("gittok.interests.v1", []);
  const [deck, setDeck] = useState(emptyDeck);
  const [cursors, setCursors] = useStoredState<Record<string, number>>("gittok.pages.v2", {});
  const nextPages = useRef(cursors);
  useEffect(() => { nextPages.current = cursors; }, [cursors]);
  const profile = useMemo(() => ({ ...buildPreferenceProfile(stars, history), preferred: interests.preferred }), [stars, history, interests]);
  // 请求完成时使用最新偏好，避免慢请求覆盖等待期间的反馈。
  const latestProfile = useRef(profile);
  useEffect(() => { latestProfile.current = profile; }, [profile]);
  const record = useCallback((repo: Repo, signal: Signal) => {
    setHistory(old => remember(old, repo, signal));
  }, [setHistory]);
  const reset = useCallback(() => {
    setHistory([]);
    setCursors({});
  }, [setHistory, setCursors]);

  useEffect(() => {
    setDeck(old => {
      if (!feed) return old.feed ? emptyDeck() : old;
      if (old.feed !== feed) {
        // 再次打开时从上次的补充页继续，避免每次都从月榜第一页开始。
        const saved = nextPages.current[query] ?? 0;
        const cursor = Number.isInteger(saved) && saved >= 0 && saved < 32 * sourceCount ? saved : 0;
        return { ...emptyDeck(), feed, cursor, items: personalizeRecommend(feed.items, profile, -1), locked: 0 };
      }
      // 往回翻时仍保留到达过的最远位置，避免同一项目在两处出现。
      const locked = active ? Math.max(old.locked, index) : old.locked;
      return { ...old, locked, items: personalizeRecommend(old.items, profile, locked) };
    });
  }, [feed, profile, index, active, query]);

  useEffect(() => {
    if (offline || !active || query || !feed || deck.feed !== feed) return;
    const timer = window.setTimeout(() => cacheOfflineQueue(feed, deck.items, index), 350);
    return () => window.clearTimeout(timer);
  }, [active, offline, query, feed, deck, index]);

  const current = active && !paused && deck.feed === feed ? deck.items[index] : undefined;
  useViewingTime(current, index, record);

  // 切换分类后丢弃旧响应；同一批数据只允许一个请求在途。
  const pending = useRef<FeedResponse | undefined>(undefined);
  const more = useCallback(async () => {
    if (!feed || deck.feed !== feed || pending.current === feed || deck.exhausted.length === sourceCount) return;
    pending.current = feed;
    let cursor = deck.cursor;
    while (deck.exhausted.includes(cursor % sourceCount)) cursor++;
    setDeck(old => ({ ...old, loading: true, error: "" }));
    try {
      const page = await fetchMoreRecommendations(cursor, auth, query);
      if (pending.current !== feed) return;
      setCursors(old => ({ ...old, [query]: page.exhausted || cursor + 1 >= 32 * sourceCount ? 0 : cursor + 1 }));
      setDeck(old => {
        if (old.feed !== feed) return old;
        const ids = new Set(old.items.map(repo => repo.id));
        const additions = page.items.filter(repo => {
          if (ids.has(repo.id) || matchesInterest(repo, interests.blocked)) return false;
          ids.add(repo.id);
          return true;
        });
        const emptyPages = additions.length ? 0 : old.emptyPages + 1;
        return {
          ...old, loading: false, cursor: cursor + 1, emptyPages,
          exhausted: page.exhausted ? [...old.exhausted, cursor % sourceCount] : old.exhausted,
          items: personalizeRecommend([...old.items, ...additions], latestProfile.current, old.locked),
          error: emptyPages >= 2 ? "连续两批没有新项目" : "",
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "加载失败，请稍后重试";
      setDeck(old => old.feed === feed ? { ...old, loading: false, error: message } : old);
    } finally {
      if (pending.current === feed) pending.current = undefined;
    }
  }, [deck, feed, auth, query, setCursors, interests]);

  useEffect(() => {
    if (offline || !active || paused || !current || deck.loading || deck.error || deck.exhausted.length === sourceCount) return;
    // 按没看过的数量预取。首屏已刷完时也能补货，重叠过多时限制连续请求。
    const upcoming = deck.items.slice(index + 1, index + 8);
    const stale = upcoming.length > 0 && upcoming.every(item => profile.seen.has(item.id));
    const firstBatch = deck.items.length === feed?.items.length;
    // 刷过两张再补充第一批，兼顾首次打开速度与匿名搜索额度。
    const earlyDiscovery = index >= 2 && firstBatch && deck.exhausted.length === 0;
    if (earlyDiscovery || (index > 0 && upcoming.length < 7) || (stale && firstBatch)) void more();
  }, [offline, active, paused, current, deck, more, index, profile, feed]);

  return { items: deck.feed === feed ? deck.items : [], record, reset, more,
    loading: deck.loading, error: deck.error, finished: deck.exhausted.length === sourceCount };
}
