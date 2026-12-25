import { matchesInterest } from "./interests";
import type { LibraryState, Repo } from "./types";

const DAY = 86_400_000;
const WEIGHTS = { skip: -0.35, seen: 0, linger: 1, read: 3, action: 4, more: 6, less: -6 };
export type Signal = keyof typeof WEIGHTS;

// 每个仓库只保留一条摘要，不记录点击流水、正文或账号信息。
export interface Impression {
  id: string;
  language: string | null;
  topics: string[];
  signal: Signal;
  at: number;
}

export interface PreferenceProfile {
  languages: Record<string, number>;
  topics: Record<string, number>;
  sampleSize: number;
  seen: Set<string>;
  muted: Set<string>;
  recentTopics: Record<string, number>;
  recentLanguages: Record<string, number>;
  skipStreak: number;
  preferred?: string[];
}

/** 明确操作优先于停留，避免关闭 README 后的快速划走抵消阅读兴趣。 */
export function remember(history: Impression[], repo: Repo, signal: Signal, at = Date.now()) {
  const previous = history.find(item => item.id === repo.id);
  if (previous && signal !== "less" && signal !== "more" && at - previous.at < DAY &&
      (previous.signal === "less" || WEIGHTS[previous.signal] > WEIGHTS[signal])) return history;
  return [
    { id: repo.id, language: repo.language, topics: repo.topics.slice(0, 10), signal, at },
    ...history.filter(item => item.id !== repo.id).slice(0, 499),
  ];
}

/** Star 代表长期偏好，临时兴趣每三天减半。 */
export function buildPreferenceProfile(
  stars: LibraryState["favorites"], history: Impression[] = [], now = Date.now(),
): PreferenceProfile {
  const languages: Record<string, number> = Object.create(null);
  const topics: Record<string, number> = Object.create(null);
  const seen = new Set<string>();
  const muted = new Set<string>();
  function add(repo: Pick<Repo, "language" | "topics">, weight: number) {
    if (repo.language) languages[repo.language] = (languages[repo.language] ?? 0) + weight;
    for (const topic of new Set(repo.topics)) topics[topic] = (topics[topic] ?? 0) + weight;
  }
  for (const { repo } of Object.values(stars)) {
    add(repo, 1);
    seen.add(repo.id);
  }
  for (const entry of history) {
    const age = Math.max(0, now - entry.at) / DAY;
    if (age > 30) continue;
    if (age < 7) seen.add(entry.id);
    if (entry.signal === "less") muted.add(entry.id);
    add(entry, WEIGHTS[entry.signal] * 0.35 * 2 ** (-age / 3));
  }
  // 独立计算最近半小时的意图，防止大量历史 Star 淹没刚出现的兴趣。
  const recentTopics: Record<string, number> = Object.create(null);
  const recentLanguages: Record<string, number> = Object.create(null);
  let skipStreak = 0;
  for (const [i, entry] of history.slice(0, 12).entries()) {
    if (now - entry.at > 30 * 60_000) break;
    if (i === skipStreak && (entry.signal === "skip" || entry.signal === "less")) skipStreak++;
    const weight = WEIGHTS[entry.signal] * 0.8 ** i;
    if (entry.language) recentLanguages[entry.language] = (recentLanguages[entry.language] ?? 0) + weight;
    for (const topic of entry.topics) recentTopics[topic] = (recentTopics[topic] ?? 0) + weight;
  }
  return { languages, topics, seen, muted, recentTopics, recentLanguages, skipStreak,
    sampleSize: Object.keys(stars).length + history.length };
}

/** 限制单一语言和标签数量的影响，避免热门技术栈占满整屏。 */
export function scoreRepo(repo: Repo, profile: PreferenceProfile): number {
  const language = repo.language ? profile.languages[repo.language] ?? 0 : 0;
  const topics = repo.topics.reduce((sum, key) => sum + (profile.topics[key] ?? 0), 0);
  const recent = repo.topics.reduce((sum, key) => sum + (profile.recentTopics[key] ?? 0), 0);
  const recentLanguage = repo.language ? profile.recentLanguages[repo.language] ?? 0 : 0;
  // 一次明确反馈应能改变下几张。主题比语言更能区分同一技术栈中的不同用途。
  const longTerm = 1.2 * Math.tanh(language / 2) + 2 * Math.tanh(topics / 2);
  const shortTerm = 0.8 * Math.tanh(recentLanguage / 3) + 3.6 * Math.tanh(recent / 3);
  return longTerm + shortTerm + (matchesInterest(repo, profile.preferred ?? []) ? 3.5 : 0);
}

/** 看最近六张的作者和主题，降低同作者、同类工具连续出现的概率。 */
function repetitionPenalty(repo: Repo, recent: Repo[]) {
  let penalty = 0;
  for (const [i, item] of recent.entries()) {
    const distance = 1 / (i + 1);
    if (repo.owner === item.owner) penalty += 2 * distance;
    if (repo.language && repo.language === item.language) penalty += 0.7 * distance;
    const shared = item.topics.filter(topic => repo.topics.includes(topic)).length;
    penalty += 2 * distance * shared / Math.max(1, repo.topics.length + item.topics.length - shared);
  }
  return penalty;
}

/** 固定已展示的前缀。每五张留一张探索位，优先展示陌生主题。 */
export function personalizeRecommend(items: Repo[], profile: PreferenceProfile, anchorIndex: number): Repo[] {
  const result = items.slice(0, Math.max(0, anchorIndex + 1));
  const candidates = items.slice(result.length).map(repo => ({
    repo,
    affinity: scoreRepo(repo, profile),
    // 用平均每天获得的 Star 粗略估计关注度，给刚发布的小项目留下机会。
    quality: 0.08 * Math.log1p(repo.stars) + 0.1 * Math.log1p(repo.stars / Math.max(3, repo.ageDays ?? 30))
      + (repo.description ? 0.35 : 0),
  }));
  // 仅精排接下来的一屏队列，后面的项目在接近时再参与，限制长会话开销。
  const limit = result.length + 24;
  while (candidates.length && result.length < limit) {
    const explore = result.length % 5 === 4 || (profile.skipStreak >= 3 && result.length === anchorIndex + 1);
    const recent = result.slice(-6).reverse();
    let best = 0;
    let high = -Infinity;
    for (const [index, {repo, affinity, quality}] of candidates.entries()) {
      const discovery = repo.source === "discovery" ? 1.2 : 0;
      const score = quality + (explore ? discovery - Math.abs(affinity) : affinity)
        - (profile.muted.has(repo.id) ? 50 : profile.seen.has(repo.id) ? 20 : 0)
        - repetitionPenalty(repo, recent);
      if (score > high) { high = score; best = index; }
    }
    result.push(candidates.splice(best, 1)[0].repo);
  }
  return result.concat(candidates.map(item => item.repo));
}
