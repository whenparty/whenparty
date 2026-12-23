// Stryker disable all: it draws or sounds, which a person checks
import type {Texture} from 'three'
import {paint} from './paper.ts'
import type {Cover} from './tale.ts'

const width = 1024
const height = 1080
const gold = '#ffc93d'
const titleSize = 97

export const paintCover = (cover: Cover, title: string, pictures: HTMLImageElement[]): Texture =>
  paint(width, height, brush => {
    brush.fillStyle = cover.paper
    brush.fillRect(0, 0, width, height)
    brush.strokeStyle = gold
    brush.lineWidth = 12
    brush.beginPath()
    brush.roundRect(24, 24, width - 48, height - 48, 60)
    brush.stroke()
    brush.fillStyle = cover.disc
    brush.lineWidth = 10
    brush.beginPath()
    brush.arc(width / 2, height * 0.6, 330, 0, Math.PI * 2)
    brush.fill()
    brush.stroke()
    cover.pictures.forEach((place, index) => {
      const picture = pictures[index]!
      const pictureWidth = (place.width / 100) * width
      const pictureHeight = (pictureWidth * picture.naturalHeight) / picture.naturalWidth
      brush.drawImage(picture, (place.left / 100) * width, (place.top / 100) * height, pictureWidth, pictureHeight)
    })
    brush.fillStyle = '#fff'
    brush.textAlign = 'center'
    brush.font = `${titleSize}px Alice, Georgia, serif`
    brush.fillText(title, width / 2, 190, width - 120)
  })
