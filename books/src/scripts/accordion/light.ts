// Stryker disable all: it draws, which a person checks
import {
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  type IUniform,
  MeshLambertMaterial,
  type Object3D,
  RepeatWrapping,
  type Texture,
  Vector3
} from 'three'
import {letLeavesThrough} from './leaf-light.ts'

const towardsSun = new Vector3(0.9, 0.72, 0.42).normalize()
const sunDistance = 24
const leafSheet = 512

const randomFrom = (seed: number) => (): number => (seed = (seed * 16807) % 2147483647) / 2147483647

const paintLeaves = (): Texture => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = leafSheet
  const brush = canvas.getContext('2d')!
  brush.fillStyle = '#fff'
  brush.fillRect(0, 0, leafSheet, leafSheet)
  brush.fillStyle = '#0003'
  const random = randomFrom(7)
  for (let branch = 0; branch < 7; branch++) {
    const branchX = random() * leafSheet
    const branchY = random() * leafSheet
    const direction = random() * 6.28
    for (let leaf = 0; leaf < 8; leaf++) {
      const x = branchX + Math.cos(direction) * leaf * 17 + (random() - 0.5) * 34
      const y = branchY + Math.sin(direction) * leaf * 17 + (random() - 0.5) * 34
      const length = 20 + random() * 20
      const angle = direction + (random() - 0.5) * 2.2
      for (let layer = 5; layer > 0; layer--)
        for (const aside of [-leafSheet, 0, leafSheet])
          for (const above of [-leafSheet, 0, leafSheet]) {
            brush.beginPath()
            brush.ellipse(x + aside, y + above, length * (0.55 + layer * 0.11), length * 0.42 * (0.4 + layer * 0.15), angle, 0, Math.PI * 2)
            brush.fill()
          }
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

export class LeafLight {
  readonly uniforms: Record<'second' | 'focus' | 'confusion', IUniform<number>> & Record<string, IUniform> = {
    second: {value: 0},
    focus: {value: 8},
    confusion: {value: 0},
    leaves: {value: paintLeaves()},
    leavesAcross: {value: new Vector3()},
    leavesUp: {value: new Vector3()}
  }
  readonly #sun = new DirectionalLight(new Color(1, 0.85, 0.64), 4.1)

  constructor(world: Object3D) {
    const {leavesAcross, leavesUp} = this.uniforms
    leavesAcross!.value.crossVectors(new Vector3(0, 1, 0), towardsSun).normalize()
    leavesUp!.value.crossVectors(towardsSun, leavesAcross!.value)
    this.#sun.castShadow = true
    const {shadow} = this.#sun
    shadow.mapSize.set(2048, 2048)
    shadow.bias = -0.0006
    shadow.normalBias = 0.02
    shadow.radius = 3
    Object.assign(shadow.camera, {left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50})
    world.add(this.#sun, this.#sun.target, new HemisphereLight(new Color(1, 0.9, 0.78), new Color(0.62, 0.42, 0.3), 1.55))
  }

  shineOn(z: number): void {
    const {position, target} = this.#sun
    target.position.set(0, 0, z)
    position.copy(towardsSun).multiplyScalar(sunDistance).add(target.position)
    target.updateMatrixWorld()
  }

  cover(map: Texture): MeshLambertMaterial {
    const material = new MeshLambertMaterial({map, vertexColors: true, side: DoubleSide})
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms)
      Object.assign(shader, letLeavesThrough(shader))
    }
    return material
  }

  dispose(): void {
    this.uniforms.leaves!.value.dispose()
    this.#sun.dispose()
  }
}
