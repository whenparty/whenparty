const longestWholeFrame = 0.5
const trials = 3
const slowFrame = 0.024
const framesToJudge = 40

export type Samples = {fewest: number; first: number; most: number}

export class Quality {
  samples: number
  scale = 1
  readonly #limits: Samples
  #isWhole = false
  #slow = 0
  #judged = 0

  constructor(limits: Samples) {
    this.#limits = limits
    this.samples = limits.first
  }

  try(secondsToDraw: () => number): void {
    if (this.#isWhole) return
    this.samples = this.scale = 1
    secondsToDraw()
    for (let trial = 0; trial < trials && !this.#isWhole; trial++) this.#isWhole = secondsToDraw() * this.#limits.first <= longestWholeFrame
    if (this.#isWhole) this.samples = this.#limits.first
    else this.scale = 0.5
  }

  judge(seconds: number): void {
    if (!this.#isWhole) return
    const {fewest, most} = this.#limits
    if (seconds > slowFrame) this.#slow++
    if (++this.#judged < framesToJudge) return
    if (this.#slow > 14) {
      if (this.samples > fewest) this.samples = Math.max(fewest, this.samples - 3)
      else if (this.scale > 0.6) this.scale -= 0.12
    } else if (this.#slow < 2 && this.samples < most) this.samples++
    this.#slow = this.#judged = 0
  }
}
