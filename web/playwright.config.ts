import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.ORCH_STUDIO_URL ?? "http://127.0.0.1:5173",
    trace: "on-first-retry",
  },
});
