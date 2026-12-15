import { beforeEach, describe, expect, it } from 'vitest'
import { SCENARIO_IDS } from '@/mocks/server/fixtures'
import { MockServer } from '@/mocks/server/MockServer'
import { AppError } from '@/shared/domain/AppError'
import { insertableQuizzes } from '../../domain/Insertion'
import { MockInsertionRepository } from './MockInsertionRepository'

async function expectCode(promise: Promise<unknown>, code: AppError['code']) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof AppError && e.code === code)
}

describe('CU1.4 — insérer un quiz existant choisi par son titre (mock)', () => {
  let server: MockServer
  let repository: MockInsertionRepository

  beforeEach(() => {
    server = new MockServer({ latencyMs: 0, storage: null })
    repository = new MockInsertionRepository(server)
  })

  it('propose le quiz que seule une version précédente porte, pas ceux déjà placés', async () => {
    const quizzes = await repository.listCourseQuizzes(SCENARIO_IDS.threeVersions)
    expect(quizzes.find((q) => q.id === 'q-linux-2')?.afterPage).toBe(3)
    expect(insertableQuizzes(quizzes).map((q) => q.title)).toEqual(['Commandes de base'])
  })

  it('insère le quiz choisi avec son titre, puis ne le propose plus', async () => {
    const insertion = await repository.insertQuiz(SCENARIO_IDS.threeVersions, { quizId: 'q-linux-1', afterPage: 2 })
    expect(insertion.afterPage).toBe(2)

    const quizzes = await repository.listCourseQuizzes(SCENARIO_IDS.threeVersions)
    expect(insertableQuizzes(quizzes)).toEqual([])
    const structure = await server.getStructure(SCENARIO_IDS.threeVersions)
    expect(structure.insertions.find((i) => i.id === 'q-linux-1')).toMatchObject({ titre: 'Commandes de base', nb_questions: 4 })
  })

  it('refuse un quiz déjà placé, et un quiz d’un autre cours', async () => {
    await expectCode(repository.insertQuiz(SCENARIO_IDS.threeVersions, { quizId: 'q-linux-2', afterPage: 1 }), 'QUIZ_ALREADY_INSERTED')
    await expectCode(repository.insertQuiz(SCENARIO_IDS.threeVersions, { quizId: 'q-tri-1', afterPage: 1 }), 'QUIZ_INVALID')
  })

  it('ne propose plus un quiz supprimé, même si une ancienne version le portait', async () => {
    await server.deleteQuiz('q-linux-1')
    const quizzes = await repository.listCourseQuizzes(SCENARIO_IDS.threeVersions)
    expect(quizzes.some((q) => q.id === 'q-linux-1')).toBe(false)
  })
})
