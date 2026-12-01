import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createNetcode, type Clock, type GameHandlers, type Netcode} from '@whenparty/netcode'
import {title} from '../tictactoe.ts'
import {jsdomPage, type PageHarness} from './jsdom-page.ts'

type Rooms = Parameters<typeof createNetcode>[2]['rooms']
type RoomHandlers = Parameters<Rooms['create']>[2]
type Room = NonNullable<ReturnType<Rooms['create']>>
type JoinRequest = Parameters<NonNullable<RoomHandlers['joinRequest']>>[0]

const code = 'BCDFG'

const parseCode = (text: string): string | null => {
  const code = text.replace(/[\s-]/gu, '').replace(/[a-z]/g, letter => letter.toUpperCase())
  return /^[23456789BCDFGHJKMNPQRSTVWXYZ]{5}$/.test(code) ? code : null
}

class FakeRooms {
  readonly #deliveries: (() => void)[] = []
  owner: RoomHandlers | null = null
  readonly members = new Map<number, {readonly handlers: RoomHandlers; joined: boolean}>()
  #next = 2
  ownerOnline = true
  readonly #waiting: (() => void)[] = []

  ownerComesOnline(): void {
    this.ownerOnline = true
    this.#waiting.splice(0).forEach(ask => ask())
  }

  deliver(delivery: () => void): void {
    this.#deliveries.push(delivery)
  }

  flush(): void {
    for (let delivery = this.#deliveries.shift(); delivery !== undefined; delivery = this.#deliveries.shift()) {
      delivery()
    }
  }

  toMember(number: number, tell: (handlers: RoomHandlers) => unknown): void {
    const member = this.members.get(number)
    if (member?.joined) {
      this.deliver(() => tell(member.handlers))
    }
  }

  toOwner(tell: (handlers: RoomHandlers) => unknown): void {
    this.deliver(() => this.owner !== null && tell(this.owner))
  }

  rooms(): Rooms {
    return {
      parseCode,
      create: (_appId, _waitingSeconds, handlers) => {
        this.owner = handlers
        this.toOwner(owner => owner.created?.(code, 1))
        return this.#ownerRoom()
      },
      join: (_appId, codeText, joinData, handlers) => this.#join(codeText, joinData, handlers),
      return: () => null
    }
  }

  #ownerRoom(): Room {
    return {
      send: text => {
        for (const number of this.members.keys()) {
          this.toMember(number, member => member.text?.(String(text), 1))
        }
        return true
      },
      sendTo: (number, text) => {
        this.toMember(number, member => member.text?.(String(text), 1))
        return true
      },
      setRecordData: () => true,
      leave: () => {
        for (const number of this.members.keys()) {
          this.toMember(number, member => member.ended?.({reason: 'room closed'}))
        }
        this.owner = null
      }
    }
  }

  #join(codeText: string, joinData: unknown, handlers: RoomHandlers): Room {
    assert.equal(parseCode(codeText), code)
    const number = this.#next++
    const member = {handlers, joined: false}
    this.members.set(number, member)
    const request: JoinRequest = {
      number,
      joinData: joinData as JoinRequest['joinData'],
      letIn: () => {
        this.deliver(() => {
          member.joined = true
          handlers.letIn?.()
          handlers.joined?.(number)
        })
        this.toOwner(owner => owner.participantJoined?.(number, 'visible'))
        return true
      },
      refuse: data => {
        this.deliver(() => handlers.failed?.({reason: 'refused', joinData: data as JoinRequest['joinData']}))
        return true
      }
    }
    const ask = (): void => {
      this.deliver(() => handlers.asked?.())
      this.toOwner(owner => owner.joinRequest?.(request))
    }
    if (this.ownerOnline) {
      ask()
    } else {
      this.deliver(() => handlers.waitingForOwner?.())
      this.#waiting.push(ask)
    }
    return {
      send: text => {
        this.toOwner(owner => owner.text?.(String(text), number))
        return true
      },
      sendTo: () => true,
      setRecordData: () => true,
      leave: () => this.toOwner(owner => owner.participantLeft?.(number))
    }
  }
}

class FakeClock implements Clock {
  #now = 1_000_000
  #next = 1
  #timers: {readonly id: number; readonly at: number; readonly callback: () => void}[] = []

  now(): number {
    return this.#now
  }

  setTimeout(callback: () => void, milliseconds: number): unknown {
    const id = this.#next++
    this.#timers.push({id, at: this.#now + milliseconds, callback})
    return id
  }

  clearTimeout(timer: unknown): void {
    this.#timers = this.#timers.filter(each => each.id !== timer)
  }

  advance(milliseconds: number, server: FakeRooms): void {
    const end = this.#now + milliseconds
    for (;;) {
      const [due] = this.#timers.filter(timer => timer.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)
      if (due === undefined) {
        break
      }
      this.#timers = this.#timers.filter(timer => timer !== due)
      this.#now = due.at
      due.callback()
      server.flush()
    }
    this.#now = end
  }
}

