import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fire as fireTable, story as table, type FireOutcome, type Outcome} from './2-road.states.ts'
import {isGone, isShown} from './drawn-lines.ts'
import {drawThroughEverything, hearWithin, nearestFirst} from './finished-story.ts'
import {dense, distance, open, seedRandom, towards, type OpenPage, type Point, type Size} from './jsdom-page.ts'

seedRandom(3)

const clear = 'Clean sheet, press and hold'
const sheet = {left: 40, right: 960, top: 120, bottom: 720}
const farPlaces: readonly Point[] = [sheet.top + 40, sheet.bottom - 40].flatMap(y => [100, 300, 500, 700, 900].map(x => ({x, y})))

const distanceBetween = (line: readonly Point[], points: readonly Point[]): number =>
  Math.min(...dense(line).flatMap(each => points.map(point => distance(each, point))), Infinity)

const farthest = (lines: readonly Point[][], points: readonly Point[]): Point[] =>
  lines.toSorted((one, other) => distanceBetween(other, points) - distanceBetween(one, points))[0]

const lineAwayFrom = (points: readonly Point[], length: number): Point[] => {
  const lines: Point[][] = []
  for (let y = sheet.top; y <= sheet.bottom; y += 40) {
    for (let x = sheet.left; x + length <= sheet.right; x += 40)
      lines.push([
        {x, y},
        {x: x + length, y}
      ])
  }
  return farthest(lines, points)
}

const openRoad = async (): Promise<OpenPage> => {
  const page = await open()
  page.press('Road')
  return page
}

const openFreePlay = async (): Promise<OpenPage> => {
  const page = await openRoad()
  page.press('Road mode: Tasks')
  page.advanceUntil(() => page.freePlay.fire !== null, 5000)
  return page
}

const fireOf = (page: OpenPage): Point => ({...(page.freePlay.fire ?? {x: 500, y: 400})})

const drawAwayFrom = (page: OpenPage, points: readonly Point[], length: number): Point[] => {
  const line = lineAwayFrom(points, length)
  page.draw(line)
  return line
}

test('2-1 road opens with stories, a button names the mode and switches it, and each mode keeps its own roads', async () => {
  const page = await openRoad()
  assert.equal(page.button('Road mode: Tasks')?.textContent.trim(), 'Tasks')
  const {vehicle, items, target} = page.story
  const inStories = drawAwayFrom(page, [vehicle, ...items, target], 200)
  assert.ok(isShown(page, inStories), 'the road of the story')

  page.press('Road mode: Tasks')
  assert.equal(page.button('Road mode: Free play')?.textContent.trim(), 'Free play')
  assert.ok(isGone(page, inStories), 'the road of the story, in free play')
  const inFreePlay = drawAwayFrom(page, [...inStories, fireOf(page), ...dense([vehicle, target])], 200)
  assert.ok(isShown(page, inFreePlay), 'the road of free play')

  page.press('Road mode: Free play')
  assert.deepEqual([isShown(page, inStories), isGone(page, inFreePlay)], [true, true])
  page.press('Road mode: Tasks')
  assert.deepEqual([isGone(page, inStories), isShown(page, inFreePlay)], [true, true])
})

const stories: Readonly<Record<string, {readonly say: string; readonly thanks: string}>> = {
  fire: {
    say: 'The roof is on fire! Draw a road to the house for the fire engine',
    thanks: 'Thank you! You saved my house!'
  },
  rubbish: {say: 'Pick up all the rubbish on the way to the bin', thanks: 'Yum! It is so clean now!'},
  catInTree: {say: 'The cat is stuck in the tree! Bring the ladder', thanks: 'Meow! Thank you!'},
  party: {say: 'Pick up all the animals and take them to the party at the castle', thanks: 'Hooray! Party time!'},
  tower: {say: 'Take the blocks to the building site to build a tower', thanks: 'What a tower!'},
  bunny: {say: 'The bunny is hungry. Pick up the carrots and feed the bunny', thanks: 'Crunch, crunch! Thank you!'},
  iceCream: {say: 'The koala is sad. Bring some ice cream', thanks: 'Yummy, ice cream! Thank you!'},
  teddy: {say: 'Teddy is sick! Hurry up, ambulance!', thanks: 'Thank you, I feel better now!'},
  bee: {say: 'Little bee, visit all the flowers and fly to the sunflower', thanks: 'So much honey! Yummy!'},
  treasure: {say: 'Collect the stars and sail to the treasure', thanks: 'Hooray! We found the treasure!'},
  alien: {say: 'The alien is lost. Collect the stars and fly home', thanks: "Beep beep! I'm home!"},
  birthday: {
    say: "It's the little mouse's birthday! Little train, pick up the presents and take them to the cake",
    thanks: 'Hooray, presents!'
  },
  lostMouse: {say: 'The little mouse is lost. Draw the way home', thanks: "I'm home! Thank you!"},
  rex: {say: 'The T-rex is hungry! Pick up the burgers and go to see a friend', thanks: 'Yum yum! Hello, friend!'},
  penguin: {
    say: 'The penguin is floating away on the ice! Helicopter, to the rescue!',
    thanks: 'Thank you! I was freezing!'
  },
  race: {say: "It's a race! Collect all the stars and zoom to the finish", thanks: 'Hooray! First place!'},
  snowman: {
    say: 'The snowman is hot and melting! Bring an umbrella',
    thanks: 'It is so nice in the shade! Thank you!'
  },
  hedgehog: {say: 'Help the little hedgehog pick mushrooms for Mum', thanks: "Thank you, sweetheart! Let's make soup!"}
}

