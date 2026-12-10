import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { SCENARIO_IDS, SCENARIO_QUIZ_IDS } from './fixtures'
import { MockServer } from './MockServer'

const server = () => new MockServer({ latencyMs: 0, storage: null })

async function rejection(call: Promise<unknown>): Promise<ApiError> {
  try {
    await call
  } catch (error) {
    return error as ApiError
  }
  throw new Error('appel accepté')
}

describe('MockServer, QM-30', () => {
  it('même cours par défaut : « (Copie) » juste après l’original, avant ce qui le suivait (RDUP-01)', async () => {
    const mock = server()
    const copy = await mock.duplicateQuiz('q-tri-1', {})
    expect(copy.titre).toBe('Tri par sélection (Copie)')
    expect(copy.id).not.toBe('q-tri-1')
    const page4 = (await mock.getStructure(SCENARIO_IDS.nominal)).insertions
      .filter((i) => i.after_page === 4)
      .sort((a, b) => a.ordre - b.ordre)
      .map((i) => i.id)
    expect(page4).toEqual(['q-tri-1', copy.id, 'lb-tri-1'])
  })

  it('autre cours : page choisie, sinon fin de support ; le cours source est inchangé (RDUP-02, RDUP-03)', async () => {
    const mock = server()
    const before = await mock.getStructure(SCENARIO_IDS.nominal)
    const atPage2 = await mock.duplicateQuiz('q-tri-1', { idCoursCible: SCENARIO_IDS.flaky, positionApresPage: 2 })
    const atEnd = await mock.duplicateQuiz('q-tri-1', { idCoursCible: SCENARIO_IDS.flaky })
    const target = await mock.getStructure(SCENARIO_IDS.flaky)
    expect(atPage2.apresPage).toBe(2)
    expect(atEnd.apresPage).toBe(target.page_count)
    expect(await mock.getStructure(SCENARIO_IDS.nominal)).toEqual(before)
  })

  it('copie le contenu avec de nouveaux identifiants, indépendante de la source (RDUP-04 à RDUP-06)', async () => {
    const mock = server()
    const source = await mock.getQuiz('q-tri-1')
    const copy = await mock.duplicateQuiz('q-tri-1', {})
    const withoutIds = (questions: typeof source.questions) =>
      questions.map((question) => {
        const rest: Partial<typeof question> = { ...question }
        delete rest.idQuestion
        return rest
      })
    expect(withoutIds(copy.questions)).toEqual(withoutIds(source.questions))
    expect(copy.questions.some((q) => source.questions.some((s) => s.idQuestion === q.idQuestion))).toBe(false)
    await mock.updateQuiz(copy.id, { ...copy, titre: 'Copie modifiée', questions: copy.questions.slice(1) })
    await mock.deleteQuiz(copy.id)
    expect(await mock.getQuiz('q-tri-1')).toEqual(source)
  })

  it('403, 404, 409 et page cible absente : rien n’est créé (RDUP-09 à RDUP-11, RDUP-13)', async () => {
    const mock = server()
    const before = await mock.getStructure(SCENARIO_IDS.nominal)
    expect((await rejection(mock.duplicateQuiz(SCENARIO_QUIZ_IDS.otherOwner, {}))).status).toBe(403)
    expect((await rejection(mock.duplicateQuiz('q-tri-1', { idCoursCible: SCENARIO_IDS.otherOwner }))).status).toBe(403)
    expect((await rejection(mock.duplicateQuiz(SCENARIO_QUIZ_IDS.unknown, {}))).status).toBe(404)
    const missingCourse = await rejection(mock.duplicateQuiz('q-tri-1', { idCoursCible: SCENARIO_IDS.unknown }))
    expect([missingCourse.status, missingCourse.code]).toEqual([404, 'COURS_INTROUVABLE'])
    expect((await rejection(mock.duplicateQuiz('q-tri-1', { idCoursCible: SCENARIO_IDS.resume }))).status).toBe(409)
    const badPage = await rejection(mock.duplicateQuiz('q-tri-1', { positionApresPage: 50 }))
    expect([badPage.status, badPage.details[0]?.champ]).toEqual([400, 'positionApresPage'])
    expect(await mock.getStructure(SCENARIO_IDS.nominal)).toEqual(before)
  })
})
