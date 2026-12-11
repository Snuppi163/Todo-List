import { defineConfig } from '@playwright/test';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const baseURL = process.env.RITM_BASE_URL ?? 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests',
  testMatch: process.env.RITM_SCREENSHOTS ? 'screenshots.spec.js' : 'app.spec.js',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 3,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'ru-RU',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: process.env.RITM_BASE_URL ? undefined : {
    command: 'npm start',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