test('2-1 2-2 the text names what to draw in the mode that shows, and a story that a person left before it was said is said on the return', async () => {
  const page = await openRoad()
  page.press('Road mode: Tasks')
  page.advance(3000)
  assert.deepEqual([page.hint, page.heard], ['Draw any roads you like', []])
  page.press('Road mode: Free play')
  assert.equal(page.hint, stories.fire.say)
  assert.ok(hearWithin(page, stories.fire.say))
})

const next = (page: OpenPage, name: string): void => {
  page.advanceUntil(() => page.story.name !== name, 10_000)
  page.advance(200)
}

test('2-2 2-3 2-6 2-10 each of the 18 stories shows its task, says it aloud and ends with its thanks, and none comes again before all were shown', async () => {
  const page = await openRoad()
  const met: {name: string; say: string | undefined; thanks: string | undefined}[] = []
  for (let count = 0; count < 18; count += 1) {
    const {name} = page.story
    const {say, thanks} = stories[name] ?? {say: '', thanks: ''}
    const isTaskShown = page.texts.includes(say) && hearWithin(page, say, 1000)
    drawThroughEverything(page)
    const isThankful = hearWithin(page, thanks)
    met.push({name, say: isTaskShown ? say : undefined, thanks: isThankful ? thanks : undefined})
    next(page, name)
  }
  assert.deepEqual(
    met.slice(0, 2).map(({name}) => name),
    ['fire', 'rubbish']
  )
  assert.deepEqual(Object.fromEntries(met.map(({name, say, thanks}) => [name, {say, thanks}])), stories)
  assert.ok(page.story.name in stories, 'a story comes after the last one')
})

test('2-6 the next story comes 3.5 seconds after the thanks begin, without the roads of the last one', async () => {
  const page = await openRoad()
  const {vehicle, target} = page.story
  const [detour] = farthest(
    farPlaces.map(place => [place]),
    [vehicle, target]
  )
  const road = [{...vehicle}, detour, {...target}]
  page.draw(road)
  assert.ok(isShown(page, road), 'the road')
  assert.ok(hearWithin(page, stories.fire.thanks), 'the thanks')

  const thankedAt = page.speech.heard.at(-1)?.at ?? NaN
  page.advance(thankedAt + 3300 - page.now)
  assert.equal(page.texts.includes(stories.rubbish.say), false)
  page.advance(300)
  assert.deepEqual([page.texts.includes(stories.rubbish.say), isGone(page, road)], [true, true])
})

test('2-6 a vehicle at the place with things left to collect gets no thanks, and gets them once it has collected all', async () => {
  const page = await openRoad()
  drawThroughEverything(page)
  hearWithin(page, stories.fire.thanks)
  next(page, 'fire')
  const {vehicle, items, target} = page.story
  const straight = farthest(
    farPlaces.map(place => [vehicle, place, target]),
    items
  )
  page.draw(straight)
  assert.ok(
    page.advanceUntil(() => distance(page.story.vehicle, target) < 30, 60_000),
    'the vehicle has come to the place'
  )
  page.advance(5000)
  assert.equal(page.heard.includes(stories.rubbish.thanks), false)

  page.draw([page.story.vehicle, ...nearestFirst(page.story.vehicle, items), target])
  assert.ok(hearWithin(page, stories.rubbish.thanks), 'the thanks')
})

