export const random = (low = 1, high?: number): number => (high === undefined ? Math.random() * low : low + Math.random() * (high - low))

export const pickOne = <Item>(items: readonly Item[]): Item => items[(Math.random() * items.length) | 0]

export const shuffle = <Item>(items: readonly Item[]): Item[] => {
  const shuffled = [...items]
  for (let left = shuffled.length; left > 1;) {
    const other = (Math.random() * left--) | 0
    ;[shuffled[left], shuffled[other]] = [shuffled[other], shuffled[left]]
  }
  return shuffled
}
