import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Language, Phrase} from '../language.ts'
import {chooseLanguage} from '../language.ts'
import {buttonsHeight, layOutMenu, nameHeight, type Tile} from '../menu-layout.ts'
import en from '../translations/en.json' with {type: 'json'}
import ru from '../translations/ru.json' with {type: 'json'}
import {chooseVoice, type DeviceVoice} from '../voice.ts'
import {isAnythingNewAlong, isGone, isShown, ring} from './drawn-lines.ts'
import {drawThroughEverything, hearWithin, reachNextStory} from './finished-story.ts'
import {
  dense,
  distance,
  open,
  seedRandom,
  sizeOfSheet,
  voicesOfTheDevice,
  type Opening,
  type OpenPage,
  type Point,
  type Size
} from './jsdom-page.ts'

seedRandom(1)

const nameOfRussian = new Intl.DisplayNames('ru', {type: 'language'}).of('ru') as string
const toRussian = new RegExp(`^${nameOfRussian}$`, 'i')
const toEnglish = 'English'
const phrasesOf = {en, ru} as const
const firstTask = 'The roof is on fire! Draw a road to the house for the fire engine'
const thanksOfFirst = 'Thank you! You saved my house!'
const clear = 'Clean sheet, press and hold'
const titleOf = (page: OpenPage): string => page.document.title

const openActivity = async (name: string, opening?: Opening): Promise<OpenPage> => {
  const page = await open(opening)
  page.press(name)
  return page
}

test('1-1 a page opens with the menu, which names every activity on its picture and on its button', async () => {
  const page = await open()
  const buttons = ['Road', 'Scribble', 'Paint', toRussian, 'Sound', 'All drawings', clear, 'Next picture', 'All pictures']
  assert.deepEqual(
    buttons.map(name => page.button(name) !== null),
    [true, true, true, true, true, false, false, false, false]
  )
  assert.deepEqual(
    ['Road', 'Scribble', 'Paint'].filter(name => !page.canvas.texts.includes(name)),
    []
  )
})

const activities = [
  {name: 'Road', hint: /road/},
  {name: 'Scribble', hint: /^Draw a face, a house or just a scribble$/},
  {name: 'Paint', hint: /^Colour in all the white and the picture comes alive$/}
]

for (const {name, hint} of activities) {
  test(`1-2 ${name} opens in place of the menu, says what to draw, stays when the window changes its size and leads back to the menu`, async () => {
    const page = await openActivity(name)
    assert.match(page.hint ?? '', hint)
    page.resize({...sizeOfSheet, width: 990})
    assert.deepEqual(
      ['All drawings', 'Sound', clear, 'Road', 'Scribble', 'Paint', toRussian].map(each => page.button(each) !== null),
      [true, true, true, false, false, false, false]
    )
    page.press('All drawings')
    assert.equal(page.hint, null)
    assert.deepEqual(
      ['Road', 'Scribble', 'Paint', toRussian].map(each => page.button(each) !== null),
      [true, true, true, true]
    )
    assert.deepEqual(
      ['All drawings', clear, 'Road mode: Tasks', 'Next picture', 'All pictures'].filter(each => page.button(each) !== null),
      []
    )
  })
}

test('1-2 the text of scribble and of paint goes away with the first touch of the sheet', async () => {
  for (const name of ['Scribble', 'Paint']) {
    const page = await openActivity(name)
    assert.notEqual(page.hint, null, name)
    page.draw([
      {x: 40, y: 700},
      {x: 90, y: 700}
    ])
    assert.equal(page.hint, null, name)
  }
})

const leaveFor = (page: OpenPage, name: string, ms: number): void => {
  page.press('All drawings')
  page.advance(ms)
  page.press(name)
}

