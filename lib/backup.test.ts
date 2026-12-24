import { describe, expect, it } from "vitest";
import {
  createBackup,
  mergeActions,
  mergeComments,
  mergeLibrary,
  parseBackup,
} from "./backup";
import type { GitHubActionsState, LibraryState, Repo, RepoComment } from "./types";

function makeRepo(overrides: Partial<Repo> = {}): Repo {
  return {
    id: "demo/app",
    owner: "demo",
    name: "app",
    fullName: "demo/app",
    description: "demo",
    language: "TypeScript",
    languageColor: "#3178c6",
    stars: 10,
    forks: 2,
    topics: ["demo"],
    createdAt: null,
    ageDays: 2,
    url: "https://github.com/demo/app",
    avatarUrl: "",
    rank: 1,
    listLabel: "推荐",
    ruleLabel: null,
    defaultBranch: "main",
    source: "search",
    ...overrides,
  };
}

const library: LibraryState = {
  likes: {},
  favorites: { "demo/app": { repo: makeRepo(), at: 100 } },
  dislikes: {},
};
const actions: GitHubActionsState = {
  forks: { "demo/app": { url: "https://github.com/me/app", fullName: "me/app", at: 200 } },
  watching: { "demo/app": 300 },
};
const comments: Record<string, RepoComment[]> = {
  "demo/app": [{ id: "c1", text: "很不错", at: 400 }],
};

describe("backup", () => {
  it("round-trips data and never contains a token", () => {
    const backup = createBackup(library, { "demo/app": "译文" }, actions, comments);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.library.favorites["demo/app"].repo.fullName).toBe("demo/app");
    expect(parsed.actions.forks["demo/app"].fullName).toBe("me/app");
    expect(parsed.comments["demo/app"][0].text).toBe("很不错");
    expect(JSON.stringify(parsed)).not.toContain("token");
  });

  it("rejects non-JSON and unsupported files", () => {
    expect(() => parseBackup("not json")).toThrow();
    expect(() => parseBackup(JSON.stringify({ app: "Other", version: 1 }))).toThrow();
  });

  it("sanitizes imported repositories and drops bad URLs / banned comments", () => {
    const malicious = {
      app: "GitTok",
      version: 1,
      exportedAt: "x",
      library: {
        favorites: {
          bad: {
            at: 1,
            repo: { ...makeRepo({ fullName: "demo/app", url: "javascript:alert(1)" }), url: "javascript:alert(1)" },
          },
        },
      },
      actions: {},
      comments: { "demo/app": [{ id: "x", text: "傻逼", at: 1 }] },
      translations: { "demo/app": "ok" },
    };
    const parsed = parseBackup(JSON.stringify(malicious));
    expect(parsed.library.favorites["demo/app"].repo.url).toBe("https://github.com/demo/app");
    expect(parsed.comments["demo/app"] ?? []).toEqual([]);
  });

  it("merges imports without dropping existing data", () => {
    const merged = mergeLibrary(library, {
      likes: {},
      favorites: { "other/repo": { repo: makeRepo({ id: "other/repo", owner: "other", name: "repo", fullName: "other/repo" }), at: 2 } },
      dislikes: {},
    });
    expect(Object.keys(merged.favorites).sort()).toEqual(["demo/app", "other/repo"]);

    const mergedComments = mergeComments(comments, {
      "demo/app": [{ id: "c1", text: "我自己改过", at: 400 }, { id: "c2", text: "新评论", at: 500 }],
    });
    expect(mergedComments["demo/app"].map((item) => item.id)).toEqual(["c1", "c2"]);

    const mergedActions = mergeActions(actions, { forks: {}, watching: { "demo/app": 999 } });
    expect(mergedActions.watching["demo/app"]).toBe(999);
    expect(mergedActions.forks["demo/app"].fullName).toBe("me/app");
  });
});
