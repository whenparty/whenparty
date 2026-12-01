import {expect} from '@playwright/test'
import {
  cellLooksOf,
  cellOf,
  codeOf,
  colorSchemes,
  contrastOf,
  expectFocusRing,
  expectTextsReadable,
  networkWaitMs,
  pageUrl,
  play,
  test,
  type CellLook
} from './browser-players.ts'

const winShown = (looks: readonly CellLook[], winning: readonly number[]): boolean => {
  const winningColors = new Set(winning.map(index => looks[index]?.background))
  const others = looks.filter((_, index) => !winning.includes(index))
  return (
    winningColors.size === 1 &&
    others.every(look => !winningColors.has(look.background) && look.frame === 'none') &&
    winning.every(index => {
      const look = looks[index]
      const frame = look?.frame.includes('inset') ? look.frame.match(/rgba?\([^)]*\)/)?.[0] : undefined
      return look !== undefined && frame !== undefined && contrastOf(frame, look.background) >= 3
    })
  )
}

test(
  '2-3 2-7 2-14 2-15 2-20 2-21 3-2 3-4 page-two-players: a host invites a guest with the copied link, both play to a win with the keyboard, the host starts the next match and leaves',
  {tag: '@chromium'},
  async ({newPlayer}) => {
    const host = await newPlayer()
    await host.getByRole('button', {name: 'Start a game'}).click()
    const code = await codeOf(host)
    await host.getByRole('button', {name: 'Copy invite link'}).click()
    const link = await host.evaluate(() => navigator.clipboard.readText())
    expect(link).toBe(`${pageUrl}#${code}`)
    const guest = await newPlayer(link)
    await expect(guest.getByRole('status')).toHaveText('You are O. X to move.', {timeout: networkWaitMs})
    const players = {host, guest, code}

    const guestLeave = guest.getByRole('button', {name: 'Leave'})
    await guestLeave.focus()
    const center = cellOf(host, 4)
    await expect(center).toHaveAttribute('aria-disabled', 'false', {timeout: networkWaitMs})
    await center.focus()
    await host.keyboard.press('Enter')
    await expect(guest.getByRole('status')).toHaveText('X in row 2, column 2. Your turn. You are O.', {timeout: networkWaitMs})
    await expect.soft(guestLeave).toBeFocused()
    await expect.soft(host.getByRole('button', {name: 'Row 2, column 2, X', exact: true})).toBeFocused()
    await play(players, [1, 0, 2, 8], 1)
    await expect(guest.getByRole('status')).toHaveText('X wins in the diagonal from top left to bottom right.', {timeout: networkWaitMs})

    for (const colorScheme of colorSchemes) {
      await guest.emulateMedia({colorScheme})
      await expect.poll(async () => winShown(await cellLooksOf(guest), [0, 4, 8]), {message: colorScheme}).toBe(true)
    }
    await guest.emulateMedia({forcedColors: 'active'})
    const edges = (await cellLooksOf(guest)).map(look => parseFloat(look.edge))
    const winningEdge = Math.min(...[0, 4, 8].map(index => edges[index] ?? 0))
    expect
      .soft(
        edges.filter((_, index) => ![0, 4, 8].includes(index)).every(edge => edge < winningEdge),
        'forced colours'
      )
      .toBe(true)
    await guest.emulateMedia({forcedColors: 'none'})
    await expectTextsReadable(guest, ['#status'])
    await cellOf(guest, 1).focus()
    await guest.keyboard.press('Shift+Tab')
    await expectFocusRing(cellOf(guest, 0))

    const nextMatch = host.getByRole('button', {name: 'Start the next match'})
    await expect(nextMatch).toBeVisible({timeout: networkWaitMs})
    await expectTextsReadable(host, ['#next-match'])
    await nextMatch.focus()
    await host.keyboard.press('Enter')
    await expect(cellOf(host, 0)).toBeFocused({timeout: networkWaitMs})
    await expect.poll(async () => (await cellLooksOf(guest)).every(look => look.frame === 'none'), {timeout: networkWaitMs}).toBe(true)

    await host.getByRole('button', {name: 'Leave'}).click()
    await expect(guest.getByRole('status')).toHaveText('The room is closed, so the game is over.', {timeout: networkWaitMs})
  }
)
