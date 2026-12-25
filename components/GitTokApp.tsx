"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import {
  createBackup,
  exportBackupFile,
  mergeActions,
  mergeLibrary,
  parseBackup,
} from "@/lib/backup";
import { CATEGORIES, getCategory, type Category } from "@/lib/categories";
import { copyText, formatCompact, repoZipUrl, requestTranslation } from "@/lib/client";
import { parseRepoDeepLink, repoDeepLink } from "@/lib/deep-link";
import {
  classifyLink,
  openExternalInBrowser,
  openGitHubInApp,
} from "@/lib/link-router";
import {
  fetchFeedTab,
  fetchGitHubProfile,
  fetchRepoDetails,
  forkRepository,
  GitHubApiError,
  setRepositoryStar,
  setRepositoryWatch,
} from "@/lib/github-client";
import { useRecommendations } from "@/lib/useRecommendations";
import { deleteStoredToken, readStoredToken, writeStoredToken } from "@/lib/secure-token";
import {
  FEED_TABS,
  type AuthProfile,
  type AuthState,
  type FeedResponse,
  type FeedTab,
  type GitHubActionsState,
  type LibraryState,
  type Repo,
  type TranslateResponse,
} from "@/lib/types";
import { useStoredState } from "@/lib/useStoredState";
import { Avatar } from "./Avatar";
import { CategorySheet } from "./CategorySheet";
import { DetailSheet } from "./DetailSheet";
import {
  BookmarkIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  FilterIcon,
  LogoMark,
  RefreshIcon,
  SearchIcon,
  SparkleIcon,
  StarIcon,
  UserIcon,
} from "./icons";
import { FeedbackSheet } from "./FeedbackSheet";
import { useVisitHistory } from "@/lib/useVisitHistory";
import { DEFAULT_INTERESTS, setInterest, type Interests } from "@/lib/interests";
import { checkUpdate } from "@/lib/update";
import { useOffline } from "@/lib/useOffline";
import { LibrarySheet } from "./LibrarySheet";
import { LoginSheet } from "./LoginSheet";
import { RepoCard } from "./RepoCard";
import { SearchSheet } from "./SearchSheet";

const TAB_LABELS: Record<FeedTab, string> = {
  recommend: "推荐",
  daily: "日榜",
  weekly: "周榜",
  monthly: "月榜",
  new: "新榜",
};

const EMPTY_LIBRARY: LibraryState = { likes: {}, favorites: {}, dislikes: {} };
const EMPTY_ACTIONS: GitHubActionsState = { forks: {}, watching: {} };
const FEED_TABS_LIST = [...FEED_TABS];

interface ToastState {
  id: number;
  message: string;
}

