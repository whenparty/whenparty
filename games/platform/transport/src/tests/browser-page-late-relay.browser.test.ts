import {expect, test} from '@playwright/test'
import {connect, holdRelayAndDropDeniedCandidates, networkWaitMs, noticesOf, openSides, send, waitForTexts} from './browser-pages.ts'

test(
  '4-6 8-5 a page with credentials connects through the TURN server to a page without any, whose path is direct until the relay candidate arrives and turn after it',
  {tag: '@chromium'},
  async ({context}) => {
    await context.clock.install()
    const release = await holdRelayAndDropDeniedCandidates(context)
    const pages = await openSides(context, {relayOnly: true}, {turn: 'none'})
    await connect(pages)
    const [caller, callee] = pages
    const pathsOf = async (page: typeof caller) => (await noticesOf(page)).flatMap(notice => ('path' in notice ? [notice.path] : []))
    expect(new Set(await pathsOf(caller))).toEqual(new Set(['turn']))
    expect(new Set(await pathsOf(callee))).toEqual(new Set(['direct']))
    release()
    await expect.poll(() => callee.evaluate(() => harness.knowsRelayOfOther()), {timeout: networkWaitMs}).toBe(true)
    await context.clock.fastForward(5_000)
    await expect.poll(async () => (await pathsOf(callee)).at(-1), {timeout: networkWaitMs}).toBe('turn')
    await send(callee, ['through the relay'])
    await waitForTexts(caller, ['through the relay'])
  }
)
