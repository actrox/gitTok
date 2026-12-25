"use client";

import { useCallback, useEffect } from "react";
import { useStoredState } from "./useStoredState";
import type { Repo, RepoSnapshot } from "./types";

/** 只保留最近 100 个不同项目。历史与推荐信号分开，清除列表不会重置兴趣。 */
export function useVisitHistory(current?: Repo) {
  const [visits, setVisits, ready] = useStoredState<RepoSnapshot[]>("gittok.visits.v1", []);
  const visit = useCallback((repo: Repo) => {
    const at = Date.now();
    setVisits(old => [{ repo, at }, ...old.filter(entry => entry.repo.id !== repo.id)].slice(0, 100));
  }, [setVisits]);

  useEffect(() => {
    if (!current || !ready) return;
    // 忽略快速翻页时短暂经过的卡片。
    const timer = window.setTimeout(() => {
      if (!document.hidden) visit(current);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [current, ready, visit]);

  return { visits, visit, removeVisit: (id?: string) =>
    setVisits(old => id ? old.filter(item => item.repo.id !== id) : []) };
}
