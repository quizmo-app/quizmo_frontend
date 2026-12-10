import type { AppErrorCode } from '@/shared/domain/AppError'

export const MIN_POINTS = 0
export const MAX_POINTS = 2000
export const DEFAULT_POINTS = 1000
export const POINTS_MIN_FACTOR = 0.5

export type QuizScoringType = 'NOTE' | 'SONDAGE'

export interface QuestionBareme {
  questionId: string
  statement: string
  typeLabel: string
  hasCorrectAnswer: boolean
  points: number
}

export interface QuizBareme {
  quizId: string
  courseId: string
  quizTitle: string
  type: QuizScoringType
  bonusActive: boolean
  pointsMax: number
  questions: QuestionBareme[]
}

export interface BaremeUpdate {
  type: QuizScoringType
  bonusActive: boolean
  questions: { questionId: string; points: number }[]
}

export interface BaremeValidationResult {
  fieldErrors: Record<string, string>
  missingCorrectIds: string[]
  errorCode: AppErrorCode | null
}

/** Calcule le total des points maximum d'un quiz noté (RB-01, RB-02). */
export function computePointsMax(questions: Pick<QuestionBareme, 'points'>[]): number {
  return questions.reduce((sum, q) => sum + (Number.isFinite(q.points) ? q.points : 0), 0)
}

/**
 * Calcule les points gagnés pour une bonne réponse selon le bonus de rapidité (RB-11, RB-12).
 * Avec bonus : de 50 % à 100 % des points selon le temps restant.
 */
export function previewBonusPoints(
  points: number,
  bonusActive: boolean,
  elapsedSeconds: number,
  durationSeconds: number,
): number {
  if (durationSeconds <= 0 || elapsedSeconds < 0 || elapsedSeconds > durationSeconds) return 0
  if (!bonusActive) return points
  const remaining = durationSeconds - elapsedSeconds
  return Math.round(points * POINTS_MIN_FACTOR + points * (1 - POINTS_MIN_FACTOR) * (remaining / durationSeconds))
}

/** Valide les bornes des points (0..2000 entier) et la présence de bonnes réponses en mode Noté (RB-03, RB-04, RB-07). */
export function validateBareme(update: BaremeUpdate, questions: QuestionBareme[]): BaremeValidationResult {
  const fieldErrors: Record<string, string> = {}

  if (update.type === 'NOTE') {
    for (const item of update.questions) {
      if (!Number.isInteger(item.points) || item.points < MIN_POINTS || item.points > MAX_POINTS) {
        fieldErrors[item.questionId] = `Saisissez un entier entre ${MIN_POINTS} et ${MAX_POINTS}.`
      }
    }
    if (Object.keys(fieldErrors).length > 0) {
      return { fieldErrors, missingCorrectIds: [], errorCode: 'POINTS_INVALID' }
    }

    const missingCorrectIds = questions.filter((q) => !q.hasCorrectAnswer).map((q) => q.questionId)
    if (missingCorrectIds.length > 0) {
      return { fieldErrors, missingCorrectIds, errorCode: 'QUESTIONS_WITHOUT_CORRECT_ANSWER' }
    }
  }

  return { fieldErrors, missingCorrectIds: [], errorCode: null }
}
