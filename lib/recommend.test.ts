import { describe, expect, it } from "vitest";
import { buildPreferenceProfile, personalizeRecommend, scoreRepo } from "./recommend";
import type { LibraryState, Repo } from "./types";

function makeRepo(id: string, language: string, topics: string[], stars = 100): Repo {
  return {
    id,
    owner: "demo",
    name: id,
    fullName: `demo/${id}`,
    description: null,
    language,
    languageColor: "#8b949e",
    stars,
    forks: 0,
    topics,
    createdAt: null,
    ageDays: null,
    url: `https://github.com/demo/${id}`,
    avatarUrl: "",
    rank: 1,
    listLabel: "推荐",
    ruleLabel: null,
    defaultBranch: "main",
    source: "search",
  };
}

const stars: LibraryState["favorites"] = {
  "demo/rust-1": { repo: makeRepo("rust-1", "Rust", ["cli", "agent"]), at: 1 },
};

describe("recommendation profile", () => {
  it("counts languages and topics from starred repos", () => {
    const profile = buildPreferenceProfile(stars);
    expect(profile.sampleSize).toBe(1);
    expect(profile.languages.Rust).toBe(1);
    expect(profile.topics.cli).toBe(1);
    expect(profile.topics.agent).toBe(1);
  });

  it("scores matching language and topics higher", () => {
    const profile = buildPreferenceProfile(stars);
    expect(scoreRepo(makeRepo("rust-2", "Rust", ["cli"]), profile)).toBeGreaterThan(
      scoreRepo(makeRepo("py-1", "Python", ["web"]), profile),
    );
  });

  it("keeps the current card fixed and sorts only upcoming cards", () => {
    const profile = buildPreferenceProfile(stars);
    const current = makeRepo("current", "Python", ["web"]);
    const generic = makeRepo("generic", "Go", ["web"]);
    const matching = makeRepo("matching", "Rust", ["cli", "agent"]);
    const result = personalizeRecommend([current, generic, matching], profile, 0);
    expect(result[0].id).toBe("current");
    expect(result[1].id).toBe("matching");
    expect(result[2].id).toBe("generic");
  });

  it("leaves order untouched when there are no starred repos", () => {
    const items = [makeRepo("a", "Rust", ["cli"]), makeRepo("b", "Go", ["web"])];
    expect(personalizeRecommend(items, buildPreferenceProfile({}), 0)).toEqual(items);
  });
});
