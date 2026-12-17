import { useCallback, useEffect, useRef, useState } from 'react'
import { AppError, type AppErrorCode } from '@/shared/domain/AppError'
import type { Leaderboard } from '../domain/Leaderboard'
import type { LeaderboardRepository, ParticipantTokenStore } from '../domain/LeaderboardRepository'
import { rankMoves } from '../domain/rankingQueries'

/** Intervalle entre deux rappels du classement tant que la séance n'est pas terminée (ms). */
export const POLL_MS = 3000

/** Refus définitifs (RC-10) : inutile de réessayer, l'étudiant doit changer de lien ou rejoindre la séance. */
const REFUSALS: AppErrorCode[] = ['PARTICIPANT_UNKNOWN', 'NOT_A_PARTICIPANT', 'SESSION_NOT_FOUND']

export type LeaderboardView =
  | { status: 'loading' }
  | { status: 'refused'; error: AppError }
  /** Premier chargement impossible (réseau) : nouvelle tentative automatique. */
  | { status: 'offline'; error: AppError }
  | {
      status: 'ready'
      leaderboard: Leaderboard
      /** Montées (positif) et descentes depuis la dernière clôture de question, par pseudo. */
      moves: Map<string, number>
      /** Connexion perdue : le classement affiché est le dernier reçu (RC-09). */
      lost: AppError | null
    }

/**
 * CU3.4 : charge le classement puis le rappelle toutes les `POLL_MS` jusqu'à la fin de la séance
 * (RC-05, sans rechargement de page). Après une coupure, le dernier classement reste affiché et
 * il est rechargé dès que le réseau revient (RC-09). Une fois la séance terminée, le classement
 * final reste affiché sans nouvel appel (RC-07).
 */
export function useLeaderboard(
  repository: LeaderboardRepository,
  tokens: ParticipantTokenStore,
  sessionId: string,
): { view: LeaderboardView; retry: () => void } {
  const [view, setView] = useState<LeaderboardView>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  // Dernier classement reçu, et celui d'avant sa dernière modification (pour les mouvements).
  const lastRef = useRef<Leaderboard | null>(null)
  const movesRef = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    if (lastRef.current && lastRef.current.sessionId !== sessionId) {
      lastRef.current = null
      movesRef.current = new Map()
      setView({ status: 'loading' })
    }
    const token = tokens.get(sessionId)
    if (!token) {
      setView({ status: 'refused', error: new AppError('PARTICIPANT_UNKNOWN') })
      return
    }

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(load, POLL_MS)
    }

    async function load() {
      try {
        const next = await repository.getLeaderboard(sessionId, token!)
        if (cancelled) return
        const previous = lastRef.current
        if (!previous || fingerprint(previous) !== fingerprint(next)) {
          movesRef.current = rankMoves(previous, next)
          lastRef.current = next
        }
        setView({ status: 'ready', leaderboard: next, moves: movesRef.current, lost: null })
        if (!next.finished) schedule()
      } catch (error) {
        if (cancelled) return
        const appError = AppError.from(error)
        if (REFUSALS.includes(appError.code)) {
          setView({ status: 'refused', error: appError })
          return
        }
        const last = lastRef.current
        setView(
          last
            ? { status: 'ready', leaderboard: last, moves: movesRef.current, lost: appError }
            : { status: 'offline', error: appError },
        )
        schedule()
      }
    }

    // Retour du réseau : recharger tout de suite plutôt qu'au prochain rappel (A4).
    const onOnline = () => {
      clearTimeout(timer)
      void load()
    }
    window.addEventListener('online', onOnline)
    void load()

    return () => {
      cancelled = true
      clearTimeout(timer)
      window.removeEventListener('online', onOnline)
    }
  }, [repository, tokens, sessionId, attempt])

  return { view, retry }
}

/** Empreinte du contenu affiché : deux rappels identiques ne doivent pas effacer les mouvements. */
function fingerprint(leaderboard: Leaderboard): string {
  return JSON.stringify([leaderboard.waiting, leaderboard.finished, leaderboard.top, leaderboard.me])
}
