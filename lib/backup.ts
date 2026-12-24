import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { checkComment } from "./comments";
import type {
  GitHubActionsState,
  LibraryState,
  Repo,
  RepoComment,
  RepoForkInfo,
  RepoSnapshot,
} from "./types";

export interface BackupData {
  app: "GitTok";
  version: 1;
  exportedAt: string;
  library: LibraryState;
  translations: Record<string, string>;
  actions: GitHubActionsState;
  comments: Record<string, RepoComment[]>;
}

export const EMPTY_LIBRARY_STATE: LibraryState = { likes: {}, favorites: {}, dislikes: {} };
export const EMPTY_ACTIONS_STATE: GitHubActionsState = { forks: {}, watching: {} };

export function createBackup(
  library: LibraryState,
  translations: Record<string, string>,
  actions: GitHubActionsState,
  comments: Record<string, RepoComment[]>,
): BackupData {
  return {
    app: "GitTok",
    version: 1,
    exportedAt: new Date().toISOString(),
    library,
    translations,
    actions,
    comments,
  };
}

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizeRepo(value: unknown): Repo | null {
  if (!isRecord(value)) return null;
  const fullName = asString(value.fullName);
  if (!REPO_PATTERN.test(fullName) || fullName.includes("..")) return null;

  const [ownerFromName, nameFromName] = fullName.split("/");
  const owner = asString(value.owner, ownerFromName);
  const name = asString(value.name, nameFromName);
  const avatar = asString(value.avatarUrl);

  return {
    id: fullName.toLowerCase(),
    owner,
    name,
    fullName,
    description: typeof value.description === "string" ? value.description : null,
    language: typeof value.language === "string" ? value.language : null,
    languageColor: /^#[0-9a-fA-F]{3,8}$/.test(asString(value.languageColor))
      ? asString(value.languageColor)
      : "#8b949e",
    stars: Math.max(0, asNumber(value.stars)),
    forks: Math.max(0, asNumber(value.forks)),
    topics: Array.isArray(value.topics)
      ? value.topics.filter((topic): topic is string => typeof topic === "string").slice(0, 6)
      : [],
    createdAt: typeof value.createdAt === "string" ? value.createdAt : null,
    ageDays: typeof value.ageDays === "number" && Number.isFinite(value.ageDays) ? value.ageDays : null,
    url: `https://github.com/${fullName}`,
    avatarUrl: avatar.startsWith("https://") ? avatar : "",
    rank: Math.max(1, Math.round(asNumber(value.rank, 1))),
    listLabel: asString(value.listLabel, "分享") || "分享",
    ruleLabel: typeof value.ruleLabel === "string" ? value.ruleLabel : null,
    defaultBranch: typeof value.defaultBranch === "string" ? value.defaultBranch : null,
    source: value.source === "new" ? "new" : "search",
  };
}

function sanitizeSnapshotMap(value: unknown): Record<string, RepoSnapshot> {
  if (!isRecord(value)) return {};
  const result: Record<string, RepoSnapshot> = {};
  let count = 0;

  for (const entry of Object.values(value)) {
    if (count >= 500) break;
    if (!isRecord(entry)) continue;
    const repo = sanitizeRepo(entry.repo);
    if (!repo) continue;
    result[repo.id] = { repo, at: asNumber(entry.at) };
    count += 1;
  }
  return result;
}

function sanitizeNumberMap(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const result: Record<string, number> = {};
  let count = 0;
  for (const [key, entry] of Object.entries(value)) {
    if (count >= 1000) break;
    if (typeof entry === "number" && Number.isFinite(entry)) {
      result[key] = entry;
      count += 1;
    }
  }
  return result;
}

function sanitizeForkMap(value: unknown): Record<string, RepoForkInfo> {
  if (!isRecord(value)) return {};
  const result: Record<string, RepoForkInfo> = {};
  let count = 0;
  for (const [key, entry] of Object.entries(value)) {
    if (count >= 500) break;
    if (!isRecord(entry)) continue;
    const url = asString(entry.url);
    const fullName = asString(entry.fullName);
    if (!url.startsWith("https://github.com/") || !REPO_PATTERN.test(fullName)) continue;
    result[key] = { url, fullName, at: asNumber(entry.at) };
    count += 1;
  }
  return result;
}

