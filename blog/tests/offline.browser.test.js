import {expect, expectAccessible, expectPictures, expectStyled, storedFiles, test} from './reader.js'

const influence = '/influence-without-authority/'
const stakeholders = '/speaking-the-stakeholders-language/'
const title = (page, name) => page.getByRole('heading', {level: 1, name})
const posts = page => page.getByRole('list', {name: 'Posts'})

test('an opened post reads without a network with every picture, and the others with plates', async ({page, internet}) => {
  await page.goto(influence)
  await internet.settled()
  expect(internet.asked(/stakeholders.*\.webp/), 'pictures of a post that nobody opened').toEqual([])
  expect(internet.asked(/^\/audio\//), 'audio that nobody played').toEqual([])
  await internet.disconnect()

  await page.goto(influence)
  await expect(title(page, 'Influence without authority')).toBeVisible()
  await expectStyled(page)
  await expectPictures(page.locator('main'), 'picture')

  await page.getByRole('link', {name: 'when party blog'}).click()
  await expect(posts(page)).toBeVisible()
  await expectPictures(posts(page).getByRole('link', {name: /Influence without authority/}), 'picture')
  const unopened = posts(page).getByRole('link', {name: /Speaking the stakeholder/})
  await expectPictures(unopened, 'plate')

  await unopened.click()
  await expect(page).toHaveURL(stakeholders)
  await expect(page.locator('article h2').last()).toBeVisible()
  await expectStyled(page)
  await expectPictures(page.locator('main'), 'plate')
})

test('a post that was on its way while the worker started reads without a network with every picture', async ({page, internet}) => {
  await page.route(`**${influence}`, async route => {
    await new Promise(resolve => setTimeout(resolve, 2000))
    await route.continue()
  })
  await page.goto('/')
  await page.goto(influence)
  await internet.settled()
  await page.unroute(`**${influence}`)
  await internet.disconnect()

  await page.goto(influence)
  await expect(title(page, 'Influence without authority')).toBeVisible()
  await expectPictures(page.locator('main'), 'picture')
})

test('a page that neither the network nor the device has says so, leads to the posts and loads later', async ({page, internet}) => {
  await page.goto('/')
  await internet.settled()
  await internet.disconnect()

  await page.goto('/later-post-49/')
  await expect(title(page, "This page couldn't load")).toBeVisible()
  await expectStyled(page)
  await expectAccessible(page, ['h1'])
  await page.getByRole('link', {name: 'All posts'}).focus()
  await page.keyboard.press('Enter')
  await expect(posts(page)).toBeVisible()

  await internet.connect()
  internet.build = 'next'
  await page.goto('/later-post-49/')
  await expect(title(page, 'Later post 49')).toBeVisible()
  await internet.settled()
  await internet.disconnect()
  await page.goto('/later-post-49')
  await expect(title(page, 'Later post 49')).toBeVisible()
  await expectPictures(page.locator('main'), 'picture')
})

test('a deploy shows on the next visit and leaves no old files', async ({page, internet}) => {
  await page.goto(stakeholders)
  await internet.settled()
  await page.goto(influence)
  await internet.settled()
  internet.build = 'next'

  await page.goto('/')
  await expect(page.getByRole('heading', {name: 'Later post 49'})).toBeVisible()
  await internet.settled()
  const files = await storedFiles(page)
  expect(files.map(({path}) => path)).toContain(influence)
  expect(
    files.filter(({path}) => path.startsWith(stakeholders)),
    'files of the withdrawn post'
  ).toEqual([])
  expect(
    files.filter((file, index) => files.findIndex(({storage, path}) => storage === file.storage && path === file.path) !== index),
    'files stored in two versions'
  ).toEqual([])

  await internet.disconnect()
  await page.goto(influence)
  await expect(page.getByText('Changed in the next build.')).toBeVisible()
  await expectStyled(page)
  await expectPictures(page.locator('main'), 'picture')
})

test('a deploy that the device could not finish storing keeps the old post whole', async ({page, internet}) => {
  await page.goto(influence)
  await internet.settled()
  internet.build = 'next'
  internet.refuses = /influence-amy-at-retro/
  await page.goto('/')
  await expect(page.getByRole('heading', {name: 'Later post 49'})).toBeVisible()
  await internet.settled()
  await internet.disconnect()

  await page.goto(influence)
  await expect(title(page, 'Influence without authority')).toBeVisible()
  await expectStyled(page)
  await expectPictures(page.locator('main'), 'picture')
})

test('a first visit that the device could not finish storing keeps the text', async ({page, internet}) => {
  internet.refuses = /influence-amy-at-retro/
  await page.goto(influence)
  await internet.settled()
  await internet.disconnect()

  await page.goto(influence)
  await expect(title(page, 'Influence without authority')).toBeVisible()
  await expectStyled(page)
})

test('a network that answers in 2 seconds shows the new version', async ({page, internet}) => {
  await page.goto(influence)
  await internet.settled()
  internet.build = 'next'
  internet.answersAfter = 2000

  await page.goto(influence, {waitUntil: 'commit'})
  await expect(page.getByText('Changed in the next build.')).toBeVisible()
})

test('a network that stays silent for 3 seconds shows the stored version', async ({page, internet}) => {
  await page.goto(influence)
  await internet.settled()
  internet.build = 'next'
  internet.answersAfter = 30_000

  const asked = Date.now()
  await page.goto(influence, {waitUntil: 'commit'})
  await expect(title(page, 'Influence without authority')).toBeVisible()
  expect(Date.now() - asked).toBeLessThan(5000)
  await expect(page.getByText('Changed in the next build.')).toBeHidden()
})

test('audio that does not load says why, and plays once the network is back', async ({page, internet}) => {
  await page.goto(influence)
  await internet.settled()
  const audio = page.locator('audio')
  const line = page.getByRole('status')
  await internet.disconnect()
  await page.evaluate(() => {
    window.failures = 0
    document.addEventListener('error', () => window.failures++, true)
  })

  await audio.focus()
  await audio.evaluate(player => player.play().catch(() => {}))
  await expect(line).toHaveText('The audio needs an internet connection.')
  await page.waitForTimeout(2000)
  expect(await page.evaluate(() => window.failures), 'failures after one press').toBe(1)
  await expect(audio).toBeFocused()
  await expectAccessible(page, ['.listen-problem'])

  await internet.connect()
  await audio.evaluate(player => player.play())
  await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0)
  await expect(line).toBeEmpty()

  await audio.evaluate(
    player =>
      new Promise(resolve => {
        player.addEventListener('seeked', resolve, {once: true})
        player.currentTime = 60
      })
  )
  await audio.evaluate(player => player.dispatchEvent(new Event('error')))
  await audio.evaluate(player => player.play())
  await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(60)
})

test('the proxy refuses nothing on a first visit to a blog of over 40 posts', async ({page, internet}) => {
  internet.build = 'next'
  await page.goto('/')
  await expectStyled(page)
  const published = await posts(page).getByRole('link').count()
  expect(published).toBeGreaterThan(40)
  await page.goto(influence)
  await internet.settled()
  expect(new Set(internet.asked(/^\/[a-z0-9-]+\/$/)).size, 'posts that the device stored').toBe(published)
})
