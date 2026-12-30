import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {beforeEach, test} from 'node:test'
import {fireEvent, getByRole, queryByRole} from '@testing-library/dom'
import {JSDOM} from 'jsdom'
import {type Key, language, phrase} from '../translations/phrase.ts'
import {KeptTales, type Tales} from '../scripts/kept-tales.ts'
import {FakeCaches} from './caches.ts'
import {FakeServiceWorkers} from './service-workers.ts'
import {type Event, type State, table} from './saving.states.ts'

const {window} = new JSDOM('', {url: 'https://books.when.party/andrew/', pretendToBeVisual: true})
const {document} = window

const FakeDialog = {
  showModal(this: HTMLDialogElement) {
    this.open = true
    this.querySelector<HTMLElement>('[autofocus]')!.focus()
  },
  close(this: HTMLDialogElement, value = this.returnValue) {
    this.open = false
    this.returnValue = value
    setImmediate(() => this.dispatchEvent(new window.Event('close')))
  }
}
Object.assign(window.HTMLDialogElement.prototype, FakeDialog)

type Answer = {
  url: string
  range: string | null
  pour: (bytes: number) => void
  end: () => void
  respond: (status?: number) => void
  fail: () => void
}
let answers: Answer[] = []
const FakeFetch = (url: string, {signal, headers}: RequestInit): Promise<Response> =>
  new Promise((resolve, reject) => {
    const {readable, writable} = new TransformStream<Uint8Array>(undefined, undefined, {highWaterMark: 1000})
    const body = writable.getWriter()
    body.closed.catch(() => {})
    answers.push({
      url,
      range: new Headers(headers).get('range'),
      respond: (status = 200) => resolve(new Response(readable, {status})),
      pour: bytes => void body.write(new Uint8Array(bytes)),
      end: () => void body.close(),
      fail: () => {
        reject(new TypeError('Failed to fetch'))
        void body.abort(new TypeError('network error')).catch(() => {})
      }
    })
    signal!.addEventListener('abort', () => {
      reject(signal!.reason as Error)
      void body.abort(signal!.reason).catch(() => {})
    })
  })

let serviceWorkers: FakeServiceWorkers
let caches: FakeCaches
let persistence: () => Promise<boolean>
const FakeStorage = {persist: () => persistence()}
Object.defineProperty(globalThis, 'navigator', {
  value: {
    get serviceWorker() {
      return serviceWorkers
    },
    storage: FakeStorage
  }
})
Object.assign(globalThis, {window, document, fetch: FakeFetch, matchMedia: () => ({matches: true})})
const {storeShelf, workerAnswers} = await import('../scripts/save/store-shelf.ts')
const {TaleSaver} = await import('../scripts/save/tale-saver.ts')
const {Saving} = await import('../scripts/save/saving.ts')
const {SaveButton} = await import('../scripts/save/save-button.ts')
const {Note} = await import('../scripts/save/note.ts')

const slug = 'mouse-and-bird'
const tales: Tales = {
  [slug]: [
    {url: '/assets/tale-1.js', bytes: 860_000},
    {url: '/assets/pictures-1.bin', bytes: 860_000},
    {url: '/voice/1.mp3', bytes: 6_880_000}
  ]
}
const sentences = {
  nothing: '',
  'that it saves': phrase('taleIsBeingSaved'),
  'that it is saved': phrase('taleIsSaved'),
  'that it is cancelled': phrase('savingCancelled'),
  'that it is deleted': phrase('taleRemoved'),
  'that it did not work, on the screen': phrase('notWorked'),
  'that there is no room, on the screen': phrase('noRoom')
} as const
const actions = {save: 'saves', cancelSaving: 'cancels', saved: 'opens the note'} as const