const isHelped = (page: OpenPage): boolean => hearWithin(page, stories[page.story.name].thanks, 30_000)
const aside = ({x, y}: Point, gap: number): Point => ({x, y: y > 420 ? y - gap : y + gap})
const inwards = ({x, y}: Point, length: number): Point => ({x: x < 500 ? x + length : x - length, y})
const between = ({vehicle, target}: {vehicle: Point; target: Point}, share: number): Point =>
  towards(vehicle, target, distance(vehicle, target) * share)

test('2-4 a vehicle drives along a line that starts less than 140 units from it while the person still draws', async () => {
  const met = []
  for (const gap of [139, 141]) {
    const page = await openRoad()
    const {vehicle} = page.story
    const from = aside(vehicle, gap)
    page.finger(from).move([inwards(from, 300)])
    page.advance(500)
    met.push({gap, isDriving: distance(page.story.vehicle, vehicle) > 20})
  }
  assert.deepEqual(met, [
    {gap: 139, isDriving: true},
    {gap: 141, isDriving: false}
  ])
})

test('2-4 a road that ends less than 215 units short of the place is drawn on to it, and a vehicle on a shorter one waits for a line', async () => {
  const met = []
  for (const short of [214, 216]) {
    const page = await openRoad()
    const {vehicle, target} = page.story
    page.draw([vehicle, towards(target, vehicle, short)])
    const isDrawnOn = isHelped(page)
    page.draw([page.story.vehicle, target])
    met.push({short, isDrawnOn, isHelpedAfterNextLine: isHelped(page)})
  }
  assert.deepEqual(met, [
    {short: 214, isDrawnOn: true, isHelpedAfterNextLine: true},
    {short: 216, isDrawnOn: false, isHelpedAfterNextLine: true}
  ])
})

const drawBack = (page: OpenPage, gap: number): void => {
  const {vehicle, target} = page.story
  page.draw([target, towards(vehicle, target, gap)])
}
const drawHalfWay = (page: OpenPage): void => page.draw([page.story.vehicle, between(page.story, 0.5)])
const waitForLine = (page: OpenPage): void => {
  drawHalfWay(page)
  page.advance(10_000)
}

const linesBesideVehicle: readonly (readonly [string, (page: OpenPage) => void, boolean])[] = [
  ['from the place to 390 units from a vehicle without a road', page => drawBack(page, 390), true],
  ['from the place to 410 units from a vehicle without a road', page => drawBack(page, 410), false],
  ['from the place to 129 units from a waiting vehicle', page => (waitForLine(page), drawBack(page, 129)), true],
  ['from the place to 131 units from a waiting vehicle', page => (waitForLine(page), drawBack(page, 131)), false]
]

for (const [line, draw, isTaken] of linesBesideVehicle) {
  test(`2-7 2-11 a vehicle ${isTaken ? 'takes' : 'does not take'} a line ${line}, and a line from the vehicle always helps`, async () => {
    const page = await openRoad()
    draw(page)
    assert.equal(isHelped(page), isTaken)
    if (!isTaken) drawThroughEverything(page)
    assert.ok(isHelped(page), 'the thanks')
  })
}

const drawFirst = (page: OpenPage, line: readonly Point[]): void => {
  page.draw(line)
  page.advance(15_000)
}
const sideOf = ({vehicle, target}: {vehicle: Point; target: Point}): number => Math.sign(vehicle.x - target.x)
const pass = ({x, y}: Point, gap: number, above: number, below: number): Point[] => [
  {x: x + gap, y: y - above},
  {x: x + gap, y: y + below}
]
const openRubbish = async (): Promise<OpenPage> => {
  const page = await openRoad()
  drawThroughEverything(page)
  next(page, 'fire')
  while (Math.abs(page.story.vehicle.y - 490) > 60) {
    page.hold(clear, 800)
    page.advance(100)
  }
  return page
}
const passThing = (page: OpenPage, gap: number): Point[] => {
  const {items, vehicle, target} = page.story
  const isHigh = items[0].y < 400
  const line = pass(items[0], sideOf({vehicle, target}) * gap, isHigh ? 70 : 230, isHigh ? 230 : 70)
  return isHigh ? line : line.toReversed()
}
const isThingTaken = (page: OpenPage): boolean => page.advanceUntil(() => page.story.items[0].isTaken, 20_000)
const isDrawnOnTo = (page: OpenPage, end: Point, place: Point): boolean => {
  page.advance(100)
  return isShown(page, [end, place])
}

