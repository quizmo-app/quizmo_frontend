import type { Leaderboard } from './Leaderboard'

/** Port (interface) : implémenté par l'infrastructure (mock ou HTTP). */
export interface LeaderboardRepository {
  /**
   * CU3.4 : classement de la séance, vu par le participant porteur du jeton.
   * Erreurs : PARTICIPANT_UNKNOWN (401), NOT_A_PARTICIPANT (403), SESSION_NOT_FOUND (404), NETWORK.
   */
  getLeaderboard(sessionId: string, participantToken: string): Promise<Leaderboard>
}

/**
 * Port : jeton participant conservé par le navigateur de l'étudiant.
 * Il est déposé en rejoignant la séance (CU2.3, pas encore livré) ; le classement ne fait que le relire.
 */
export interface ParticipantTokenStore {
  get(sessionId: string): string | null
  set(sessionId: string, token: string): void
  remove(sessionId: string): void
}
