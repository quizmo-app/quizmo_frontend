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

describe('MockServer, CU1.7', () => {
  it('modifie un quiz des données de démonstration : titre, durée, questions (R17-01, R17-02)', async () => {
    const mock = server()
    const quiz = await mock.getQuiz('q-tri-1')
    expect(quiz.questions).toHaveLength(5)
    const [first, second] = quiz.questions
    const updated = await mock.updateQuiz('q-tri-1', {
      titre: 'Tri par sélection (corrigé)',
      dureeDefautSecondes: 45,
      questions: [second, first, { ...first, idQuestion: undefined, enonce: 'Nouvelle question' }],
    })
    expect(updated.titre).toBe('Tri par sélection (corrigé)')
    expect(updated.questions.map((q) => q.idQuestion).slice(0, 2)).toEqual([second.idQuestion, first.idQuestion])
    expect(updated.questions[2].idQuestion).not.toBe(first.idQuestion)
    const structure = await mock.getStructure(SCENARIO_IDS.nominal)
    expect(structure.insertions.find((i) => i.id === 'q-tri-1')).toMatchObject({ titre: 'Tri par sélection (corrigé)', nb_questions: 3 })
  })

  it('refuse un quiz invalide avec un détail par champ, sans rien modifier (R17-03)', async () => {
    const mock = server()
    const quiz = await mock.getQuiz('q-tri-1')
    const error = await rejection(mock.updateQuiz('q-tri-1', { titre: '', dureeDefautSecondes: 0, questions: [] }))
    expect(error.status).toBe(400)
    expect(error.details.map((d) => d.champ)).toEqual(['titre', 'dureeDefaut', 'questions'])
    expect(await mock.getQuiz('q-tri-1')).toEqual(quiz)
  })

  it('403 sur le quiz d’un autre enseignant, 404 sur un quiz inexistant, 409 en séance', async () => {
    const mock = server()
    expect((await rejection(mock.getQuiz(SCENARIO_QUIZ_IDS.otherOwner))).status).toBe(403)
    expect((await rejection(mock.deleteQuiz(SCENARIO_QUIZ_IDS.otherOwner))).status).toBe(403)
    expect((await rejection(mock.getQuiz(SCENARIO_QUIZ_IDS.unknown))).status).toBe(404)
    const inSession = await mock.getQuiz('q-osi-1')
    expect((await rejection(mock.updateQuiz('q-osi-1', inSession))).status).toBe(409)
    expect((await rejection(mock.deleteQuiz('q-osi-1'))).status).toBe(409)
  })

  it('supprime le quiz et son insertion (R17-11)', async () => {
    const mock = server()
    await mock.deleteQuiz('q-tri-2')
    expect((await rejection(mock.getQuiz('q-tri-2'))).status).toBe(404)
    const structure = await mock.getStructure(SCENARIO_IDS.nominal)
    expect(structure.insertions.map((i) => i.id)).not.toContain('q-tri-2')
  })
})