const reaches: readonly (readonly [readonly string[], string, (gap: number) => Promise<boolean>, within: number, beyond: number])[] = [
  [
    ['2-4'],
    'a road is drawn on to the place unless it passed it',
    async gap => {
      const page = await openRoad()
      const {vehicle, target} = page.story
      const line = pass(target, sideOf(page.story) * gap, 70, 70)
      page.draw([vehicle, ...line])
      return !isDrawnOnTo(page, line[1], target)
    },
    109,
    111
  ],
  [
    ['2-4'],
    'a road is drawn on to a thing unless it passed it',
    async gap => {
      const page = await openRubbish()
      const {vehicle, items} = page.story
      const line = pass(items[0], sideOf(page.story) * gap, 70, 70)
      page.draw([vehicle, ...line])
      return !isDrawnOnTo(page, line[1], items[0])
    },
    83,
    86
  ],
  [
    ['2-6'],
    'a vehicle helps at a place that its road passes',
    async gap => {
      const page = await openRoad()
      const {vehicle, target} = page.story
      const side = sideOf(page.story)
      page.draw([vehicle, ...pass(target, side * gap, 70, 70), {x: target.x + side * 260, y: target.y + 70}])
      return isHelped(page)
    },
    123,
    127
  ],
  [
    ['2-6'],
    'a vehicle collects a thing that it drives past',
    async gap => {
      const page = await openRubbish()
      page.draw([page.story.vehicle, ...passThing(page, gap)])
      return isThingTaken(page)
    },
    91,
    94
  ],
  [
    ['2-6'],
    'a vehicle drives to a thing that another road passes',
    async gap => {
      const page = await openRubbish()
      const {vehicle, items} = page.story
      drawFirst(page, [vehicle, {x: vehicle.x, y: items[0].y < 400 ? 720 : 130}])
      page.draw([vehicle, ...passThing(page, gap)])
      return isThingTaken(page)
    },
    83,
    86
  ],
  [
    ['2-11'],
    'a vehicle without a road takes a line that passes the place',
    async gap => {
      const page = await openRoad()
      const {vehicle, target} = page.story
      const line = pass(target, sideOf(page.story) * gap, 70, 70)
      page.draw([...line, towards(vehicle, line[1], 390)])
      return isHelped(page)
    },
    123,
    127
  ],
  [
    ['2-11'],
    'a vehicle without a road takes a line that passes a thing',
    async gap => {
      const page = await openRubbish()
      const {vehicle, items} = page.story
      page.draw(pass(items[0], -sideOf(page.story) * gap, 70, 70))
      page.advance(1000)
      return distance(page.story.vehicle, vehicle) > 20
    },
    83,
    86
  ]
]

for (const [ids, rule, isMet, within, beyond] of reaches) {
  test(`${ids.join(' ')} ${rule} within ${within} units, and not from ${beyond}`, async () => {
    assert.deepEqual([await isMet(within), await isMet(beyond)], [true, false])
  })
}

const zigzag = (from: Point, step: number): Point[] =>
  Array.from({length: 5}, (_, turn) => ({x: from.x + (turn % 2 ? (from.x < 500 ? 240 : -240) : 0), y: from.y - turn * step}))

test('2-5 a tangle, a line longer than 3.2 times its diagonal, grows flowers unless it starts at the vehicle', async () => {
  const met = []
  for (const [step, isFromVehicle] of [
    [52, false],
    [43, false],
    [43, true]
  ] as const) {
    const page = await openRoad()
    const {vehicle} = page.story
    const line = zigzag(isFromVehicle ? vehicle : {x: vehicle.x < 500 ? 310 : 690, y: 340}, step)
    page.draw(line)
    page.advance(500)
    met.push({step, isFromVehicle, isRoad: isShown(page, line)})
  }
  assert.deepEqual(met, [
    {step: 52, isFromVehicle: false, isRoad: true},
    {step: 43, isFromVehicle: false, isRoad: false},
    {step: 43, isFromVehicle: true, isRoad: true}
  ])
})

