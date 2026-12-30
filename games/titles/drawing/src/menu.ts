import type {Activity} from './activity.ts'
import {translate} from './language.ts'
import {layOutMenu, type Tile} from './menu-layout.ts'
import {box, ink} from './pen.ts'
import {context, height, width} from './stage.ts'

export const menuBackground = '#fff3dc'
const corner = 36

export interface Menu {
  readonly show: () => void
  readonly hide: () => void
  readonly draw: () => void
}

const drawTile = ({background, drawTile, name}: Activity, {size, x, y}: Tile): void => {
  context.save()
  context.translate(x, y)
  box('#2a1b3d26', 0, 6, size, size, corner)
  box(background, 0, 0, size, size, corner)
  context.clip()
  context.scale(size / 100, size / 100)
  drawTile()
  context.restore()
  context.fillStyle = ink
  context.font = `700 ${width < 640 ? 18 : 24}px "Balsamiq Sans",sans-serif`
  context.textAlign = 'center'
  context.fillText(translate(name), x + size / 2, y + size + 28)
}

export const newMenu = (box: HTMLElement, activities: readonly Activity[], choose: (activity: Activity) => void): Menu => {
  let tiles: Tile[] = []

  const buttonOf = (activity: Activity, {size, x, y}: Tile): HTMLButtonElement => {
    const button = box.ownerDocument.createElement('button')
    button.type = 'button'
    button.setAttribute('aria-label', translate(activity.name))
    Object.assign(button.style, {left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px`})
    button.addEventListener('click', () => choose(activity))
    return button
  }

  return {
    show() {
      tiles = layOutMenu(activities.length, width, height)
      box.replaceChildren(...activities.map((activity, i) => buttonOf(activity, tiles[i])))
      box.hidden = false
    },
    hide() {
      box.hidden = true
    },
    draw() {
      context.fillStyle = menuBackground
      context.fillRect(0, 0, width, height)
      activities.forEach((activity, i) => drawTile(activity, tiles[i]))
    }
  }
}
