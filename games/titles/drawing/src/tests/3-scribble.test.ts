import assert from 'node:assert/strict'
import {test} from 'node:test'
import {figure as figureTable, monster as table, type FigureOutcome, type Outcome} from './3-scribble.states.ts'
import {isShown, ring} from './drawn-lines.ts'
import {dense, open, seedRandom, towards, type OpenPage, type Point} from './jsdom-page.ts'

seedRandom(4)

const middle = {x: 500, y: 400}
const clear = 'Clean sheet, press and hold'
const secondsToAliveMs = 6100

const openScribble = async (): Promise<OpenPage> => {
  const page = await open()
  page.press('Scribble')
  return page
}

const stroke = (...corners: readonly (readonly [number, number])[]): Point[] => corners.map(([x, y]) => ({x, y}))
const isAlive = (page: OpenPage): boolean => page.figures.length > 0 && page.figures.every(({name}) => name !== null)
const waitUntilAlive = (page: OpenPage): boolean => page.advanceUntil(() => isAlive(page), secondsToAliveMs)
const denseScribble = Array.from({length: 40}, (_, turn) => ({x: turn % 2 ? 590 : 410, y: 320 + turn * 4}))

test('3-1 scribble opens with two example figures, which go away with the first line, and has none after clearing', async () => {
  const page = await openScribble()
  page.advance(2000)
  assert.deepEqual([page.figures.length, page.heard], [2, ['A face with ears!']])
  page.draw(ring(middle, 90))
  page.advance(1000)
  assert.deepEqual(
    page.figures.map(({x, y}) => [Math.round(x / 50) * 50, Math.round(y / 50) * 50]),
    [[middle.x, middle.y]]
  )
  page.hold(clear, 800)
  assert.deepEqual(page.figures, [])
})

test('3-2 a drawing comes alive within 6 seconds with its name shown and said, and the line of the person stays in it', async () => {
  const drawings = [
    ring(middle, 90),
    denseScribble,
    stroke([200, 400], [800, 420]),
    stroke([400, 300], [600, 300], [600, 500], [400, 500], [400, 300])
  ]
  for (const drawing of drawings) {
    const page = await openScribble()
    page.hold(clear, 800)
    page.draw(drawing)
    assert.ok(waitUntilAlive(page), 'alive')
    page.advance(1000)
    const [shown, ...others] = page.canvas.texts
    assert.deepEqual([page.heard.length, page.heard[0].endsWith(`${shown}!`), others, page.figures[0].lines], [1, true, [], 1])
  }
})

test('3-2 lines that make up no closed shape come alive each on its own', async () => {
  const page = await openScribble()
  page.draw(stroke([150, 250], [300, 180], [450, 260]))
  page.draw(stroke([550, 600], [700, 520], [850, 610]))
  assert.ok(waitUntilAlive(page), 'alive')
  assert.equal(page.figures.length, 2)
})

const drawMonster = (page: OpenPage): void => {
  page.draw(ring({x: 160, y: 300}, 60))
  waitUntilAlive(page)
  page.advance(2000)
  page.draw(ring(middle, 100))
  page.advanceUntil(() => page.figures.at(-1)?.isMonster ?? false, secondsToAliveMs)
}

const face = [ring(middle, 110), ring({x: 460, y: 375}, 14), ring({x: 540, y: 375}, 14), stroke([455, 440], [500, 465], [545, 440])]
const house = [stroke([400, 400], [400, 540], [600, 540], [600, 400], [400, 400]), stroke([385, 400], [500, 300], [615, 400])]
const chimney = stroke([560, 350], [560, 290], [590, 290], [590, 375])

test('3-3 the page says what it sees 1.7 seconds after the last line, and speaks again only when it has something else to say', async () => {
  const page = await openScribble()
  house.forEach(line => page.draw(line))
  page.advance(1300)
  assert.deepEqual(page.heard, [])
  page.advance(700)
  assert.deepEqual(page.heard, ['A little house!'])
  page.draw(stroke([470, 540], [470, 470], [520, 470], [520, 540]))
  page.advance(4000)
  assert.deepEqual(page.heard, ['A little house!'])
  page.draw(chimney)
  page.advance(4000)
  assert.deepEqual(page.heard, ['A little house!', 'A little house with a chimney!'])
  assert.ok(isShown(page, house[1]), 'the roof')
})

