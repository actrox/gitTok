import type { Repo } from "./types";

export interface Interests {
  preferred: string[];
  blocked: string[];
}

export const DEFAULT_INTERESTS: Interests = { preferred: [], blocked: [] };

/** 同一个主题只允许一种明确设置。普通榜单与搜索不读取这份配置。 */
export function setInterest(current: Interests, value: string, mode: keyof Interests): Interests {
  const next = {
    preferred: current.preferred.filter(key => key !== value),
    blocked: current.blocked.filter(key => key !== value),
  };
  if (!current[mode].includes(value)) next[mode].push(value);
  return next;
}

export function matchesInterest(repo: Pick<Repo, "topics" | "language">, keys: string[]) {
  return keys.some(key => key.startsWith("topic:")
    ? repo.topics.includes(key.slice(6))
    : key.startsWith("language:") && repo.language === key.slice(9));
}
