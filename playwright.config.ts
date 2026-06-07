import { defineConfig, devices } from "@playwright/test";

/**
 * CETUS E2E. Drives the real game against a dev server. The store is exposed on
 * window.__CETUS__ so tests can step the simulation and assert game state
 * without scraping canvas pixels.
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:3210",
    trace: "on-first-retry",
    // a phone viewport — CETUS is mobile-first
    ...devices["Pixel 7"],
  },
  webServer: {
    // production build — matches Vercel and has no dev-tools overlay that would
    // intercept taps on the bottom action bar.
    command: "pnpm build && pnpm start --port 3210",
    url: "http://localhost:3210",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
