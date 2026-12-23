// Stryker disable all: it draws or sounds, which a person checks
import {
  BoxGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  Shape,
  type Texture,
  Vector3
} from 'three'
import {clamp} from './maths.ts'

export const pageWidth = 5.7
export const pageDepth = 6
export const coverWidth = pageWidth + 0.2
export const coverDepth = pageDepth + 0.35
export const pagesColour = '#f6f5ff'
const forward = 0.2
const sheetLength = pageWidth - 0.1
const sheetParts = 22

type Side = 1 | -1

const frontAngle = (opened: number): number => -(1 - opened) * Math.PI * 0.9999

export const cornersOf = (opened: number): Vector3[] => {
  const angle = frontAngle(opened)
  return [forward - coverDepth / 2, forward + coverDepth / 2].flatMap(z =>
    [0, -0.42].flatMap(y => [
      new Vector3(coverWidth, y, z),
      new Vector3(-coverWidth * Math.cos(angle) - y * Math.sin(angle), -coverWidth * Math.sin(angle) + y * Math.cos(angle), z)
    ])
  )
}

const pagesOf = (side: Side): Mesh => {
  const outline = new Shape()
  outline.moveTo(0, -0.3)
  outline.lineTo(0, -0.16)
  outline.bezierCurveTo(0.12, 0.02, 0.45, 0, 0.9, 0)
  outline.lineTo(pageWidth - 0.12, -0.02)
  outline.lineTo(pageWidth, -0.3)
  outline.closePath()
  const geometry = new ExtrudeGeometry(outline, {depth: pageDepth, bevelEnabled: false, curveSegments: 14}).translate(0, 0, -pageDepth / 2)
  if (side < 0) geometry.rotateY(Math.PI)
  geometry.translate(0, 0, forward)
  const pages = new Mesh(geometry, new MeshLambertMaterial({color: pagesColour, side: DoubleSide}))
  pages.receiveShadow = pages.castShadow = true
  const lineMaterial = new MeshLambertMaterial({color: '#b9b4d6'})
  for (let line = 1; line < 5; line++) {
    const mesh = new Mesh(new BoxGeometry(sheetLength, 0.012, 0.02), lineMaterial)
    mesh.position.set((side * pageWidth) / 2, -0.3 + line * 0.055, pageDepth / 2 + forward + 0.005)
    pages.add(mesh)
  }
  return pages
}

const boardOf = (side: Side, material: MeshLambertMaterial): Mesh => {
  const board = new Mesh(new BoxGeometry(coverWidth, 0.1, coverDepth), material)
  board.position.set((side * coverWidth) / 2, -0.35, forward)
  board.receiveShadow = board.castShadow = true
  return board
}

export class PaperBook {
  readonly group = new Group()
  readonly binding = new MeshLambertMaterial()
  readonly #frontHalf = new Group()
  readonly #front = new MeshLambertMaterial({side: DoubleSide})
  readonly #sheetGeometry = new PlaneGeometry(sheetLength, pageDepth - 0.05, sheetParts, 1)
  readonly #sheet = new Mesh(this.#sheetGeometry, new MeshLambertMaterial({color: '#fff', side: DoubleSide}))

  constructor() {
    const inside = new Group()
    const title = new Mesh(new PlaneGeometry(pageWidth - 0.5, pageDepth - 0.5), this.#front)
    title.rotation.set(Math.PI / 2, 0, Math.PI)
    title.position.set(-coverWidth / 2, -0.405, forward)
    inside.add(pagesOf(-1), boardOf(-1, this.binding), title)
    inside.position.y = -0.02
    this.#frontHalf.position.y = 0.02
    this.#frontHalf.add(inside)
    this.#sheet.castShadow = this.#sheet.receiveShadow = true
    this.#sheet.visible = false
    this.group.add(pagesOf(1), boardOf(1, this.binding), this.#frontHalf, this.#sheet)
  }

  dress(paper: string, front: Texture): void {
    this.binding.color.set(paper)
    this.#front.map?.dispose()
    this.#front.map = front
    this.#front.needsUpdate = true
  }

  pose(opened: number, flight: number, turningSheet: number | null): void {
    this.group.rotation.y = Math.sin(flight * Math.PI) * 0.22 * (1 - opened)
    this.#frontHalf.rotation.z = frontAngle(opened)
    this.#sheet.visible = turningSheet !== null
    if (turningSheet !== null) this.#bendSheet(turningSheet)
  }

  #bendSheet(share: number): void {
    const turn = Math.PI * share
    const curl = -1.5 * Math.sin(turn)
    const positions = this.#sheetGeometry.attributes.position!
    let x = 0
    let y = 0.02
    for (let part = 0; part <= sheetParts; part++) {
      const height = Math.max(0.02, y)
      positions.setXYZ(part, x, height, forward - pageDepth / 2)
      positions.setXYZ(sheetParts + 1 + part, x, height, forward + pageDepth / 2)
      const angle = clamp(turn + curl * (part / sheetParts - 0.62), 0, Math.PI)
      x += (Math.cos(angle) * sheetLength) / sheetParts
      y += (Math.sin(angle) * sheetLength) / sheetParts
    }
    positions.needsUpdate = true
    this.#sheetGeometry.computeVertexNormals()
  }
}
