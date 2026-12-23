// Stryker disable all: it draws or sounds, which a person checks
import {CanvasTexture, DoubleSide, Mesh, MeshLambertMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, type Texture} from 'three'
import type {Sky} from './tale.ts'

type Brush = CanvasRenderingContext2D
type Draw = (brush: Brush, width: number, height: number) => void

const fullTurn = Math.PI * 2
const outlineWhite = '#fff'
const nightBlue = '#17328a'
const skyColour: Record<Sky, string> = {day: '#83c6f2', night: nightBlue, wood: '#9a6238'}

export const paint = (width: number, height: number, draw: Draw): CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!, width, height)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

const once = <Value>(make: () => Value): (() => Value) => {
  let made: {value: Value} | undefined
  return () => (made ??= {value: make()}).value
}

const dot = (brush: Brush, x: number, y: number, radius: number, colour: string): void => {
  brush.fillStyle = colour
  brush.beginPath()
  brush.arc(x, y, radius, 0, fullTurn)
  brush.fill()
}

const pill = (brush: Brush, x: number, y: number, width: number, height: number, radius: number, colour: string): void => {
  brush.fillStyle = colour
  brush.beginPath()
  brush.roundRect(x, y, width, height, radius)
  brush.fill()
}

const stars = (brush: Brush, width: number, count: number): void => {
  for (let index = 0; index < count; index++) dot(brush, (index * 367) % width, ((index * 211) % 600) + 40, 2 + (index % 3), '#ffffffaa')
}

const scallop = (brush: Brush, width: number, height: number, margin: number): void => {
  brush.beginPath()
  brush.moveTo(margin, height)
  brush.lineTo(margin, height * 0.42)
  brush.bezierCurveTo(margin, height * 0.12, width * 0.16, margin, width * 0.27, height * 0.09 + margin)
  brush.bezierCurveTo(width * 0.38, margin * 0.6, width * 0.62, margin * 0.6, width * 0.73, height * 0.09 + margin)
  brush.bezierCurveTo(width * 0.84, margin, width - margin, height * 0.12, width - margin, height * 0.42)
  brush.lineTo(width - margin, height)
  brush.closePath()
}

const dayClouds: Draw = brush => {
  const clouds = [
    [430, 260, 1],
    [1250, 190, 0.8],
    [1700, 330, 1.1]
  ] as const
  const puffs = [
    [0, 0, 60],
    [70, -25, 75],
    [150, 0, 58]
  ] as const
  for (const [x, y, scale] of clouds)
    for (const [right, down, radius] of puffs) dot(brush, x + right * scale, y + down * scale, radius * scale, '#ffffff90')
}

const woodenRoom: Draw = (brush, width, height) => {
  for (let x = 0; x < width; x += 146) {
    brush.fillStyle = (x / 146) % 2 ? '#a56b3f' : '#935b33'
    brush.fillRect(x, 0, 140, height)
    brush.fillStyle = '#6d4024'
    brush.fillRect(x + 140, 0, 6, height)
  }
  const warmth = brush.createRadialGradient(width / 2, height * 0.45, 40, width / 2, height * 0.45, width * 0.5)
  warmth.addColorStop(0, '#ffcf6a90')
  warmth.addColorStop(1, '#ffcf6a00')
  brush.fillStyle = warmth
  brush.fillRect(0, 0, width, height)
  dot(brush, 520, 360, 132, outlineWhite)
  dot(brush, 520, 360, 112, nightBlue)
  dot(brush, 555, 325, 34, '#ffe08a')
  brush.fillStyle = '#d9a066'
  brush.fillRect(510, 248, 20, 224)
  brush.fillRect(408, 350, 224, 20)
}

const skyDetails: Record<Sky, Draw> = {
  day: dayClouds,
  night: (brush, width) => stars(brush, width, 60),
  wood: woodenRoom
}

const paintSky = (sky: Sky): Texture =>
  paint(2048, 980, (brush, width, height) => {
    scallop(brush, width, height, 6)
    brush.fillStyle = outlineWhite
    brush.fill()
    scallop(brush, width, height, 30)
    brush.clip()
    brush.fillStyle = skyColour[sky]
    brush.fillRect(0, 0, width, height)
    skyDetails[sky](brush, width, height)
  })

const skies: Record<Sky, () => Texture> = {
  day: once(() => paintSky('day')),
  night: once(() => paintSky('night')),
  wood: once(() => paintSky('wood'))
}

const paintHill = (colour: string, peaks: number[]): Texture =>
  paint(2048, 300, (brush, width, height) => {
    const ridge = (margin: number): void => {
      const span = (width - 2 * margin) / peaks.length
      brush.beginPath()
      brush.moveTo(margin, height)
      brush.lineTo(margin, height * 0.6)
      peaks.forEach((peak, index) => {
        const start = margin + span * index
        brush.quadraticCurveTo(start + span / 2, height * (1 - peak) + margin * 2, start + span, height * 0.6)
      })
      brush.lineTo(width - margin, height)
      brush.closePath()
    }
    ridge(3)
    brush.fillStyle = outlineWhite
    brush.fill()
    brush.translate(0, 20)
    ridge(20)
    brush.fillStyle = colour
    brush.fill()
  })

const paintOrb = (colour: string, spots: string): Texture =>
  paint(300, 300, brush => {
    dot(brush, 150, 150, 148, outlineWhite)
    dot(brush, 150, 150, 130, colour)
    dot(brush, 105, 115, 22, spots)
    dot(brush, 190, 100, 15, spots)
    dot(brush, 180, 190, 26, spots)
    dot(brush, 110, 200, 13, spots)
  })

