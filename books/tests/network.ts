import {connect, createServer, type Server, type Socket} from 'node:net'
import type {AddressInfo} from 'node:net'
import {Transform} from 'node:stream'

type Reach = 'site' | 'next build' | 'silence' | 'nothing'

export class Network {
  reach: Reach = 'site'
  readonly #hosts: {readonly site: string; readonly 'next build': string}
  readonly #server: Server
  readonly #open = new Set<Socket>()
  #bytesToPass = Infinity
  #release = (): void => {}
  #released: Promise<void> = Promise.resolve()

  constructor({httpCache}: {httpCache: boolean}) {
    this.#hosts = {site: httpCache ? 'books.when.party' : 'books-uncached', 'next build': 'books-next'}
    this.#server = createServer(browser => this.#join(browser))
  }

  async start(): Promise<string> {
    await new Promise<void>(resolve => this.#server.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`
  }

  stop(): void {
    this.#server.close()
    this.lead('nothing')
  }

  fallSilentAfter(bytes: number): void {
    this.#bytesToPass = bytes
    this.#released = new Promise(resolve => (this.#release = resolve))
  }

  lead(reach: Reach): void {
    this.reach = reach
    this.#bytesToPass = Infinity
    this.#release()
    for (const socket of this.#open) socket.destroy()
  }

  #join(browser: Socket): void {
    this.#keep(browser)
    browser.once('data', () => {
      if (this.reach === 'nothing') return browser.destroy()
      if (this.reach === 'silence') return
      const site = connect(443, this.#hosts[this.reach], () => {
        browser.write('HTTP/1.1 200 Connection established\r\n\r\n')
        browser.pipe(site).pipe(this.#gate()).pipe(browser)
      })
      this.#keep(site)
    })
  }

  #gate(): Transform {
    return new Transform({
      transform: (part: Buffer, _, pass) => {
        this.#bytesToPass -= part.length
        if (this.#bytesToPass >= 0) pass(null, part)
        else void this.#released.then(() => pass(null, part))
      }
    })
  }

  #keep(socket: Socket): void {
    this.#open.add(socket)
    socket.on('error', () => {})
    socket.on('close', () => this.#open.delete(socket))
  }
}
