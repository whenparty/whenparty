import assert from 'node:assert/strict'
import {test} from 'node:test'
import {getAllByRole, getByRole} from '@testing-library/dom'
import axe from 'axe-core'
import type {JoinRequestAnswer} from '@whenparty/netcode'
import {newGame} from '../tictactoe.ts'
import {pageHarness, view, type FakePage as PageHarness} from './fake-netcode.ts'

const nameAndRoleRules = ['button-name', 'label', 'aria-allowed-attr', 'aria-valid-attr-value', 'aria-prohibited-attr', 'aria-allowed-role']

const expectNamesAndRoles = async (h: PageHarness, mustCheck: {readonly [rule: string]: readonly Element[]}): Promise<void> => {
  Object.assign(h.window, {setTimeout, clearTimeout})
  h.window.eval(axe.source)
  const results = await (h.window as unknown as {axe: typeof axe}).axe.run(h.window.document, {runOnly: nameAndRoleRules, elementRef: true})
  assert.deepEqual(
    [...results.violations, ...results.incomplete].map(result => result.id),
    []
  )
  for (const [rule, elements] of Object.entries(mustCheck)) {
    const checked = results.passes.find(result => result.id === rule)?.nodes.map(node => node.element) ?? []
    for (const element of elements) {
      assert.ok(checked.includes(element as HTMLElement), `${rule} checked ${element.outerHTML}`)
    }
  }
}

const request = (number: number): JoinRequestAnswer => ({number, letIn() {}, refuse() {}})

test('every control of the lobby has a name, and the code field its label', async () => {
  const h = pageHarness()
  h.person.open()
  h.person.submitted('K7MX')
  const {body} = h.window.document
  await expectNamesAndRoles(h, {
    'button-name': getAllByRole(body, 'button'),
    label: [getByRole(body, 'textbox')]
  })
})

test('every control of the room view has a name, and its ARIA attributes are allowed and valid', async () => {
  const h = pageHarness()
  h.person.open()
  h.person.startPressed()
  h.on.code('BCDFG')
  h.on.snapshot(view({running: false, match: 1, game: {...newGame(), result: {kind: 'draw'}}}))
  h.on.joinRequest(request(3))
  const {body} = h.window.document
  const buttons = getAllByRole(body, 'button')
  const cells = getAllByRole(body, 'button', {name: /^Row /})
  assert.equal(buttons.length, 14)
  await expectNamesAndRoles(h, {'button-name': buttons, 'aria-valid-attr-value': cells, 'aria-allowed-attr': cells})
})
