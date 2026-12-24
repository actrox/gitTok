import type { LibraryState, Repo } from "./types";

export interface PreferenceProfile {
  languages: Record<string, number>;
  topics: Record<string, number>;
  /** Number of starred repositories used to build this profile. */
  sampleSize: number;
}

export function buildPreferenceProfile(stars: LibraryState["favorites"]): PreferenceProfile {
  const languages: Record<string, number> = {};
  const topics: Record<string, number> = {};
  const entries = Object.values(stars);

  for (const { repo } of entries) {
    if (repo.language) languages[repo.language] = (languages[repo.language] ?? 0) + 1;
    for (const topic of repo.topics) {
      topics[topic] = (topics[topic] ?? 0) + 1;
    }
  }

  return { languages, topics, sampleSize: entries.length };
}

export function scoreRepo(repo: Repo, profile: PreferenceProfile): number {
  const languageScore = repo.language ? (profile.languages[repo.language] ?? 0) * 3 : 0;
  const topicScore = repo.topics.reduce((sum, topic) => sum + (profile.topics[topic] ?? 0), 0);
  return languageScore + topicScore;
}

/**
 * Sort only the cards AFTER the current card. The card being viewed stays put,
 * while the next cards favor languages/topics the user has starred.
 */
export function personalizeRecommend(
  items: Repo[],
  profile: PreferenceProfile,
  anchorIndex: number,
): Repo[] {
  if (items.length === 0 || profile.sampleSize === 0) return items;

  const prefixLength = Math.max(0, Math.min(items.length, anchorIndex + 1));
  const prefix = items.slice(0, prefixLength);
  const rest = items.slice(prefixLength);
  const scored = rest.map((repo, index) => ({ repo, index, score: scoreRepo(repo, profile) }));
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return [...prefix, ...scored.map((entry) => entry.repo)];
}
