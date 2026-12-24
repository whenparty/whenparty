import {connect, createServer, type Server, type Socket} from 'node:net'
import type {AddressInfo} from 'node:net'

type Reach = 'site' | 'next build' | 'silence' | 'nothing'

const hosts = {site: 'books.when.party', 'next build': 'books-next'} as const

export class Network {
  reach: Reach = 'site'
  readonly #server: Server
  readonly #open = new Set<Socket>()

  constructor() {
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

  lead(reach: Reach): void {
    this.reach = reach
    for (const socket of this.#open) socket.destroy()
  }

  #join(browser: Socket): void {
    this.#keep(browser)
    browser.once('data', () => {
      if (this.reach === 'nothing') return browser.destroy()
      if (this.reach === 'silence') return
      const site = connect(443, hosts[this.reach], () => {
        browser.write('HTTP/1.1 200 Connection established\r\n\r\n')
        browser.pipe(site).pipe(browser)
      })
      this.#keep(site)
    })
  }

  #keep(socket: Socket): void {
    this.#open.add(socket)
    socket.on('error', () => {})
    socket.on('close', () => this.#open.delete(socket))
  }
}
