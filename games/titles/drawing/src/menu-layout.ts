export interface Tile {
  readonly x: number
  readonly y: number
  readonly size: number
}

export const buttonsHeight = 84
export const nameHeight = 34

export const layOutMenu = (count: number, width: number, height: number): Tile[] => {
  const gap = Math.min(width, height) * 0.035
  const room = {wide: width - gap * 2, high: height - buttonsHeight - gap}
  const sizeIn = (columns: number): number => {
    const rows = Math.ceil(count / columns)
    return Math.min((room.wide - gap * (columns - 1)) / columns, (room.high - gap * (rows - 1)) / rows - nameHeight)
  }
  const columns = Array.from({length: count}, (_, i) => i + 1).reduce((best, other) => (sizeIn(other) > sizeIn(best) ? other : best), 1)
  const size = Math.floor(sizeIn(columns))
  const rows = Math.ceil(count / columns)
  const top = buttonsHeight + (room.high - (rows * (size + nameHeight) + gap * (rows - 1))) / 2
  return Array.from({length: count}, (_, i) => {
    const row = Math.floor(i / columns)
    const inRow = Math.min(columns, count - row * columns)
    const left = (width - (inRow * size + gap * (inRow - 1))) / 2
    return {x: left + (i % columns) * (size + gap), y: top + row * (size + nameHeight + gap), size}
  })
}
