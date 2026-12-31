import { defineConfig } from "@playwright/test";

/** The e2e suite starts and restarts its own production server (see tests/e2e/journey.spec.ts). Run `npm run build` first. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  workers: 1,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  reporter: [["list"]],
});
