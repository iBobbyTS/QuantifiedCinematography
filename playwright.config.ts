import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  retries: 0,
  timeout: 45000,
  expect: { timeout: 10000 },
  use: {
    actionTimeout: 12000,
    baseURL: 'http://127.0.0.1:4175',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
    locale: 'zh-CN',
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'node --experimental-strip-types server/start.mjs',
    env: { PORT: '4175', HOST: '127.0.0.1', QC_ADMIN_TOKEN: '', QC_DATA_DIR: 'test-results/storage' },
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
  },
})
