import {defineConfig} from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.browser.test.js',
  forbidOnly: !!process.env.CI,
  workers: 1,
  timeout: 60_000,
  expect: {timeout: 10_000},
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  use: {baseURL: 'https://blog.when.party/', ignoreHTTPSErrors: true, viewport: {width: 640, height: 800}},
  projects: [
    {name: 'chromium', use: {browserName: 'chromium', launchOptions: {args: ['--ignore-certificate-errors']}}},
    {name: 'webkit', use: {browserName: 'webkit'}}
  ]
})
