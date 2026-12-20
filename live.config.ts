import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 15000 },
  grepInvert: /응답 유실|로딩 실패와|일괄 선택 후/,
  use: {
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    locale: 'ko-KR',
    screenshot: 'only-on-failure',
    baseURL: 'https://starzzangna.github.io/commerce-admin/',
  },
})