const drawBeside = (page: OpenPage, gap: number): void => {
  const {vehicle, target} = page.story
  const start = between(page.story, 0.2)
  const away = distance(vehicle, target)
  drawFirst(page, [vehicle, between(page.story, 0.5)])
  page.draw([{x: start.x + ((target.y - vehicle.y) * gap) / away, y: start.y - ((target.x - vehicle.x) * gap) / away}, target])
}
const drawShort = (page: OpenPage, length: number): void => {
  const {vehicle, target} = page.story
  const corner = towards(target, vehicle, 205)
  drawFirst(page, [vehicle, corner, {x: corner.x, y: corner.y - 200}])
  page.draw([corner, towards(corner, target, length)])
}
const drawFromZigzag = (page: OpenPage, step: number): void => {
  const {vehicle, target} = page.story
  drawFirst(page, zigzag(vehicle, step))
  page.draw([vehicle, target])
}
const drawTangleToRoad = (page: OpenPage): void => {
  const {vehicle, target} = page.story
  const near = {x: vehicle.x, y: vehicle.y - 100}
  drawFirst(page, [vehicle, near])
  const tangle = Array.from({length: 6}, (_, turn) => ({x: near.x - (turn % 2) * 240 * sideOf(page.story), y: near.y - turn * 10}))
  page.draw([tangle[5], target])
  page.draw(tangle)
}
const secondRoads: readonly (readonly [string, (page: OpenPage) => void, boolean])[] = [
  ['51 units beside the first one', page => drawBeside(page, 51), true],
  ['54 units beside the first one', page => drawBeside(page, 54), false],
  ['on the first one and 127 units long', page => drawShort(page, 127), true],
  ['on the first one and 125 units long', page => drawShort(page, 125), false],
  ['on a line that is almost a tangle', page => drawFromZigzag(page, 50), true],
  ['on a tangle', page => drawFromZigzag(page, 43), false],
  ['where a later tangle ends', drawTangleToRoad, false]
]

for (const [road, draw, isJoined] of secondRoads) {
  test(`2-12 a vehicle ${isJoined ? 'passes' : 'does not pass'} to a road that starts ${road}, and a line from the vehicle always helps`, async () => {
    const page = await openRoad()
    draw(page)
    assert.equal(isHelped(page), isJoined)
    if (!isJoined) drawThroughEverything(page)
    assert.ok(isHelped(page), 'the thanks')
  })
}

const anywhere = (): Point => ({x: 20 + Math.random() * 960, y: 90 + Math.random() * 650})
const anyLine = (): Point[] => Array.from({length: 2 + Math.floor(Math.random() * 7)}, anywhere)
const shortLine = (): Point[] => {
  const from = anywhere()
  return [from, {x: from.x + 30, y: from.y + 20}]
}

const helpsAfter = async (draw: (page: OpenPage) => void): Promise<boolean> => {
  const page = await openRoad()
  draw(page)
  const {vehicle, target} = page.story
  const {x, y} = towards(vehicle, target, 100)
  page.draw([target, {x: Math.min(Math.max(x, 0), 1000), y}])
  return isHelped(page)
}

test('2-7 a vehicle takes the next line after a road as short as a slip of the finger', async () => {
  const slip = (page: OpenPage): void => {
    const {vehicle} = page.story
    page.draw([vehicle, inwards(vehicle, 24)])
    page.advance(2000)
  }
  assert.ok(await helpsAfter(slip))
})

test('2-7 a vehicle takes the next line after a tangle that left the window', async () => {
  const leave = (page: OpenPage): void => {
    const {vehicle} = page.story
    const outside = {x: vehicle.x < 500 ? -150 : 1150, y: vehicle.y - 80}
    page.draw([...zigzag(vehicle, 10), ...zigzag({...vehicle, y: vehicle.y - 40}, 10), outside])
    page.advanceUntil(() => isStill(page), 30_000)
  }
  assert.ok(await helpsAfter(leave))
})

test('2-7 a vehicle on three roads that make up a ring stops and takes the next line', async () => {
  const goRound = (page: OpenPage): void => {
    const {vehicle} = page.story
    const [near, beside, top, far] = [130, 137, 230, 330].map(length => ({...inwards(vehicle, length), y: length === 230 ? 170 : 350}))
    page.draw([vehicle, near])
    page.advance(3000)
    page.draw([near, far])
    page.draw([far, top])
    page.draw([top, beside])
    assert.ok(
      page.advanceUntil(() => isStill(page), 60_000),
      'the vehicle stops'
    )
  }
  for (let count = 0; count < 8; count += 1) assert.ok(await helpsAfter(goRound))
})

test('2-7 every story can be finished after any lines, short, tangled or far from everything', async () => {
  const page = await openRoad()
  const unfinished: string[] = []
  for (let count = 0; count < 18; count += 1) {
    const {name} = page.story
    for (const line of [anyLine(), shortLine(), anyLine(), [anywhere()], anyLine()]) {
      if (page.story.name !== name) break
      page.draw(line)
      page.advance(Math.random() * 3000)
    }
    if (page.story.name === name && !page.heard.includes(stories[name].thanks)) drawThroughEverything(page)
    if (!hearWithin(page, stories[name].thanks, 60_000)) {
      unfinished.push(name)
      break
    }
    next(page, name)
  }
  assert.deepEqual(unfinished, [])
})

const isAtStart = ({story: {start, vehicle}}: OpenPage): boolean => distance(start, vehicle) < 10
const isInside = (points: readonly Point[], {width, height}: Size): boolean =>
  points.every(({x, y}) => x >= 0 && x <= width && y >= 0 && y <= height)