test('3-3 a face that a person draws slowly, line by line, stays one drawing', async () => {
  const page = await openScribble()
  for (const line of face) {
    page.draw(line)
    page.advance(1500)
  }
  page.advance(3000)
  assert.deepEqual([page.heard.at(-1), page.figures.length], ['Hello! What a funny face!', 1])
})

const moved = (lines: readonly Point[][], right: number, down = 0): Point[][] =>
  lines.map(line => line.map(({x, y}) => ({x: x + right, y: y + down})))
const drawInTurn = (page: OpenPage, lines: readonly Point[][]): void => {
  for (const line of lines) {
    page.draw(line)
    page.advance(1000)
  }
}
const neighbours: readonly (readonly [string, readonly Point[][], string])[] = [
  ['a face beside a face', [...moved(face, -140), ...moved(face, 120)], 'Hello! What a funny face!'],
  ['a house beside a house', [...moved(house, -140), ...moved(house, 120)], 'A little house!']
]

for (const [drawing, lines, text] of neighbours) {
  test(`3-3 the page sees ${drawing} as two`, async () => {
    const page = await openScribble()
    drawInTurn(page, lines)
    page.advance(4000)
    assert.deepEqual(
      [page.heard, page.figures.map(figure => figure.lines)],
      [
        [text, text],
        [lines.length / 2, lines.length / 2]
      ]
    )
  })
}

const besideFace: readonly (readonly [string, (size: number) => Point[], number, number])[] = [
  ['by its size', size => ring({x: 670, y: 400}, size), 63, 57],
  ['by its place to the side', size => ring({x: 500 + size, y: 400}, 80), 165, 155],
  ['by its place above or below', size => ring({x: 690, y: 400 - size}, 80), 109, 117],
  ['under the face, by its place', size => ring({x: 500, y: 400 + size}, 80), 104, 96]
]
const bigFace = [ring(middle, 100), ring({x: 460, y: 375}, 14), ring({x: 540, y: 375}, 14), stroke([455, 440], [500, 465], [545, 440])]

for (const [limit, draw, own, detail] of besideFace) {
  test(`3-3 a ring beside a face is a figure of its own ${limit}: at ${own}, not at ${detail}`, async () => {
    const met = []
    for (const size of [own, detail]) {
      const page = await openScribble()
      drawInTurn(page, [...bigFace, draw(size)])
      met.push(page.figures.map(({lines}) => lines))
    }
    assert.deepEqual(met, [[4, 1], [5]])
  })
}

const boxOf = (left: number, top: number, wide: number, high: number): Point[] =>
  stroke([left, top], [left + wide, top], [left + wide, top + high], [left, top + high], [left, top])
const body = boxOf(280, 360, 240, 110)
const wheels = [ring({x: 330, y: 480}, 35), ring({x: 470, y: 480}, 35)]

const belongings: readonly (readonly [string, readonly Point[][], readonly number[]])[] = [
  ['a big ring beside a car is a figure of its own', [body, ...wheels, ring({x: 640, y: 420}, 85)], [3, 1]],
  ['a box beside one that is nothing yet is a part of its drawing', [boxOf(400, 300, 200, 200), boxOf(600, 320, 130, 180)], [2]],
  ['a box under a house is a part of its drawing', [...house, boxOf(390, 545, 220, 160)], [3]],
  ['a long line under a face is a part of its drawing', [...moved(face, 0, -180), stroke([500, 335], [500, 560])], [5]]
]

for (const [rule, lines, figures] of belongings) {
  test(`3-3 ${rule}`, async () => {
    const page = await openScribble()
    drawInTurn(page, lines)
    assert.deepEqual(
      page.figures.map(figure => figure.lines),
      figures
    )
  })
}

