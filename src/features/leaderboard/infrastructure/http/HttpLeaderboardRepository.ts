/**
 * Adaptateur HTTP du port `LeaderboardRepository` (QM-40) :
 * GET /api/sessions/{idSession}/classement, authentifié par le jeton participant
 * (`Authorization: Bearer <jeton>`, distinct du JWT enseignant).
 *
 * Pas de WebSocket côté back-end : la mise à jour (RC-05) et la reprise après coupure (RC-09)
 * reposent sur un rappel périodique de cette route (voir `useLeaderboard`).
 */
import { requestJson } from '@/shared/infrastructure/http/httpClient'
import type { Leaderboard } from '../../domain/Leaderboard'
import type { LeaderboardRepository } from '../../domain/LeaderboardRepository'
import { toLeaderboard, withLeaderboardErrors, type ClassementDto } from '../LeaderboardDto'

export class HttpLeaderboardRepository implements LeaderboardRepository {
  getLeaderboard(sessionId: string, participantToken: string): Promise<Leaderboard> {
    return withLeaderboardErrors(async () =>
      toLeaderboard(
        await requestJson<ClassementDto>(`/sessions/${encodeURIComponent(sessionId)}/classement`, {
          headers: { Authorization: `Bearer ${participantToken}` },
        }),
      ),
    )
  }
}
