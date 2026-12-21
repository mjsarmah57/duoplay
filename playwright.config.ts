import { defineConfig, devices } from "@playwright/test";

import fs from "node:fs";

const PORT = Number(process.env.E2E_PORT ?? 3100);
// Use a locally installed Chromium if Playwright's own download is absent.
const LOCAL_CHROME = process.env.CHROME_PATH ?? ["/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", "/opt/pw-browsers/chromium-1243/chrome-linux/chrome"].find((p) => fs.existsSync(p));
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {} } },
  ],
  webServer: {
    // Production server + a fresh embedded database for every run.
    command: `next start -p ${PORT}`,
    env: { DUOPLAY_ALLOW_EMBEDDED_DB: "1", PGLITE_DIR: `.data/e2e-${Date.now()}`, SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e!" },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
