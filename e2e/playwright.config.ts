import { defineConfig, devices } from "@playwright/test";
import { e2eEnv, REPO_ROOT, testProcessEnv } from "./support/env";

const isCI = Boolean(process.env.CI);

/** webServer.env wants string values only. */
const serverEnv = Object.fromEntries(
  Object.entries(testProcessEnv()).filter((e): e is [string, string] => e[1] !== undefined),
);

/**
 * Playwright E2E config. Headless by default; use `pnpm test:e2e:ui`, or pass
 * `--headed` / `--debug`, for an interactive run.
 *
 * Auth follows Clerk's recommended setup: a `setup` PROJECT (not a function-based
 * `globalSetup`, which doesn't pass Clerk's testing token to workers) prepares the
 * test database, provisions the test users, and saves one signed-in state per role.
 * Specs opt in with `test.use({ storageState: authFile("practitioner") })`.
 */
export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  // The dev server compiles each route on its first hit, so give assertions headroom.
  expect: { timeout: 15_000 },

  use: {
    baseURL: e2eEnv.baseURL,
    headless: true,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    { name: "setup", testMatch: /global\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],

  webServer: {
    // A dedicated dev server on its own port, wired to the TEST database (see
    // support/env.ts). Never reuse a running server: it could be the one on the real DB.
    command: `pnpm --filter @sr/web exec next dev --port ${e2eEnv.port}`,
    cwd: REPO_ROOT,
    url: e2eEnv.baseURL,
    env: serverEnv,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
