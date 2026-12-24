export type State = 'shown' | 'shownAndAsking' | 'playingAndAsking' | 'hidden' | 'hiddenAndAsking'
export type Event =
  'check' | 'siteAnswers' | 'siteAnswersWithError' | 'networkFails' | 'patienceEnds' | 'earlierCheckIsAnswered' | 'earlierCheckFails'

type Outcome = {
  readonly questions: number
  readonly player: 'shown' | 'hidden'
  readonly says: 'nothing' | 'that the voice did not load'
  readonly opensText: boolean
}
type Risk = 'a reader without the internet waits for a voice that cannot come'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const leads = (player: Outcome['player'], {questions = 0, opensText = false} = {}) =>
  ({
    risk: 'a reader without the internet waits for a voice that cannot come',
    outcome: {questions, player, says: player === 'shown' ? 'nothing' : 'that the voice did not load', opensText}
  }) as const

const notAsking = {impossible: 'the last question already has its answer'} as const
const answered = {siteAnswers: notAsking, siteAnswersWithError: notAsking, networkFails: notAsking, patienceEnds: notAsking} as const

const shown = leads('shown')
const hidden = leads('hidden')
const goes = leads('hidden', {opensText: true})

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  shown: {
    check: leads('shown', {questions: 1}),
    ...answered,
    earlierCheckIsAnswered: shown,
    earlierCheckFails: shown
  },
  shownAndAsking: {
    check: leads('shown', {questions: 1}),
    siteAnswers: shown,
    siteAnswersWithError: shown,
    networkFails: goes,
    patienceEnds: goes,
    earlierCheckIsAnswered: shown,
    earlierCheckFails: shown
  },
  playingAndAsking: {
    check: leads('shown', {questions: 1}),
    siteAnswers: shown,
    siteAnswersWithError: shown,
    networkFails: shown,
    patienceEnds: shown,
    earlierCheckIsAnswered: shown,
    earlierCheckFails: shown
  },
  hidden: {
    check: leads('hidden', {questions: 1}),
    ...answered,
    earlierCheckIsAnswered: hidden,
    earlierCheckFails: hidden
  },
  hiddenAndAsking: {
    check: leads('hidden', {questions: 1}),
    siteAnswers: shown,
    siteAnswersWithError: shown,
    networkFails: hidden,
    patienceEnds: hidden,
    earlierCheckIsAnswered: hidden,
    earlierCheckFails: hidden
  }
}