const placesOf = ({story: {items, start, target, vehicle}}: OpenPage): Point[] => [...items, start, target, vehicle]

test('2-13 clearing starts the current story anew and leaves free play as it is, and the other way round', async () => {
  const page = await openRoad()
  page.press('Road mode: Tasks')
  drawAwayFrom(page, [fireOf(page)], 300)
  page.press('Road mode: Free play')
  drawHalfWay(page)
  page.advance(1000)
  page.hold(clear, 800)
  assert.deepEqual([page.story.name, isAtStart(page), page.freePlay.vehicles.length], ['fire', true, 1])

  drawThroughEverything(page)
  assert.ok(isHelped(page), 'the thanks')
  next(page, 'fire')
  assert.equal(page.story.name, 'rubbish')
  drawHalfWay(page)
  const {vehicle} = page.story
  page.press('Road mode: Tasks')
  page.hold(clear, 800)
  assert.deepEqual([page.freePlay.vehicles, page.story.name, page.story.vehicle], [[], 'rubbish', vehicle])
})

test('2-8 in free play a line of 90 units becomes a road with a vehicle, and a shorter one grows a flower', async () => {
  const met = []
  for (const length of [89, 91]) {
    const page = await openFreePlay()
    const line = lineAwayFrom([fireOf(page)], length)
    const before = page.canvas.marksNear(line[0], 60)
    page.draw(line)
    page.advance(2000)
    const isGrown = page.canvas.marksNear(line[0], 60) > before
    const vehicles = page.freePlay.vehicles.length
    drawAwayFrom(page, [fireOf(page), ...dense(line)], 160)
    met.push({length, vehicles, isGrown, isRoad: isShown(page, line)})
  }
  assert.deepEqual(met, [
    {length: 89, vehicles: 0, isGrown: true, isRoad: false},
    {length: 91, vehicles: 1, isGrown: true, isRoad: true}
  ])
})

test('2-8 the roads of free play get a rubbish truck, a crane and a fire engine in turn', async () => {
  const page = await openFreePlay()
  const taken = [fireOf(page)]
  for (let count = 0; count < 4; count += 1) taken.push(...dense(drawAwayFrom(page, taken, 160)))
  assert.deepEqual(
    page.freePlay.vehicles.map(({kind}) => kind),
    ['trash', 'crane', 'fire', 'trash']
  )
})

test('2-8 things lie on the roads of the rubbish truck and the crane, and the vehicles collect them', async () => {
  const page = await openFreePlay()
  const taken = [fireOf(page)]
  const met = []
  for (let count = 0; count < 3; count += 1) {
    taken.push(...dense(drawAwayFrom(page, taken, 300)))
    const hasThings = (): boolean => (page.freePlay.vehicles[count]?.things ?? 0) > 0
    met.push({hasThings: hasThings(), areCollected: page.advanceUntil(() => !hasThings(), 30_000)})
  }
  assert.deepEqual(met, [
    {hasThings: true, areCollected: true},
    {hasThings: true, areCollected: true},
    {hasThings: false, areCollected: true}
  ])
})

test('2-8 a vehicle of free play drives along its road to and fro', async () => {
  const page = await openFreePlay()
  const line = drawAwayFrom(page, [fireOf(page)], 300)
  const ends: string[] = []
  const strayed: Point[] = []
  for (let frame = 0; frame < 1200; frame += 1) {
    page.advance(50)
    const at = page.freePlay.vehicles[0]?.at
    if (at === undefined) break
    if (distanceBetween(line, [at]) > 30) strayed.push({...at})
    const reached = ['start', 'end'].find((_, index) => distance(line[index], at) < 45)
    if (reached !== undefined && reached !== ends.at(-1)) ends.push(reached)
  }
  assert.ok(ends.length >= 3, `the ends that the vehicle reached: ${ends}`)
  assert.deepEqual(strayed, [])
})

const lineBesideFire = (fire: Point, passes: number, leads: number): Point[] => {
  const ahead = Math.sqrt(leads ** 2 - passes ** 2)
  const lines = Array.from({length: 48}, (_, turn) => {
    const angle = (turn % 24) * (Math.PI / 12)
    const along = turn < 24 ? 1 : -1
    const at = (forward: number): Point => ({
      x: fire.x + Math.cos(angle) * passes - Math.sin(angle) * forward * along,
      y: fire.y + Math.sin(angle) * passes + Math.cos(angle) * forward * along
    })
    return [at(-40), at(0), at(ahead)]
  })
  const isOnSheet = ({x, y}: Point): boolean => x > 10 && x < 990 && y > 90 && y < 750
  return lines.find(line => line.every(isOnSheet)) ?? lines[0]
}

