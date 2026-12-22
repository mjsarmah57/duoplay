// Visual review run: `npx playwright test -c playwright.shots.config.ts` → .tmp/shots/*.png
import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({ ...base, testDir: "tests/shots", timeout: 400_000,
  webServer: { ...(base.webServer as object), command: `next start -p ${process.env.E2E_PORT ?? 3100}` } as never });
