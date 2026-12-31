import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  reporter: "list",
  outputDir: "artifacts/browser-results",
  use: {
    baseURL: "http://127.0.0.1:5175",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "node src/server.js",
      cwd: "backend",
      url: "http://127.0.0.1:4111/api/v1/status",
      reuseExistingServer: false,
      timeout: 60000,
      env: {
        APP_MODE: "demo",
        PORT: "4111",
        APP_ORIGIN: "http://127.0.0.1:5175",
      },
    },
    {
      command: "node node_modules/vite/bin/vite.js --port 5175",
      cwd: "frontend",
      url: "http://127.0.0.1:5175",
      reuseExistingServer: false,
      timeout: 60000,
      env: { API_INTERNAL_ORIGIN: "http://127.0.0.1:4111" },
    },
  ],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
});
