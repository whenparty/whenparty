import {readFileSync} from 'node:fs'
import {createSecureServer} from 'node:http2'
import https from 'node:https'
import {setTimeout as sleep} from 'node:timers/promises'

const hopByHop = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade'])
const tls = {key: readFileSync('/certs/when.party.key'), cert: readFileSync('/certs/when.party.crt')}
let visitors = 0

const withoutHeaders = (headers, unwanted) => Object.fromEntries(Object.entries(headers).filter(([name]) => !unwanted(name)))

export class FakeInternet {
  build = 'published'
  answersAfter = 0
  refuses = undefined
  requests = []
  #open = 0
  #lastChange = Date.now()
  #sockets = new Set()
  #visitor = `10.1.0.${++visitors}`
  #agent = new https.Agent({keepAlive: true})
  #server = createSecureServer({...tls, allowHTTP1: true}, (request, response) => void this.#answer(request, response))

  constructor() {
    this.#server.on('secureConnection', socket => {
      this.#sockets.add(socket)
      socket.on('error', () => {})
      socket.on('close', () => this.#sockets.delete(socket))
    })
  }

  connect() {
    return new Promise(resolve => this.#server.listen(443, resolve))
  }

  async disconnect() {
    const closed = new Promise(resolve => this.#server.close(resolve))
    for (const socket of this.#sockets) socket.destroy()
    await closed
  }

  async stop() {
    if (this.#server.listening) await this.disconnect()
    this.#agent.destroy()
  }

  async settled() {
    const quiet = 3000
    while (this.#open > 0 || Date.now() - this.#lastChange < quiet) await sleep(100)
  }

  asked(pattern) {
    return this.requests.filter(({url}) => pattern.test(url)).map(({url}) => url)
  }

  async #answer(request, response) {
    if (this.refuses?.test(request.url)) return void request.socket.destroy()
    const entry = {url: request.url}
    this.requests.push(entry)
    this.#open++
    this.#lastChange = Date.now()
    response.on('error', () => {})
    response.on('close', () => {
      this.#open--
      this.#lastChange = Date.now()
    })
    if (this.answersAfter > 0) await sleep(this.answersAfter)
    const forwarded = https.request(
      {
        host: this.build,
        servername: 'blog.when.party',
        path: request.url,
        method: request.method,
        agent: this.#agent,
        rejectUnauthorized: false,
        headers: {
          ...withoutHeaders(request.headers, name => name.startsWith(':')),
          host: 'blog.when.party',
          'cf-connecting-ip': this.#visitor
        }
      },
      answer => {
        entry.status = answer.statusCode
        if (response.destroyed) return void answer.resume()
        response.writeHead(
          answer.statusCode,
          withoutHeaders(answer.headers, name => hopByHop.has(name))
        )
        answer.pipe(response)
      }
    )
    forwarded.on('error', () => response.destroy?.())
    request.pipe(forwarded)
  }
}