const inShortLines = (line: readonly Point[], step: number): Point[][] => {
  const points = dense(line)
  return Array.from({length: Math.ceil((points.length - 1) / step)}, (_, count) => points.slice(count * step, (count + 1) * step + 1))
}

test('3-3 the page sees a house whose roof a person draws in eight short lines', async () => {
  const page = await openScribble()
  const [walls, roof] = house
  drawInTurn(page, [walls, ...inShortLines(roof, 4)])
  page.advance(4000)
  assert.deepEqual([page.heard, page.figures.length], [['A little house!'], 1])
})

test('3-3 a bigger ring under a face leaves the face as it is', async () => {
  const page = await openScribble()
  drawInTurn(page, [...moved(face, 0, -150), ring({x: 500, y: 490}, 125)])
  page.advance(4000)
  assert.deepEqual([page.heard[0], page.figures.map(({lines}) => lines)], ['Hello! What a funny face!', [face.length, 1]])
  assert.ok(!page.heard.some(text => text.includes('house')))
})

test('3-4 a tap on a face with a mouth changes its colours and adds no dot', async () => {
  const page = await openScribble()
  face.forEach(line => page.draw(line))
  page.advance(6000)
  const before = page.canvas.colours
  page.advance(3000)
  assert.equal(page.canvas.colours, before)
  page.draw([middle])
  page.advance(3000)
  assert.notEqual(page.canvas.colours, before)
  assert.deepEqual(
    page.figures.map(({lines}) => lines),
    [face.length]
  )
})

const farAway = stroke([850, 600], [950, 700])
const enterFigure: Record<keyof typeof figureTable, (page: OpenPage) => void> = {
  waiting: page => page.draw(ring(middle, 90)),
  shapeWithDetail: page => {
    page.draw(ring(middle, 90))
    page.draw(stroke([470, 370], [505, 366]))
    page.advance(8000)
  },
  recognised: page => {
    house.forEach(line => page.draw(line))
    page.advance(3000)
  },
  creature: page => {
    page.draw(ring(middle, 90))
    waitUntilAlive(page)
    page.advance(2000)
  },
  denseCreature: page => {
    page.draw(denseScribble)
    waitUntilAlive(page)
    page.advance(2000)
  }
}
const happenToFigure: Record<keyof (typeof figureTable)['creature'], (page: OpenPage, inside: Point) => void> = {
  smallLineInside: (page, {x, y}) => page.draw(stroke([x - 15, y], [x + 20, y + 4])),
  lineFarAway: page => page.draw(farAway),
  tap: (page, inside) => page.draw([inside]),
  tenSecondsPass: page => page.advance(2000),
  clearing: page => page.hold(clear, 800)
}
const whatIs = (page: OpenPage, before: string | null): FigureOutcome['is'] => {
  if (page.figures.length === 0) return 'gone'
  const {name} = page.figures[0]
  if (name === null) return 'a drawing'
  return before === null || name === before ? 'a creature' : 'another creature'
}

for (const [state, events] of Object.entries(figureTable) as [keyof typeof figureTable, (typeof figureTable)['creature']][]) {
  for (const [event, {ids, outcome}] of Object.entries(events) as [
    keyof typeof happenToFigure,
    (typeof figureTable)['creature']['tap']
  ][]) {
    test(`${ids.join(' ')} a figure, ${state}, ${event}: it is ${outcome.is}`, async () => {
      const page = await openScribble()
      page.hold(clear, 800)
      enterFigure[state](page)
      const [before] = page.figures
      const {length} = page.heard
      happenToFigure[event](page, state === 'recognised' ? {x: 500, y: 470} : middle)
      page.advance(1000)
      const said = page.heard.slice(length)
      const shown = page.canvas.texts.map(name => `${name}!`)
      page.advance(7000)
      const is = whatIs(page, before.name)
      const [after] = page.figures
      const newFigures = is === 'gone' ? 0 : page.figures.length - 1
      assert.deepEqual({is, newLines: (after?.lines ?? before.lines) - before.lines, newFigures}, outcome)
      if (is === 'another creature') assert.deepEqual([said.length, said], [1, shown])
    })
  }
}

