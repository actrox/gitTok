import { describe, expect, it } from "vitest";
import { buildPreferenceProfile, personalizeRecommend, remember, scoreRepo } from "./recommend";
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

describe("个性化信息流", () => {
  const rust = makeRepo("rust", "Rust", ["cli"]);
  const cli = makeRepo("other", "Go", ["cli"]);
  const web = makeRepo("web", "JavaScript", ["browser"]);

  it("未登录也会根据阅读调整下一张，快划不会覆盖阅读", () => {
    const history = remember(remember([], rust, "read", 0), rust, "skip", 500);
    expect(history[0].signal).toBe("read");
    const profile = buildPreferenceProfile({}, history, 600);
    expect(personalizeRecommend([rust, web, cli], profile, 0)).toEqual([rust, cli, web]);
  });

  it("负反馈减少类似项目，兴趣随时间衰减", () => {
    const history = remember([], rust, "less", 0);
    const recent = buildPreferenceProfile({}, history, 0);
    const older = buildPreferenceProfile({}, history, 3 * 86400000);
    expect(scoreRepo(cli, recent)).toBeLessThan(scoreRepo(web, recent));
    expect(older.topics.cli).toBeCloseTo(recent.topics.cli / 2);
    expect(personalizeRecommend([rust, cli, web], recent, -1)).toEqual([web, cli, rust]);
  });

  it("每五张保留探索位，保留已浏览的卡片顺序", () => {
    const matches = Array.from({ length: 5 }, (_, i) => makeRepo(String(i), "Rust", ["cli"]));
    const input = [...matches, web];
    const output = personalizeRecommend(input, buildPreferenceProfile(stars), 3);
    expect(output.slice(0, 4)).toEqual(matches.slice(0, 4));
    expect(output[4]).toBe(web);
    expect(new Set(output).size).toBe(input.length);
  });
});

describe("短期兴趣和探索", () => {
  it("多看类似能压过长期偏好，短期加权在半小时后消退", () => {
    const old = Object.fromEntries(Array.from({ length: 20 }, (_, i) =>
      [i, { repo: makeRepo(String(i), "Rust", ["cli"]), at: 0 }]));
    const current = makeRepo("drawing", "Python", ["art"]);
    const history = remember([], current, "more", 0);
    const art = makeRepo("paint", "Go", ["art"]);
    const cli = makeRepo("terminal", "Rust", ["cli"]);
    const recent = buildPreferenceProfile(old, history, 100);
    const later = buildPreferenceProfile(old, history, 31 * 60_000);
    expect(scoreRepo(art, recent)).toBeGreaterThan(scoreRepo(cli, recent));
    expect(scoreRepo(art, later)).toBeLessThan(scoreRepo(cli, later));
  });

  it("连续三次快划后提前探索，不改变已展示的前缀", () => {
    const prefix = ["1","2","3"].map(id => makeRepo(id, "Java", ["database"]));
    const history = prefix.map(repo => remember([], repo, "skip", 0)[0]);
    const matching = makeRepo("rust", "Rust", ["cli"]);
    const unknown = makeRepo("music", "Go", ["audio"]);
    const items = [...prefix, matching, unknown];
    expect(personalizeRecommend(items, buildPreferenceProfile(stars, history, 1), 2))
      .toEqual([...prefix, unknown, matching]);
  });

  it("在探索位给小项目机会，但不优先推送看过的项目", () => {
    const prefix = ["1","2","3","4"].map(id => makeRepo(id, "Java", ["database"]));
    const small = makeRepo("small", "Go", ["image"], 80);
    small.source = "discovery";
    const hit = makeRepo("hit", "Rust", ["cli"], 20000);
    const items = [...prefix, hit, small];
    expect(personalizeRecommend(items, buildPreferenceProfile({}), 3)[4]).toBe(small);
    const history = remember([], small, "seen", 0);
    expect(personalizeRecommend(items, buildPreferenceProfile({}, history, 1), 3)[4]).toBe(hit);
  });

  it("用户能直接纠正误点的少看类似", () => {
    const repo = makeRepo("demo", "Rust", ["cli"]);
    const history = remember(remember([], repo, "less", 0), repo, "more", 1);
    expect(buildPreferenceProfile({}, history, 2).muted.size).toBe(0);
    expect(history).toHaveLength(1);
  });
});
