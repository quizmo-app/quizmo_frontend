/**
 * CU3.4 Consulter le classement (QM-40) : le classement d'une séance de quiz,
 * vu par un étudiant participant.
 */

/** Une ligne classée. À score égal, même rang (1, 2, 2, 4). */
export interface RankingRow {
  rank: number
  pseudo: string
  score: number
  /** Ligne de l'étudiant qui consulte. */
  isMe: boolean
}

export interface Leaderboard {
  sessionId: string
  /** Séance terminée : le classement est final (podium, RC-06 / RC-07). */
  finished: boolean
  /** Aucune question close : rien à classer pour l'instant (RC-02). */
  waiting: boolean
  /** Les 10 premières lignes, dans l'ordre renvoyé par le serveur. */
  top: RankingRow[]
  /** Ligne de l'étudiant, qu'elle soit dans le top 10 ou non (RC-03). */
  me: RankingRow | null
}

/** Nombre de lignes affichées avant la ligne de l'étudiant. */
export const TOP_SIZE = 10
