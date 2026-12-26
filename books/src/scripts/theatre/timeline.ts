import {clamp} from './maths.ts'
import type {SpreadVoice, Tale} from './tale.ts'

const leadSeconds = 0.9
const wideLeadSeconds = 1.9
const wingsSeconds = 0.95
const sentence = /[^.!?…]+(?:[.!?…]+[»"]?\s*|$)/g

type SpokenWord = {letter: number; second: number}
type Sentence = {letter: number; text: string}

export type SpreadPlan = {
  from: number
  to: number
  turn: number | undefined
  lead: number
  riseDelay: number
  text: string
  words: SpokenWord[]
  sentences: Sentence[]
}

const spokenWords = ({words}: SpreadVoice): SpokenWord[] =>
  Array.from({length: words.length / 2}, (_, word) => ({letter: words[word * 2]!, second: words[word * 2 + 1]!}))

const sentencesOf = (text: string): Sentence[] => [...text.matchAll(sentence)].map(match => ({letter: match.index, text: match[0].trim()}))

export const planSpread = (paragraphs: string[], voice: SpreadVoice, wide: boolean): SpreadPlan => {
  const text = paragraphs.join(' ')
  return {
    from: voice.from,
    to: voice.to,
    turn: voice.turn,
    lead: wide ? wideLeadSeconds : leadSeconds,
    riseDelay: wide ? wingsSeconds : 0,
    text,
    words: spokenWords(voice),
    sentences: sentencesOf(text)
  }
}

export const planTale = (tale: Pick<Tale, 'pages' | 'voice' | 'scenes'>): SpreadPlan[] =>
  tale.pages.map((page, index) => planSpread(page, tale.voice[index]!, !!tale.scenes[index]!.wide))

const letterOf = (text: string, cue: string): number => {
  const letter = text.indexOf(cue)
  if (letter < 0) throw new Error(`The text of the spread has no phrase "${cue}"`)
  return letter
}

export const secondOfCue = (plan: SpreadPlan, cue: string): number => {
  const letter = letterOf(plan.text, cue)
  const index = plan.words.findLastIndex(word => word.letter <= letter)
  const word = plan.words[index]
  if (!word) return plan.lead
  const next = plan.words[index + 1] ?? {letter: plan.text.length, second: plan.to - plan.from}
  const share = next.letter > word.letter ? clamp((letter - word.letter) / (next.letter - word.letter)) : 0
  return plan.lead + word.second + (next.second - word.second) * share
}

export const sentenceAt = (plan: SpreadPlan, second: number): string => {
  const letter = plan.words.findLast(word => word.second <= second - plan.lead)?.letter ?? 0
  return (plan.sentences.findLast(sentence => sentence.letter <= letter) ?? plan.sentences[0])?.text ?? ''
}

export type TimedSentence = {second: number; text: string}

export const timeSentences = (pages: string[][], voice: SpreadVoice[]): TimedSentence[][] =>
  pages.flatMap((paragraphs, page) => {
    const {from, to, words} = planSpread(paragraphs, voice[page]!, false)
    let start = 0
    return paragraphs.map(paragraph => {
      const before = start
      start += paragraph.length + 1
      return sentencesOf(paragraph).map(({letter, text}) => {
        const word = words.find(word => word.letter >= before + letter)
        return {second: word ? from + word.second : to, text}
      })
    })
  })
