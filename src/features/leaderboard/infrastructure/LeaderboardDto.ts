/**
 * Contrat fil de GET /api/sessions/{idSession}/classement (back-end QM-40,
 * app/sessions/schemas.py : ClassementResponse, champs en camelCase).
 */
import { AppError } from '@/shared/domain/AppError'
import { ApiError, toAppError } from '@/shared/infrastructure/http/ApiError'
import type { Leaderboard, RankingRow } from '../domain/Leaderboard'

export interface LigneClassementDto {
  rang: number
  pseudo: string
  score: number
  estMoi: boolean
}

export interface ClassementDto {
  idSession: number | string
  /** QM-40 : EN_COURS | TERMINEE ; QM-15 ajoute SALLE_ATTENTE et ANNULEE. */
  etatSession: string
  enAttente: boolean
  top10: LigneClassementDto[]
  maLigne: LigneClassementDto | null
}

function toRow(dto: LigneClassementDto): RankingRow {
  return { rank: dto.rang, pseudo: dto.pseudo, score: dto.score, isMe: dto.estMoi }
}

export function toLeaderboard(dto: ClassementDto): Leaderboard {
  return {
    sessionId: String(dto.idSession),
    finished: dto.etatSession === 'TERMINEE',
    waiting: dto.enAttente,
    top: dto.top10.map(toRow),
    me: dto.maLigne ? toRow(dto.maLigne) : null,
  }
}

/**
 * Erreurs propres au classement. Le back-end emploie NON_AUTHENTIFIE (401) et ACCES_REFUSE (403)
 * aussi pour l'enseignant : la table partagée de `ApiError.ts` les traduirait en « Reconnectez-vous »,
 * un message d'enseignant. Ici, la route n'accepte qu'un jeton participant, donc le statut suffit.
 */
export function toLeaderboardError(error: unknown): AppError {
  if (error instanceof ApiError) {
    if (error.status === 401) return new AppError('PARTICIPANT_UNKNOWN')
    if (error.status === 403) return new AppError('NOT_A_PARTICIPANT')
    if (error.status === 404) return new AppError('SESSION_NOT_FOUND')
  }
  return toAppError(error)
}

export async function withLeaderboardErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    throw toLeaderboardError(error)
  }
}
