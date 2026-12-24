"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { searchRepositories, type RepoSearchSort } from "@/lib/github-client";
import type { Category } from "@/lib/categories";
import { formatCompact } from "@/lib/client";
import type { AuthState, Repo } from "@/lib/types";
import { useStoredState } from "@/lib/useStoredState";
import { useDialog } from "@/lib/useDialog";
import { Avatar } from "./Avatar";
import { CloseIcon, RefreshIcon, SearchIcon } from "./icons";

const PAGE_SIZE = 30;
const SUGGESTIONS = ["agent", "llm", "self-hosted", "rust", "cli", "typescript"];
const SORT_OPTIONS: { id: RepoSearchSort; label: string }[] = [
  { id: "best-match", label: "最佳匹配" },
  { id: "stars", label: "Star 最多" },
  { id: "forks", label: "Fork 最多" },
  { id: "updated", label: "最近更新" },
];

interface SearchSheetProps {
  auth: AuthState | null;
  category: Category;
  onClose: () => void;
  onOpenRepo: (repo: Repo) => void;
}

export function SearchSheet({ auth, category, onClose, onOpenRepo }: SearchSheetProps) {
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<RepoSearchSort>("best-match");
  const [results, setResults] = useState<Repo[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [recentSearches, setRecentSearches] = useStoredState<string[]>(
    "gittok.search-history.v1",
    [],
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function remember(nextQuery: string) {
    setRecentSearches((current) => {
      const cleaned = nextQuery.trim();
      if (!cleaned) return current;
      return [cleaned, ...current.filter((item) => item !== cleaned)].slice(0, 8);
    });
  }

  async function runSearch(
    nextQuery: string,
    nextPage = 1,
    append = false,
    sortOption: RepoSearchSort = sort,
  ) {
    const cleaned = nextQuery.trim();
    if (!cleaned) return;
    setQuery(cleaned);
    setError(null);
    if (append) setLoadingMore(true);
    else {
      setSearching(true);
      setResults([]);
      setTotalCount(0);
      setPage(1);
      setHasMore(false);
      setSearched(true);
    }

    try {
      const pageResult = await searchRepositories(cleaned, auth, {
        categoryQuery: category.query,
        page: nextPage,
        sort: sortOption,
      });
      setResults((current) => (append ? [...current, ...pageResult.items] : pageResult.items));
      setTotalCount(pageResult.totalCount);
      setPage(nextPage);
      setHasMore(
        pageResult.items.length === PAGE_SIZE && nextPage * PAGE_SIZE < pageResult.totalCount,
      );
      remember(cleaned);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "搜索失败，请稍后再试");
      if (!append) {
        setResults([]);
        setTotalCount(0);
        setHasMore(false);
      }
    } finally {
      setSearching(false);
      setLoadingMore(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSearch(query);
  }

  function changeSort(nextSort: RepoSearchSort) {
    if (nextSort === sort || searching) return;
    setSort(nextSort);
    if (hasQuery) void runSearch(query, 1, false, nextSort);
  }

  const hasQuery = query.trim().length > 0;

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="sheet search-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-title"
        ref={panelRef}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-handle" aria-hidden="true" />

        <header className="search-head">
          <div>
            <span className="eyebrow">SEARCH GITHUB</span>
            <h2 id="search-title">搜索项目</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭搜索"
            ref={closeButtonRef}
          >
            <CloseIcon size={21} />
          </button>
        </header>

        <div className="search-body">
          <form className="search-form" onSubmit={submit}>
            <div className="search-field">
              <SearchIcon size={18} />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索仓库、技术或 topic…"
                aria-label="搜索 GitHub 项目"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="search"
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => {
                    setQuery("");
                    setError(null);
                  }}
                  aria-label="清空搜索词"
                >
                  ×
                </button>
              )}
            </div>
            <button type="submit" className="search-submit" disabled={!hasQuery || searching}>
              {searching ? "搜索中…" : "搜索"}
            </button>
          </form>

          <p className="search-context">
            {category.id === "all"
              ? "在全部 GitHub 项目中搜索。支持 language:rust、topic:ai 等 GitHub 搜索语法。"
              : `当前分类：${category.label}（${category.query}），搜索会叠加这个筛选。`}
          </p>

          <div className="search-sorts" role="group" aria-label="搜索结果排序">
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`search-sort${sort === option.id ? " is-active" : ""}`}
                onClick={() => changeSort(option.id)}
                disabled={!hasQuery || searching}
                aria-pressed={sort === option.id}
              >
                {option.label}
              </button>
            ))}
          </div>

          {!searched && (
            <div className="search-discovery">
              <div className="search-discovery-block">
                <h3>试试这些</h3>
                <div className="search-chips">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className="search-chip"
                      onClick={() => void runSearch(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
              {recentSearches.length > 0 && (
                <div className="search-discovery-block">
                  <h3>最近搜索</h3>
                  <div className="search-chips">
                    {recentSearches.map((recent) => (
                      <button
                        key={recent}
                        type="button"
                        className="search-chip search-chip-history"
                        onClick={() => void runSearch(recent)}
                      >
                        {recent}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="search-error" role="alert">
              <p>{error}</p>
              {hasQuery && (
                <button type="button" className="btn-small" onClick={() => void runSearch(query)}>
                  <RefreshIcon size={14} />
                  重试
                </button>
              )}
            </div>
          )}

          {searching && (
            <div className="search-loading">
              <span className="spinner" aria-hidden="true" />
              正在搜索 GitHub…
            </div>
          )}

          {!searching && searched && !error && results.length === 0 && (
            <div className="search-empty">
              <SearchIcon size={30} />
              <h3>没有找到相关项目</h3>
              <p>换一个关键词，或者减少分类 / 搜索限定条件。</p>
            </div>
          )}

          {!searching && results.length > 0 && (
            <>
              <div className="search-summary">
                <span>找到约 {formatCompact(totalCount)} 个结果</span>
                <span>{SORT_OPTIONS.find((option) => option.id === sort)?.label ?? "最佳匹配"}</span>
              </div>
              <ul className="search-results">
                {results.map((repo) => (
                  <li key={repo.id}>
                    <button
                      type="button"
                      className="search-result"
                      onClick={() => onOpenRepo(repo)}
                      aria-label={`打开 ${repo.fullName} 的 README`}
                    >
                      <Avatar className="search-avatar" src={repo.avatarUrl} name={repo.owner} />
                      <span className="search-result-text">
                        <span className="search-owner">@{repo.owner}</span>
                        <strong>{repo.name}</strong>
                        <span className="search-desc">
                          {repo.description ?? "这个项目还没有写简介。"}
                        </span>
                        <span className="search-meta">
                          <span>★ {formatCompact(repo.stars)}</span>
                          <span>⑂ {formatCompact(repo.forks)}</span>
                          {repo.language && (
                            <span>
                              <i style={{ backgroundColor: repo.languageColor }} aria-hidden="true" />
                              {repo.language}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {hasMore && (
                <button
                  type="button"
                  className="search-more"
                  onClick={() => void runSearch(query, page + 1, true)}
                  disabled={loadingMore}
                >
                  {loadingMore ? "加载中…" : "加载更多"}
                </button>
              )}
              {!hasMore && <p className="search-end">已经到底了</p>}
            </>
          )}
        </div>
      </div>
    </>
  );
}
