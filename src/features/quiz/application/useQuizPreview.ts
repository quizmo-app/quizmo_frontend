import { useEffect, useReducer, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import type { EditableQuestion, QuizDetail } from '../domain/Quiz'
import type { QuizRepository } from '../domain/QuizRepository'
import { initialPreviewState, isTimeUp, previewReducer, type PreviewEvent, type PreviewState } from '../domain/quizPreview'

const TICK_MS = 200

/**
 * CU1.10 : charge le quiz (GET /api/quiz/{id}, lecture seule) puis fait tourner l'aperçu en local :
 * navigation, minuteur de chaque question, test d'une réponse. Aucun autre appel au serveur.
 */
export function useQuizPreview(repository: QuizRepository, quizId: string) {
  const [state, setState] = useState<AsyncState<QuizDetail>>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    repository.getQuiz(quizId).then(
      (quiz) => !cancelled && setState({ status: 'success', data: quiz }),
      (error: unknown) => !cancelled && setState({ status: 'error', error: AppError.from(error) }),
    )
    return () => {
      cancelled = true
    }
  }, [repository, quizId])

  return state
}

/** Déroulé de l'aperçu d'un quiz chargé (une instance par quiz). */
export function usePreviewSession(questions: EditableQuestion[]) {
  const [preview, dispatch] = useReducer(
    (current: PreviewState, event: PreviewEvent) => previewReducer(questions)(current, event),
    questions,
    (list) => initialPreviewState(list, performance.now()),
  )
  const [now, setNow] = useState(() => performance.now())
  const question = questions[preview.index]
  const timeUp = isTimeUp(preview, now)
  const running = preview.outcome === null && !timeUp

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(performance.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [running])

  return {
    preview,
    question,
    now,
    timeUp,
    go: (index: number) => dispatch({ type: 'GO', index, now: performance.now() }),
    restart: () => {
      const at = performance.now()
      setNow(at)
      dispatch({ type: 'RESTART', now: at })
    },
    toggle: (choiceId: string, multiple: boolean) => dispatch({ type: 'TOGGLE', choiceId, multiple }),
    type: (text: string) => dispatch({ type: 'TYPE', text }),
    submit: () => question && dispatch({ type: 'SUBMIT', question, now: performance.now() }),
  }
}
