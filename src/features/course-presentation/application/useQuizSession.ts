import { useCallback, useEffect, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { PresentationRepository } from '../domain/PresentationRepository'
import type { QuizSession } from '../domain/QuizSession'

const POLL_INTERVAL_MS = 2000

/**
 * Orchestration d'une séance de quiz en direct (QM-15, CU2.2) :
 * lancement, salle d'attente (polling participants), démarrage, passage aux questions suivantes, annulation, clôture.
 */
export function useQuizSession(
  repository: PresentationRepository,
  courseId: string,
  active: boolean,
  onClosed: () => void,
) {
  const [session, setSession] = useState<QuizSession | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppError | null>(null)

  useEffect(() => {
    if (!active) {
      setSession(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    repository.launchQuizSession(courseId).then(
      (launched) => {
        if (cancelled) return
        setSession(launched)
        setLoading(false)
      },
      (err: unknown) => {
        if (cancelled) return
        setError(AppError.from(err))
        setLoading(false)
      },
    )
    return () => {
      cancelled = true
    }
  }, [repository, courseId, active])

  // Rafraîchit le nombre de participants en salle d'attente (RL-03).
  const sessionId = session?.sessionId
  const sessionState = session?.state
  useEffect(() => {
    if (!active || !sessionId || sessionState !== 'EN_ATTENTE') return
    const timer = setInterval(() => {
      repository.getQuizSession(sessionId).then(
        (updated) => setSession(updated),
        () => {},
      )
    }, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [repository, active, sessionId, sessionState])

  const start = useCallback(async () => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      setSession(await repository.startQuizSession(session.sessionId))
    } catch (err) {
      setError(AppError.from(err))
    } finally {
      setBusy(false)
    }
  }, [repository, session])

  const nextQuestion = useCallback(async () => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      setSession(await repository.nextQuizQuestion(session.sessionId))
    } catch (err) {
      setError(AppError.from(err))
    } finally {
      setBusy(false)
    }
  }, [repository, session])

  const cancel = useCallback(async () => {
    if (!session) {
      onClosed()
      return
    }
    setBusy(true)
    setError(null)
    try {
      await repository.cancelQuizSession(session.sessionId)
      await repository.closeQuizSession(courseId)
      onClosed()
    } catch (err) {
      setError(AppError.from(err))
    } finally {
      setBusy(false)
    }
  }, [repository, courseId, session, onClosed])

  const finish = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      await repository.closeQuizSession(courseId)
      onClosed()
    } catch (err) {
      setError(AppError.from(err))
    } finally {
      setBusy(false)
    }
  }, [repository, courseId, onClosed])

  return { session, loading, busy, error, start, nextQuestion, cancel, finish }
}
