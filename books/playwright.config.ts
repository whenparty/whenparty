import {defineConfig} from '@playwright/test'

const slowNetwork = 'tests/slow-network.browser.test.ts'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.browser.test.ts',
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  workers: 4,
  timeout: 120_000,
  expect: {timeout: 20_000},
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  use: {baseURL: 'https://books.when.party/', ignoreHTTPSErrors: true, viewport: {width: 640, height: 480}},
  projects: [
    {
      name: 'chromium',
      testIgnore: `**/${slowNetwork}`,
      use: {browserName: 'chromium', launchOptions: {args: ['--ignore-certificate-errors']}}
    },
    {name: 'webkit', testIgnore: `**/${slowNetwork}`, use: {browserName: 'webkit'}},
    {
      name: 'slow-network',
      testMatch: `**/${slowNetwork}`,
      use: {browserName: 'chromium'},
      dependencies: process.env.CI ? ['chromium'] : ['chromium', 'webkit']
    }
  ]
})