const settled = async (): Promise<void> => {
  for (let turn = 0; turn < 30; turn++) await new Promise(resolve => setImmediate(resolve))
}
const button = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('#save')!
const press = async (): Promise<void> => {
  fireEvent.click(button())
  await settled()
}
const says = (): string => {
  const news = getByRole(document.body, 'status')
  const [name] = Object.entries(sentences).find(([, sentence]) => sentence === news.textContent) ?? [news.textContent]
  assert.equal(news.classList.contains('visually-hidden'), !name.endsWith('on the screen'), 'only a failure stands on the screen')
  return name
}
const icons = {empty: 'an arrow', saved: 'a tick'} as const
const shown = (): string => {
  const {dataset, style, title} = button()
  assert.equal(title, button().ariaLabel, 'a mouse and a screen reader get the same name')
  return dataset.state === 'loading' ? `a ring at ${style.getPropertyValue('--done')} %` : icons[dataset.state as keyof typeof icons]
}
const note = (): HTMLDialogElement => document.querySelector('dialog')!

const shelf = '/assets/offline-1.bin'
const storeList = async (list = tales, name = shelf): Promise<void> =>
  (await caches.open(name)).put('/tales.json', new Response(JSON.stringify(list)))
let saveButton: InstanceType<typeof SaveButton>
let saving: InstanceType<typeof Saving>
let held: string[]
const FakeHold = {hold: () => void held.push('stands'), release: () => void held.push('goes on')}
const savingOf = async (list: Tales, tale: string): Promise<typeof saving> => {
  const saver = new TaleSaver(new KeptTales(caches as unknown as CacheStorage), tale, list[tale]!, {storeShelf, workerAnswers})
  return new Saving(saver, await saver.isSaved())
}
const open = async (list = tales): Promise<void> => {
  document.body.innerHTML = `<div id="toggles"><button>${phrase('sound')}</button></div>`
  held = []
  saveButton = new SaveButton(document.getElementById('toggles')!, new Note(document.body), FakeHold)
  saving = await savingOf(list, slug)
  saveButton.open(saving)
}
const sendFile = async (): Promise<void> => {
  const {url, respond, pour, end} = answers.at(-1)!
  respond()
  pour(tales[slug]!.find(file => file.url === url)!.bytes)
  end()
  await settled()
}
const sendTale = async (): Promise<void> => {
  for (let file = 0; file < 3; file++) await sendFile()
}

const reach: {readonly [S in State]: () => Promise<void>} = {
  empty: () => open(),
  failed: async () => {
    await reach.loading()
    await happen.networkFails()
  },
  loading: async () => {
    await open()
    await press()
    await sendFile()
  },
  loadingWithShelf: async () => {
    await storeList()
    serviceWorkers.takePage()
    await reach.loading()
  },
  waitingForShelf: async () => {
    await reach.loading()
    await happen.lastPartArrives()
  },
  waitingForWorker: async () => {
    await reach.waitingForShelf()
    await happen.shelfIsStored()
    await settled()
  },
  saved: async () => {
    await reach.waitingForWorker()
    await happen.workerTakesPage()
    await settled()
  },
  asking: async () => {
    await reach.saved()
    await press()
  }
}

const happen: {readonly [E in Event]: () => Promise<void> | void} = {
  press,
  partArrives: async () => {
    answers.at(-1)!.respond()
    answers.at(-1)!.pour(860_000)
    await settled()
  },
  lastPartArrives: async () => {
    await sendFile()
    await sendFile()
  },
  networkFails: async () => {
    answers.at(-1)!.respond()
    answers.at(-1)!.pour(1)
    await settled()
    answers.at(-1)!.fail()
  },
  siteAnswersWithError: () => answers.at(-1)!.respond(503),
  twentySecondsPass: () => clock.tick(20_000),
  spaceEnds: async () => {
    caches.isFull = true
    await happen.lastPartArrives()
  },
  shelfIsStored: async () => {
    await storeList()
    serviceWorkers.finish('installed')
  },
  shelfFails: () => serviceWorkers.finish('redundant'),
  workerTakesPage: () => serviceWorkers.takePage(),
  close: () => void fireEvent.click(getByRole(document.body, 'button', {name: phrase('close')})),
  remove: () => void fireEvent.click(getByRole(document.body, 'button', {name: phrase('remove')}))
}

