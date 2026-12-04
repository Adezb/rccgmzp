import fs from "node:fs";
import { defineConfig } from "@playwright/test";

const LOCAL_CHROME_PATH =
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const executablePath = fs.existsSync(LOCAL_CHROME_PATH)
  ? LOCAL_CHROME_PATH
  : undefined;

const serverEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value === "string") {
    serverEnv[key] = value;
  }
}
// Ensure production Next.js server mode and disable outbound Resend emails during automated E2E tests
serverEnv.NODE_ENV = "production";
serverEnv.RESEND_API_KEY = "re_your_disabled_in_e2e";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://127.0.0.1:3070",
    trace: "on-first-retry",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -p 3070 -H 127.0.0.1",
    url: "http://127.0.0.1:3070/api/health",
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 60_000,
    env: serverEnv,
  },
  projects: [
    {
      name: "mobile-360",
      use: {
        viewport: { width: 360, height: 800 },
      },
    },
    {
      name: "desktop-1440",
      use: {
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
