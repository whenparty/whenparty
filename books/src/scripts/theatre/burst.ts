// Stryker disable all: it draws or sounds, which a person checks
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  SRGBColorSpace
} from 'three'
import {clamp, mix} from './maths.ts'
import {paper} from './paper.ts'
import type {Show} from './show.ts'

const rayCount = 9
const sparkCount = 260
const sparkSeconds = 3.4
const sparkSize = 0.15
const goldenAngle = 2.399

const paintRay = (): DataTexture => {
  const width = 128
  const height = 256
  const pixels = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const far = y / (height - 1)
      const aside = Math.abs((2 * x) / (width - 1) - 1)
      const core = clamp(1 - aside / (0.14 + 0.84 * far))
      const light = (1 - far) ** 1.5 * core * core * (3 - 2 * core)
      pixels.set([255 * light, (190 + 45 * (1 - far)) * light, (95 + 70 * (1 - far)) * light, 150 * light], (y * width + x) * 4)
    }
  const texture = new DataTexture(pixels, width, height)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

const rayMaterial = (map: DataTexture): MeshBasicMaterial =>
  new MeshBasicMaterial({
    map,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneFactor
  })

export class Burst {
  readonly group = new Group()
  readonly #lamp = new PointLight('#ffcf7a', 0, 16, 1.4)
  readonly #rays: {mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; width: number; length: number}[]
  readonly #places = new BufferAttribute(new Float32Array(sparkCount * 3), 3)
  readonly #speeds = new Float32Array(sparkCount * 3)
  readonly #sparks: Points<BufferGeometry, PointsMaterial>
  #age = Infinity
  #clock = 0

  constructor() {
    const sheet = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
    const texture = paintRay()
    this.#rays = Array.from({length: rayCount}, (_, index) => {
      const mesh = new Mesh(sheet, rayMaterial(texture))
      mesh.position.set(0, 0.05, 0.1 + ((index % 3) - 1) * 0.7)
      return {mesh, width: 3.6 + (index % 3), length: 7 + (index % 4) * 0.8}
    })
    const colours = new BufferAttribute(new Float32Array(sparkCount * 3), 3)
    for (let spark = 0; spark < sparkCount; spark++) {
      if (spark % 3) colours.setXYZ(spark, 1, 1, 1)
      else colours.setXYZ(spark, 1, 0.72, 0.2)
    }
    this.#sparks = new Points(
      new BufferGeometry().setAttribute('position', this.#places).setAttribute('color', colours),
      new PointsMaterial({map: paper.dot(), size: sparkSize, alphaTest: 0.5, vertexColors: true})
    )
    this.#sparks.frustumCulled = false
    this.#lamp.position.set(0, 2, 0.8)
    this.group.add(...this.#rays.map(({mesh}) => mesh), this.#lamp, this.#sparks)
  }

  launch(): void {
    this.#age = 0
    for (let spark = 0; spark < sparkCount; spark++) {
      const angle = spark * goldenAngle
      const reach = (spark * 0.618) % 1
      this.#places.setXYZ(spark, Math.cos(angle) * reach * 1.6, 0.1, Math.sin(angle) * reach * 1.6 + 0.3)
      this.#speeds.set([Math.cos(angle) * (1 + reach * 4.6), 5 + ((spark * 0.377) % 1) * 8, Math.sin(angle) * 2.2], spark * 3)
    }
  }

  tick(seconds: number, {state, opened, glow, flight}: Pick<Show, 'state' | 'opened' | 'glow' | 'flight'>): void {
    this.#clock += seconds
    this.#lamp.intensity = glow * 13
    this.#rays.forEach(({mesh, width, length}, index) => {
      mesh.visible = glow > 0.01
      const sway = Math.sin(this.#clock * 0.9 + index * 1.7) * 0.05 * opened
      mesh.rotation.z = (Math.PI * opened * (index + 0.5)) / rayCount - Math.PI / 2 + sway
      mesh.scale.set(width * clamp(opened * 1.6, 0.05), length * mix(0.35, 1, glow), 1)
      mesh.material.opacity = glow * 0.8
      mesh.material.color.setScalar(glow * 0.8)
    })
    this.#age = flight === 0 ? Infinity : this.#age + seconds
    this.#sparks.visible = this.#age < sparkSeconds
    if (this.#sparks.visible) this.#fly(seconds, state === 'closing' ? clamp(flight * 2) : 1)
  }

  #fly(seconds: number, share: number): void {
    const places = this.#places.array as Float32Array
    const speeds = this.#speeds
    for (let spark = 0; spark < sparkCount * 3; spark += 3) {
      speeds[spark + 1]! -= 7 * seconds
      for (let axis = spark; axis < spark + 3; axis++) {
        speeds[axis]! *= 1 - seconds * 0.9
        places[axis]! += speeds[axis]! * seconds
      }
    }
    this.#places.needsUpdate = true
    this.#sparks.material.size = sparkSize * share * clamp((sparkSeconds - this.#age) / 0.8)
  }
}
