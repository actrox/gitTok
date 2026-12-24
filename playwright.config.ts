import { defineConfig } from "@playwright/test";

const firefox = process.env.E2E_BROWSER === "firefox";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://127.0.0.1:4173",
    browserName: firefox ? "firefox" : "chromium",
    launchOptions: firefox
      ? { firefoxUserPrefs: { "security.sandbox.content.level": 0, "gfx.webrender.software": true } }
      : {},
    trace: "retain-on-failure",
  },
  webServer: {
    command: `${process.platform === "win32" ? "python" : "python3"} -m http.server 4173 --bind 127.0.0.1 --directory out`,
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
