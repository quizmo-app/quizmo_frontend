import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { ConnectionStatus, LiveSession, QuizOutlineQuestion } from '../domain/LiveSession'
import type { LiveSessionGateway } from '../domain/LiveSessionGateway'
import { initialPilotState, pilotReducer } from '../domain/pilotMachine'

const WAITING_ROOM_POLL_MS = 2000

type Busy = null | 'start' | 'start-question' | 'close-question' | 'finish' | 'close-quiz' | 'cancel'

/**
 * QM-19 : pilotage du quiz par l'enseignant, depuis la présentation. Ouvre (ou reprend) la séance,
 * suit la salle d'attente, démarre et clôt chaque question, puis termine sur le podium.
 */
export function useQuizPilot(
  gateway: LiveSessionGateway,
  courseId: string,
  quiz: { quizId: string; title: string; questionCount: number },
) {
  const [state, dispatch] = useReducer(pilotReducer, initialPilotState)
  const [outline, setOutline] = useState<QuizOutlineQuestion[]>([])
  const [connection, setConnection] = useState<ConnectionStatus>({ status: 'connecting' })
  const [busy, setBusy] = useState<Busy>(null)
  const [actionError, setActionError] = useState<AppError | null>(null)
  const sessionId = 'session' in state ? state.session.sessionId : null

  const sync = useCallback((session: LiveSession) => dispatch({ type: 'SESSION_SYNCED', session }), [])

  // ── Lancement (ou reprise, RL09), dédoublonné : StrictMode exécute deux fois les effets ──
  const launchRef = useRef<{ key: string; promise: Promise<LiveSession> } | null>(null)
  useEffect(() => {
    const key = `${courseId}:${quiz.quizId}`
    if (!launchRef.current || launchRef.current.key !== key) {
      launchRef.current = { key, promise: gateway.launch(courseId, quiz) }
    }
    let cancelled = false
    launchRef.current.promise.then(
      (session) => {
        if (cancelled) return
        sync(session)
        // Le quiz de la présentation (même identifiant que `session.quizId` côté back-end).
        gateway.getQuestions(quiz.quizId).then(
          (questions) => !cancelled && setOutline(questions),
          () => undefined,
        )
      },
      (error: unknown) => !cancelled && dispatch({ type: 'LOAD_FAILED', error: AppError.from(error) }),
    )
    return () => {
      cancelled = true
    }
    // `quiz` est recréé à chaque rendu par l'appelant : seule son identité (quizId) compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gateway, courseId, quiz.quizId, sync])

  // ── Direct : évènements de la séance ; à la reconnexion, l'état est relu (évènements manqués) ──
  useEffect(() => {
    if (!sessionId) return
    let wasOpen = false
    const subscription = gateway.watch(sessionId, {
      onEvent: (event) => dispatch({ type: 'LIVE_EVENT', event, now: performance.now() }),
      onStatus: (status) => {
        setConnection(status)
        if (status.status === 'open') {
          if (wasOpen) gateway.getSession(sessionId).then(sync, () => undefined)
          wasOpen = true
        }
      },
    })
    return () => subscription.close()
  }, [gateway, sessionId, sync])

  // ── Salle d'attente : le nombre d'étudiants est relu régulièrement (pas d'évènement d'arrivée) ──
  const waiting = state.phase === 'waiting'
  useEffect(() => {
    if (!waiting || !sessionId) return
    const timer = setInterval(() => gateway.getSession(sessionId).then(sync, () => undefined), WAITING_ROOM_POLL_MS)
    return () => clearInterval(timer)
  }, [gateway, waiting, sessionId, sync])

  const act = useCallback(
    async (kind: Exclude<Busy, null>, call: () => Promise<LiveSession | void>) => {
      if (busy) return
      setBusy(kind)
      setActionError(null)
      try {
        const session = await call()
        if (session) sync(session)
      } catch (error) {
        const appError = AppError.from(error)
        setActionError(appError)
        // L'écran a pu se désynchroniser (question close par le chrono entre-temps) : on relit l'état.
        if (sessionId && appError.code === 'LIVE_ACTION_REFUSED') gateway.getSession(sessionId).then(sync, () => undefined)
      } finally {
        setBusy(null)
      }
    },
    [busy, gateway, sessionId, sync],
  )

  const questionAt = (order: number) => outline.find((q) => q.order === order) ?? null

  return {
    state,
    outline,
    connection,
    busy,
    actionError,
    questionAt,
    startQuiz: () => sessionId && act('start', () => gateway.start(sessionId)),
    startQuestion: (order: number) => {
      const question = questionAt(order)
      if (sessionId && question) void act('start-question', () => gateway.startQuestion(sessionId, question.questionId))
    },
    closeQuestion: (questionId: string) =>
      sessionId && act('close-question', () => gateway.closeQuestion(sessionId, questionId)),
    finish: () => sessionId && act('finish', () => gateway.finish(sessionId)),
    /**
     * QM-15 : depuis la salle d'attente, annule la séance puis clôture le quiz pour rendre la main
     * à la présentation. Renvoie `false` si le serveur refuse (le message s'affiche).
     */
    cancelQuiz: async (): Promise<boolean> => {
      if (!sessionId) return true
      setBusy('cancel')
      setActionError(null)
      try {
        await gateway.cancel(sessionId)
        await gateway.closeQuiz(courseId, sessionId)
        return true
      } catch (error) {
        setActionError(AppError.from(error))
        return false
      } finally {
        setBusy(null)
      }
    },
    /** Clôture le quiz (résultats conservés) et rend la main à la présentation. */
    closeQuiz: async (): Promise<boolean> => {
      if (!sessionId) return true
      setBusy('close-quiz')
      setActionError(null)
      try {
        await gateway.closeQuiz(courseId, sessionId)
        return true
      } catch (error) {
        setActionError(AppError.from(error))
        return false
      } finally {
        setBusy(null)
      }
    },
  }
}