test('3-7 a line that a person adds at the edge of a creature soon after drawing it turns it back into the drawing', async () => {
  const square = stroke([420, 320], [580, 320], [580, 480], [420, 480], [420, 320])
  const met = []
  for (const [shape, line, ms] of [
    ['round', ring(middle, 90), 5700],
    ['round', ring(middle, 90), 5900],
    ['with corners', square, 13_700],
    ['with corners', square, 13_900]
  ] as const) {
    const page = await openScribble()
    page.hold(clear, 800)
    page.draw(line)
    page.advance(ms)
    const wasAlive = isAlive(page)
    page.draw(stroke([500, shape === 'round' ? 312 : 322], [502, 270]))
    met.push({shape, ms, wasAlive, isJoined: page.figures[0].lines === 2})
  }
  assert.deepEqual(met, [
    {shape: 'round', ms: 5700, wasAlive: true, isJoined: true},
    {shape: 'round', ms: 5900, wasAlive: true, isJoined: false},
    {shape: 'with corners', ms: 13_700, wasAlive: true, isJoined: true},
    {shape: 'with corners', ms: 13_900, wasAlive: true, isJoined: false}
  ])
})

const partsOfMonster = [
  [[{x: 465, y: 380}], [{x: 535, y: 380}]],
  [stroke([460, 490], [455, 560]), stroke([540, 490], [545, 560])],
  [stroke([460, 430], [500, 455], [540, 430])],
  [stroke([460, 310], [450, 255]), stroke([500, 300], [500, 245]), stroke([540, 310], [550, 255])],
  [ring({x: 700, y: 260}, 35)]
]
const asks = ['Where are my eyes?', 'Where are my legs?', 'Where is my smile?', 'Where is my hair?', 'I want a balloon!']
const thanks = ['Hooray, I can see!', "Hooray, legs! Let's run!", 'Hee hee hee!', 'What a hairdo!', 'A balloon! Thank you!']
const isAsking = (page: OpenPage, wish: number): boolean => page.heard.at(-1)?.endsWith(asks[wish]) ?? false
const waitForWish = (page: OpenPage, wish: number): boolean => page.advanceUntil(() => isAsking(page, wish), 8000)

