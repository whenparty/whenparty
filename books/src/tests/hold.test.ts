import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Hold} from '../scripts/save/hold.ts'
import {type Event, type State, table} from './hold.states.ts'
import {middle} from './plan.ts'
import {answered, newStage, readAt, type Stage} from './stage.ts'

type Held = Stage & {hold: Hold}

const raise = async (): Promise<Held> => {
  const stage: Stage = newStage({changed: () => hold.follow()})
  const hold = new Hold(() => stage.show)
  await readAt(stage, middle)
  return {...stage, hold}
}

const reach: {readonly [S in State]: (stage: Held) => void} = {
  told: () => {},
  pausedByReader: ({show}) => show.togglePause(),
  held: ({hold}) => hold.hold(),
  heldInPause: ({show, hold}) => {
    show.togglePause()
    hold.hold()
  },
  heldWhileTurning: ({show, hold}) => {
    show.turn(1)
    hold.hold()
  }
}

const happen: {readonly [E in Event]: (stage: Held) => Promise<void> | void} = {
  dialogOpens: ({hold}) => hold.hold(),
  dialogCloses: ({hold}) => hold.release(),
  pageComes: async stage => {
    stage.show.turn(1)
    while (stage.show.state !== 'telling') await stage.pass(0.05)
    await stage.pass(1.5)
  },
  playFromOutside: ({voice}) => voice.playFromOutside(),
  bookShuts: async ({show, pass}) => {
    show.close()
    while (show.state !== 'closing') await pass(0.05)
  }
}

const course = ({show, voice}: Stage): string => {
  if (show.state === 'closing') return 'shuts'
  if (show.state === 'turning') return 'turns'
  assert.equal(voice.sounding, !show.paused, 'the voice goes with the page')
  return show.paused ? 'stands' : 'goes on'
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the tale is ${state}`, async () => {
      const stage = await raise()
      reach[state](stage)
      await answered()
      await happen[event](stage)
      if (event !== 'pageComes') await stage.pass(0.1)
      assert.equal(course(stage), cell.outcome)
    })
  }

test('a press breaks the tale: a page that came under the dialog speaks once the dialog closes', async () => {
  const stage = await raise()
  reach.heldWhileTurning(stage)
  await happen.pageComes(stage)
  stage.hold.release()
  await stage.pass(1.5)
  assert.equal(course(stage), 'goes on')
})

test('a press breaks the tale: a dialog that closes after its book was shut leaves the book opened next alone', async () => {
  const stage = await raise()
  stage.hold.hold()
  stage.show.close()
  await stage.until('shut')
  stage.hold.release()
  await readAt(stage, middle)
  stage.show.togglePause()
  stage.hold.release()
  await stage.pass(0.1)
  assert.equal(course(stage), 'stands')
})
