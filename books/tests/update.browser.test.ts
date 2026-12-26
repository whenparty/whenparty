import type {Page} from '@playwright/test'
import {
  filesOfTale,
  isSaved,
  loadedWhole,
  nextBuild,
  openBook,
  playsAfterSeek,
  save,
  startAfterUpdate,
  testOfSavedTale as test
} from './app.ts'
import {expect, sounds} from './visitor.ts'

const nextRecording = '/voice/test-book.00000000.mp3'

const shelvesOf = (page: Page): Promise<string[]> =>
  page.evaluate(async () => (await caches.keys()).filter(name => name.startsWith('/assets/')))
const updateWaits = (page: Page): Promise<boolean> =>
  page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)

test('a reader with a saved tale gets an update of the app: the open app keeps its build, and the next start has the new one whole', async ({
  startApp,
  network
}) => {
  const open = await startApp()
  await openBook(open)
  await save(open).click()
  await isSaved(open)
  await open.goto('/andrew/')
  const earlier = await shelvesOf(open)
  const [recording] = (await filesOfTale(open)).filter(file => file.startsWith('/voice/'))

  await test.step('the open app finds the worker of the new build', async () => {
    network.lead('next build')
    const finds = open.evaluate(async () => {
      const registration = (await navigator.serviceWorker.getRegistration())!
      await registration.update()
      return !!registration.installing
    })
    expect(await finds).toBe(true)
  })

  await test.step('a start with the new build stores it beside the build of the open app', async () => {
    const page = await startAfterUpdate(startApp)
    await expect.poll(() => updateWaits(open)).toBe(true)
    expect(await filesOfTale(open), 'the open app keeps its recording').toEqual(expect.arrayContaining([recording, nextRecording]))
    network.lead('nothing')
    await page.reload()
    await expect(page.getByText('Fairy tales in Russian'), 'a stored page comes with the files of its own build').toBeVisible()
    await loadedWhole(page)
    await page.close()
  })

  await test.step('the open app draws a book with the theatre of its own build', async () => {
    network.lead('next build')
    await openBook(open)
    expect(await open.evaluate(() => document.documentElement.dataset.theatre)).toBe(undefined)
    await open.close()
  })

  await test.step('the next start has only the new build, and the saved tale plays without a network with its new recording', async () => {
    network.lead('nothing')
    const page = await startAfterUpdate(startApp)
    await loadedWhole(page)
    await expect.poll(async () => (await shelvesOf(page)).length, 'the stores of the shelf').toBe(1)
    expect(await shelvesOf(page)).not.toEqual(earlier)
    await openBook(page)
    await isSaved(page)
    await sounds(page)
    expect(await page.evaluate(() => new URL(window.voice!.src).pathname)).toBe(nextRecording)
    await playsAfterSeek(page)
    await expect.poll(() => filesOfTale(page), 'the files of the tale').toEqual(['/assets/pictures.bin', '/assets/tale.js', nextRecording])
    await expect(nextBuild(page)).toBeAttached()
  })
})