test('2-9 a line that passes less than 135 units from the fire and leads more than 200 units away puts it out, and another starts', async () => {
  const examples = [
    {passes: 134, leads: 250, isPutOut: true},
    {passes: 136, leads: 250, isPutOut: false},
    {passes: 100, leads: 215, isPutOut: true},
    {passes: 100, leads: 195, isPutOut: false}
  ]
  const met = []
  for (const {passes, leads} of examples) {
    const page = await openFreePlay()
    const fire = fireOf(page)
    page.draw(lineBesideFire(fire, passes, leads))
    const isPutOut = page.advanceUntil(() => page.freePlay.fire !== null && distance(page.freePlay.fire, fire) > 1, 60_000)
    met.push({passes, leads, isPutOut})
  }
  assert.deepEqual(met, examples)
})

test('2-12 a road whose ends are less than 60 units apart becomes a ring, on which the vehicle drives round and round', async () => {
  const met = []
  for (const gap of [58, 62]) {
    const page = await openFreePlay()
    const fire = fireOf(page)
    const centre = farPlaces.toSorted((one, other) => distance(other, fire) - distance(one, fire))[0]
    const inside = {x: Math.min(Math.max(centre.x, 160), 840), y: Math.min(Math.max(centre.y, 250), 610)}
    const opening = 2 * Math.asin(gap / 2 / 110)
    page.draw(
      Array.from({length: 49}, (_, step) => {
        const angle = ((2 * Math.PI - opening) * step) / 48
        return {x: inside.x + 110 * Math.cos(angle), y: inside.y + 110 * Math.sin(angle)}
      })
    )
    let [turned, last] = [0, 0]
    for (let step = 0; step < 300; step += 1) {
      page.advance(100)
      const {x, y} = page.freePlay.vehicles[0].at
      const angle = Math.atan2(y - inside.y, x - inside.x)
      turned += Math.atan2(Math.sin(angle - last), Math.cos(angle - last))
      last = angle
    }
    met.push({gap, isRing: Math.abs(turned) > 4 * Math.PI})
  }
  assert.deepEqual(met, [
    {gap: 58, isRing: true},
    {gap: 62, isRing: false}
  ])
})

test('2-9 a line that starts as a tangle over the fire and then leads far away puts it out', async () => {
  const page = await openFreePlay()
  const fire = fireOf(page)
  const side = fire.x < 500 ? 1 : -1
  const passes = Array.from({length: 6}, (_, turn) => ({x: fire.x + side * (turn % 2 ? 120 : -120), y: fire.y + turn * 4}))
  page.draw([...passes, {x: fire.x + side * 480, y: fire.y}])
  assert.ok(page.advanceUntil(() => page.freePlay.fire !== null && distance(page.freePlay.fire, fire) > 1, 60_000))
})

const isStill = (page: OpenPage): boolean => {
  const {vehicle} = page.story
  page.advance(200)
  return distance(page.story.vehicle, vehicle) < 1
}
const drawToPlace = (page: OpenPage): void => page.draw([page.story.vehicle, page.story.target])

const enter: Record<keyof typeof table, (page: OpenPage) => void> = {
  withoutRoad: page => page.advance(1000),
  driving: page => {
    drawHalfWay(page)
    page.advance(300)
  },
  waiting: page => {
    drawHalfWay(page)
    page.advanceUntil(() => isStill(page), 10_000)
  },
  helping: page => {
    drawToPlace(page)
    page.advanceUntil(() => isStill(page), 20_000)
  },
  thanking: page => {
    drawToPlace(page)
    hearWithin(page, stories.fire.thanks)
  }
}

const happen: Record<keyof (typeof table)['driving'], (page: OpenPage) => void> = {
  lineFromVehicle: page => page.draw([page.story.vehicle, inwards(page.story.vehicle, 300)]),
  lineFarFromEverything: page => void drawAwayFrom(page, [page.story.vehicle, page.story.target], 150),
  tenSecondsPass: page => page.advance(10_000),
  clearing: page => page.hold(clear, 800),
  windowStillHoldsStory: page => page.resize({width: 1000, height: 758}),
  windowNoLongerHoldsStory: page => page.resize({width: 390, height: 760}),
  freePlayAndBack: page => {
    page.press('Road mode: Tasks')
    page.advance(100)
    page.press('Road mode: Free play')
  }
}