function sanitizeTranslations(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const result: Record<string, string> = {};
  let count = 0;
  for (const [key, entry] of Object.entries(value)) {
    if (count >= 1000) break;
    if (typeof entry === "string") {
      result[key] = entry.slice(0, 8000);
      count += 1;
    }
  }
  return result;
}

function sanitizeComments(value: unknown): Record<string, RepoComment[]> {
  if (!isRecord(value)) return {};
  const result: Record<string, RepoComment[]> = {};
  let total = 0;
  for (const [repoId, entries] of Object.entries(value)) {
    if (total >= 2000) break;
    if (!Array.isArray(entries)) continue;
    const comments: RepoComment[] = [];
    for (const entry of entries) {
      if (!isRecord(entry) || total >= 2000) continue;
      const checked = checkComment(asString(entry.text));
      if (!checked.ok) continue;
      const at = asNumber(entry.at);
      const id = asString(entry.id) || `imported-${repoId}-${at}-${total}`;
      comments.push({ id, text: checked.text, at });
      total += 1;
    }
    if (comments.length > 0) {
      comments.sort((a, b) => a.at - b.at);
      result[repoId] = comments;
    }
  }
  return result;
}

export function parseBackup(text: string): BackupData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("备份文件不是有效的 JSON。");
  }
  if (!isRecord(raw) || raw.app !== "GitTok" || raw.version !== 1) {
    throw new Error("这不是 GitTok 的备份文件，或备份版本不受支持。");
  }

  const libraryRaw = isRecord(raw.library) ? raw.library : {};
  const actionsRaw = isRecord(raw.actions) ? raw.actions : {};
  return {
    app: "GitTok",
    version: 1,
    exportedAt: asString(raw.exportedAt, new Date(0).toISOString()),
    library: {
      likes: sanitizeSnapshotMap(libraryRaw.likes),
      favorites: sanitizeSnapshotMap(libraryRaw.favorites),
      dislikes: sanitizeNumberMap(libraryRaw.dislikes),
    },
    translations: sanitizeTranslations(raw.translations),
    actions: {
      forks: sanitizeForkMap(actionsRaw.forks),
      watching: sanitizeNumberMap(actionsRaw.watching),
    },
    comments: sanitizeComments(raw.comments),
  };
}

export function mergeLibrary(current: LibraryState, incoming: LibraryState): LibraryState {
  return {
    likes: { ...current.likes, ...incoming.likes },
    favorites: { ...current.favorites, ...incoming.favorites },
    dislikes: { ...current.dislikes, ...incoming.dislikes },
  };
}

export function mergeActions(current: GitHubActionsState, incoming: GitHubActionsState): GitHubActionsState {
  return {
    forks: { ...current.forks, ...incoming.forks },
    watching: { ...current.watching, ...incoming.watching },
  };
}

export function mergeComments(
  current: Record<string, RepoComment[]>,
  incoming: Record<string, RepoComment[]>,
): Record<string, RepoComment[]> {
  const merged: Record<string, RepoComment[]> = { ...current };
  for (const [repoId, comments] of Object.entries(incoming)) {
    const byId = new Map<string, RepoComment>();
    for (const comment of comments) byId.set(comment.id, comment);
    for (const comment of current[repoId] ?? []) byId.set(comment.id, comment);
    merged[repoId] = [...byId.values()].sort((a, b) => a.at - b.at);
  }
  return merged;
}

export type ExportResult = "downloaded" | "shared" | "cancelled";

function backupFilename(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `gittok-backup-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.json`;
}

/** Export as a JSON download on the web, or via the Android share sheet from the APK. */
export async function exportBackupFile(backup: BackupData): Promise<ExportResult> {
  const filename = backupFilename();
  const json = JSON.stringify(backup, null, 2);

  if (Capacitor.isNativePlatform()) {
    const file = await Filesystem.writeFile({
      path: filename,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({
        title: "GitTok 数据备份",
        text: "GitTok 本地数据备份（不包含登录 Token）",
        files: [file.uri],
        dialogTitle: "保存或分享备份文件",
      });
      return "shared";
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return "cancelled";
      throw error;
    }
  }

  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
