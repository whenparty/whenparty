import type {Cover} from '../src/scripts/theatre/tale.ts'

type PlacedCover = {slug: string; cover: Pick<Cover, 'paper' | 'disc' | 'pictures'>}

export const coversCss = (covers: PlacedCover[]): string =>
  covers
    .flatMap(({slug, cover}) => [
      `.cover-${slug} { --cover: ${cover.paper}; --disc: ${cover.disc}; }`,
      ...cover.pictures.map(
        ({left, top, width}, index) =>
          `.cover-${slug} .art img:nth-of-type(${index + 1}) { left: ${left}%; top: ${top}%; width: ${width}%; }`
      )
    ])
    .join('\n')
