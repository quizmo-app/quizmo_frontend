import { describe, expect, it } from 'vitest'
import { computePointsMax, previewBonusPoints, validateBareme, type QuestionBareme } from './Bareme'

const sampleQuestions: QuestionBareme[] = [
  { questionId: '1', statement: 'Q1', typeLabel: 'QCM', hasCorrectAnswer: true, points: 1000 },
  { questionId: '2', statement: 'Q2', typeLabel: 'QCM multiple', hasCorrectAnswer: true, points: 500 },
  { questionId: '3', statement: 'Q3', typeLabel: 'Réponse libre', hasCorrectAnswer: true, points: 2000 },
]

describe('QM-24 — règles métier du barème', () => {
  it('RB-02 : calcule pointsMax comme la somme des points', () => {
    expect(computePointsMax(sampleQuestions)).toBe(3500)
  })

  it('RB-03 & RB-04 : accepte 0 et 2000, refuse négatif, >2000 et décimal', () => {
    expect(
      validateBareme(
        {
          type: 'NOTE',
          bonusActive: true,
          questions: [
            { questionId: '1', points: 0 },
            { questionId: '2', points: 2000 },
          ],
        },
        sampleQuestions.slice(0, 2),
      ).errorCode,
    ).toBeNull()

    const invalid = validateBareme(
      {
        type: 'NOTE',
        bonusActive: true,
        questions: [
          { questionId: '1', points: -5 },
          { questionId: '2', points: 2001 },
          { questionId: '3', points: 12.5 },
        ],
      },
      sampleQuestions,
    )
    expect(invalid.errorCode).toBe('POINTS_INVALID')
    expect(Object.keys(invalid.fieldErrors)).toEqual(['1', '2', '3'])
  })

  it('RB-07 : refuse le passage en Noté si une question n’a pas de bonne réponse', () => {
    const withMissing: QuestionBareme[] = [
      ...sampleQuestions.slice(0, 1),
      { questionId: '2', statement: 'Q2', typeLabel: 'Réponse libre', hasCorrectAnswer: false, points: 1000 },
    ]
    const result = validateBareme(
      {
        type: 'NOTE',
        bonusActive: true,
        questions: [
          { questionId: '1', points: 1000 },
          { questionId: '2', points: 1000 },
        ],
      },
      withMissing,
    )
    expect(result.errorCode).toBe('QUESTIONS_WITHOUT_CORRECT_ANSWER')
    expect(result.missingCorrectIds).toEqual(['2'])
  })

  it('RB-11 & RB-12 : calcule les points avec ou sans bonus de rapidité', () => {
    expect(previewBonusPoints(1000, true, 0, 20)).toBe(1000)
    expect(previewBonusPoints(1000, true, 10, 20)).toBe(750)
    expect(previewBonusPoints(1000, true, 20, 20)).toBe(500)
    expect(previewBonusPoints(1000, false, 15, 20)).toBe(1000)
  })
})