let clock: {tick: (milliseconds: number) => void}
beforeEach(context => {
  const {timers} = (context as unknown as import('node:test').TestContext).mock
  timers.enable({apis: ['setTimeout']})
  clock = timers
  answers = []
  caches = new FakeCaches()
  serviceWorkers = new FakeServiceWorkers()
  serviceWorkers.install()
  persistence = async () => true
})

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the button is ${state}`, async () => {
      await reach[state]()
      await settled()
      if (state !== 'asking') button().focus()
      await happen[event]()
      await settled()
      const paths = caches.pathsIn(`/tale/${slug}`)
      const isOpen = note()?.open ?? false
      const wholeTale = tales[slug]!.map(({url}) => url)
      assert.deepEqual(
        {
          shows: shown(),
          does: Object.entries(actions).find(([key]) => queryByRole(document.body, 'button', {name: phrase(key as Key)}) === button())?.[1],
          says: says(),
          stored: paths ? (assert.deepEqual(paths, wholeTale), 'the whole tale') : 'nothing',
          note: isOpen ? 'open' : 'shut'
        },
        cell.outcome
      )
      assert.equal(document.activeElement, isOpen ? getByRole(note(), 'button', {name: phrase('close')}) : button(), 'the focus')
    })
  }

for (const [bytes, size] of [
  [8_600_000, 8.6],
  [8_040_000, 8]
] as const)
  test(`the reader does not know how much room a tale takes: the dialog says ${size.toFixed(1)} MB`, async () => {
    await reach.saved()
    await caches.delete(shelf)
    const list = {[slug]: [{url: '/voice/1.mp3', bytes}]}
    await storeList(list)
    await open(list)
    await press()
    const note = getByRole(document.body, 'dialog', {name: phrase('taleOnDevice')})
    const megabytes = size.toLocaleString(language, {minimumFractionDigits: 1})
    assert.equal(note.querySelector('p')!.textContent, phrase('roomForTale', {megabytes}))
  })

test('the voice sounds under the dialog: the tale stands while the dialog is open, and goes on after either answer', async () => {
  await reach.asking()
  assert.deepEqual(held, ['stands'])
  await happen.close()
  await settled()
  assert.deepEqual(held, ['stands', 'goes on'])
  await press()
  await happen.remove()
  await settled()
  assert.deepEqual(held, ['stands', 'goes on', 'stands', 'goes on'])
})

test('the ring stands still for ever, or a screen reader reads each percent: it follows the bytes of a file that still loads, in silence', async () => {
  await reach.loading()
  let spoken = 0
  const hearing = new window.MutationObserver(() => spoken++)
  hearing.observe(getByRole(document.body, 'status'), {childList: true, characterData: true, subtree: true})
  await sendFile()
  answers.at(-1)!.respond()
  answers.at(-1)!.pour(3_440_000)
  await settled()
  assert.deepEqual([shown(), spoken], ['a ring at 60 %', 0])
})

test('“Saved” lies: at a start, the state comes from the store', async () => {
  await reach.saved()
  await open()
  assert.deepEqual([shown(), says(), caches.pathsIn(`/tale/${slug}`)?.length], ['a tick', 'nothing', 3])
})

for (const [name, spoil] of [
  ['a file of the tale is gone', () => caches.kept.get(`/tale/${slug}`)!.delete('/voice/1.mp3')],
  ['no worker has stored the shelf', () => caches.kept.get(shelf)!.delete('/tales.json')],
  [
    'the later of two stored shelves needs another file',
    () => storeList({[slug]: [{url: '/voice/2.mp3', bytes: 1}]}, '/assets/offline-2.bin')
  ],
  ['the stored shelf has no such tale', () => storeList({})]
] as const)
  test(`“Saved” lies: at a start, ${name}, so the tale is not saved and what is left of it goes`, async () => {
    await reach.saved()
    await spoil()
    await open()
    assert.deepEqual([shown(), caches.pathsIn(`/tale/${slug}`)], ['an arrow', undefined])
  })

test('a press on “Save” loads again what has come: after a download broke off, it asks only for the rest and saves the tale whole', async () => {
  await reach.loadingWithShelf()
  answers.at(-1)!.respond()
  answers.at(-1)!.pour(400_000)
  await settled()
  answers.at(-1)!.fail()
  await settled()
  await press()
  answers.at(-1)!.respond(206)
  answers.at(-1)!.pour(460_000)
  answers.at(-1)!.end()
  await settled()
  await sendFile()
  assert.deepEqual(
    answers.map(({url, range}) => [url, range]),
    [
      ['/assets/tale-1.js', null],
      ['/assets/pictures-1.bin', null],
      ['/assets/pictures-1.bin', 'bytes=400000-'],
      ['/voice/1.mp3', null]
    ]
  )
  const stored = await Promise.all(
    tales[slug]!.map(async ({url}) => ({url, bytes: (await (await caches.match(url))!.arrayBuffer()).byteLength}))
  )
  assert.deepEqual([shown(), stored], ['a tick', tales[slug]])
})

test('a press on “Save” is lost: a press right after a cancel saves the tale whole', async () => {
  await reach.loadingWithShelf()
  await press()
  fireEvent.click(button())
  await settled()
  await sendTale()
  assert.deepEqual([shown(), caches.pathsIn(`/tale/${slug}`)?.length], ['a tick', 3])
})

test('the app keeps a tale that the reader does not want: a cancel while the last file is being stored removes it', async () => {
  await reach.loadingWithShelf()
  await sendFile()
  const open = caches.open.bind(caches)
  caches.open = async name => {
    if (name === `/tale/${slug}`) fireEvent.click(button())
    return open(name)
  }
  await sendFile()
  assert.deepEqual([shown(), says(), caches.pathsIn(`/tale/${slug}`)], ['an arrow', 'that it is cancelled', undefined])
})

test('a press on “Save” is lost: after a cancel while the last file is being stored, the next press does not wait for the shelf', async () => {
  await reach.loading()
  await sendFile()
  const add = caches.open.bind(caches)
  caches.open = async name => {
    caches.open = add
    fireEvent.click(button())
    return add(name)
  }
  await sendFile()
  await press()
  assert.deepEqual([shown(), answers.length], ['a ring at 0 %', 4])
})

test('“Saved” lies: a cancel and a new press while the last file is being stored save the tale whole', async () => {
  await reach.loadingWithShelf()
  await sendFile()
  const add = caches.open.bind(caches)
  caches.open = async name => {
    if (name !== `/tale/${slug}`) return add(name)
    caches.open = add
    fireEvent.click(button())
    fireEvent.click(button())
    return add(name)
  }
  await sendFile()
  assert.equal(shown(), 'a ring at 0 %')
  await sendTale()
  assert.deepEqual([shown(), caches.pathsIn(`/tale/${slug}`)?.length], ['a tick', 3])
})

test('“Saved” lies after an update: a tale that the page of the next build saves waits for its worker', async () => {
  serviceWorkers.takePage()
  await storeList({[slug]: [{url: '/voice/0.mp3', bytes: 1}]}, '/assets/offline-0.bin')
  await reach.loading()
  await sendFile()
  await sendFile()
  assert.equal(shown(), 'a ring at 99 %')
  await happen.shelfIsStored()
  await settled()
  assert.equal(shown(), 'a tick')
})

test('“Saved” lies after an update: a page of the earlier build saves the files of the shelf that opens next', async () => {
  serviceWorkers.takePage()
  await storeList({[slug]: [{url: '/voice/0.mp3', bytes: 1}]}, '/assets/offline-0.bin')
  await storeList()
  await open({[slug]: [{url: '/voice/0.mp3', bytes: 1}]})
  await press()
  await sendTale()
  assert.deepEqual([shown(), answers.map(({url}) => url)], ['a tick', tales[slug]!.map(({url}) => url)])
})

test('“Saved” lies after an update: a tale that the shelf that opens next lacks is not saved', async () => {
  serviceWorkers.takePage()
  await storeList()
  await storeList({}, '/assets/offline-2.bin')
  serviceWorkers.installing = null
  await open()
  await press()
  assert.deepEqual([shown(), says(), answers.length, saving.share], ['an arrow', 'that it did not work, on the screen', 0, 0])
})

test('the app deletes a tale that the reader wants: after a tale was deleted and saved again, Escape in the dialog keeps it', async () => {
  await reach.asking()
  await happen.remove()
  await settled()
  await press()
  await sendTale()
  await press()
  note().close()
  await settled()
  assert.deepEqual([shown(), caches.pathsIn(`/tale/${slug}`)?.length], ['a tick', 3])
})

test('a press on “Save” is lost: a press right after Escape opens the dialog again, and “Delete” in it deletes the tale', async () => {
  await reach.asking()
  note().close()
  fireEvent.click(button())
  await settled()
  assert.equal(note().open, true)
  await happen.remove()
  await settled()
  assert.deepEqual([shown(), says()], ['an arrow', 'that it is deleted'])
})

const refusals = {refuses: () => Promise.resolve(false), 'fails to answer': () => Promise.reject(new Error('failed'))}
for (const [refusal, answer] of Object.entries(refusals))
  test(`a press on “Save” is lost: the browser that ${refusal} when it is asked to keep the tale saves it too`, async () => {
    let asked = 0
    persistence = () => {
      asked++
      return answer()
    }
    await open()
    assert.equal(asked, 0)
    await press()
    assert.deepEqual([asked, shown()], [1, 'a ring at 0 %'])
  })

test('“Saved” lies after the book was shut: saving goes on, and the book opened again shows how far it is and then that it is saved', async () => {
  await reach.loadingWithShelf()
  saveButton.shut()
  await happen.partArrives()
  saveButton.open(saving)
  assert.equal(shown(), 'a ring at 20 %')
  saveButton.shut()
  answers.at(-1)!.end()
  await settled()
  await sendFile()
  saveButton.open(saving)
  assert.deepEqual([shown(), says()], ['a tick', 'nothing'])
})

test('“Saved” lies: another book shows its own state and not that of the book that still loads', async () => {
  const both = {...tales, cat: [{url: '/voice/2.mp3', bytes: 1}]}
  await open(both)
  await press()
  await sendFile()
  saveButton.shut()
  saveButton.open(await savingOf(both, 'cat'))
  assert.deepEqual([shown(), says()], ['an arrow', 'nothing'])
  await sendFile()
  assert.equal(shown(), 'an arrow')
  await press()
  assert.deepEqual([shown(), saving.state], ['a ring at 0 %', 'loading'])
})

test('the reader does not see that the tale is not saved: a failure while the book was shut stands on the screen when it opens, and goes when it is shut', async () => {
  await reach.loading()
  saveButton.shut()
  await happen.networkFails()
  await settled()
  saveButton.open(saving)
  assert.deepEqual([shown(), says()], ['an arrow', 'that it did not work, on the screen'])
  saveButton.shut()
  assert.equal(says(), 'nothing')
  saveButton.open(saving)
  assert.equal(says(), 'nothing')
})

test('the app deletes a tale that the reader wants: a book that is shut takes its dialog along', async () => {
  await reach.asking()
  saveButton.shut()
  await settled()
  assert.deepEqual([note().open, saving.state], [false, 'saved'])
})