test('1-3 while the menu shows, a vehicle stays where it is and a story does not end, and both go on when road is opened again', async () => {
  const page = await openActivity('Road')
  drawThroughEverything(page)
  const [at, road] = [{...page.story.vehicle}, [page.story.start, page.story.target]]
  const heard = page.heard.length
  leaveFor(page, 'Road', 60_000)
  assert.deepEqual([distance(page.story.vehicle, at) < 60, page.heard.length], [true, heard])
  assert.ok(distance(at, road[1]) > 120, 'the vehicle was still on its way')

  assert.ok(hearWithin(page, thanksOfFirst), 'the thanks')
  page.advance(2000)
  leaveFor(page, 'Road', 60_000)
  assert.equal(page.story.name, 'fire')
  page.advance(2500)
  assert.equal(page.story.name, 'rubbish')
})

test('1-3 a scribble that a person leaves before it comes alive stays silent in the menu, and comes alive when scribble is opened again', async () => {
  const page = await openActivity('Scribble')
  page.draw(ring({x: 500, y: 400}, 90))
  page.press('All drawings')
  page.advance(20_000)
  assert.deepEqual(page.heard, [])
  page.press('Scribble')
  assert.ok(
    page.advanceUntil(() => page.heard.length > 0, 6100),
    'the name of the figure'
  )
})

test('1-3 the text of a story that a person leaves at once is not said in the menu', async () => {
  const page = await openActivity('Road')
  page.press('All drawings')
  page.advance(5000)
  assert.deepEqual(page.heard, [])
})

test('1-4 the language is the kept one, and otherwise Russian only when the first preferred language is Russian', () => {
  const examples: readonly (readonly [readonly string[], string | null, Language])[] = [
    [['ru'], null, 'ru'],
    [['ru-RU', 'en-US'], null, 'ru'],
    [['ru-KZ'], null, 'ru'],
    [['en-AU', 'ru-RU'], null, 'en'],
    [['de-DE', 'ru-RU'], null, 'en'],
    [['rue'], null, 'en'],
    [[], null, 'en'],
    [['en-US'], 'ru', 'ru'],
    [['ru-RU'], 'en', 'en'],
    [['ru-RU'], 'de', 'ru'],
    [['en-US'], '', 'en']
  ]
  assert.deepEqual(
    examples.map(([preferred, kept]) => [preferred, kept, chooseLanguage(preferred, kept)]),
    examples
  )
})

test('1-4 1-5 a page opens in the language that a person last chose on the device', async () => {
  const page = await open({languages: ['de-DE', 'ru-RU']})
  assert.equal(titleOf(page), en.title)
  assert.match(page.texts.find(text => text.includes('EN')) ?? '', /EN.*RU/)

  page.press(toRussian)
  assert.deepEqual([titleOf(page), page.button(ru.road) !== null, page.button(toEnglish) !== null], [ru.title, true, true])
  const again = await page.reload()
  assert.equal(titleOf(again), ru.title)

  again.press(toEnglish)
  assert.deepEqual([titleOf(again), again.button('Road') !== null, again.button(toRussian) !== null], ['Drawing for Kids', true, true])
  assert.equal(titleOf(await again.reload({languages: ['ru-RU']})), 'Drawing for Kids')
})

test('1-4 1-5 in a browser that keeps nothing the choice holds until the page is closed', async () => {
  const page = await open({languages: ['ru-RU'], refusesStorage: true})
  assert.equal(titleOf(page), ru.title)
  page.press(toEnglish)
  page.press('Scribble')
  page.press('All drawings')
  assert.deepEqual([titleOf(page), page.button('Road') !== null], ['Drawing for Kids', true])
  assert.equal(titleOf(await page.reload()), ru.title)
})

test('1-5 1-6 an activity that a person left in one language goes on in the other', async () => {
  const page = await openActivity('Scribble')
  page.draw(ring({x: 500, y: 400}, 90))
  page.advanceUntil(() => page.canvas.texts.length > 0, 6100)
  page.press('All drawings')
  page.press('Road')
  page.press('All drawings')
  page.press(toRussian)
  page.press(ru.road)
  page.advance(200)
  assert.ok(page.texts.includes(ru['story.fire.say']), 'the task of the story')
  page.press(ru.allDrawings)
  page.press(ru.scribble)
  page.advance(200)
  assert.deepEqual(
    page.canvas.texts.filter(text => lettersOfOtherLanguage.ru.test(text)),
    []
  )
})

