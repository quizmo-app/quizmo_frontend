import { useCallback, useEffect, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import type { QuestionResults } from '../domain/QuestionResults'
import type { QuestionResultsRepository } from '../domain/QuestionResultsRepository'

/** Orchestration de la consultation des résultats d'une question close (QM-21). */
export function useQuestionResults(repository: QuestionResultsRepository, sessionId: string, questionId: string) {
  const [state, setState] = useState<AsyncState<QuestionResults>>({ status: 'loading' })
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    repository.getQuestionResults(sessionId, questionId).then(
      (results) => {
        if (!cancelled) setState({ status: 'success', data: results })
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', error: AppError.from(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [repository, sessionId, questionId, reloadToken])

  const reload = useCallback(() => setReloadToken((t) => t + 1), [])

  return { state, reload }
}
