import { describe, expect, it } from 'vitest'
import type { McqQuestion, QuizDetail, QuizUpdate } from './Quiz'
import type { QuizRepository } from './QuizRepository'
import { formErrorsFromServer, hasQuizChanges, QuizValidationError, saveQuiz } from './quizEditing'

const mcq = (id: string, fields: Partial<McqQuestion> = {}): McqQuestion => ({
  id,
  serverId: id,
  type: 'MCQ',
  statement: `Question ${id}`,
  durationSeconds: 20,
  allowMultiple: false,
  options: [
    { id: 'a', label: 'Oui', correct: true },
    { id: 'b', label: 'Non', correct: false },
  ],
  ...fields,
})

const saved: QuizDetail = {
  id: '1',
  courseId: 'c1',
  title: 'Q1',
  defaultDurationSeconds: 20,
  afterPage: 3,
  questions: [mcq('11'), mcq('12'), mcq('13')],
}

function fakeRepository(update: QuizRepository['updateQuiz']): QuizRepository & { calls: number } {
  const repository = {
    calls: 0,
    createQuiz: () => Promise.reject(new Error('non utilisé')),
    getQuiz: () => Promise.resolve(saved),
    updateQuiz: (quizId: string, value: QuizUpdate) => {
      repository.calls += 1
      return update(quizId, value)
    },
    deleteQuiz: () => Promise.resolve(),
    duplicateQuiz: () => Promise.reject(new Error('non utilisé')),
    getBareme: () => Promise.reject(new Error('non utilisé')),
    updateBareme: () => Promise.reject(new Error('non utilisé')),
  }
  return repository
}

describe('saveQuiz (CU1.7)', () => {
  it('envoie le quiz modifié et renvoie la version enregistrée (R17-01)', async () => {
    const repository = fakeRepository((_, value) => Promise.resolve({ ...saved, title: value.title, defaultDurationSeconds: value.defaultDurationSeconds }))
    const result = await saveQuiz(repository, '1', { title: 'Q1 bis', defaultDurationSeconds: 45, questions: saved.questions })
    expect(result).toMatchObject({ ok: true, quiz: { title: 'Q1 bis', defaultDurationSeconds: 45 } })
  })

  it('titre vide, question sans bonne réponse, durée invalide : rien n’est envoyé (R17-03)', async () => {
    const repository = fakeRepository(() => Promise.resolve(saved))
    const noCorrect = mcq('12', { options: [{ id: 'a', label: 'Oui', correct: false }, { id: 'b', label: 'Non', correct: false }] })
    const result = await saveQuiz(repository, '1', { title: '  ', defaultDurationSeconds: 0, questions: [mcq('11'), noCorrect] })
    expect(repository.calls).toBe(0)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.title).toBe('FIELD_REQUIRED')
    expect(result.errors.defaultDuration).toBe('DURATION_INVALID')
    expect(result.errors.byQuestion).toEqual({ '12': ['MCQ_NO_CORRECT_ANSWER'] })
  })

  it('un quiz sans question est refusé', async () => {
    const result = await saveQuiz(fakeRepository(() => Promise.resolve(saved)), '1', { ...saved, questions: [] })
    expect(result.ok || result.errors.quiz).toBe('QUIZ_NO_QUESTION')
  })

  it('les refus du serveur s’affichent sur les champs concernés', async () => {
    const repository = fakeRepository(() =>
      Promise.reject(
        new QuizValidationError([
          { field: { target: 'defaultDuration' }, code: 'DURATION_INVALID' },
          { field: { target: 'question', index: 1 }, code: 'MCQ_NO_CORRECT_ANSWER' },
        ]),
      ),
    )
    const result = await saveQuiz(repository, '1', { title: 'Q1', defaultDurationSeconds: 20, questions: saved.questions })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.defaultDuration).toBe('DURATION_INVALID')
    expect(result.errors.byQuestion).toEqual({ '12': ['MCQ_NO_CORRECT_ANSWER'] })
  })

  it('les autres refus (403, 404, 409) remontent tels quels', async () => {
    const repository = fakeRepository(() => Promise.reject(new Error('409')))
    await expect(saveQuiz(repository, '1', saved)).rejects.toThrow('409')
  })
})

describe('formErrorsFromServer', () => {
  it('une erreur sur une question inconnue reste visible au niveau du quiz', () => {
    const errors = formErrorsFromServer([{ field: { target: 'question', index: 9 }, code: 'FIELD_REQUIRED' }], saved.questions)
    expect(errors.quiz).toBe('FIELD_REQUIRED')
  })
})

describe('hasQuizChanges', () => {
  const asUpdate = { title: saved.title, defaultDurationSeconds: saved.defaultDurationSeconds, questions: saved.questions }

  it('détecte titre, durée, ajout, suppression et réordonnancement (R17-02)', () => {
    expect(hasQuizChanges(saved, asUpdate)).toBe(false)
    expect(hasQuizChanges(saved, { ...asUpdate, title: 'Autre' })).toBe(true)
    expect(hasQuizChanges(saved, { ...asUpdate, defaultDurationSeconds: 30 })).toBe(true)
    expect(hasQuizChanges(saved, { ...asUpdate, questions: [...saved.questions].reverse() })).toBe(true)
    expect(hasQuizChanges(saved, { ...asUpdate, questions: saved.questions.slice(1) })).toBe(true)
  })
})