const player = (server: FakeRooms, clock: FakeClock): PageHarness => {
  const real = (handlers: GameHandlers, h: PageHarness): Netcode =>
    createNetcode(title, handlers, {
      rooms: server.rooms(),
      clock,
      visibility: {
        get hidden() {
          return !h.visible
        },
        onChange: listener => h.window.document.addEventListener('visibilitychange', listener)
      },
      random: () => 0
    })
  const h = jsdomPage('', real)
  h.person.open()
  server.flush()
  return h
}

const act = (server: FakeRooms, step: () => void): void => {
  step()
  server.flush()
}

const startedGame = (): {server: FakeRooms; clock: FakeClock; host: PageHarness; guest: PageHarness} => {
  const server = new FakeRooms()
  const clock = new FakeClock()
  const host = player(server, clock)
  act(server, () => host.person.startPressed())
  assert.equal(host.view.code, code)
  assert.equal(host.view.status, 'Waiting for a second player. Send them the code.')
  const guest = player(server, clock)
  act(server, () => guest.person.submitted('bc dfg'))
  assert.equal(host.view.status, 'Your turn. You are X.')
  assert.equal(guest.view.status, 'You are O. X to move.')
  return {server, clock, host, guest}
}

test('the page with the real netcode: two players play a match to a win and the next one, the host refuses a third player and leaves', () => {
  const {server, clock, host, guest} = startedGame()
  for (const [mover, cell] of [
    [host, 0],
    [guest, 3],
    [host, 1],
    [guest, 4],
    [host, 2]
  ] as const) {
    assert.equal(mover.view.playable[cell], true, `cell ${cell}`)
    act(server, () => mover.person.cellClicked(cell))
  }
  assert.equal(host.view.status, 'X wins in the top row.')
  assert.equal(guest.view.status, 'X wins in the top row.')
  assert.deepEqual(guest.view.winning, [0, 1, 2])
  act(server, () => host.person.startNextPressed())
  assert.equal(host.view.status, 'Your turn. You are X.')
  assert.deepEqual(guest.view.board, Array(9).fill(null))

  const third = player(server, clock)
  act(server, () => third.person.submitted(code))
  assert.equal(third.view.status, `Waiting for the host of ${code} to let you in…`)
  assert.deepEqual(host.said, ['A player wants to join.'])
  act(server, () => host.person.answered(host.view.requests[0] ?? -1, false))
  assert.equal(third.view.status, `The host of ${code} did not let you in or did not answer within a minute.`)

  act(server, () => host.person.leavePressed())
  assert.equal(host.view.screen, 'lobby')
  assert.equal(guest.view.status, 'The room is closed, so the game is over.')
})

test('the page with the real netcode: the game goes on after a new player waited for the host, the server, the host and the guest were away, a match ends when the guest stays hidden, and the game ends when the host stays away', () => {
  const {server, clock, host, guest} = startedGame()
  server.ownerOnline = false
  const third = player(server, clock)
  act(server, () => third.person.submitted(code))
  assert.equal(third.view.status, `Waiting for the host of ${code} to come back…`)
  act(server, () => server.ownerComesOnline())
  act(server, () => host.person.answered(host.view.requests[0] ?? -1, true))
  assert.equal(third.view.status, 'You are watching. X to move.')

  act(server, () => server.owner?.serverLost?.())
  assert.equal(host.view.status, 'New players cannot join right now: the game server is out of reach. Your turn. You are X.')
  act(server, () => server.owner?.serverBack?.())
  assert.equal(host.view.status, 'Your turn. You are X.')

  act(server, () => {
    server.owner?.participantLost?.(2)
    server.toMember(2, member => member.ownerLost?.())
  })
  assert.equal(guest.view.status, 'The connection to the host is lost. The game goes on when it is back.')
  assert.equal(host.view.status, 'Paused: O is away. The match goes on when they are back.')
  act(server, () => {
    server.toMember(2, member => member.ownerBack?.())
    server.owner?.participantBack?.(2, 'visible')
  })
  assert.equal(guest.view.status, 'You are O. X to move.')
  assert.equal(host.view.status, 'Your turn. You are X.')

  act(server, () => server.owner?.visibility?.(2, 'hidden'))
  assert.equal(host.view.status, 'Paused: O is away. The match goes on when they are back.')
  clock.advance(599_999, server)
  assert.equal(guest.view.status, 'Paused: O is away. The match goes on when they are back.')
  clock.advance(1, server)
  assert.equal(host.view.status, 'O was away too long, so the match is over.')
  assert.equal(guest.view.status, 'O was away too long, so the match is over.')

  act(server, () => server.toMember(2, member => member.ended?.({reason: 'owner away'})))
  assert.equal(guest.view.status, 'The connection was lost for too long, so the game is over.')
})
