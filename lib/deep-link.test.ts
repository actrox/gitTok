import { describe, expect, it } from "vitest";
import { parseRepoDeepLink, repoDeepLink } from "./deep-link";

describe("repo deep links", () => {
  it("builds and parses a repo link", () => {
    const link = repoDeepLink("owner/name");
    expect(link).toBe("gittok://repo/owner/name");
    expect(parseRepoDeepLink(link)).toBe("owner/name");
  });

  it("accepts the open query form", () => {
    expect(parseRepoDeepLink("gittok://open?repo=owner/name")).toBe("owner/name");
  });

  it("rejects malformed and unrelated links", () => {
    expect(parseRepoDeepLink("https://github.com/owner/name")).toBeNull();
    expect(parseRepoDeepLink("gittok://repo/only-one")).toBeNull();
    expect(parseRepoDeepLink("gittok://repo/../etc")).toBeNull();
    expect(parseRepoDeepLink("not a url")).toBeNull();
  });
});
