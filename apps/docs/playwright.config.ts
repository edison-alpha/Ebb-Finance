import { defineConfig } from "@playwright/test";

const baseURL = process.env.DOCS_TEST_URL || "http://localhost:4200";
export default defineConfig({
  testDir: "./tests",
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: process.env.DOCS_TEST_URL ? undefined : { command: "npm run dev", url: baseURL, reuseExistingServer: !process.env.CI },
});
