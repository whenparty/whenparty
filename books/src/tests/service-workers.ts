class FakeWorker extends EventTarget {
  state = 'installing'

  become(state: 'installed' | 'redundant'): void {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

export class FakeServiceWorkers extends EventTarget {
  controller: FakeWorker | null = null
  registered: string[] = []
  refusal: Error | undefined
  hangs = false
  installing: FakeWorker | null = null
  next: FakeWorker | null = null
  updates = 0

  async register(url: string) {
    if (this.refusal) throw this.refusal
    this.registered.push(url)
    if (this.hangs) await new Promise(() => {})
    const workers = this
    return {
      get installing() {
        return workers.installing
      },
      update: async (): Promise<void> => {
        this.updates++
        this.installing = this.next
        this.next = null
      }
    }
  }

  install(): FakeWorker {
    return (this.installing = new FakeWorker())
  }

  offer(): FakeWorker {
    return (this.next = new FakeWorker())
  }

  finish(state: 'installed' | 'redundant'): void {
    const worker = this.installing!
    this.installing = null
    worker.become(state)
  }

  takePage(): void {
    this.controller = new FakeWorker()
    this.dispatchEvent(new Event('controllerchange'))
  }
}
