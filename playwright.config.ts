import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  retries: 1,
  testIgnore: '**/explore*',
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['./reporters/csv-reporter.ts'],      // new: writes results/test-results.csv
  ],
  use: {
    baseURL: 'https://marketplace.intelligentdive.com',
    screenshot: 'on',              // evidence for every step, good for a demo
    trace: 'on',                   // switch to 'on-first-retry' later
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});