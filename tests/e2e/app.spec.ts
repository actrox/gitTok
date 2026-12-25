import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { installGitHubMocks, TEST_TOKEN } from "./helpers";

test.describe("GitTok web app", () => {
  test("GitHub rail, login actions and backup", async ({ page }) => {
    const calls = await installGitHubMocks(page);
    await page.goto("/");

    await expect(page.locator(".slide .repo-title").first()).toHaveText("weekly-hit");
    const rail = page.locator(".slide").first().locator(".rail-btn");
    await expect(rail).toHaveCount(6);
    await expect(rail.first()).toContainText("收藏");
    await expect(rail.nth(1)).toContainText("Star");
    await expect(rail.nth(2)).toContainText("Fork");
    await expect(rail.nth(3)).toContainText("Watch");
    await expect(rail.nth(4)).toContainText("分享");
    await expect(page.getByRole("button", { name: /评论/ })).toHaveCount(0);
    await expect(page.locator(".slide").first()).not.toContainText("喜欢");

    const zipHref = await page.locator(".slide").first().locator(".btn-download").getAttribute("href");
    expect(zipHref).toBe("https://github.com/orbit/weekly-hit/archive/refs/heads/main.zip");

    // Star needs a login.
    await page.getByRole("button", { name: "在 GitHub 上 Star 这个项目" }).first().click();
    await expect(page.locator(".login-sheet")).toBeVisible();
    await page.getByRole("button", { name: "关闭 GitHub 账号设置" }).click();
    await expect(page.locator(".login-sheet")).toBeHidden();

    // Login (web token fallback) and GitHub-native actions.
    await page.locator(".account-button:not(.category-button):not(.search-button)").click();
    await page.locator("#github-token").fill(TEST_TOKEN);
    await page.locator(".login-submit").click();
    await expect(page.locator(".login-sheet")).toBeHidden();
    await expect(page.locator(".account-button.is-authed")).toBeVisible();

    const card = page.locator(".slide").first();
    await card.getByRole("button", { name: "在 GitHub 上 Star 这个项目" }).click();
    await expect(page.locator(".slide .rail-btn.is-starred").first()).toBeVisible();
    await card.getByRole("button", { name: "Fork 这个项目到你的 GitHub" }).click();
    await expect(page.locator(".slide a.rail-btn.is-forked").first()).toBeVisible();
    await card.getByRole("button", { name: "在 GitHub 上 Watch 这个项目" }).click();
    await expect(page.locator(".slide .rail-btn.is-watching").first()).toBeVisible();

    expect(calls.some((call) => call.method === "PUT" && call.path.startsWith("/user/starred/"))).toBe(true);
    expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/forks"))).toBe(true);
    expect(calls.some((call) => call.method === "PUT" && call.path.endsWith("/subscription"))).toBe(true);
    expect(calls.some((call) => call.method === "PUT" && call.path.startsWith("/user/starred/") && call.auth === `Bearer ${TEST_TOKEN}`)).toBe(true);

    // Export a backup from the Star library.
    await page.locator(".library-button").click();
    await expect(page.locator(".library-sheet .lib-item").first()).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "导出数据" }).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    expect(backupPath).not.toBeNull();
    const backup = JSON.parse(fs.readFileSync(backupPath as string, "utf8"));
    expect(backup.app).toBe("GitTok");
    expect(Object.keys(backup.library.favorites)).toContain("orbit/weekly-hit");
    expect(backup).not.toHaveProperty("comments");
    expect(JSON.stringify(backup)).not.toContain(TEST_TOKEN);
  });

  test("category filter and search open a project", async ({ page }) => {
    const calls = await installGitHubMocks(page);
    await page.goto("/");
    await expect(page.locator(".slide .repo-title").first()).toHaveText("weekly-hit");

    await page.getByRole("button", { name: /分类筛选/ }).click();
    await expect(page.locator(".category-sheet")).toBeVisible();
    const rustRequest = page.waitForRequest((request) => {
      if (!request.url().includes("/search/repositories")) return false;
      return decodeURIComponent(request.url().replace(/\+/g, " ")).includes("language:Rust");
    });
    await page.locator(".category-chip", { hasText: "Rust" }).click();
    await rustRequest;
    await expect(page.locator(".category-sheet")).toBeHidden();
    await expect(page.locator(".slide .repo-title").first()).toBeVisible();

    await page.getByRole("button", { name: "搜索 GitHub 项目" }).click();
    await expect(page.locator(".search-sheet")).toBeVisible();
    await page.locator(".search-field input").fill("agent");
    await page.locator(".search-submit").click();
    await expect(page.locator(".search-result").first()).toBeVisible();
    await expect(page.locator(".search-result").first()).toContainText("search-agent");
    expect(calls.some((call) => call.url.includes("search/repositories") && call.url.includes("agent"))).toBe(true);

    const sortRequest = page.waitForRequest((request) => {
      if (!request.url().includes("search/repositories")) return false;
      return request.url().includes("sort=forks");
    });
    await page.getByRole("button", { name: "Fork 最多" }).click();
    await sortRequest;
    await expect(page.locator(".search-result").first()).toBeVisible();
    await expect(page.locator(".search-summary")).toContainText("Fork 最多");

    const translationRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("api.mymemory.translated.net")) {
        translationRequests.push(request.url());
      }
    });

    await page.locator(".search-result").first().click();
    await expect(page.locator(".search-sheet")).toBeHidden();
    await expect(page.locator(".detail-sheet")).toBeVisible();
    await expect(page.locator(".detail-sheet .markdown-body")).toContainText("Fixture README");

    await page.locator(".readme-switch button", { hasText: "中文" }).click();
    await expect(page.locator(".readme-translated")).toBeVisible();
    await expect(page.locator(".readme-translation-meta")).toContainText("机器翻译正文");
    expect(translationRequests.length).toBeGreaterThan(1);
  });
});

