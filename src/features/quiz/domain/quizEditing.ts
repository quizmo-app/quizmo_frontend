import { AppError, type AppErrorCode } from '@/shared/domain/AppError'
import type { EditableQuestion, QuizDetail, QuizUpdate } from './Quiz'
import type { QuizRepository } from './QuizRepository'
import { isQuizFormValid, validateQuizUpdate, type QuizFormErrors } from './validation'

/** Champ du quiz visé par une erreur renvoyée par le serveur (400 VALIDATION). */
export type QuizField =
  | { target: 'title' }
  | { target: 'defaultDuration' }
  | { target: 'questions' }
  | { target: 'question'; index: number }
  | { target: 'quiz' }

export interface QuizFieldError {
  field: QuizField
  code: AppErrorCode
}

/**
 * CU1.7 (R17-03) : le serveur a refusé le quiz et dit quels champs corriger.
 * Le formulaire affiche chaque erreur sur le champ concerné ; rien n'a été enregistré.
 */
export class QuizValidationError extends AppError {
  readonly fields: QuizFieldError[]

  constructor(fields: QuizFieldError[]) {
    super('QUIZ_HAS_ERRORS')
    this.name = 'QuizValidationError'
    this.fields = fields
  }
}

/** Erreurs du serveur ramenées aux champs du formulaire (une question est repérée par sa place dans la liste envoyée). */
export function formErrorsFromServer(fields: QuizFieldError[], questions: EditableQuestion[]): QuizFormErrors {
  const errors: QuizFormErrors = { title: null, position: null, defaultDuration: null, quiz: null, byQuestion: {} }
  for (const { field, code } of fields) {
    if (field.target === 'title') errors.title ??= code
    else if (field.target === 'defaultDuration') errors.defaultDuration ??= code
    else if (field.target === 'questions' || field.target === 'quiz') errors.quiz ??= code
    else {
      const question = questions[field.index]
      if (!question) {
        errors.quiz ??= code
        continue
      }
      const list = (errors.byQuestion[question.id] ??= [])
      if (!list.includes(code)) list.push(code)
    }
  }
  return errors
}

/** Résultat d'un enregistrement : le quiz à jour, ou les erreurs à afficher sur les champs (aucun appel envoyé). */
export type SaveQuizResult = { ok: true; quiz: QuizDetail } | { ok: false; errors: QuizFormErrors }

/**
 * CU1.7 : enregistrer les modifications d'un quiz. Les règles de gestion sont vérifiées avant l'envoi ;
 * le serveur les revérifie et ses refus par champ sont rendus au même format.
 */
export async function saveQuiz(repository: QuizRepository, quizId: string, update: QuizUpdate): Promise<SaveQuizResult> {
  const errors = validateQuizUpdate(update)
  if (!isQuizFormValid(errors)) return { ok: false, errors }
  try {
    return { ok: true, quiz: await repository.updateQuiz(quizId, update) }
  } catch (error) {
    if (error instanceof QuizValidationError) return { ok: false, errors: formErrorsFromServer(error.fields, update.questions) }
    throw error
  }
}

/** Vrai si le formulaire diffère du quiz enregistré (pour prévenir avant de quitter la page). */
export function hasQuizChanges(saved: QuizDetail, current: QuizUpdate): boolean {
  // Le formulaire part des questions relues : mêmes identifiants locaux, la comparaison directe suffit.
  const key = (value: QuizUpdate) => JSON.stringify([value.title, value.defaultDurationSeconds, value.questions])
  return key({ title: saved.title, defaultDurationSeconds: saved.defaultDurationSeconds, questions: saved.questions }) !== key(current)
}