const lettersOfOtherLanguage = {en: /\p{Script=Cyrillic}/u, ru: /\p{Script=Latin}/u}
const languageButton = /^(English|EN \/ RU)$/

for (const language of ['en', 'ru'] as const) {
  test(`1-6 the title, the texts, the names of the controls and the voice are all in the language of the page: ${language}`, async () => {
    const phrases = phrasesOf[language]
    const page = await open({languages: [language]})
    const met: string[] = []
    const look = (): void => {
      page.advance(200)
      met.push(...page.texts, ...page.names, page.sheetName ?? '')
    }
    const expectNamed = (...keys: Phrase[]): void =>
      assert.deepEqual(
        keys.filter(key => page.button(phrases[key]) === null),
        []
      )

    assert.deepEqual([page.document.documentElement.lang, titleOf(page), page.sheetName], [language, phrases.title, phrases.canvas])
    expectNamed('road', 'scribble', 'paint', 'sound')
    look()
    page.press(phrases.road)
    page.advance(1000)
    expectNamed('allDrawings', 'sound', 'clear')
    look()
    page.press(`${phrases.roadMode}: ${phrases.tasks}`)
    look()
    page.press(phrases.allDrawings)
    page.press(phrases.scribble)
    look()
    page.press(phrases.allDrawings)
    page.press(phrases.paint)
    expectNamed('nextPicture', 'allPictures')
    look()
    page.press(phrases.allPictures)
    look()

    met.push(...page.heard)
    assert.ok(page.heard.length > 0, 'the page has said something aloud')
    assert.deepEqual(
      [...new Set(met)].filter(text => lettersOfOtherLanguage[language].test(text) && !languageButton.test(text) && !toRussian.test(text)),
      []
    )
  })
}

test('1-6 every text exists in both languages, in the letters of its language and with the same place for a name', () => {
  assert.deepEqual(Object.keys(ru).sort(), Object.keys(en).sort())
  const hasName = (text: string): boolean => text.includes('{name}')
  const phrases = (Object.keys(en) as Phrase[]).map(key => ({key, english: en[key], russian: ru[key]}))
  assert.deepEqual(
    phrases.filter(({english}) => english.trim() === '' || lettersOfOtherLanguage.en.test(english)),
    []
  )
  assert.deepEqual(
    phrases.filter(({russian}) => !/\p{Script=Cyrillic}/u.test(russian) || /[a-z]/i.test(russian.replace('{name}', ''))),
    []
  )
  assert.deepEqual(
    phrases.filter(({english, russian}) => hasName(english) !== hasName(russian)),
    []
  )
})