export function GitTokApp() {
  const [library, setLibrary, libraryReady] = useStoredState<LibraryState>(
    "gittok.library.v1",
    EMPTY_LIBRARY,
  );
  const [translations, setTranslations, translationsReady] = useStoredState<Record<string, string>>(
    "gittok.translations.v1",
    {},
  );
  const [actions, setActions, actionsReady] = useStoredState<GitHubActionsState>(
    "gittok.github-actions.v1",
    EMPTY_ACTIONS,
  );
  const [authProfile, setAuthProfile, authProfileReady] = useStoredState<AuthProfile | null>(
    "gittok.auth.profile.v2",
    null,
  );
  const [token, setToken] = useState<string | null>(null);
  const [tokenReady, setTokenReady] = useState(false);

  const auth = useMemo<AuthState | null>(
    () => (authProfile && token ? { ...authProfile, token } : null),
    [authProfile, token],
  );
  const authReady = authProfileReady && tokenReady;
  const storageReady =
    libraryReady && translationsReady && actionsReady && authReady;

  const [activeTab, setActiveTab] = useState<FeedTab>("recommend");
  const [category, setCategory] = useState<Category>(CATEGORIES[0]);
  const [feeds, setFeeds] = useState<Partial<Record<FeedTab, FeedResponse>>>({});
  const [loading, setLoading] = useState<Partial<Record<FeedTab, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<FeedTab, string>>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollTarget, setScrollTarget] = useState<number | null>(null);
  const [detailRepo, setDetailRepo] = useState<Repo | null>(null);
  const [feedback, setFeedback] = useState<Repo | null>(null);
  const closeFeedback = useCallback(() => setFeedback(null), []);
  const [interests, setInterests] = useStoredState<Interests>("gittok.preferences.v1", DEFAULT_INTERESTS);
  const offline = useOffline();
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    void checkUpdate();
    const listener = CapacitorApp.addListener("resume", () => void checkUpdate());
    return () => { void listener.then(handle => handle.remove()); };
  }, []);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollRaf = useRef<number | null>(null);
  const feedsRef = useRef<Partial<Record<FeedTab, FeedResponse>>>({});
  const loadingRef = useRef<Partial<Record<FeedTab, boolean>>>({});
  const authRef = useRef<AuthState | null>(auth);
  const categoryRef = useRef<Category>(category);
  const validatedTokenRef = useRef<string | null>(null);
  const toastCounter = useRef(0);

  useEffect(() => {
    feedsRef.current = feeds;
  }, [feeds]);

  useEffect(() => {
    authRef.current = auth;
  }, [auth]);

  useEffect(() => {
    categoryRef.current = category;
  }, [category]);

  const showToast = useCallback((message: string) => {
    toastCounter.current += 1;
    setToast({ id: toastCounter.current, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // On Android, GitHub links use an in-app GitHub WebView and every other
  // web link uses the system browser. Web builds keep normal new-tab behavior.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const handleAnchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;

      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      let resolved: URL;
      try {
        resolved = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (resolved.origin === window.location.origin) return;

      const target = classifyLink(resolved.toString());
      if (!target) return;
      event.preventDefault();

      if (target === "github") {
        void openGitHubInApp(resolved.toString()).catch(() => {
          showToast("无法打开 GitHub 页面");
        });
      } else {
        void openExternalInBrowser(resolved.toString()).catch(() => {
          showToast("无法打开浏览器");
        });
      }
    };

    // 等阅读器先处理同仓库文档，未处理的外链再交给原生浏览器。
    document.addEventListener("click", handleAnchorClick);
    return () => document.removeEventListener("click", handleAnchorClick);
  }, [showToast]);

  const clearAuth = useCallback(async () => {
    authRef.current = null;
    validatedTokenRef.current = null;
    setAuthProfile(null);
    setToken(null);
    try {
      await deleteStoredToken();
    } catch {
      // The UI still logs out even if secure storage cleanup fails.
    }
  }, [setAuthProfile]);

  // Load the token from Android Keystore (or the web fallback) and migrate the
  // legacy combined auth record so old tokens do not stay in localStorage.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      let storedToken: string | null = null;

      try {
        const legacyRaw = window.localStorage.getItem("gittok.auth.v1");
        if (legacyRaw) {
          let legacy: Partial<AuthState> | null = null;
          try {
            legacy = JSON.parse(legacyRaw) as Partial<AuthState>;
          } catch {
            legacy = null;
          }

          let shouldRemoveLegacy = true;
          if (legacy?.token && legacy.login) {
            try {
              await writeStoredToken(legacy.token);
              const profile: AuthProfile = {
                login: legacy.login,
                name: legacy.name ?? null,
                avatarUrl: legacy.avatarUrl ?? "",
                htmlUrl: legacy.htmlUrl ?? `https://github.com/${legacy.login}`,
              };
              window.localStorage.setItem("gittok.auth.profile.v2", JSON.stringify(profile));
              if (!cancelled) setAuthProfile(profile);
              storedToken = legacy.token;
            } catch {
              shouldRemoveLegacy = false;
            }
          }
          if (shouldRemoveLegacy) window.localStorage.removeItem("gittok.auth.v1");
        }
      } catch {
        // localStorage may be unavailable; the app still works for this session.
      }

      if (!storedToken) {
        try {
          storedToken = await readStoredToken();
        } catch {
          storedToken = null;
        }
      }

      if (!cancelled) {
        setToken(storedToken);
        setTokenReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [setAuthProfile]);

  useEffect(() => {
    if (!authReady || !auth?.token) return;
    const currentToken = auth.token;
    if (validatedTokenRef.current === currentToken) return;
    validatedTokenRef.current = currentToken;

    let cancelled = false;
    fetchGitHubProfile(currentToken)
      .then((profile) => {
        if (cancelled) return;
        setAuthProfile((current) =>
          current && current.login === profile.login ? { ...current, ...profile } : current,
        );
      })
      .catch((caught) => {
        if (cancelled) return;
        if (caught instanceof GitHubApiError && caught.status === 401) {
          if (authRef.current?.token === currentToken) {
            void clearAuth();
            showToast("GitHub 登录已失效，请重新连接账号。");
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, auth?.token, clearAuth, setAuthProfile, showToast]);

  const loadFeed = useCallback(
    async (tab: FeedTab, options?: { force?: boolean }) => {
      const force = options?.force ?? false;
      if (loadingRef.current[tab]) return;
      if (!force && feedsRef.current[tab]) return;

      const authUsed = authRef.current;
      const categoryUsed = categoryRef.current;
      loadingRef.current[tab] = true;
      setLoading((current) => ({ ...current, [tab]: true }));
      setErrors((current) => {
        const next = { ...current };
        delete next[tab];
        return next;
      });

      try {
        const data = await fetchFeedTab(tab, {
          auth: authUsed,
          force,
          categoryId: categoryUsed.id,
          categoryQuery: categoryUsed.query,
        });
        setFeeds((current) => ({ ...current, [tab]: data }));
        if (data.notice) showToast(data.notice);
      } catch (caught) {
        let message = caught instanceof Error ? caught.message : "加载失败，请稍后再试";
        if (caught instanceof GitHubApiError && caught.kind === "auth" && authUsed) {
          if (authRef.current?.token === authUsed.token) {
            void clearAuth();
          }
          message = "GitHub 登录已失效，已经自动退出。点「再试一次」即可匿名继续。";
          showToast("GitHub 登录已失效，已退出登录");
        }

        if (feedsRef.current[tab]) {
          showToast(message);
        } else {
          setErrors((current) => ({ ...current, [tab]: message }));
        }
      } finally {
        delete loadingRef.current[tab];
        setLoading((current) => {
          const next = { ...current };
          delete next[tab];
          return next;
        });
      }
    },
    [clearAuth, showToast],
  );

  useEffect(() => {
    if (!storageReady) return;
    void loadFeed(activeTab);
  }, [activeTab, category.id, storageReady, loadFeed]);

  const activeFeed = feeds[activeTab];
  const activeError = errors[activeTab];
  const activeLoading = Boolean(loading[activeTab]);
  const isLoadingAny = useMemo(() => Object.values(loading).some(Boolean), [loading]);

  const recommending = activeTab === "recommend";
  const recommendations = useRecommendations({
    feed: feeds.recommend, stars: library.favorites, active: recommending, interests, offline,
    index: activeIndex, auth, query: category.query,
    paused: Boolean(feedback || detailRepo || loginOpen || categoryOpen || libraryOpen || searchOpen),
  });
  const { record } = recommendations;
  const items = recommending ? recommendations.items : activeFeed?.items ?? [];

  const { visits, visit, removeVisit } = useVisitHistory(items[activeIndex]);
  const changeBookmark = useCallback((repo: Repo, add: boolean) => {
    const at = Date.now();
    setLibrary(old => {
      const bookmarks = { ...old.bookmarks };
      if (add) bookmarks[repo.id] = { repo, at };
      else delete bookmarks[repo.id];
      return { ...old, bookmarks };
    });
    if (add) { visit(repo); record(repo, "action"); }
    showToast(add ? "已收藏到本机" : "已取消本地收藏");
  }, [record, setLibrary, showToast, visit]);

  const showSimilar = useCallback((repo: Repo) => {
    record(repo, "more");
    showToast("已增加类似推荐，不会同步到 GitHub");
  }, [record, showToast]);

  const showLess = useCallback((repo: Repo) => {
    record(repo, "less");
    showToast("已减少类似推荐");
    if (recommending) setScrollTarget(activeIndex + 1);
  }, [record, activeIndex, showToast, recommending]);

  const currentPosition = items.length > 0 ? Math.min(activeIndex + 1, items.length) : 0;
  const savedCount = Object.keys(library.bookmarks ?? {}).length;
  const activeCategory = category;

  const resetScroll = useCallback(() => {
    setActiveIndex(0);
    setScrollTarget(null);
    const container = scrollRef.current;
    if (container) container.scrollTop = 0;
  }, []);

  useEffect(() => {
    resetScroll();
  }, [activeTab, resetScroll]);

  useEffect(() => {
    if (activeIndex <= items.length - 1) return;
    setActiveIndex(Math.max(0, items.length - 1));
  }, [activeIndex, items.length]);

  useEffect(() => {
    if (scrollTarget === null) return;
    const container = scrollRef.current;
    if (!container) {
      setScrollTarget(null);
      return;
    }
    const maxIndex = Math.max(0, items.length - 1);
    const target = Math.max(0, Math.min(scrollTarget, maxIndex));
    container.scrollTo({ top: target * container.clientHeight, behavior: "smooth" });
    setScrollTarget(null);
  }, [scrollTarget, items.length]);

  useEffect(
    () => () => {
      if (scrollRaf.current !== null) window.cancelAnimationFrame(scrollRaf.current);
    },
    [],
  );

  const handleScroll = useCallback(() => {
    if (scrollRaf.current !== null) return;
    scrollRaf.current = window.requestAnimationFrame(() => {
      scrollRaf.current = null;
      const container = scrollRef.current;
      if (!container || container.clientHeight === 0) return;
      const next = Math.round(container.scrollTop / container.clientHeight);
      setActiveIndex((current) => (current === next ? current : next));
    });
  }, []);

  const goToSlide = useCallback(
    (index: number) => {
      const container = scrollRef.current;
      if (!container || items.length === 0) return;
      const target = Math.max(0, Math.min(items.length - 1, index));
      container.scrollTo({ top: target * container.clientHeight, behavior: "smooth" });
      setActiveIndex(target);
    },
    [items.length],
  );

  useEffect(() => {
    if (feedback || detailRepo || libraryOpen || loginOpen || categoryOpen || searchOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (items.length === 0) return;

      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        goToSlide(activeIndex + 1);
      } else if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        goToSlide(activeIndex - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        goToSlide(0);
      } else if (event.key === "End") {
        event.preventDefault();
        goToSlide(items.length - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeIndex,
    categoryOpen,
    detailRepo,
    goToSlide,
    items.length,
    feedback,
    libraryOpen,
    loginOpen,
    searchOpen,
  ]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    let removeListener: (() => void) | undefined;

    void CapacitorApp.addListener("backButton", () => {
      if (feedback) { closeFeedback(); return; }
      if (searchOpen) {
        setSearchOpen(false);
        return;
      }
      if (detailRepo) {
        setDetailRepo(null);
        return;
      }
      if (categoryOpen) {
        setCategoryOpen(false);
        return;
      }
      if (libraryOpen) {
        setLibraryOpen(false);
        return;
      }
      if (loginOpen) {
        setLoginOpen(false);
        return;
      }
      void CapacitorApp.exitApp();
    }).then((listener) => {
      if (cancelled) {
        void listener.remove();
        return;
      }
      removeListener = () => {
        void listener.remove();
      };
    });

    return () => {
      cancelled = true;
      removeListener?.();
    };
  }, [feedback, closeFeedback, categoryOpen, detailRepo, libraryOpen, loginOpen, searchOpen]);

  const handleTabChange = useCallback(
    (next: FeedTab) => {
      if (next === activeTab) {
        scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        setActiveIndex(0);
        return;
      }
      setActiveTab(next);
    },
    [activeTab],
  );

  function updateInterest(key: string, mode: keyof Interests) {
    setInterests(old => setInterest(old, key, mode));
    if (recommending) resetScroll();
  }

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const next = FEED_TABS_LIST[(index + direction + FEED_TABS_LIST.length) % FEED_TABS_LIST.length];
    handleTabChange(next);
    window.requestAnimationFrame(() => {
      document.getElementById(`feed-tab-${next}`)?.focus();
    });
  };

  const handleCategoryChange = useCallback(
    (nextId: string) => {
      setCategoryOpen(false);
      const nextCategory = getCategory(nextId);
      if (nextCategory.id === categoryRef.current.id) return;
      if (Object.values(loadingRef.current).some(Boolean)) {
        showToast("当前榜单还在加载，稍后再切换分类");
        return;
      }

      categoryRef.current = nextCategory;
      setCategory(nextCategory);
      feedsRef.current = {};
      loadingRef.current = {};
      setFeeds({});
      setErrors({});
      setLoading({});
      setActiveIndex(0);
      setScrollTarget(null);
      const container = scrollRef.current;
      if (container) container.scrollTop = 0;
    },
    [showToast],
  );

  const reportActionError = useCallback(
    (caught: unknown, verb: string) => {
      if (caught instanceof GitHubApiError && caught.kind === "auth") {
        void clearAuth();
        setLoginOpen(true);
        showToast("GitHub 登录已失效，请重新连接账号。");
        return;
      }
      const message = caught instanceof Error ? caught.message : `${verb}失败，请稍后再试`;
      const isPermissionError =
        caught instanceof GitHubApiError &&
        caught.kind !== "rate-limit" &&
        (caught.status === 403 || caught.status === 404);
      showToast(
        isPermissionError
          ? `${message} Star / Fork / Watch 需要 Token 有相应权限。`
          : message,
      );
    },
    [clearAuth, showToast],
  );

  const handleToggleStar = useCallback(
    async (repo: Repo) => {
      const currentAuth = authRef.current;
      if (!currentAuth) {
        setLoginOpen(true);
        showToast("先连接 GitHub 账号才能 Star 项目");
        return;
      }

      const currentlyStarred = Boolean(library.favorites[repo.id]);
      try {
        if (currentlyStarred) {
          await setRepositoryStar(currentAuth, repo.fullName, false);
          setLibrary((current) => {
            const favorites = { ...current.favorites };
            delete favorites[repo.id];
            return { ...current, favorites };
          });
          showToast("已取消 Star");
        } else {
          await setRepositoryStar(currentAuth, repo.fullName, true);
          setLibrary((current) => ({
            ...current,
            favorites: { ...current.favorites, [repo.id]: { repo, at: Date.now() } },
          }));
          showToast("已 Star · 推荐会优先推类似语言和标签");
        }
      } catch (caught) {
        reportActionError(caught, "Star ");
      }
    },
    [library.favorites, reportActionError, setLibrary, showToast],
  );

  const handleFork = useCallback(
    async (repo: Repo) => {
      const currentAuth = authRef.current;
      if (!currentAuth) {
        setLoginOpen(true);
        showToast("先连接 GitHub 账号才能 Fork 项目");
        return;
      }
      try {
        const fork = await forkRepository(currentAuth, repo.fullName);
        setActions((current) => ({
          ...current,
          forks: {
            ...current.forks,
            [repo.id]: { url: fork.htmlUrl, fullName: fork.fullName, at: Date.now() },
          },
        }));
        record(repo, "action");
        showToast("已 Fork 到你的 GitHub");
      } catch (caught) {
        reportActionError(caught, "Fork ");
      }
    },
    [record, reportActionError, setActions, showToast],
  );

  const handleToggleWatch = useCallback(
    async (repo: Repo) => {
      const currentAuth = authRef.current;
      if (!currentAuth) {
        setLoginOpen(true);
        showToast("先连接 GitHub 账号才能 Watch 项目");
        return;
      }
      const currentlyWatching = Boolean(actions.watching[repo.id]);
      try {
        await setRepositoryWatch(currentAuth, repo.fullName, !currentlyWatching);
        setActions((current) => {
          const watching = { ...current.watching };
          if (currentlyWatching) delete watching[repo.id];
          else watching[repo.id] = Date.now();
          return { ...current, watching };
        });
        if (!currentlyWatching) record(repo, "action");
        showToast(currentlyWatching ? "已取消 Watch" : "已 Watch 这个项目");
      } catch (caught) {
        reportActionError(caught, "Watch ");
      }
    },
    [actions.watching, record, reportActionError, setActions, showToast],
  );

  const handleShare = useCallback(
    async (repo: Repo) => {
      const deepLink = repoDeepLink(repo.fullName);
      const shareText = `${repo.description ?? repo.fullName}\n${repo.url}\n在 GitTok 中打开：${deepLink}`;
      const shareData = {
        title: `${repo.fullName} · GitTok`,
        text: shareText,
        url: repo.url,
      };

      if (Capacitor.isNativePlatform()) {
        try {
          await Share.share({
            title: shareData.title,
            text: shareText,
            dialogTitle: "分享这个项目",
          });
          return;
        } catch (error) {
          if (error instanceof Error && /cancel/i.test(error.message)) return;
        }
      }

      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share(shareData);
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }

      const copied = await copyText(shareText);
      showToast(copied ? "分享文案已复制，快去分享吧" : "复制失败，请手动复制链接");
    },
    [showToast],
  );

  const handleTranslate = useCallback(
    async (repo: Repo): Promise<TranslateResponse> => {
      if (!repo.description) throw new Error("这个项目还没有简介");
      const result = await requestTranslation(repo.description);
      if (result.translated) {
        setTranslations((current) => ({ ...current, [repo.id]: result.text }));
      }
      return result;
    },
    [setTranslations],
  );

  const openDetail = useCallback((repo: Repo) => {
    visit(repo);
    record(repo, "read");
    setDetailRepo(repo);
  }, [record, visit]);
  const closeDetail = useCallback(() => setDetailRepo(null), []);
  const openLibrary = useCallback(() => setLibraryOpen(true), []);
  const closeLibrary = useCallback(() => setLibraryOpen(false), []);
  const openLogin = useCallback(() => setLoginOpen(true), []);
  const closeLogin = useCallback(() => setLoginOpen(false), []);
  const openCategory = useCallback(() => setCategoryOpen(true), []);
  const closeCategory = useCallback(() => setCategoryOpen(false), []);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  const openRepoFromLibrary = useCallback((repo: Repo) => {
    setLibraryOpen(false);
    openDetail(repo);
  }, [openDetail]);

  const openRepoFromSearch = useCallback((repo: Repo) => {
    setSearchOpen(false);
    openDetail(repo);
  }, [openDetail]);

  const removeStarFromLibrary = useCallback(
    (repo: Repo) => {
      setLibrary((current) => {
        const favorites = { ...current.favorites };
        delete favorites[repo.id];
        return { ...current, favorites };
      });
      showToast("已从本机列表移除（GitHub 上的 Star 未取消）");
    },
    [setLibrary, showToast],
  );

  const handleExportBackup = useCallback(async () => {
    try {
      const backup = createBackup(library, translations, actions);
      const result = await exportBackupFile(backup);
      if (result === "downloaded") showToast("备份文件已开始下载");
      else if (result === "shared") showToast("已打开分享面板，可保存备份");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "导出备份失败，请稍后再试");
    }
  }, [actions, library, showToast, translations]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const backup = parseBackup(text);
        setLibrary((current) => mergeLibrary(current, backup.library));
        setTranslations((current) => ({ ...current, ...backup.translations }));
        setActions((current) => mergeActions(current, backup.actions));
        setActiveIndex(0);
        setScrollTarget(0);
        showToast("备份数据已导入");
      } catch (error) {
        showToast(error instanceof Error ? error.message : "备份导入失败");
      }
    },
    [setActions, setLibrary, setTranslations, showToast],
  );

  const openSharedRepo = useCallback(
    async (rawUrl: string) => {
      const fullName = parseRepoDeepLink(rawUrl);
      if (!fullName) return;
      const wantedId = fullName.toLowerCase();

      const existing = Object.values(feedsRef.current)
        .flatMap((feed) => feed?.items ?? [])
        .find((repo) => repo.id === wantedId);
      if (existing) {
        setSearchOpen(false);
        setDetailRepo(existing);
        return;
      }

      try {
        const repo = await fetchRepoDetails(authRef.current, fullName);
        setSearchOpen(false);
        setDetailRepo(repo);
      } catch (error) {
        showToast(error instanceof Error ? error.message : "打开分享项目失败");
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    let removeUrlListener: (() => void) | undefined;

    void CapacitorApp.getLaunchUrl()
      .then((result) => {
        if (!cancelled && result?.url) void openSharedRepo(result.url);
      })
      .catch(() => undefined);

    void CapacitorApp.addListener("appUrlOpen", (event) => {
      void openSharedRepo(event.url);
    }).then((listener) => {
      if (cancelled) {
        void listener.remove();
        return;
      }
      removeUrlListener = () => {
        void listener.remove();
      };
    });

    return () => {
      cancelled = true;
      removeUrlListener?.();
    };
  }, [openSharedRepo]);

  const handleLogin = useCallback(
    async (next: AuthState) => {
      try {
        await writeStoredToken(next.token);
      } catch {
        showToast("Token 安全保存失败，未登录");
        return;
      }

      const { token: nextToken, ...profile } = next;
      validatedTokenRef.current = nextToken;
      authRef.current = { ...profile, token: nextToken };
      setAuthProfile(profile);
      setToken(nextToken);
      setLoginOpen(false);
      showToast(`已连接 @${next.login} · 搜索额度已提升`);
      void loadFeed(activeTab, { force: true });
    },
    [activeTab, loadFeed, setAuthProfile, showToast],
  );

  const handleLogout = useCallback(() => {
    void clearAuth();
    setLoginOpen(false);
    showToast("已退出 GitHub 登录");
  }, [clearAuth, showToast]);

  const showSkeleton = !storageReady || (!activeFeed && !activeError);
  const showError = Boolean(activeError) && !activeFeed && storageReady;
  const showEmpty = Boolean(activeFeed) && items.length === 0;

  return (
    <div className="stage">
      <div className="stage-ambient" aria-hidden="true">
        <span className="orb orb-one" />
        <span className="orb orb-two" />
        <span className="orb orb-three" />
        <div className="stage-grid-lines" />
        <span className="stage-giant-word">GITTOK</span>
      </div>

      <aside className="stage-side stage-side-left">
        <div className="stage-brand">
          <LogoMark size={36} />
          <span>GitTok</span>
        </div>
        <p className="stage-kicker">A FEED FOR OPEN SOURCE</p>
        <h2 className="stage-title">
          刷 GitHub，
          <br />
          <span>像刷短视频一样。</span>
        </h2>
        <p className="stage-lead">
          上下滑动，每次看一个开源项目。遇到感兴趣的工具，点开 README 看看怎么用。
        </p>
        <ul className="stage-points">
          <li>
            <span>01</span>
            <div>
              <strong>按兴趣找项目</strong>
              <p>多看一会儿或打开 README，就能刷到更多相似项目。</p>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <strong>读懂项目文档</strong>
              <p>优先阅读作者提供的中文文档，也可一键翻译。</p>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <strong>连接 GitHub</strong>
              <p>登录后可直接 Star、Fork 或 Watch 项目。</p>
            </div>
          </li>
        </ul>
        <div className="stage-keys">
          <kbd>
            <ArrowUpIcon size={12} />
          </kbd>
          <kbd>
            <ChevronDownIcon size={12} />
          </kbd>
          <span>上下切项目 · 左右切榜 · 双击收藏 · 长按反馈</span>
        </div>
      </aside>

      <div className="phone-shell">
        <header className="app-topbar">
          <div className="brand">
            <LogoMark size={30} />
            <span className="brand-name">GitTok</span>
            <span className="brand-beta">STATIC</span>
          </div>
          <div className="topbar-actions">
            <span className="topbar-live">
              <i aria-hidden="true" />
              GITHUB
            </span>
            <button
              type="button"
              className="account-button search-button"
              onClick={openSearch}
              aria-label="搜索 GitHub 项目"
              title="搜索 GitHub 项目"
            >
              <SearchIcon size={18} />
            </button>
            <button
              type="button"
              className={`account-button category-button${activeCategory.id !== "all" ? " is-filtered" : ""}`}
              onClick={openCategory}
              aria-label={`分类筛选，当前：${activeCategory.label}`}
              title={`分类：${activeCategory.label}`}
            >
              <FilterIcon size={18} />
            </button>
            <button
              type="button"
              className={`account-button${auth ? " is-authed" : ""}`}
              onClick={openLogin}
              aria-label={auth ? `GitHub 账号 @${auth.login}` : "连接 GitHub 账号"}
              title={auth ? `@${auth.login}` : "连接 GitHub"}
            >
              {auth ? (
                <>
                  <Avatar
                    className="account-avatar"
                    src={auth.avatarUrl}
                    name={auth.login}
                    loading="eager"
                  />
                  <i className="account-dot" aria-hidden="true" />
                </>
              ) : (
                <UserIcon size={19} />
              )}
            </button>
            <button
              type="button"
              className="library-button"
              onClick={openLibrary}
              aria-label={`打开项目库，本地收藏 ${savedCount} 个`}
            >
              <BookmarkIcon size={20} filled={savedCount > 0} />
              {savedCount > 0 && (
                <span className="library-count">{savedCount > 99 ? "99+" : savedCount}</span>
              )}
            </button>
          </div>
        </header>

        {offline && <span className="offline-note">离线 · 已缓存内容</span>}
        <nav className="feed-tabs" role="tablist" aria-label="榜单">
          {FEED_TABS.map((tab, index) => (
            <button
              key={tab}
              id={`feed-tab-${tab}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              aria-controls="feed-panel"
              className={`feed-tab${activeTab === tab ? " is-active" : ""}`}
              onClick={() => handleTabChange(tab)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              tabIndex={activeTab === tab ? 0 : -1}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </nav>

        <div
          className="feed-area"
          id="feed-panel"
          role="tabpanel"
          aria-labelledby={`feed-tab-${activeTab}`}
          aria-busy={activeLoading}
        >
          {showSkeleton && <FeedSkeleton />}

          {showError && activeError && (
            <div className="state-screen">
              <div className="state-icon" aria-hidden="true">
                <RefreshIcon size={28} />
              </div>
              <span className="eyebrow">CONNECTION LOST</span>
              <h2>榜单暂时没拉到</h2>
              <p className="state-message">{activeError}</p>
              <button
                type="button"
                className="btn-cta"
                onClick={() => void loadFeed(activeTab)}
                disabled={activeLoading}
              >
                <RefreshIcon size={17} />
                {activeLoading ? "重新连接中…" : "再试一次"}
              </button>
              <button
                type="button"
                className="btn-text"
                onClick={() => handleTabChange(activeTab === "weekly" ? "recommend" : "weekly")}
              >
                {activeTab === "weekly" ? "先去看看推荐" : "先去看周榜"}
              </button>
            </div>
          )}

          {showEmpty && activeFeed && (
            <div className="state-screen">
              <div className="state-icon state-icon-warm" aria-hidden="true">
                <StarIcon size={28} />
              </div>
              {recommending && interests.blocked.length > 0 && <button className="btn-small" onClick={openCategory}>管理已屏蔽主题</button>}
              <h2>{activeCategory.id !== "all" ? "这个分类下暂时没有项目" : "这一栏暂时没有项目"}</h2>
              <p className="state-message">
                {activeCategory.id !== "all"
                  ? `“${activeCategory.label}”和当前榜单规则叠加后没有结果，换一个分类试试。`
                  : "换个榜单继续刷吧。"}
              </p>
              {activeCategory.id !== "all" && (
                <button
                  type="button"
                  className="btn-cta"
                  onClick={() => handleCategoryChange("all")}
                >
                  查看全部分类
                </button>
              )}
              <button
                type="button"
                className="btn-text"
                onClick={() => handleTabChange(activeTab === "recommend" ? "weekly" : "recommend")}
              >
                {activeTab === "recommend" ? "去刷周榜" : "去刷推荐"}
              </button>
            </div>
          )}

          {!showSkeleton && !showError && !showEmpty && activeFeed && (
            <div
              className="feed-scroll"
              ref={scrollRef}
              onScroll={handleScroll}
              aria-label={`${activeFeed.label}榜单，${items.length} 个项目`}
              tabIndex={0}
            >
              {items.map((repo, index) => (
                Math.abs(index - activeIndex) > 5 ? (
                  <div key={repo.id} className="slide" aria-hidden="true" />
                ) : (
                  <RepoCard
                    key={repo.id}
                    repo={repo}
                    previewDistance={index - activeIndex}
                    saved={Boolean(library.bookmarks?.[repo.id])}
                    onSave={changeBookmark}
                    onFeedback={setFeedback}
                    onSwipe={step => handleTabChange(FEED_TABS[(FEED_TABS.indexOf(activeTab) + step + FEED_TABS.length) % FEED_TABS.length])}
                    starred={Boolean(library.favorites[repo.id])}
                    watching={Boolean(actions.watching[repo.id])}
                    forkUrl={actions.forks[repo.id]?.url}
                    translatedText={translations[repo.id]}
                    onSimilar={recommending ? showSimilar : undefined}
                    onLess={recommending ? showLess : undefined}
                    more={recommending && index === items.length - 1 ? recommendations : undefined}
                    onToggleStar={handleToggleStar}
                    onFork={handleFork}
                    onToggleWatch={handleToggleWatch}
                    onShare={handleShare}
                    onOpenDetail={openDetail}
                    onTranslate={handleTranslate}
                    onToast={showToast}
                  />
              )))}
            </div>
          )}
        </div>

        {detailRepo && (
          <DetailSheet
            key={detailRepo.id}
            repo={detailRepo}
            token={auth?.token ?? null}
            onClose={closeDetail}
            onToast={showToast}
          />
        )}

        {feedback && (
          <FeedbackSheet repo={feedback} onClose={closeFeedback} onSimilar={showSimilar} onLess={showLess}
            onBlock={topic => updateInterest("topic:" + topic, "blocked")} />
        )}
        {libraryOpen && (
          <LibrarySheet
            library={library}
            visits={visits}
            onRemoveVisit={removeVisit}
            onRemoveBookmark={repo => changeBookmark(repo, false)}
            onClose={closeLibrary}
            onOpenRepo={openRepoFromLibrary}
            onRemoveStar={removeStarFromLibrary}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}

        {loginOpen && (
          <LoginSheet
            auth={auth}
            onClose={closeLogin}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onResetRecommendations={() => {
              recommendations.reset();
              showToast("已清除浏览偏好，保留 Star 记录");
              setLoginOpen(false);
            }}
          />
        )}

        {categoryOpen && (
          <CategorySheet
            interests={interests} onInterest={updateInterest}
            activeId={activeCategory.id}
            disabled={isLoadingAny}
            onClose={closeCategory}
            onSelect={handleCategoryChange}
          />
        )}

        {searchOpen && (
          <SearchSheet
            auth={auth}
            category={activeCategory}
            onClose={closeSearch}
            onOpenRepo={openRepoFromSearch}
          />
        )}

        {toast && (
          <div className="toast" role="status" aria-live="polite">
            <span>{toast.message}</span>
          </div>
        )}
      </div>

      <aside className="stage-side stage-side-right" aria-label="当前榜单概览">
        <div className="stage-panel">
          <div className="stage-panel-head">
            <span className="stage-kicker">NOW IN FEED</span>
            <span className="stage-panel-tab">
              {TAB_LABELS[activeTab]}
              {activeCategory.id !== "all" ? ` · ${activeCategory.label}` : ""}
            </span>
          </div>
          {activeFeed?.description && (
            <p className="stage-panel-rule">{recommending ? "根据停留、快划、阅读和 Star 调整推荐" : activeFeed.description}</p>
          )}
          <div className="stage-panel-list">
            {items.slice(activeIndex, activeIndex + 3).map((repo, index) => (
              <div className="stage-panel-item" key={repo.id}>
                <span className="stage-panel-rank">{String(activeIndex + index + 1).padStart(2, "0")}</span>
                <span className="stage-panel-text">
                  <strong>{repo.name}</strong>
                  <span>@{repo.owner}</span>
                </span>
                <span className="stage-panel-stars">★ {formatCompact(repo.stars)}</span>
              </div>
            ))}
            {items.length === 0 && (
              <div className="stage-panel-empty">
                {showError ? "暂时没有连接上榜单" : "正在等待榜单加载…"}
              </div>
            )}
          </div>
          <div className="stage-panel-foot">
            <span>
              {items.length > 0 ? `${currentPosition} / ${items.length}` : "—"}
            </span>
            <span>缓存 10 分钟</span>
          </div>
        </div>

        <div className="stage-source-note">
          <SparkleIcon size={15} />
          <p>
            榜单根据 GitHub 搜索结果生成。翻译时，所选文本会发送给 MyMemory。推荐偏好仅保存在本机。
          </p>
        </div>
      </aside>
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div
      className="feed-skeleton"
      role="status"
      aria-live="polite"
      aria-label="正在从 GitHub 加载榜单"
    >
      <div className="skeleton-glow" aria-hidden="true" />
      <div className="skeleton-content" aria-hidden="true">
        <div className="skeleton-chip shimmer" />
        <div className="skeleton-owner shimmer" />
        <div className="skeleton-title shimmer" />
        <div className="skeleton-desc shimmer" />
        <div className="skeleton-desc skeleton-desc-short shimmer" />
        <div className="skeleton-stats">
          <div className="shimmer" />
          <div className="shimmer" />
          <div className="shimmer" />
        </div>
        <div className="skeleton-cta shimmer" />
      </div>
      <div className="skeleton-rail" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div className="skeleton-circle shimmer" key={item} />
        ))}
      </div>
      <p className="skeleton-caption">正在从 GitHub 拉取项目…</p>
    </div>
  );
}
