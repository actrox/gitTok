export const FEED_TABS = ["recommend", "daily", "weekly", "monthly", "new"] as const;

export type FeedTab = (typeof FEED_TABS)[number];

export type RepoSource = "search" | "new" | "discovery";

export interface Repo {
  /** Lowercase "owner/name", stable across tabs. */
  id: string;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  language: string | null;
  languageColor: string;
  stars: number;
  forks: number;
  topics: string[];
  createdAt: string | null;
  ageDays: number | null;
  url: string;
  avatarUrl: string;
  rank: number;
  listLabel: string;
  /** How this list was selected, e.g. "90 天内新建 · 7 天活跃". */
  ruleLabel: string | null;
  /** Default branch, used for the repository ZIP download link. */
  defaultBranch: string | null;
  source: RepoSource;
}

export interface FeedResponse {
  tab: FeedTab;
  label: string;
  description: string;
  items: Repo[];
  fetchedAt: string;
  fromCache: boolean;
  notice?: string;
}

export interface AuthState {
  token: string;
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubProfile {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
}

export interface TranslateResponse {
  text: string;
  translated: boolean;
  provider: string;
}

export interface ReadmeResponse {
  markdown: string | null;
  filename: string | null;
  truncated: boolean;
  sourceUrl: string;
}

export interface RepoSnapshot {
  repo: Repo;
  at: number;
}

/** Repo cache field historically called favorites; now it represents Starred repos. */
export interface LibraryState {
  /** 本机收藏独立于 GitHub Star，旧版备份没有这一项。 */
  bookmarks?: Record<string, RepoSnapshot>;
  /** Legacy local likes; kept so old backups can still be parsed. */
  likes: Record<string, RepoSnapshot>;
  /** Starred repositories cached locally (GitHub Star). */
  favorites: Record<string, RepoSnapshot>;
  /** Legacy local dislikes; no longer used by the feed. */
  dislikes: Record<string, number>;
}

export type AuthProfile = Omit<AuthState, "token">;

export interface RepoForkInfo {
  url: string;
  fullName: string;
  at: number;
}

export interface GitHubActionsState {
  /** Repos this device has forked, with the fork URL. */
  forks: Record<string, RepoForkInfo>;
  /** Repos this device has chosen to watch. */
  watching: Record<string, number>;
}