const vehicleOf = (page: OpenPage): Outcome['vehicle'] => {
  const wasAtStart = isAtStart(page)
  if (!isStill(page)) return 'drives'
  return wasAtStart ? 'is at its start' : 'stays'
}
const timesHeard = (page: OpenPage, text: string): number => page.heard.filter(heard => heard === text).length

for (const [state, events] of Object.entries(table) as [keyof typeof table, (typeof table)['driving']][]) {
  for (const [event, {ids, outcome}] of Object.entries(events) as [keyof typeof happen, (typeof table)['driving']['clearing']][]) {
    test(`${ids.join(' ')} ${state}, ${event}: the story ${outcome.story} and can be finished`, async () => {
      const page = await openRoad()
      enter[state](page)
      const {start} = page.story
      happen[event](page)
      const {name} = page.story
      const isAnew = distance(page.story.start, start) > 0
      assert.equal(name !== 'fire' ? 'gives way to the next one' : isAnew ? 'starts anew' : 'goes on', outcome.story)
      const staysAtStart = state === 'withoutRoad' && outcome.vehicle === 'stays'
      if (outcome.vehicle !== undefined) assert.equal(vehicleOf(page), staysAtStart ? 'is at its start' : outcome.vehicle)

      if (outcome.story === 'starts anew') assert.ok(isInside(placesOf(page), page.size), 'a story within the window')

      const isThanked = state === 'thanking' && outcome.story === 'goes on'
      const {thanks} = stories[name]
      const before = isThanked ? 0 : timesHeard(page, thanks)
      if (!isThanked) drawThroughEverything(page)
      assert.ok(
        page.advanceUntil(() => page.story.name !== name, 180_000),
        'the next story'
      )
      assert.equal(timesHeard(page, thanks) - before, 1, 'the thanks')
    })
  }
}

const corners = ({width, height}: Size): Point[] => [40, width - 40].flatMap(x => [120, height - 40].map(y => ({x, y})))
const drawToFire = (page: OpenPage): void => {
  const at = fireOf(page)
  page.draw([at, corners(page.size).toSorted((one, other) => distance(other, at) - distance(one, at))[0]])
}
const openFireAtRight = async (): Promise<OpenPage> => {
  const page = await openFreePlay()
  while (fireOf(page).x < 420) {
    page.hold(clear, 800)
    page.advance(100)
  }
  return page
}
const isAnother = (page: OpenPage, before: Point): boolean => page.freePlay.fire !== null && distance(page.freePlay.fire, before) > 1

const enterFire: Record<keyof typeof fireTable, (page: OpenPage) => void> = {
  burning: () => {},
  awaitingVehicle: drawToFire,
  putOut: page => {
    drawToFire(page)
    page.advanceUntil(() => page.freePlay.isFireOut, 60_000)
  }
}
const happenToFire: Record<keyof (typeof fireTable)['burning'], (page: OpenPage) => void> = {
  lineToFire: drawToFire,
  lineFarAway: page => void drawAwayFrom(page, [fireOf(page)], 150),
  aMinutePasses: () => {},
  clearing: page => page.hold(clear, 800),
  windowStillHoldsFire: page => page.resize({width: 1000, height: 758}),
  windowNoLongerHoldsFire: page => page.resize({width: Math.floor(fireOf(page).x) - 10, height: 760}),
  storiesAndBack: page => {
    page.press('Road mode: Free play')
    page.advance(100)
    page.press('Road mode: Tasks')
  }
}
const whatHappensTo = (page: OpenPage, before: Point): FireOutcome => {
  page.advance(100)
  if (isAnother(page, before)) return 'gives way to another at once'
  return page.advanceUntil(() => isAnother(page, before), 60_000) ? 'gives way to another in a while' : 'burns on'
}

for (const [state, events] of Object.entries(fireTable) as [keyof typeof fireTable, (typeof fireTable)['burning']][]) {
  for (const [event, {ids, outcome}] of Object.entries(events) as [
    keyof typeof happenToFire,
    (typeof fireTable)['burning']['clearing']
  ][]) {
    test(`${ids.join(' ')} a fire, ${state}, ${event}: it ${outcome}, and a line can still put a fire out`, async () => {
      const page = await openFireAtRight()
      const before = fireOf(page)
      enterFire[state](page)
      assert.equal(isAnother(page, before), false, 'the same fire')
      happenToFire[event](page)
      assert.equal(whatHappensTo(page, before), outcome)
      const last = fireOf(page)
      drawToFire(page)
      assert.ok(
        page.advanceUntil(() => isAnother(page, last), 60_000),
        'put out'
      )
    })
  }
}
