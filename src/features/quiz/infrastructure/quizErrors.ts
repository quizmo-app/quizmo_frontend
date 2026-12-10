import { AppError } from '@/shared/domain/AppError'
import { ApiError, appErrorCodeForWireCode, toAppError } from '@/shared/infrastructure/http/ApiError'
import { QuizValidationError, type QuizField } from '../domain/quizEditing'

/**
 * Erreurs de GET / PUT / DELETE /api/quiz/{id} (CU1.7), traduites pour le quiz : la table partagée
 * parle du cours (403 « Ce cours appartient à un autre enseignant », 409 « … modifier le cours »).
 * Une 400 `VALIDATION` garde ses détails, pour afficher chaque erreur sur son champ (R17-03).
 */
export function toQuizError(error: unknown): AppError {
  if (error instanceof ApiError) {
    if (error.status === 400 && error.details.length > 0) {
      return new QuizValidationError(
        error.details.map((detail) => ({
          field: toQuizField(detail.champ),
          code: appErrorCodeForWireCode(detail.code) ?? 'QUIZ_HAS_ERRORS',
        })),
      )
    }
    if (error.status === 403) return new AppError('QUIZ_NOT_OWNED')
    if (error.status === 404) return new AppError('QUIZ_NOT_FOUND')
    if (error.status === 409) return new AppError('QUIZ_LOCKED')
  }
  return toAppError(error)
}

/**
 * QM-30 : erreurs de POST /api/quiz/{id}/dupliquer. Le 403 et le 404 peuvent viser le quiz source
 * ou le cours cible ; le code fil (`COURS_INTROUVABLE`) les distingue pour le 404.
 */
export function toDuplicationError(error: unknown): AppError {
  if (error instanceof ApiError) {
    if (error.status === 400 && error.details.some((detail) => detail.champ === 'positionApresPage')) {
      return new AppError('POSITION_INVALID')
    }
    if (error.status === 403) return new AppError('DUPLICATE_FORBIDDEN')
    if (error.status === 404) return new AppError(error.code === 'COURS_INTROUVABLE' ? 'TARGET_COURSE_NOT_FOUND' : 'QUIZ_NOT_FOUND')
    if (error.status === 409) return new AppError('TARGET_COURSE_LOCKED')
  }
  return toAppError(error)
}

export async function withQuizErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    throw toQuizError(error)
  }
}

/** `titre`, `dureeDefaut`, `questions`, `questions[2].configuration.options` → champ du formulaire. */
export function toQuizField(champ: string): QuizField {
  if (champ === 'titre') return { target: 'title' }
  if (champ === 'dureeDefaut') return { target: 'defaultDuration' }
  if (champ === 'questions') return { target: 'questions' }
  const match = /^questions\[(\d+)\]/.exec(champ)
  if (match) return { target: 'question', index: Number(match[1]) }
  return { target: 'quiz' }
}
