import { test, expect } from "@playwright/test";
import { installGitHubMocks } from "./helpers";
import fs from "node:fs";

test.use({ viewport: { width: 390, height: 844 } });

test("双击收藏、历史、长按与横滑", async ({ page }) => {
  const calls = await installGitHubMocks(page);
  await page.goto("/");
  const card = page.locator(".slide").first();
  await expect(card).toContainText("weekly-hit");
  await page.waitForTimeout(250);
  await page.mouse.dblclick(140, 260);
  await expect(card.getByRole("button", {name:"取消本地收藏"})).toBeVisible();
  await page.reload();
  await expect(page.locator(".slide").filter({hasText:"weekly-hit"}).getByRole("button", {name:"取消本地收藏"})).toHaveCount(1);
  await page.waitForTimeout(250);
  await page.locator(".library-button").click();
  await expect(page.locator(".lib-list")).toContainText("weekly-hit");
  await page.getByRole("button",{ name:/浏览历史/ }).click();
  await expect(page.locator(".lib-list")).toContainText("weekly-hit");
  await page.keyboard.press("Escape");
  await page.mouse.move(130, 250);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  await expect(page.getByRole("dialog",{ name:"推荐反馈" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.move(290, 250);
  await page.mouse.down();
  await page.mouse.move(75, 250, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator(".feed-tab.is-active")).toHaveText("日榜");
  expect(calls.every(call => call.method === "GET")).toBe(true);
});

test("屏蔽主题只影响推荐，可恢复", async ({ page }) => {
  await installGitHubMocks(page);
  await page.goto("/");
  await expect(page.locator(".slide").first()).toContainText("weekly-hit");
  await page.locator(".category-button").click();
  await page.getByRole("button", { name:"已屏蔽" }).click();
  await page.getByLabel("自定义主题").fill("weekly");
  await page.getByRole("button", { name:"添加" }).click();
  await expect(page.getByRole("button",{name:/weekly ×/})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".slide").first()).toContainText("new-star");
  await page.reload();
  await expect(page.locator(".slide").first()).toContainText("new-star");
  await page.locator(".category-button").click();
  await page.getByRole("button", { name:"已屏蔽" }).click();
  await page.getByRole("button",{name:/weekly ×/}).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".slide .repo-title",{hasText:"weekly-hit"})).toHaveCount(1);
});

test("自动预览、无自动翻译、断网重新打开页面和文档", async ({ page, context }) => {
  await installGitHubMocks(page);
  let translations = 0;
  page.on("request", r => { if (r.url().includes("mymemory")) translations++; });
  await page.route("https://raw.githubusercontent.com/orbit/weekly-hit/HEAD/**", route =>
    route.request().url().endsWith("README.md")
      ? route.fulfill({ body: "# Cached manual\n\n![demo](demo.png)" })
      : route.fulfill({ contentType:"image/png", body:fs.readFileSync("shots/feature-mobile.png") }));
  await page.goto("/");
  await expect(page.locator(".slide").first().locator(".preview-space img")).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".offline-note")).toBeVisible();
  await expect(page.locator(".slide").first()).toContainText("weekly-hit");
  await page.locator(".btn-readme").first().click();
  await expect(page.locator(".markdown-body")).toContainText("Cached manual");
  expect(translations).toBe(0);
});
