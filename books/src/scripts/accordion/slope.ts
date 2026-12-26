// Stryker disable all: it draws, which a person checks
import {BufferAttribute, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, type Material, Mesh} from 'three'
import {pageWidth} from './folds.ts'

const parts = 18

export type Edge = {y: number; z: number}

export class Slope<Paper extends Material> {
  readonly mesh: Mesh<BufferGeometry, Paper>
  readonly #position = this.#attribute()
  readonly #normal = this.#attribute()
  readonly #colour = this.#attribute()

  constructor(paper: Paper, order: number) {
    const geometry = new BufferGeometry()
    const rows = Array.from({length: parts + 1}, (_, part) => part)
    geometry.setAttribute('position', this.#position)
    geometry.setAttribute('normal', this.#normal)
    geometry.setAttribute('color', this.#colour)
    geometry.setAttribute(
      'uv',
      new Float32BufferAttribute(
        rows.flatMap(part => [0, 1 - part / parts, 1, 1 - part / parts]),
        2
      )
    )
    geometry.setIndex(
      rows.slice(0, parts).flatMap(part => [2 * part, 2 * part + 2, 2 * part + 1, 2 * part + 1, 2 * part + 2, 2 * part + 3])
    )
    this.mesh = new Mesh(geometry, paper)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.renderOrder = order
  }

  bend(top: Edge, foot: Edge, bulge: number, gap: number): void {
    const down = foot.y - top.y
    const forward = foot.z - top.z
    const length = Math.hypot(down, forward)
    const side = forward < 0 ? -1 : 1
    const outY = (side * forward) / length
    const outZ = (-side * down) / length
    for (let part = 0; part <= parts; part++) {
      const share = part / parts
      const out = bulge * Math.sin(Math.PI * share)
      const lean = (bulge * Math.PI * Math.cos(Math.PI * share)) / length
      const y = top.y + down * share + outY * out
      const z = top.z + forward * share + outZ * out
      const normalY = outY - (lean * down) / length
      const normalZ = outZ - (lean * forward) / length
      const size = Math.hypot(normalY, normalZ)
      const open = 0.34 + (0.66 * gap) / Math.hypot(gap, (top.y - y) * 1.25 + 1e-4)
      for (const edge of [0, 1]) {
        const corner = part * 2 + edge
        this.#position.setXYZ(corner, (edge - 0.5) * pageWidth, y, z)
        this.#normal.setXYZ(corner, 0, normalY / size, normalZ / size)
        this.#colour.setXYZ(corner, open, open * (0.93 + 0.07 * open), open * (0.86 + 0.14 * open))
      }
    }
    this.#position.needsUpdate = this.#normal.needsUpdate = this.#colour.needsUpdate = true
  }

  #attribute(): BufferAttribute {
    return new BufferAttribute(new Float32Array((parts + 1) * 6), 3).setUsage(DynamicDrawUsage)
  }
}