const paintSnowflake = (): Texture =>
  paint(256, 256, brush => {
    brush.lineCap = 'round'
    brush.translate(128, 128)
    for (const [colour, thickness] of [
      ['#fff', 30],
      ['#dce6ff', 14]
    ] as const) {
      brush.strokeStyle = colour
      brush.lineWidth = thickness
      for (let ray = 0; ray < 6; ray++) {
        brush.beginPath()
        brush.moveTo(0, 0)
        brush.lineTo(0, -104)
        brush.moveTo(0, -62)
        brush.lineTo(-26, -86)
        brush.moveTo(0, -62)
        brush.lineTo(26, -86)
        brush.stroke()
        brush.rotate(fullTurn / 6)
      }
    }
  })

const paintHalo = (): Texture =>
  paint(256, 256, brush => {
    const light = brush.createRadialGradient(128, 128, 10, 128, 128, 126)
    light.addColorStop(0, '#ffe58aff')
    light.addColorStop(1, '#ffe58a00')
    brush.fillStyle = light
    brush.fillRect(0, 0, 256, 256)
  })

const paintRoad = (): Texture => {
  const road = paint(1024, 200, (brush, width, height) => {
    brush.fillStyle = outlineWhite
    brush.fillRect(0, 0, width, height)
    brush.fillStyle = '#6a6590'
    brush.fillRect(0, 14, width, height - 28)
    brush.fillStyle = '#ffe9b0'
    for (let x = 0; x < width; x += 128) brush.fillRect(x + 20, height / 2 - 8, 70, 16)
  })
  road.wrapS = RepeatWrapping
  return road
}

const paintFloor = (): Texture =>
  paint(1024, 512, (brush, width, height) => {
    brush.fillStyle = outlineWhite
    brush.fillRect(0, 0, width, height)
    for (let y = 8; y < height - 8; y += 62) {
      brush.fillStyle = Math.floor(y / 62) % 2 ? '#c98d58' : '#bd8150'
      brush.fillRect(8, y, width - 16, 58)
    }
  })

const paintCab = (): Texture =>
  paint(1600, 760, (brush, width, height) => {
    pill(brush, 4, 4, width - 8, height, 70, outlineWhite)
    pill(brush, 24, 24, width - 48, height, 56, '#d8303f')
    brush.fillStyle = '#b9233a'
    brush.fillRect(24, height * 0.7, width - 48, height * 0.3)
    brush.fillStyle = '#f2dcc0'
    brush.fillRect(24, height * 0.66, width - 48, 26)
    for (const [x, windowWidth] of [
      [90, 430],
      [850, 650]
    ] as const) {
      pill(brush, x - 18, 72, windowWidth + 36, 386, 70, '#f2dcc0')
      brush.globalCompositeOperation = 'destination-out'
      pill(brush, x, 90, windowWidth, 350, 56, '#000')
      brush.globalCompositeOperation = 'source-over'
    }
  })

const paintWing = (): Texture =>
  paint(1024, 860, (brush, width, height) => {
    const outline = (margin: number): void => {
      brush.beginPath()
      brush.moveTo(margin, height)
      brush.lineTo(margin, height * 0.2 + margin)
      brush.quadraticCurveTo(width * 0.25, margin, width * 0.5, height * 0.1 + margin)
      brush.quadraticCurveTo(width * 0.75, margin, width - margin, height * 0.2 + margin)
      brush.lineTo(width - margin, height)
      brush.closePath()
    }
    const drift = (colour: string, depth: number): void => {
      brush.fillStyle = colour
      brush.beginPath()
      brush.moveTo(0, height)
      brush.lineTo(0, height * (0.7 + depth))
      brush.quadraticCurveTo(width * 0.3, height * (0.55 + depth), width * 0.6, height * (0.7 + depth))
      brush.quadraticCurveTo(width * 0.8, height * (0.76 + depth), width, height * (0.66 + depth))
      brush.lineTo(width, height)
      brush.fill()
    }
    outline(5)
    brush.fillStyle = outlineWhite
    brush.fill()
    outline(28)
    brush.clip()
    brush.fillStyle = nightBlue
    brush.fillRect(0, 0, width, height)
    stars(brush, width, 40)
    drift(outlineWhite, 0)
    drift('#b9c6f3', 0.03)
  })

export const paper = {
  sky: (sky: Sky): Texture => skies[sky](),
  farHill: once(() => paintHill('#b9c6f3', [1.05, 1.2, 0.95])),
  middleHill: once(() => paintHill('#cdd6fa', [1, 0.8, 1.15, 0.9, 1.05])),
  nearHill: once(() => paintHill('#dfe5ff', [0.95, 1.1, 0.85, 1.1, 0.9, 1.05, 0.95])),
  moon: once(() => paintOrb('#ffe08a', '#f3c65c')),
  sun: once(() => paintOrb('#ffc93d', '#ffd662')),
  snowflake: once(paintSnowflake),
  halo: once(paintHalo),
  road: once(paintRoad),
  floor: once(paintFloor),
  cab: once(paintCab),
  wing: once(paintWing),
  dot: once(() => paint(64, 64, brush => dot(brush, 32, 32, 30, outlineWhite)))
}

export const standingSheet = new PlaneGeometry(1, 1).translate(0, 0.5, 0)

export const cutOut = (map: Texture | null): MeshLambertMaterial =>
  new MeshLambertMaterial({map, alphaTest: 0.5, alphaToCoverage: true, side: DoubleSide})

export const standUp = (map: Texture | null, width: number, height: number): Mesh<PlaneGeometry, MeshLambertMaterial> => {
  const mesh = new Mesh(standingSheet, cutOut(map))
  mesh.scale.set(width, height, 1)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
