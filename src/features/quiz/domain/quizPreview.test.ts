import { describe, expect, it } from 'vitest'
import type { McqQuestion, OpenQuestion } from './Quiz'
import { checkMcqAnswer, checkOpenAnswer, initialPreviewState, isTimeUp, previewReducer } from './quizPreview'

const mcq = (fields: Partial<McqQuestion> = {}): McqQuestion => ({
  id: 'q1',
  type: 'MCQ',
  statement: 'Quelle commande lit des données ?',
  durationSeconds: 20,
  allowMultiple: false,
  options: [
    { id: 'a', label: 'SELECT', correct: true },
    { id: 'b', label: 'DELETE', correct: false },
  ],
  ...fields,
})

const open = (fields: Partial<OpenQuestion> = {}): OpenQuestion => ({
  id: 'q2',
  type: 'OPEN',
  statement: 'Capitale de la France ?',
  durationSeconds: 10,
  graded: true,
  acceptedAnswers: ['Paris'],
  ...fields,
})

describe('contrôle d’une réponse dans l’aperçu (CU1.10)', () => {
  it('QCM : bonne option « correcte », mauvaise « incorrecte » avec la bonne (R110-03, R110-04)', () => {
    expect(checkMcqAnswer(mcq(), ['a'])).toEqual({ correct: true, expected: ['a'] })
    expect(checkMcqAnswer(mcq(), ['b'])).toEqual({ correct: false, expected: ['a'] })
  })

  it('QCM à choix multiple : toutes les bonnes options, et seulement elles', () => {
    const multiple = mcq({
      allowMultiple: true,
      options: [
        { id: 'a', label: 'SELECT', correct: true },
        { id: 'b', label: 'DELETE', correct: false },
        { id: 'c', label: 'WITH', correct: true },
      ],
    })
    expect(checkMcqAnswer(multiple, ['c', 'a']).correct).toBe(true)
    expect(checkMcqAnswer(multiple, ['a']).correct).toBe(false)
    expect(checkMcqAnswer(multiple, ['a', 'b', 'c']).correct).toBe(false)
  })

  it('réponse libre : sans tenir compte de la casse ni des espaces ; non notée = tout est accepté', () => {
    expect(checkOpenAnswer(open(), '  paris ').correct).toBe(true)
    expect(checkOpenAnswer(open(), 'Lyon')).toEqual({ correct: false, expected: ['Paris'] })
    expect(checkOpenAnswer(open({ graded: false, acceptedAnswers: [] }), 'peu importe').correct).toBeNull()
  })
})

describe('déroulé de l’aperçu', () => {
  const questions = [mcq(), open(), mcq({ id: 'q3', durationSeconds: 30 })]
  const reduce = previewReducer(questions)

  it('commence à la 1re question avec son minuteur, puis navigue dans l’ordre (R110-01, R110-02)', () => {
    const start = initialPreviewState(questions, 1_000)
    expect(start).toMatchObject({ index: 0, deadline: 21_000 })
    const second = reduce(start, { type: 'GO', index: 1, now: 5_000 })
    expect(second).toMatchObject({ index: 1, deadline: 15_000, outcome: null })
    expect(reduce(second, { type: 'GO', index: 0, now: 6_000 }).index).toBe(0)
    expect(reduce(second, { type: 'GO', index: 9, now: 6_000 }).index).toBe(2)
  })

  it('tester une réponse : le verdict reste affiché, les choix ne changent plus', () => {
    const start = initialPreviewState(questions, 0)
    const chosen = reduce(start, { type: 'TOGGLE', choiceId: 'b', multiple: false })
    const answered = reduce(chosen, { type: 'SUBMIT', question: questions[0], now: 2_000 })
    expect(answered.outcome).toEqual({ correct: false, expected: ['a'] })
    expect(reduce(answered, { type: 'TOGGLE', choiceId: 'a', multiple: false }).selection).toEqual(['b'])
  })

  it('minuteur à 0 : plus de réponse possible ; « Relancer » rejoue la question (R110-06)', () => {
    const start = initialPreviewState(questions, 0)
    expect(isTimeUp(start, 19_999)).toBe(false)
    expect(isTimeUp(start, 20_000)).toBe(true)
    const late = reduce(reduce(start, { type: 'TOGGLE', choiceId: 'a', multiple: false }), { type: 'SUBMIT', question: questions[0], now: 20_000 })
    expect(late.outcome).toBeNull()
    const restarted = reduce(late, { type: 'RESTART', now: 30_000 })
    expect(restarted).toMatchObject({ deadline: 50_000, selection: [], outcome: null })
  })
})
