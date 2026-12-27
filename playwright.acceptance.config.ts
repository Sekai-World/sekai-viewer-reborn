import { defineConfig, devices } from "@playwright/test";

const reporterPath = "./test/deployment-acceptance/sanitized-reporter.ts";

export default defineConfig({
  testDir: "./test/deployment-acceptance/specs",
  testMatch: ["p0.spec.ts", "p0-layout.spec.ts"],
  globalSetup: "./test/deployment-acceptance/global-setup.ts",
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [[reporterPath]],
  outputDir: "/tmp/sekai-viewer-acceptance",
  preserveOutput: "never",
  use: {
    locale: "en-US",
    colorScheme: "light",
    javaScriptEnabled: true,
    serviceWorkers: "block",
    ignoreHTTPSErrors: false,
    trace: "off",
    screenshot: "off",
    video: "off"
  },
  projects: [
    {
      name: "chromium-390",
      testMatch: ["p0.spec.ts", "p0-layout.spec.ts"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } }
    },
    {
      name: "chromium-1440",
      testMatch: "p0-layout.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }
    }
  ]
});