test('3-5 3-8 the second scribble becomes a monster that asks for five things one after another and thanks for each', async () => {
  const page = await openScribble()
  drawMonster(page)
  const {length} = page.heard
  partsOfMonster.forEach((lines, wish) => {
    assert.ok(waitForWish(page, wish), asks[wish])
    lines.forEach(line => page.draw(line))
    page.advanceUntil(() => page.heard.at(-1) === thanks[wish], 1000)
  })
  page.advance(5000)
  const heard = page.heard.slice(length).filter(text => !/^I'm /.test(text) || /eyes/.test(text))
  assert.match(heard[0], /^I'm \S+! Where are my eyes\?$/)
  assert.match(heard.at(-1) ?? '', /^Thank you! I'm the most beautiful \S+!$/)
  assert.deepEqual(heard.slice(1, -1), [thanks[0], ...asks.slice(1).flatMap((ask, index) => [ask, thanks[index + 1]])])
  assert.equal(page.figures.length, 2)
})

const giveAll = (page: OpenPage, wishes: number): void =>
  partsOfMonster.slice(0, wishes).forEach((lines, wish) => {
    waitForWish(page, wish)
    lines.forEach(line => page.draw(line))
    page.advanceUntil(() => page.heard.at(-1) === thanks[wish], 1000)
  })

const enter: Record<keyof typeof table, (page: OpenPage) => void> = {
  asking: page => {
    giveAll(page, 1)
    waitForWish(page, 1)
  },
  betweenWishes: page => giveAll(page, 1),
  content: page => {
    giveAll(page, 5)
    page.advance(5000)
  },
  gaveUp: page => {
    giveAll(page, 1)
    page.draw(stroke([60, 560], [160, 660]))
    page.advance(8000)
  }
}

const happen: Record<keyof (typeof table)['asking'], (page: OpenPage) => void> = {
  twoLinesOfTheWish: page => {
    partsOfMonster[1].forEach(line => page.draw(line))
    page.advance(8000)
  },
  lineFarAway: page => {
    page.draw(farAway)
    page.advance(8000)
  },
  tap: page => {
    page.draw([middle])
    page.advance(4000)
  },
  aMinutePasses: page => page.advance(60_000),
  windowHidesAPart: page => {
    page.resize({width: middle.x + 50, height: 760})
    page.advance(30_000)
  },
  clearing: page => {
    page.hold(clear, 800)
    page.advance(8000)
  }
}

const saidByMonster = (texts: readonly string[], asked: number): Outcome['says'] =>
  texts.flatMap(text => {
    if (/^I'm \S+!$/.test(text)) return ['its name']
    if (thanks.includes(text)) return ['thanks']
    if (text === asks[asked]) return ['its wish']
    return asks.includes(text) ? ['the next wish'] : []
  })

for (const [state, events] of Object.entries(table) as [keyof typeof table, (typeof table)['asking']][]) {
  for (const [event, {ids, outcome}] of Object.entries(events) as [keyof typeof happen, (typeof table)['asking']['tap']][]) {
    test(`${ids.join(' ')} the monster, ${state}, ${event}: says ${outcome.says.join(', ') || 'nothing'}`, async () => {
      const page = await openScribble()
      drawMonster(page)
      enter[state](page)
      const [heard, figures] = [page.heard.length, page.figures.length]
      happen[event](page)
      assert.deepEqual(
        {
          says: saidByMonster(page.heard.slice(heard), state === 'asking' ? 1 : -1),
          figures: page.figures.length,
          isThere: page.figures.some(({isMonster}) => isMonster)
        },
        {says: outcome.says, figures: outcome.isGone ? 0 : figures + outcome.newFigures, isThere: !outcome.isGone}
      )
    })
  }
}

test('3-5 the monster asks once more 13 seconds after its wish and not again', async () => {
  const page = await openScribble()
  drawMonster(page)
  enter.asking(page)
  const times = [12_000, 2000, 60_000].map(ms => {
    page.advance(ms)
    return page.heard.filter(text => text === asks[1]).length
  })
  assert.deepEqual(times, [1, 2, 2])
})

test('3-5 a line counts for the monster within 75 units of it, and a balloon within 230', async () => {
  const met = []
  for (const [wish, gap] of [
    [1, 73],
    [1, 77],
    [4, 228],
    [4, 232]
  ] as const) {
    const page = await openScribble()
    drawMonster(page)
    giveAll(page, wish)
    waitForWish(page, wish)
    const monster = page.figures.find(({isMonster}) => isMonster)
    const right = monster?.right ?? 0
    const {length} = page.figures
    page.draw(wish === 1 ? stroke([right + gap, 400], [right + gap + 60, 400]) : ring({x: right + gap + 35, y: 400}, 35))
    met.push({wish, gap, isTaken: page.figures.length === length})
  }
  assert.deepEqual(met, [
    {wish: 1, gap: 73, isTaken: true},
    {wish: 1, gap: 77, isTaken: false},
    {wish: 4, gap: 228, isTaken: true},
    {wish: 4, gap: 232, isTaken: false}
  ])
})

const lineToAndFro = ({x, y}: Point, diagonal: number, timesLonger: number): Point[] => {
  const reach = diagonal / 2 / Math.SQRT2
  const ends = [
    {x: x - reach, y: y - reach},
    {x: x + reach, y: y + reach}
  ]
  const passes = Array.from({length: Math.floor(timesLonger) + 1}, (_, pass) => ends[pass % 2])
  const rest = diagonal * (timesLonger % 1)
  return [...passes, towards(ends[Math.floor(timesLonger) % 2], ends[(Math.floor(timesLonger) + 1) % 2], rest)]
}

test('3-5 a line becomes the part that the monster asks for only within the limits of its size and length', async () => {
  const limits: readonly (readonly [string, number, (own: number) => number, number, boolean])[] = [
    ['an eye of 93 units', 0, () => 93, 1, true],
    ['an eye of 97 units', 0, () => 97, 1, false],
    ['an eye 5.8 times as long as its diagonal', 0, () => 60, 5.8, true],
    ['an eye 6.2 times as long as its diagonal', 0, () => 60, 6.2, false],
    ['a leg of 1.13 times the monster', 1, own => own * 1.13, 1, true],
    ['a leg of 1.17 times the monster', 1, own => own * 1.17, 1, false],
    ['a leg of 14 units', 1, () => 14, 2.8, true],
    ['a leg of 10 units', 1, () => 10, 3.1, false],
    ['a leg 3.1 times as long as its diagonal', 1, () => 90, 3.1, true],
    ['a leg 3.3 times as long as its diagonal', 1, () => 90, 3.3, false],
    ['a hair 3.3 times as long as its diagonal', 3, () => 90, 3.3, true],
    ['a balloon of 26 units', 4, () => 26, 2, true],
    ['a balloon of 22 units', 4, () => 22, 2, false],
    ['a balloon of 1.38 times the monster', 4, own => own * 1.38, 2, true],
    ['a balloon of 1.42 times the monster', 4, own => own * 1.42, 2, false],
    ['a balloon 1.6 times as long as its diagonal', 4, () => 90, 1.6, true],
    ['a balloon 1.4 times as long as its diagonal', 4, () => 90, 1.4, false]
  ]
  const met = []
  for (const [line, wish, sizeOf, timesLonger] of limits) {
    const page = await openScribble()
    drawMonster(page)
    giveAll(page, wish)
    waitForWish(page, wish)
    const {left, right, top, bottom, x, y} = page.figures.at(-1) ?? assert.fail('the monster')
    const {length} = page.figures
    page.draw(lineToAndFro({x, y}, sizeOf(Math.hypot(right - left, bottom - top)), timesLonger))
    met.push([line, page.figures.length === length])
  }
  assert.deepEqual(
    met,
    limits.map(([line, , , , isTaken]) => [line, isTaken])
  )
})

test('3-5 one hair longer than 2.2 times its diagonal makes up all three, and a shorter one does not', async () => {
  const met = []
  for (const timesLonger of [2.1, 2.3]) {
    const page = await openScribble()
    drawMonster(page)
    giveAll(page, 3)
    waitForWish(page, 3)
    page.draw(lineToAndFro({x: 500, y: 300}, 90, timesLonger))
    page.advance(1000)
    met.push(page.heard.includes(thanks[3]))
  }
  assert.deepEqual(met, [false, true])
})

test('3-7 a line that closes an open one turns it back into the drawing for 4 seconds', async () => {
  const met = []
  for (const ms of [3300, 3500]) {
    const page = await openScribble()
    page.hold(clear, 800)
    page.draw(stroke([300, 420], [400, 300], [500, 270], [600, 300], [700, 420]))
    page.advance(ms)
    const wasAlive = isAlive(page)
    page.draw(stroke([300, 420], [700, 420]))
    met.push({ms, wasAlive, isJoined: page.figures[0].lines === 2})
  }
  assert.deepEqual(met, [
    {ms: 3300, wasAlive: true, isJoined: true},
    {ms: 3500, wasAlive: true, isJoined: false}
  ])
})

test('3-7 a straight line that meets another turns it back into the drawing for 14 seconds and from 60 units away', async () => {
  const met = []
  for (const [ms, gap] of [
    [13_400, 0],
    [13_600, 0],
    [5000, 58],
    [5000, 62]
  ]) {
    const page = await openScribble()
    page.hold(clear, 800)
    page.draw(stroke([300, 300], [700, 300]))
    page.advance(ms)
    const wasAlive = isAlive(page)
    page.draw(stroke([500, 300 + gap], [500, 600 + gap]))
    met.push({ms, gap, wasAlive, isJoined: page.figures[0].lines === 2})
  }
  assert.deepEqual(met, [
    {ms: 13_400, gap: 0, wasAlive: true, isJoined: true},
    {ms: 13_600, gap: 0, wasAlive: true, isJoined: false},
    {ms: 5000, gap: 58, wasAlive: true, isJoined: true},
    {ms: 5000, gap: 62, wasAlive: true, isJoined: false}
  ])
})

const radius = 90
const diagonalOfRing = radius * 2 * Math.SQRT2
const square = [
  [410, 310],
  [590, 310],
  [590, 490],
  [410, 490],
  [410, 312]
] as const
const curve = stroke([300, 420], [400, 300], [500, 270], [600, 300], [700, 420])
const turns = (count: number): Point[] =>
  Array.from({length: Math.round(count * 24) + 1}, (_, step) => ({
    x: middle.x + (radius + step / 4) * Math.cos((step * Math.PI) / 12),
    y: middle.y + (radius + step / 4) * Math.sin((step * Math.PI) / 12)
  }))
const across = (diagonal: number, from = middle.x - diagonal / 2): Point[] => stroke([from, middle.y], [from + diagonal, middle.y])

const joins: readonly (readonly [string, (size: number) => readonly Point[], number, (size: number) => Point[], number, number])[] = [
  ['inside, by its size', () => ring(middle, radius), 7000, size => across(size * diagonalOfRing), 0.41, 0.43],
  [
    'at the edge, by its distance',
    () => ring(middle, radius),
    3000,
    size => across(100, middle.x + radius + size * diagonalOfRing),
    0.14,
    0.16
  ],
  ['at the edge, by its size', () => ring(middle, radius), 3000, size => across(size * diagonalOfRing, middle.x + radius), 0.59, 0.61],
  [
    'at the edge of a square, by its size',
    () => stroke(...square),
    7000,
    size => across(size * diagonalOfRing, middle.x + radius),
    1.19,
    1.21
  ],
  [
    'at the edge, by its length',
    () => ring(middle, radius),
    3000,
    size => lineToAndFro({x: middle.x + radius + 30, y: middle.y}, 80, size),
    3.3,
    3.5
  ],
  ['from end to end, by its distance', () => curve, 1000, size => stroke([300, 420 + size], [700, 420 + size]), 29, 31],
  ['inside, by the turns of the creature', size => turns(size), 3000, () => across(60), 1.3, 1.45]
]

for (const [line, creature, ms, draw, within, beyond] of joins) {
  test(`3-7 a line joins a creature ${line}: at ${within}, not at ${beyond}`, async () => {
    const met = []
    for (const size of [within, beyond]) {
      const page = await openScribble()
      page.hold(clear, 800)
      page.draw(creature(size))
      page.advance(ms)
      assert.ok(isAlive(page), 'a creature')
      page.draw(draw(size))
      met.push(page.figures[0].lines === 2)
    }
    assert.deepEqual(met, [true, false])
  })
}

test('3-8 the second and the fifth closed scribble become monsters, also when the sheet is cleared between them', async () => {
  const page = await openScribble()
  const monsters = []
  for (let scribble = 1; scribble <= 6; scribble += 1) {
    page.hold(clear, 800)
    page.draw(ring(middle, 24.5))
    waitUntilAlive(page)
    page.hold(clear, 800)
    page.draw(ring(middle, 26))
    waitUntilAlive(page)
    if (page.figures[0].isMonster) monsters.push(scribble)
  }
  assert.deepEqual(monsters, [2, 5])
})

test('3-6 the monster goes on asking after a change of the window as long as the window shows it whole', async () => {
  const met = []
  for (const size of [
    {width: 990, height: 750},
    {width: middle.x + 50, height: 760},
    {width: 1000, height: middle.y + 50}
  ]) {
    const page = await openScribble()
    drawMonster(page)
    enter.asking(page)
    const {length} = page.heard
    page.resize(size)
    page.advance(30_000)
    met.push(page.heard.length > length)
  }
  assert.deepEqual(met, [true, false, false])
})

test('3-9 two fingers that tap the monster at the same moment make it say its wish once', async () => {
  const page = await openScribble()
  drawMonster(page)
  enter.asking(page)
  const {length} = page.heard
  const fingers = [1, 2].map(pointerId => page.finger(middle, {pointerId}))
  fingers.forEach(finger => finger.lift(0))
  page.advance(4000)
  assert.deepEqual(page.heard.slice(length), [asks[1]])
})
