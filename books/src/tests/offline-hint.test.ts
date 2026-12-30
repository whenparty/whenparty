import assert from 'node:assert/strict'
import {beforeEach, test} from 'node:test'
import {getAllByRole, getByRole, queryByRole} from '@testing-library/dom'
import {JSDOM} from 'jsdom'
import {phrase} from '../translations/phrase.ts'
import {readTemplate} from './template.ts'

class FakeMediaQuery {
  matches = false
}

const FakeDialog = {
  showModal(this: HTMLDialogElement): void {
    this.open = true
  }
}

const markup = readTemplate('src/_includes/offline-hint.njk')
const {window} = new JSDOM('')
const {document} = window
const inTab = new FakeMediaQuery()
let visitor = {userAgent: '', maxTouchPoints: 0}
Object.defineProperty(globalThis, 'navigator', {get: () => visitor})
Object.assign(window.HTMLDialogElement.prototype, FakeDialog)
Object.assign(globalThis, {
  document,
  matchMedia: (query: string) => (query === '(display-mode: browser)' ? inTab : new FakeMediaQuery())
})
const {offerOffline} = await import('../scripts/offline-hint.ts')

const safari = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15'
const chrome = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36'
const visitors = {
  'an iPhone': {userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${safari}`, maxTouchPoints: 5, device: 'iphone'},
  'an iPad, whose Safari calls itself a Mac': {
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${safari}`,
    maxTouchPoints: 5,
    device: 'ipad'
  },
  'an iPad that asks for the mobile site': {
    userAgent: `Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) ${safari}`,
    maxTouchPoints: 5,
    device: 'ipad'
  },
  'a Mac': {userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${safari}`, maxTouchPoints: 0, device: 'computer'},
  'an Android phone': {userAgent: `Mozilla/5.0 (Linux; Android 10; K) ${chrome}`, maxTouchPoints: 5, device: 'android'},
  'an Android tablet, whose Chrome asks for the desktop site': {
    userAgent: `Mozilla/5.0 (X11; Linux x86_64) ${chrome}`,
    maxTouchPoints: 5,
    device: 'android'
  },
  'a computer with Linux': {userAgent: `Mozilla/5.0 (X11; Linux x86_64) ${chrome}`, maxTouchPoints: 0, device: 'computer'},
  'a computer with Windows and a touch screen': {
    userAgent: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome}`,
    maxTouchPoints: 10,
    device: 'computer'
  }
} as const

const line = () => queryByRole(document.body, 'button', {name: phrase('listenOffline')})

const visit = (name: keyof typeof visitors = 'an iPhone', beforeOpening = (): void => {}): void => {
  visitor = visitors[name]
  offerOffline(beforeOpening)
}

beforeEach(() => {
  inTab.matches = true
  document.body.innerHTML = markup
})

const openHint = (name?: keyof typeof visitors): HTMLElement => {
  visit(name)
  line()!.click()
  return getByRole(document.body, 'dialog', {name: phrase('listenOffline')})
}

const steps = {
  iphone: ['iphoneShares', 'addToHomeScreen', 'saveInApp'],
  ipad: ['ipadShares', 'addToHomeScreen', 'saveInApp'],
  android: ['androidOpensMenu', 'androidInstalls', 'saveInApp'],
  computer: ['computerOpensPage', 'computerInstalls', 'saveInApp']
} as const
for (const name of Object.keys(visitors) as (keyof typeof visitors)[])
  test(`the line shows the steps of another device: ${name} gets its own steps and no others`, () => {
    const shown = getAllByRole(openHint(name), 'listitem').map(({textContent}) => textContent)
    assert.deepEqual(
      shown,
      steps[visitors[name].device].map(step => phrase(step))
    )
  })

test('the line stays in the app: a page that starts in the app, also in the full screen, has none', () => {
  inTab.matches = false
  visit()
  assert.equal(line(), null)
})

test('a tale sounds behind the open steps: a press on the line gives a pressed book up', () => {
  let givenUp = 0
  visit('an iPhone', () => givenUp++)
  assert.equal(givenUp, 0)
  line()!.click()
  assert.equal(givenUp, 1)
})

test('the focus gets lost: Safari on a Mac gives a pressed button no focus, so the line takes it before the dialog opens', () => {
  openHint('a Mac')
  assert.equal(document.activeElement, document.getElementById('offline-line')!.querySelector('button'))
})

test('the page of a tale breaks: it has no line', () => {
  document.body.innerHTML = ''
  assert.doesNotThrow(() => visit())
})
