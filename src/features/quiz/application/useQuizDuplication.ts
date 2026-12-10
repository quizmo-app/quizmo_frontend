import { useState } from 'react'
import { AppError, type AppErrorCode } from '@/shared/domain/AppError'
import type { QuizDetail } from '../domain/Quiz'
import type { QuizRepository } from '../domain/QuizRepository'
import { validateDuplication, type DuplicationTarget } from '../domain/quizDuplication'

export interface QuizToDuplicate {
  quizId: string
  title: string
  /** Cours d'origine : cible par défaut (A1). */
  course: DuplicationTarget
}

type TargetsState = { status: 'loading' } | { status: 'ready'; targets: DuplicationTarget[] } | { status: 'error'; error: AppError }

/**
 * QM-30 : fenêtre « Dupliquer » (cours cible, par défaut le cours actuel, et position), puis
 * POST /api/quiz/{id}/dupliquer. `loadTargets` liste les cours de l'enseignant (fourni par l'appelant).
 */
export function useQuizDuplication(repository: QuizRepository, loadTargets: () => Promise<DuplicationTarget[]>) {
  const [pending, setPending] = useState<QuizToDuplicate | null>(null)
  const [targetsState, setTargetsState] = useState<TargetsState>({ status: 'loading' })
  const [targetCourseId, setTargetCourseId] = useState('')
  const [afterPage, setAfterPage] = useState<number | null>(null)
  const [positionError, setPositionError] = useState<AppErrorCode | null>(null)
  const [duplicating, setDuplicating] = useState(false)
  const [error, setError] = useState<AppError | null>(null)

  // Le cours d'origine est toujours proposé, même si la liste des cours ne se charge pas.
  const targets = pending ? mergeTargets(pending.course, targetsState.status === 'ready' ? targetsState.targets : []) : []
  const target = targets.find((t) => t.courseId === targetCourseId)

  function request(quiz: QuizToDuplicate) {
    setPending(quiz)
    setTargetCourseId(quiz.course.courseId)
    setAfterPage(null)
    setPositionError(null)
    setError(null)
    setTargetsState({ status: 'loading' })
    loadTargets().then(
      (list) => setTargetsState({ status: 'ready', targets: list }),
      (caught: unknown) => setTargetsState({ status: 'error', error: AppError.from(caught) }),
    )
  }

  return {
    pending,
    /** Ouvre la fenêtre pour ce quiz (cible par défaut : son propre cours). */
    request,
    targets,
    targetsState,
    targetCourseId,
    /** Changer de cours remet la position par défaut (« en fin de support » ou « juste après l'original »). */
    chooseTarget: (courseId: string) => {
      setTargetCourseId(courseId)
      setAfterPage(null)
      setPositionError(null)
      setError(null)
    },
    afterPage,
    chooseAfterPage: (page: number | null) => {
      setAfterPage(page)
      setPositionError(null)
    },
    isSameCourse: pending !== null && targetCourseId === pending.course.courseId,
    positionError,
    duplicating,
    error,
    cancel: () => {
      if (duplicating) return
      setPending(null)
    },
    /** Renvoie la copie créée, ou `null` (erreur affichée dans la fenêtre, rien n'est créé). */
    confirm: async (): Promise<QuizDetail | null> => {
      if (!pending || duplicating) return null
      const duplication = { targetCourseId, afterPage }
      const invalid = validateDuplication(duplication, target)
      if (invalid) {
        setPositionError(invalid)
        return null
      }
      setDuplicating(true)
      setError(null)
      try {
        const copy = await repository.duplicateQuiz(pending.quizId, duplication)
        setPending(null)
        return copy
      } catch (caught) {
        const appError = AppError.from(caught)
        if (appError.code === 'POSITION_INVALID') setPositionError(appError.code)
        else setError(appError)
        return null
      } finally {
        setDuplicating(false)
      }
    },
  }
}

function mergeTargets(origin: DuplicationTarget, others: DuplicationTarget[]): DuplicationTarget[] {
  return [origin, ...others.filter((t) => t.courseId !== origin.courseId)]
}
