import { describe, expect, it } from "vitest";
import {
  createBackup,
  mergeActions,
  mergeLibrary,
  parseBackup,
} from "./backup";
import type { GitHubActionsState, LibraryState, Repo } from "./types";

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
  bookmarks: { "demo/app": { repo: makeRepo(), at: 101 } },
  favorites: { "demo/app": { repo: makeRepo(), at: 100 } },
  dislikes: {},
};
const actions: GitHubActionsState = {
  forks: { "demo/app": { url: "https://github.com/me/app", fullName: "me/app", at: 200 } },
  watching: { "demo/app": 300 },
};
describe("backup", () => {
  it("round-trips data and never contains a token", () => {
    const backup = createBackup(library, { "demo/app": "译文" }, actions);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.library.favorites["demo/app"].repo.fullName).toBe("demo/app");
    expect(parsed.library.bookmarks?.["demo/app"].at).toBe(101);
    expect(parsed.actions.forks["demo/app"].fullName).toBe("me/app");
    expect(backup).not.toHaveProperty("comments");
    expect(JSON.stringify(parsed)).not.toContain("token");
  });

  it("rejects non-JSON and unsupported files", () => {
    expect(() => parseBackup("not json")).toThrow();
    expect(() => parseBackup(JSON.stringify({ app: "Other", version: 1 }))).toThrow();
  });

  it("sanitizes imported repositories and ignores legacy comments", () => {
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
      comments: { "demo/app": [{ id: "x", text: "旧记录", at: 1 }] },
      translations: { "demo/app": "ok" },
    };
    const parsed = parseBackup(JSON.stringify(malicious));
    expect(parsed.library.favorites["demo/app"].repo.url).toBe("https://github.com/demo/app");
    expect(parsed).not.toHaveProperty("comments");
  });

  it("merges imports without dropping existing data", () => {
    const merged = mergeLibrary(library, {
      likes: {},
      favorites: { "other/repo": { repo: makeRepo({ id: "other/repo", owner: "other", name: "repo", fullName: "other/repo" }), at: 2 } },
      dislikes: {},
    });
    expect(Object.keys(merged.favorites).sort()).toEqual(["demo/app", "other/repo"]);

    const mergedActions = mergeActions(actions, { forks: {}, watching: { "demo/app": 999 } });
    expect(mergedActions.watching["demo/app"]).toBe(999);
    expect(mergedActions.forks["demo/app"].fullName).toBe("me/app");
  });
});
