import { beforeEach, describe, expect, it } from 'vitest'
import { MockServer } from '@/mocks/server/MockServer'
import { AppError } from '@/shared/domain/AppError'
import { isSurveyResults, nonRespondentCount } from '../../domain/QuestionResults'
import { MockQuestionResultsRepository } from './MockQuestionResultsRepository'

async function expectCode(promise: Promise<unknown>, code: AppError['code']) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof AppError && e.code === code)
}

describe('QM-21 — consulter les résultats d’une question (mock)', () => {
  let server: MockServer
  let repository: MockQuestionResultsRepository

  beforeEach(() => {
    server = new MockServer({ latencyMs: 0, storage: null })
    repository = new MockQuestionResultsRepository(server)
  })

  it('RR-01 à RR-03 : retourne la répartition QCM, le taux de réussite, le temps moyen et les sans-réponse', async () => {
    const results = await repository.getQuestionResults('s-1', 'qcm')
    expect(results.type).toBe('QCM')
    expect(results.responseCount).toBe(3)
    expect(nonRespondentCount(results)).toBe(1)
    expect(results.successRate).toBe(50)
    expect(results.averageTimeSeconds).toBe(8.4)
    expect(isSurveyResults(results)).toBe(false)
    expect(results.optionDistribution?.some((o) => o.correct === true)).toBe(true)
  })

  it('RR-04 & RR-05 : gère aucune réponse et refuse si la question est encore ouverte', async () => {
    const empty = await repository.getQuestionResults('s-1', 'vide')
    expect(empty.responseCount).toBe(0)
    expect(empty.successRate).toBe(0)

    await expectCode(repository.getQuestionResults('s-1', 'en-cours'), 'QUESTION_NOT_CLOSED')
  })

  it('RR-08 à RR-10 : prend en charge points à relier, réponse libre et sondage', async () => {
    const relier = await repository.getQuestionResults('s-1', 'relier')
    expect(relier.pairDistribution).toHaveLength(3)

    const libre = await repository.getQuestionResults('s-1', 'libre')
    expect(libre.openDistribution?.some((o) => o.answer === 'Autres')).toBe(true)

    const sondage = await repository.getQuestionResults('s-1', 'sondage')
    expect(isSurveyResults(sondage)).toBe(true)
    expect(sondage.averageTimeSeconds).toBeNull()
    expect(sondage.optionDistribution?.every((o) => o.correct === null)).toBe(true)
  })
})
