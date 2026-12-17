import { beforeEach, describe, expect, it } from 'vitest'
import { SCENARIO_IDS } from '@/mocks/server/fixtures'
import { MockServer } from '@/mocks/server/MockServer'
import { AppError } from '@/shared/domain/AppError'
import { MockQuizRepository } from './MockQuizRepository'

async function expectCode(promise: Promise<unknown>, code: AppError['code']) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof AppError && e.code === code)
}

describe('QM-24 — barème et type du quiz (mock)', () => {
  let server: MockServer
  let repository: MockQuizRepository

  beforeEach(() => {
    server = new MockServer({ latencyMs: 0, storage: null })
    repository = new MockQuizRepository(server)
  })

  it('RB-01 & RB-02 : retourne le barème par défaut puis enregistre les nouveaux points', async () => {
    const initial = await repository.getBareme('q-tri-1')
    expect(initial.type).toBe('NOTE')
    expect(initial.bonusActive).toBe(true)
    expect(initial.questions.every((q) => q.points === 1000)).toBe(true)

    const updated = await repository.updateBareme('q-tri-1', {
      type: 'NOTE',
      bonusActive: false,
      questions: initial.questions.map((q, i) => ({
        questionId: q.questionId,
        points: i === 0 ? 500 : 2000,
      })),
    })
    expect(updated.bonusActive).toBe(false)
    expect(updated.pointsMax).toBe(500 + (initial.questions.length - 1) * 2000)

    const reloaded = await repository.getBareme('q-tri-1')
    expect(reloaded.pointsMax).toBe(updated.pointsMax)
  })

  it('RB-06 & RB-09 : passe en Sondage en conservant les points, et refuse si le cours est en séance', async () => {
    const initial = await repository.getBareme('q-tri-1')
    const sondage = await repository.updateBareme('q-tri-1', {
      type: 'SONDAGE',
      bonusActive: true,
      questions: initial.questions.map((q) => ({ questionId: q.questionId, points: 750 })),
    })
    expect(sondage.type).toBe('SONDAGE')

    // Le cours `resume` a une présentation active → 409 QUIZ_IN_SESSION
    const structure = await server.getStructure(SCENARIO_IDS.resume)
    const quizInsertion = structure.insertions.find((i) => i.type === 'QUIZ')!
    await expectCode(
      repository.updateBareme(quizInsertion.id, {
        type: 'SONDAGE',
        bonusActive: true,
        questions: [],
      }),
      'QUIZ_IN_SESSION',
    )
  })
})