const voice = (name: string, lang: string, isDefault = false): DeviceVoice => ({name, lang, default: isDefault})
const madeForFun = [
  ...['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Fred', 'Good News', 'Jester', 'Junior', 'Kathy', 'Organ'],
  ...['Ralph', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox']
].map(name => voice(name, 'en-US'))
const madeForFunInTwoRegions = ['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley'].flatMap(name => [
  voice(`${name} (English (UK))`, 'en-GB'),
  voice(`${name} (English (US))`, 'en-US')
])
const samantha = voice('Samantha', 'en-US', true)
const milena = voice('Milena', 'ru-RU')
const voicesOfMac = [
  ...madeForFun,
  ...madeForFunInTwoRegions,
  voice('Daniel', 'en-GB'),
  voice('Karen', 'en-AU'),
  milena,
  voice('Moira', 'en-IE'),
  voice('Rishi', 'en-IN'),
  samantha,
  voice('Tessa', 'en-ZA')
]
const notDefault = (voices: readonly DeviceVoice[]): DeviceVoice[] => voices.map(each => ({...each, default: false}))
const onlyFun = [...madeForFun.slice(0, 1)]

test('1-7 the voice is of the language of the page and the best that the device has', () => {
  const examples: readonly (readonly [string, readonly DeviceVoice[], Language, readonly string[], string | null])[] = [
    ['the default voice', voicesOfMac, 'en', ['en-US'], 'Samantha'],
    ['Australia', voicesOfMac, 'en', ['en-AU'], 'Karen'],
    ['the United Kingdom', voicesOfMac, 'en', ['en-GB'], 'Daniel'],
    ['Ireland', voicesOfMac, 'en', ['en-IE'], 'Moira'],
    ['India', voicesOfMac, 'en', ['en-IN'], 'Rishi'],
    ['South Africa', voicesOfMac, 'en', ['en-ZA'], 'Tessa'],
    ['a region without a voice', voicesOfMac, 'en', ['en-NZ'], 'Samantha'],
    ['no region', voicesOfMac, 'en', ['en'], 'Samantha'],
    ['a region of another language', voicesOfMac, 'en', ['de-AU'], 'Samantha'],
    ['the first English one with a region', voicesOfMac, 'en', ['ru-RU', 'en', 'en-AU', 'en-GB'], 'Karen'],
    ['a Mac whose default voice is Russian', notDefault(voicesOfMac), 'en', ['ru-RU', 'en-US'], 'Samantha'],
    ['the only voice, made for fun', onlyFun, 'en', ['en-US'], 'Albert'],
    ['a premium voice of another region', [...voicesOfMac, voice('Ava (Premium)', 'en-US')], 'en', ['en-AU'], 'Ava (Premium)'],
    ['an enhanced voice', [...voicesOfMac, voice('Zoe (Enhanced)', 'en-US')], 'en', ['en-US'], 'Zoe (Enhanced)'],
    ['Milena', voicesOfMac, 'ru', ['ru-RU'], 'Milena'],
    ['Milena before the default voice', [voice('Yuri', 'ru-RU', true), milena], 'ru', ['ru-RU'], 'Milena'],
    [
      'the long name of Milena',
      [voice('Yuri', 'ru-RU', true), voice('Milena (Russian (Russia))', 'ru-RU')],
      'ru',
      ['ru'],
      'Milena (Russian (Russia))'
    ],
    ['an enhanced voice before Milena', [milena, voice('Katya (Enhanced)', 'ru-RU')], 'ru', ['ru-RU'], 'Katya (Enhanced)'],
    [
      'an enhanced voice with a Russian name',
      [milena, voice(`Katya (${ru.enhancedVoice})`, 'ru-RU')],
      'ru',
      ['ru-RU'],
      `Katya (${ru.enhancedVoice})`
    ],
    ['Milena with a Russian name', [voice('Yuri', 'ru-RU', true), voice(ru.milena, 'ru-RU')], 'ru', ['ru-RU'], ru.milena],
    ['a language written with an underscore', [samantha, voice('Russian Russia', 'ru_RU')], 'ru', ['ru-RU'], 'Russian Russia'],
    ['no voice of the language', [samantha], 'ru', ['ru-RU'], null],
    ['no voice at all', [], 'en', ['en-US'], null]
  ]
  assert.deepEqual(
    examples.map(([example, voices, language, preferred]) => [example, chooseVoice(voices, language, preferred)?.name ?? null]),
    examples.map(([example, , , , name]) => [example, name])
  )
})

test('1-7 the page speaks in the voice of its language, also when the browser gives its voices only later', async () => {
  for (const [language, name, isTold] of [
    ['en', 'Samantha', true],
    ['ru', 'Milena', false]
  ] as const) {
    const page = await open({languages: [language], voices: []})
    page.speech.give(voicesOfTheDevice, isTold)
    page.press(phrasesOf[language].road)
    page.advance(2000)
    assert.deepEqual(page.speech.heard.map(each => each.voice).slice(0, 1), [name])
  }
})

test('1-7 without a voice of its language the page plays a row of short tones in place of the text', async () => {
  const tonesOf = async (opening: Opening): Promise<{heard: string[]; tones: OpenPage['tones']}> => {
    const page = await openActivity(ru.road, opening)
    page.advance(2000)
    return {heard: page.heard, tones: page.tones}
  }
  const spoken = await tonesOf({languages: ['ru-RU']})
  const played = await tonesOf({languages: ['ru-RU'], voices: [samantha]})
  assert.deepEqual([spoken.heard.length, played.heard.length], [1, 0])
  assert.ok(new Set(played.tones.map(({from}) => from)).size >= new Set(spoken.tones.map(({from}) => from)).size + 2)
  assert.deepEqual(
    played.tones.filter(({from, to}) => to - from > 1),
    []
  )
})

test('1-14 a new text cuts off the one before it', async () => {
  const page = await openActivity('Road', {msPerLetter: 10_000})
  drawThroughEverything(page)
  assert.ok(hearWithin(page, thanksOfFirst), 'the thanks')
  assert.equal(page.speech.saying, thanksOfFirst)
})

test('1-14 the page says the name of a creature unless it began another text less than 1.1 seconds before', async () => {
  const met = []
  for (const betweenMs of [1000, 1200]) {
    const page = await openActivity('Scribble')
    const middle = {x: 500, y: 400}
    page.draw(ring(middle, 90))
    page.advanceUntil(() => page.heard.length > 0, 8000)
    page.advance(2000)
    page.draw([middle])
    page.advance(betweenMs - 100)
    page.draw([middle])
    page.advance(1000)
    met.push({betweenMs, heard: page.heard.length})
  }
  assert.deepEqual(met, [
    {betweenMs: 1000, heard: 2},
    {betweenMs: 1200, heard: 3}
  ])
})

test('1-8 the sound is on when the page opens, and its button stops the voice, keeps the page silent and brings the voice back', async () => {
  const pressed = (page: OpenPage): string | null | undefined => page.button('Sound')?.getAttribute('aria-pressed')
  const page = await openActivity('Road')
  page.advanceUntil(() => page.speech.saying === firstTask, 2000)
  assert.deepEqual([pressed(page), page.speech.saying], ['true', firstTask])

  page.press('Sound')
  assert.deepEqual([pressed(page), page.speech.saying], ['false', null])
  const [heard, tones] = [page.heard.length, page.tones.length]
  drawThroughEverything(page)
  assert.ok(reachNextStory(page), 'the next story has come')
  page.advance(2000)
  assert.deepEqual([page.heard.length, page.tones.length], [heard, tones])
  assert.equal(pressed(await page.reload()), 'true')

  page.press('Sound')
  assert.equal(pressed(page), 'true')
  drawThroughEverything(page)
  assert.ok(hearWithin(page, 'Yum! It is so clean now!'), 'the thanks of the rubbish')
})

test('1-8 the button silences a text that the page is about to say', async () => {
  const met = []
  for (let waitedMs = 50; waitedMs <= 1000; waitedMs += 50) {
    const page = await openActivity('Road')
    page.advance(waitedMs)
    const heard = page.heard.length
    page.press('Sound')
    page.advance(2000)
    met.push(page.heard.length - heard)
  }
  assert.deepEqual([...new Set(met)], [0])
})

test('1-5 a change of the language stops a text that the page is saying', async () => {
  const page = await openActivity('Road', {msPerLetter: 10_000})
  page.advance(2000)
  page.press('All drawings')
  assert.equal(page.speech.saying, firstTask)
  page.press(toRussian)
  assert.equal(page.speech.saying, null)
})

const lowLine: readonly Point[] = [
  {x: 200, y: 700},
  {x: 800, y: 700}
]

test('1-9 the sheet is cleared once a person has held the button for 0.72 seconds, and at once by a press of the keyboard', async () => {
  const examples = [
    {how: 'held for 0.7 seconds', press: (page: OpenPage) => page.hold(clear, 700), isCleared: false},
    {how: 'held for 0.74 seconds', press: (page: OpenPage) => page.hold(clear, 740), isCleared: true},
    {how: 'taken from the person by the system', press: (page: OpenPage) => page.hold(clear, 500, 'pointercancel'), isCleared: false},
    {how: 'pressed by keyboard', press: (page: OpenPage) => page.pressByKeyboard(clear), isCleared: true}
  ]
  const met = []
  for (const {how, press} of examples) {
    const page = await openActivity('Scribble')
    page.draw(lowLine)
    assert.ok(isShown(page, lowLine), 'the line')
    press(page)
    page.advance(500)
    met.push({how, isCleared: isGone(page, lowLine)})
  }
  assert.deepEqual(
    met,
    examples.map(({how, isCleared}) => ({how, isCleared}))
  )
})

const edge = {top: {x: 25, y: 150}, middle: {x: 25, y: 430}, bottom: {x: 25, y: 710}}
const secondHalf = [edge.middle, edge.bottom]

test('1-9 a press of the button that a person still holds clears nothing after a return to the menu', async () => {
  const page = await openActivity('Scribble')
  page.draw(lowLine)
  page.hold(clear, 100, 'none')
  page.press('All drawings')
  page.press('Scribble')
  page.advance(1000)
  assert.ok(isShown(page, lowLine))
})

test('1-9 clearing one activity leaves the others as they are', async () => {
  const page = await openActivity('Paint')
  const before = page.canvas.marksAlong(dense(secondHalf))
  page.draw(secondHalf)
  page.press('All drawings')
  page.press('Scribble')
  page.draw(lowLine)
  page.hold(clear, 800)
  page.press('All drawings')
  page.press('Paint')
  assert.ok(isAnythingNewAlong(page, secondHalf, before), 'the grass of paint')
})

test('1-10 two fingers that draw at the same time draw a line each', async () => {
  const page = await openActivity('Scribble')
  const lines = [200, 700].map(y => [
    {x: 150, y},
    {x: 850, y}
  ])
  const fingers = lines.map(([from], index) => page.finger(from, {pointerId: index + 1}))
  for (const x of [325, 500, 675, 850]) fingers.forEach((finger, index) => finger.move([{x, y: lines[index][0].y}]))
  assert.deepEqual(
    lines.map(line => isShown(page, line)),
    [true, true]
  )
  assert.equal(
    page.canvas.shareFollowed([
      {x: 325, y: 450},
      {x: 500, y: 450},
      {x: 675, y: 450}
    ]),
    0
  )
  fingers.forEach(finger => finger.lift())
})

for (const activity of ['Road', 'Scribble', 'Paint']) {
  test(`1-10 a touch of the sheet of ${activity} draws, and one that spreads wider than 95 pixels, such as a palm that lands, draws nothing`, async () => {
    const met = []
    for (const spreadsTo of [40, 200]) {
      const page = await openActivity(activity)
      page.hold(clear, 800)
      if (activity === 'Paint') listAndBack(page)
      page.advance(500)
      const place = {x: 25, y: 300}
      const before = page.canvas.marksNear(place, 60)
      const touch = {pointerId: 1, width: 40}
      const hand = page.finger(place, touch)
      touch.width = spreadsTo
      hand.move([{x: 27, y: 301}])
      hand.lift()
      page.advance(1000)
      met.push({spreadsTo, isDrawn: page.canvas.marksNear(place, 60) > before})
    }
    assert.deepEqual(met, [
      {spreadsTo: 40, isDrawn: true},
      {spreadsTo: 200, isDrawn: false}
    ])
  })
}

test('1-10 a touch 95 pixels wide draws, and a wider one, such as a palm, draws nothing', async () => {
  const met = []
  for (const width of [95, 96]) {
    const page = await openActivity('Scribble')
    page.draw(lowLine, {pointerId: 1, width})
    met.push(isShown(page, lowLine))
  }
  assert.deepEqual(met, [true, false])
})

const menuAndBack = (page: OpenPage): void => {
  page.press('All drawings')
  page.press('Scribble')
}
const listAndBack = (page: OpenPage): void => {
  page.press('All pictures')
  page.press('fish')
}
const endingsOfLine: readonly (readonly [string, string, (page: OpenPage) => void])[] = [
  ['the menu', 'Scribble', menuAndBack],
  ['clearing', 'Scribble', page => page.hold(clear, 800)],
  ['another size of the window', 'Scribble', page => page.resize({...sizeOfSheet, width: 990})],
  ['the other mode of road', 'Road', page => page.press('Road mode: Tasks')],
  ['the next picture', 'Paint', page => page.press('Next picture')],
  ['the list of pictures', 'Paint', listAndBack]
]

for (const [ending, activity, end] of endingsOfLine) {
  test(`1-10 a line under a finger ends with ${ending}, and the finger draws again once it touches the sheet anew`, async () => {
    const page = await openActivity(activity)
    const finger = page.finger(edge.top)
    finger.move([edge.middle])
    end(page)
    const before = page.canvas.marksAlong(dense(secondHalf))
    finger.move([edge.bottom])
    finger.lift()
    assert.equal(isAnythingNewAlong(page, secondHalf, before), false)
    page.draw(secondHalf)
    assert.equal(isAnythingNewAlong(page, secondHalf, before), true)
  })
}

test('1-10 a line that a person still draws when the next story comes ends, and is no road of the next story', async () => {
  const page = await openActivity('Road')
  drawThroughEverything(page)
  hearWithin(page, thanksOfFirst)
  const finger = page.finger(edge.top)
  finger.move([edge.middle])
  assert.ok(reachNextStory(page), 'the next story')
  const {x, y} = page.story.vehicle
  finger.move([page.story.target, {x, y}])
  finger.lift()
  page.advance(5000)
  assert.deepEqual(page.story.vehicle, {x, y})
})

const sides = [320, 321, 375, 414, 568, 667, 768, 834, 1024, 1194, 1366, 1920, 2560]
const windows = sides.flatMap(width => sides.map(height => ({width, height})))

const largestSize = ({width, height}: Size): number =>
  Math.max(...[1, 2, 3].map(rows => Math.min(width / Math.ceil(3 / rows), (height - buttonsHeight) / rows - nameHeight)))

const isWhole = ({x, y, size}: Tile, {width, height}: Size): boolean =>
  size >= largestSize({width, height}) * 0.75 && x >= 0 && x + size <= width && y >= buttonsHeight && y + size + nameHeight <= height

const isCovering = (one: Tile, other: Tile): boolean =>
  one.x < other.x + other.size &&
  other.x < one.x + one.size &&
  one.y < other.y + other.size + nameHeight &&
  other.y < one.y + one.size + nameHeight

test('1-11 in every window from 320 by 320 the menu shows the three pictures and their names whole, large and apart', () => {
  const wrong = windows.filter(window => {
    const tiles = layOutMenu(3, window.width, window.height)
    const isEveryWhole = tiles.length === 3 && tiles.every(tile => isWhole(tile, window))
    return !isEveryWhole || tiles.some((tile, index) => tiles.slice(index + 1).some(other => isCovering(tile, other)))
  })
  assert.deepEqual(wrong, [])
})

const longestStill = async (opening: Opening): Promise<{share: number; pictures: number}> => {
  const page = await open(opening)
  const times = new Map<string, number>()
  for (let frame = 0; frame < 200; frame += 1) {
    page.advance(50)
    times.set(page.picture, (times.get(page.picture) ?? 0) + 1)
  }
  const isDrawn = page.canvas.marks.length > 0
  return {share: isDrawn ? Math.max(...times.values()) / 200 : NaN, pictures: times.size}
}

test('1-1 1-12 the pictures of the menu move, and stay still apart from blinking when the browser asks for reduced motion', async () => {
  const moving = await longestStill({})
  const still = await longestStill({reducedMotion: true})
  assert.ok(moving.share < 0.1, `the pictures move: ${JSON.stringify(moving)}`)
  assert.ok(still.share > 0.5 && still.pictures > 1, `the pictures stay still and blink: ${JSON.stringify(still)}`)
})
