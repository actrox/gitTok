import { expect, it } from "vitest";
import { previewUrls } from "./preview";
import { matchesInterest, setInterest, DEFAULT_INTERESTS } from "./interests";

it("优先展示演示图，忽略徽章、外部图床、代码示例和图标", () => {
  const urls = previewUrls([
    "![logo](logo.png)", "![badge](build.png)", "![external](https://example.com/demo.gif)",
    "![screen](./app.png)", '<img src="docs/demo.gif">', "```\n![demo](fake.gif)\n```",
  ].join("\n"), { fullName: "test/app", defaultBranch: "main" });
  expect(urls).toEqual(["docs/demo.gif","app.png"].map(path => "https://raw.githubusercontent.com/test/app/HEAD/" + path));
});

it("屏蔽会替换相同兴趣，重复选择解除屏蔽", () => {
  const key = "topic:audio";
  const preferred = setInterest(DEFAULT_INTERESTS, key, "preferred");
  const blocked = setInterest(preferred, key, "blocked");
  expect(blocked.preferred).toEqual([]);
  expect(matchesInterest({ topics: ["audio"], language: "Rust" }, blocked.blocked)).toBe(true);
  expect(setInterest(blocked, key, "blocked")).toEqual(DEFAULT_INTERESTS);
});
