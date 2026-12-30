import type {Activity, Finger, Shell, Touch} from '../activity.ts'
import {pickOne} from '../chance.ts'
import {clamp, distance} from '../geometry.ts'
import {showHint} from '../hint.ts'
import {translate} from '../language.ts'
import {at, flower, fullTurn, ink, palette, pop, stroke} from '../pen.ts'
import {blop, wakeSound} from '../sound.ts'
import {context, motion, now, unit} from '../stage.ts'
import {clearField, field, isFreePlay, resetFields, switchField, type Road} from './field.ts'
import {drawFire, ignite, keepFireInWindow, reachFire, spray, type Jet} from './fire.ts'
import {drawFreeCar, meet} from './free-cars.ts'
import {drawLandscape, paintLandscape} from './landscape.ts'
import {bake, giveCar, link, newRoad, placeItems} from './roads.ts'
import {keepStoryInWindow, nextStory, repeatStory, resetStories, showStories} from './scene.ts'
import {drawRoads, flyover, pave, repave, resizeRoads} from './surface.ts'
import {attach, drawTask, finishRoad} from './task.ts'
import {vehicles} from './vehicles.ts'

const shortestRoad = 90
const reachOfVehicle = 140

const growFlower = ({points}: Finger): void => {
  const [x, y] = points[0]
  field.flowers.push({x, y: y + 20 * unit, since: now, colour: pickOne(palette)[0], size: 1.3})
  blop()
}

const drawPavement = (alpha = 1): void => {
  if (!alpha) {
    return
  }
  context.globalAlpha = alpha
  drawRoads()
  for (const road of field.roads) {
    if (road.isLive && road.path) {
      pave(road, context)
    }
  }
  context.globalAlpha = 1
}

const drawFreePlay = (seconds: number): Jet[] => {
  if (!field.fire) {
    ignite()
  }
  drawPavement()
  const jets = [...field.roads].flatMap(road => {
    field.crossings.filter(({over}) => over === road).forEach(flyover)
    return drawFreeCar(road, seconds) ?? []
  })
  drawFire()
  meet()
  return jets
}

const drawStory = (seconds: number): Jet[] => {
  if (!field.scene) {
    nextStory()
  }
  const scene = field.scene!
  const shown = scene.doneAt ? clamp(4.1 - (now - scene.doneAt), 0, 1) : 1
  drawPavement(shown)
  for (const road of field.roads) {
    if (road.isLive || !road.points.length) {
      bake(road)
    }
  }
  if (shown === 1) {
    field.crossings.forEach(flyover)
  }
  const jets = drawTask(scene, seconds)
  drawFire()
  return jets
}

const finishFreeRoad = (road: Road, finger: Finger): void => {
  bake(road)
  if (road.length < shortestRoad * unit) {
    field.roads.splice(field.roads.indexOf(road), 1)
    growFlower(finger)
    return
  }
  giveCar(road)
  link(road)
  repave()
  reachFire(road)
  if (!road.goal) {
    placeItems(road)
  }
}

const press = (finger: Finger): Touch => {
  const drawnOn = field
  let road: Road | null = null
  return {
    begin() {
      if (field !== drawnOn) {
        return
      }
      road = newRoad(finger.points)
      field.roads.push(road)
      const {scene} = field
      if (scene && !scene.doneAt && distance(finger.points[0], scene.car.at) < reachOfVehicle * unit) {
        attach(road, scene)
      }
    },
    lift() {
      if (field !== drawnOn) {
        return
      }
      if (!road) {
        if (!finger.isPalm) {
          growFlower(finger)
        }
        return
      }
      road.isLive = false
      if (field.scene) {
        finishRoad(road, field.scene)
      } else {
        finishFreeRoad(road, finger)
      }
    }
  }
}

const drawTile = (): void => {
  context.fillStyle = '#e89b72'
  context.beginPath()
  context.ellipse(50, 104, 80, 46, 0, 0, fullTurn)
  context.fill()
  const road = new Path2D('M-6 78C24 60 60 92 106 66')
  stroke(road, '#3d3654', 15)
  context.setLineDash([5, 5])
  stroke(road, '#ffe08a', 1.4)
  context.setLineDash([])
  const sway = Math.sin(now * 0.8) * motion
  at(50 + sway * 9, 75 + sway * 1.5, -0.02, 0.62, () => vehicles.fire(sway * 8, 0))
}

export const newRoads = ({element, endLines}: Shell): Activity => {
  const modeButton = element('mode')
  resetFields()
  resetStories()

  const labelMode = (): void => {
    const mode = translate(isFreePlay ? 'freePlay' : 'tasks')
    modeButton.querySelector('span')!.textContent = mode
    modeButton.setAttribute('aria-label', `${translate('roadMode')}: ${mode}`)
    modeButton.classList.toggle('free', isFreePlay)
  }

  const showWhatToDraw = (): void => {
    const {scene} = field
    const story = scene ? translate(`story.${scene.story.name}.say`) : translate('hintRoad')
    showHint(isFreePlay ? translate('hintFreePlay') : story, ink)
  }

  modeButton.addEventListener('click', () => {
    wakeSound()
    endLines()
    switchField()
    repave()
    labelMode()
    showWhatToDraw()
    showStories(!isFreePlay)
    blop()
  })

  return {
    name: 'road',
    background: '#ffb877',
    drawTile,
    open() {
      modeButton.hidden = false
      labelMode()
      showWhatToDraw()
      showStories(!isFreePlay)
    },
    close() {
      modeButton.hidden = true
    },
    resize() {
      paintLandscape()
      resizeRoads()
      keepStoryInWindow()
      keepFireInWindow()
      repave()
    },
    draw(seconds) {
      drawLandscape()
      for (const {colour, since, size, x, y} of field.flowers) {
        flower(x, y, pop((now - since) * 3) * unit * size, colour)
      }
      for (const jet of isFreePlay ? drawFreePlay(seconds) : drawStory(seconds)) {
        spray(jet, seconds)
      }
    },
    clear() {
      clearField()
      repave()
      if (!isFreePlay) {
        repeatStory()
      }
    },
    press
  }
}
