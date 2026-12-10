import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { QuizValidationError } from '../domain/quizEditing'
import { toQuizError, toQuizField } from './quizErrors'

describe('toQuizError (CU1.7)', () => {
  it('403, 404 et 409 parlent du quiz, pas du cours (R17-05, R17-06, R17-08)', () => {
    expect(toQuizError(new ApiError(403, 'ACCES_REFUSE')).code).toBe('QUIZ_NOT_OWNED')
    expect(toQuizError(new ApiError(404, 'QUIZ_INTROUVABLE')).code).toBe('QUIZ_NOT_FOUND')
    expect(toQuizError(new ApiError(409, 'COURS_VERROUILLE')).code).toBe('QUIZ_LOCKED')
  })

  it('401 garde le code de reconnexion (R17-07)', () => {
    expect(toQuizError(new ApiError(401, 'NON_AUTHENTIFIE')).code).toBe('UNAUTHENTICATED')
  })

  it('400 VALIDATION garde un détail par champ (R17-03)', () => {
    const error = toQuizError(
      new ApiError(400, 'CHAMP_OBLIGATOIRE', 'Le quiz contient des erreurs', [
        { champ: 'titre', code: 'CHAMP_OBLIGATOIRE' },
        { champ: 'dureeDefaut', code: 'DUREE_INVALIDE' },
        { champ: 'questions[1].configuration.options', code: 'QCM_AUCUNE_BONNE_REPONSE' },
        { champ: 'questions[0].idQuestion', code: 'CHAMP_INVALIDE' },
      ]),
    )
    expect(error).toBeInstanceOf(QuizValidationError)
    expect((error as QuizValidationError).fields).toEqual([
      { field: { target: 'title' }, code: 'FIELD_REQUIRED' },
      { field: { target: 'defaultDuration' }, code: 'DURATION_INVALID' },
      { field: { target: 'question', index: 1 }, code: 'MCQ_NO_CORRECT_ANSWER' },
      { field: { target: 'question', index: 0 }, code: 'QUIZ_HAS_ERRORS' },
    ])
  })
})

describe('toQuizField', () => {
  it('ramène les chemins du contrat aux champs du formulaire', () => {
    expect(toQuizField('questions')).toEqual({ target: 'questions' })
    expect(toQuizField('questions[12].enonce')).toEqual({ target: 'question', index: 12 })
    expect(toQuizField('body')).toEqual({ target: 'quiz' })
  })
})
