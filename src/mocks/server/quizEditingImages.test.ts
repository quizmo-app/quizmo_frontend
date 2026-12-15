import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { MockServer } from './MockServer'

const server = () => new MockServer({ latencyMs: 0, storage: null })

const svg = (name: string) =>
  new File(['<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>'], name, { type: 'image/svg+xml' })

async function rejection(call: Promise<unknown>): Promise<ApiError> {
  try {
    await call
  } catch (error) {
    return error as ApiError
  }
  throw new Error('appel accepté')
}

describe('MockServer, images des questions d’un quiz modifié (CU1.7 × QM-26)', () => {
  it('illustre une question d’un quiz de démonstration, et GET /quiz/{id} renvoie son image', async () => {
    const mock = server()
    const quiz = await mock.getQuiz('q-tri-1')
    expect(quiz.questions.every((q) => q.image === null)).toBe(true)

    const image = await mock.attachQuestionImage(quiz.questions[0].idQuestion, svg('schema.svg'))
    const reread = await mock.getQuiz('q-tri-1')
    expect(reread.questions[0].image).toEqual(image)
    expect(reread.questions[1].image).toBeNull()
  })

  it('le PUT garde l’image d’une question conservée, retire celle d’une question supprimée ; une nouvelle question s’illustre', async () => {
    const mock = server()
    const quiz = await mock.getQuiz('q-tri-1')
    const [first, second] = quiz.questions
    const kept = await mock.attachQuestionImage(first.idQuestion, svg('garde.svg'))
    await mock.attachQuestionImage(second.idQuestion, svg('supprimee.svg'))

    const updated = await mock.updateQuiz('q-tri-1', {
      titre: quiz.titre,
      dureeDefautSecondes: quiz.dureeDefautSecondes,
      questions: [first, { ...first, idQuestion: undefined, enonce: 'Nouvelle' }],
    })
    expect(updated.questions[0].image).toEqual(kept)
    const added = updated.questions[1]
    expect(added.image).toBeNull()

    const fresh = await mock.attachQuestionImage(added.idQuestion, svg('nouvelle.svg'))
    expect((await mock.getQuiz('q-tri-1')).questions[1].image).toEqual(fresh)
    // La question supprimée n'existe plus : ni image, ni envoi possible.
    expect((await rejection(mock.attachQuestionImage(second.idQuestion, svg('x.svg')))).status).toBe(404)

    await mock.removeQuestionImage(first.idQuestion)
    expect((await mock.getQuiz('q-tri-1')).questions[0].image).toBeNull()
  })
})
