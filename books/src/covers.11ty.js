import {coversCss} from '../build/covers-css.ts'

export const data = {permalink: '/styles/covers.css', eleventyExcludeFromCollections: true}

export const render = ({books, pile}) => coversCss([...books, ...pile])
