import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: 'workflow.spec.ts',
  workers: 1,
  globalSetup: './tests/setup.ts',
  timeout: 30000,
  use: { channel: process.env.BROWSER_CHANNEL || 'chrome', locale: 'ko-KR', screenshot: 'only-on-failure' },
})
