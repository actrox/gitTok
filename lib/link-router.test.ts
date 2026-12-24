import { describe, expect, it } from "vitest";
import { classifyLink } from "./link-router";

describe("classifyLink", () => {
  it("keeps GitHub repository pages in the app", () => {
    expect(classifyLink("https://github.com/owner/repo")).toBe("github");
    expect(classifyLink("https://github.com/owner/repo/issues/12")).toBe("github");
    expect(classifyLink("https://docs.github.com/en/get-started")).toBe("github");
    expect(classifyLink("https://raw.githubusercontent.com/owner/repo/HEAD/README.md")).toBe("github");
  });

  it("routes GitHub downloads to the browser", () => {
    expect(classifyLink("https://github.com/owner/repo/archive/refs/heads/main.zip")).toBe("download");
    expect(classifyLink("https://github.com/owner/repo/releases/download/v1/app.apk")).toBe("download");
  });

  it("routes off-site links to the browser", () => {
    expect(classifyLink("https://example.com/")).toBe("external");
    expect(classifyLink("https://github.io/owner/repo")).toBe("external");
  });

  it("ignores invalid and non-web links", () => {
    expect(classifyLink("mailto:hi@example.com")).toBeNull();
    expect(classifyLink("javascript:alert(1)")).toBeNull();
    expect(classifyLink("not a url")).toBeNull();
  });
});
