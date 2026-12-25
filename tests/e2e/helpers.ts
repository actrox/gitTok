import type { Page } from "@playwright/test";

export const BASE = "http://127.0.0.1:4173";
export const TEST_TOKEN = "github_pat_TEST_TOKEN";

export interface ApiCall {
  method: string;
  path: string;
  auth: string;
  url: string;
}

const SETS: Record<string, string[]> = {
  new: ["new-star", "new-two"],
  weekly: ["weekly-hit", "weekly-two"],
  daily: ["daily-pick", "daily-two"],
  monthly: ["monthly-gem", "monthly-two"],
  search: ["search-agent"],
};

const OWNERS: Record<string, string> = {
  new: "nova",
  weekly: "orbit",
  daily: "sunrise",
  monthly: "lunar",
  search: "seeker",
};

export function tabFromQuery(query: string): string {
  const match = query.match(/pushed:>=(\d{4}-\d{2}-\d{2})/);
  if (!match) return "new";
  const days = Math.round(
    (Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(match[1])) / 86400000,
  );
  return days <= 3 ? "daily" : days <= 10 ? "weekly" : "monthly";
}

export function fixture(tab: string) {
  const names = SETS[tab] ?? SETS.weekly;
  const owner = OWNERS[tab] ?? "demo";
  return names.map((name, index) => ({
    full_name: `${owner}/${name}`,
    name,
    owner: { login: owner, avatar_url: `${BASE}/icons/icon-192.png` },
    description: `Fixture description for ${name}.`,
    language: tab === "daily" ? "Rust" : "TypeScript",
    stargazers_count: 5000 - index * 100,
    forks_count: 100,
    topics: ["demo", tab],
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    default_branch: "main",
    html_url: `https://github.com/${owner}/${name}`,
  }));
}

export async function installGitHubMocks(page: Page): Promise<ApiCall[]> {
  const calls: ApiCall[] = [];
  await page.route("https://raw.githubusercontent.com/**", route => route.fulfill({ status: 404 }));

  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const auth = request.headers()["authorization"] ?? "";
    calls.push({ method: request.method(), path: url.pathname, auth, url: request.url() });

    if (url.pathname === "/search/repositories") {
      const q = url.searchParams.get("q") ?? "";
      const isSearch = !q.includes("created:>=");
      const tab = isSearch ? "search" : tabFromQuery(q);
      const items = fixture(tab);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ total_count: items.length, incomplete_results: false, items }),
      });
      return;
    }

    if (url.pathname === "/user") {
      if (auth === `Bearer ${TEST_TOKEN}`) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            login: "gittok-demo",
            name: "GitTok Demo",
            avatar_url: `${BASE}/icons/icon-192.png`,
            html_url: "https://github.com/gittok-demo",
          }),
        });
      } else {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ message: "Bad credentials" }),
        });
      }
      return;
    }

    if (/^\/user\/starred\//.test(url.pathname)) {
      await route.fulfill({ status: 204, body: "" });
      return;
    }

    if (/^\/repos\/[^/]+\/[^/]+\/forks$/.test(url.pathname)) {
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({
          html_url: "https://github.com/gittok-demo/weekly-hit",
          full_name: "gittok-demo/weekly-hit",
        }),
      });
      return;
    }

    if (/^\/repos\/[^/]+\/[^/]+\/subscription$/.test(url.pathname)) {
      await route.fulfill({ status: 204, body: "" });
      return;
    }

    if (/^\/repos\/[^/]+\/[^/]+\/readme$/.test(url.pathname)) {
      let body = "# Fixture README\n\nThis README is served by an E2E mock.\n\n- one\n- two\n";
      if (url.pathname.includes("/seeker/search-agent/")) {
        body += "\n\n";
        body += Array.from(
          { length: 40 },
          (_, index) =>
            `Paragraph ${index}: this long mock README verifies that translation requests are split into chunks and that progress is reported.`,
        ).join("\n\n");
      }
      await route.fulfill({
        status: 200,
        headers: { "content-type": "application/vnd.github.raw+json; charset=utf-8" },
        body,
      });
      return;
    }

    await route.continue();
  });

  await page.route("https://api.mymemory.translated.net/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        responseData: { translatedText: "这是由测试提供的翻译。" },
        responseStatus: 200,
        quotaFinished: false,
      }),
    });
  });

  return calls;
}
