import { describe, expect, it } from 'vitest'
import type { LiveEvent, LiveQuestion } from './LiveSession'
import { canAnswer, initialPlayState, playReducer, type PlayEvent } from './playMachine'

const question: LiveQuestion = {
  questionId: '11',
  order: 1,
  type: 'QCM',
  statement: 'Combien font 2 + 2 ?',
  choices: [
    { id: 'a', label: '4' },
    { id: 'b', label: '5' },
  ],
  multiple: false,
  imageUrl: null,
  durationSeconds: 20,
  remainingSeconds: 20,
}

const live = (event: LiveEvent, now = 0): PlayEvent => ({ type: 'LIVE_EVENT', event, now })
const run = (events: PlayEvent[]) => events.reduce(playReducer, initialPlayState)

describe('écran étudiant (QM-19)', () => {
  it('reçoit la question, répond une fois, l’accusé de réception bloque un second envoi (RP-02, RP-03)', () => {
    const started = run([live({ type: 'question-started', question })])
    expect(canAnswer(started, 1_000)).toBe(true)
    const sent = playReducer(started, { type: 'SUBMIT', choiceIds: ['a'] })
    expect(canAnswer(sent, 1_000)).toBe(false)
    const accepted = playReducer(sent, live({ type: 'answer-accepted', questionId: '11' }))
    expect(accepted).toMatchObject({ sending: 'accepted', answered: ['11'] })
    expect(canAnswer(accepted, 1_000)).toBe(false)
  })

  it('un refus du serveur (doublon, hors délai) est affiché (RP-03, RP-04)', () => {
    const refused = run([
      live({ type: 'question-started', question }),
      { type: 'SUBMIT', choiceIds: ['a'] },
      live({ type: 'answer-refused', questionId: '11', reason: 'Le temps est écoulé.' }),
    ])
    expect(refused).toMatchObject({ sending: 'refused', refusal: 'Le temps est écoulé.' })
  })

  it('plus de réponse possible après l’échéance du chrono serveur (RP-04, RP-05)', () => {
    const started = run([live({ type: 'question-started', question: { ...question, remainingSeconds: 3 } }, 1_000)])
    expect(canAnswer(started, 3_999)).toBe(true)
    expect(canAnswer(started, 4_000)).toBe(false)
  })

  it('choix multiple : cocher, décocher, puis valider', () => {
    const multiple = run([live({ type: 'question-started', question: { ...question, multiple: true } })])
    const toggled = [{ type: 'TOGGLE', choiceId: 'a' } as const, { type: 'TOGGLE', choiceId: 'b' } as const, { type: 'TOGGLE', choiceId: 'a' } as const].reduce(
      playReducer,
      multiple,
    )
    expect(toggled.selection).toEqual(['b'])
  })

  it('reconnexion : la question renvoyée garde la réponse déjà acceptée (RP-12)', () => {
    const accepted = run([live({ type: 'question-started', question }), { type: 'SUBMIT', choiceIds: ['a'] }, live({ type: 'answer-accepted', questionId: '11' })])
    const again = playReducer(accepted, live({ type: 'question-started', question: { ...question, remainingSeconds: 8 } }, 50))
    expect(again).toMatchObject({ sending: 'accepted', deadline: 8_050 })
  })

  it('résultat (juste/faux, points, score total), puis fin de séance (RP-06, RP-14)', () => {
    const result = run([
      live({ type: 'question-started', question }),
      live({ type: 'my-result', questionId: '11', poll: false, correctChoiceIds: ['a'], answered: true, correct: true, points: 940, totalScore: 940 }),
    ])
    expect(result).toMatchObject({ phase: 'result', totalScore: 940, result: { correct: true, points: 940 } })
    expect(playReducer(result, live({ type: 'session-ended', ranking: [] })).phase).toBe('ended')
  })

  it('sondage : le résultat est marqué comme tel et l’écran de fin le sait (QM-24 RB-14)', () => {
    const result = run([
      live({ type: 'question-started', question }),
      live({ type: 'my-result', questionId: '11', poll: true, correctChoiceIds: [], answered: true, correct: false, points: 0, totalScore: 0 }),
    ])
    expect(result).toMatchObject({ phase: 'result', poll: true, result: { poll: true, answered: true } })
    expect(playReducer(result, live({ type: 'session-ended', ranking: [] }))).toMatchObject({ phase: 'ended', poll: true })
  })

  it('une question « réponse libre » ne se répond pas depuis le téléphone (le back n’évalue que les QCM)', () => {
    expect(canAnswer(run([live({ type: 'question-started', question: { ...question, type: 'LIBRE' } })]), 0)).toBe(false)
  })
})
