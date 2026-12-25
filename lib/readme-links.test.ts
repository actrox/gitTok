import { expect, it } from "vitest";
import { documentPath } from "./readme-links";
import type { Repo } from "./types";

const repo = { fullName: "demo/project", defaultBranch: "main" } as Repo;

it("识别同仓库 Markdown 和 raw 链接，保留中文文件名", () => {
  expect(documentPath("https://github.com/demo/project/blob/main/docs/中文.md?plain=1", repo))
    .toBe("docs/" + encodeURIComponent("中文.md"));
  expect(documentPath("https://raw.githubusercontent.com/demo/project/refs/heads/main/README_CN.md", repo))
    .toBe("README_CN.md");
});

it("其他站点、其他仓库和下载链接交给原有路由", () => {
  for (const link of [
    "https://github.com/other/project/blob/main/README.md",
    "https://github.com/demo/project/blob/main/file.zip",
    "https://example.com/demo/project/blob/main/README.md",
    "https://github.com/demo/project/blob/main/invalid%2Fpath.md",
  ]) expect(documentPath(link, repo)).toBeNull();
});