test("仓库自带的中文文档留在同一个阅读器内", async ({ page, context }) => {
  await installGitHubMocks(page);
  await page.route("**/repos/orbit/weekly-hit/readme", route => route.fulfill({
    body: "# English\n\n[简体中文](./docs/README.zh-CN.md)\n\n[中文](https://github.com/orbit/weekly-hit/blob/main/docs/README.zh-CN.md)",
  }));
  await page.route("**/repos/orbit/weekly-hit/contents/docs/README.zh-CN.md", route => route.fulfill({
    body: "# 作者提供的中文说明\n\n![图标](../icon.png)",
  }));
  await page.goto("/");
  await page.locator(".btn-readme").first().click();
  for (const selector of [".markdown-body a[href*=HEAD]", ".markdown-body a[href*=main]", ".readme-switch button:last-child"]) {
    await expect(page.locator(".markdown-body")).toContainText("English");
    await page.locator(selector).first().click();
    await expect(page.locator(".markdown-body")).toContainText("作者提供的中文说明");
    await expect(page.locator(".markdown-body img")).toHaveAttribute("src","https://raw.githubusercontent.com/orbit/weekly-hit/HEAD/icon.png");
    expect(context.pages()).toHaveLength(1);
    await page.getByRole("button", { name: /返回 README/ }).click();
  }
});

test("少看类似会翻到下一项，追加项目后向上滑仍能回到原卡片", async ({ page }) => {
  const calls = await installGitHubMocks(page);
  await page.goto("/");
  const first = page.locator(".slide").first();
  await expect(first).toContainText("weekly-hit");
  await first.getByRole("button", { name: /少看类似/ }).click();
  await expect(page.locator(".slide").nth(1)).toBeInViewport({ratio: 0.9});
  await expect.poll(() => calls.filter(c => c.path === "/search/repositories").length >= 3).toBe(true);
  await expect(page.locator(".slide .repo-title", {hasText:"monthly-gem"})).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  await expect(first).toBeInViewport({ratio: 0.9});
  await expect(first).toContainText("weekly-hit");
  await page.reload();
  await expect(page.locator(".slide .repo-title").first()).toBeVisible();
  await expect(page.locator(".slide .repo-title").first()).not.toHaveText("weekly-hit");
});

test("多看类似无需登录，也不发送 GitHub 写请求", async ({ page }) => {
  const calls = await installGitHubMocks(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const first = page.locator(".slide").first();
  await first.getByRole("button", { name: /多看类似/ }).click();
  await expect(first).toBeInViewport({ratio: 0.95});
  await expect(page.locator(".login-sheet")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("gittok.interests.v1") || "[]")[0]?.signal)).toBe("more");
  expect(calls.every(call => call.method === "GET")).toBe(true);
});
