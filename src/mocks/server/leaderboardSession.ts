/**
 * Séance de quiz simulée pour CU3.4 (QM-40), en mode mock.
 *
 * Le quiz a 3 questions. Les questions se ferment au fil du temps, à partir de la première
 * consultation : de quoi voir, sans back-end, l'attente (RC-02), les mises à jour avec montées
 * et descentes (RC-05), les égalités (RC-04), un étudiant hors du top 10 (RC-03) et le podium final
 * (RC-06 / RC-07). Les règles de classement reprennent celles du back-end
 * (app/sessions/service.py) : rang de compétition, tri par score puis par ordre d'arrivée.
 */
import type { ClassementDto, LigneClassementDto } from '@/features/leaderboard/infrastructure/LeaderboardDto'
import { ApiError } from '@/shared/infrastructure/http/ApiError'

export const MOCK_LEADERBOARD = {
  sessionId: '42',
  /** Séance existante à laquelle les étudiants ci-dessous n'ont pas participé (403). */
  otherSessionId: '7',
  /** Séance inexistante (404). */
  unknownSessionId: '999',
  tokens: {
    inTop: 'jeton-camille',
    outOfTop: 'jeton-zoe',
    otherSession: 'jeton-autre-seance',
  },
}

/** Délai avant la clôture de la question 1, puis entre deux clôtures (ms). */
export const FIRST_CLOSE_MS = 6000
export const QUESTION_MS = 10000
const QUESTION_COUNT = 3

/** Joueurs dans leur ordre d'arrivée, avec leurs points aux questions 1, 2 et 3. */
const PLAYERS: { pseudo: string; points: [number, number, number] }[] = [
  { pseudo: 'Camille', points: [600, 900, 950] },
  { pseudo: 'Lina', points: [900, 800, 0] },
  { pseudo: 'Hugo', points: [800, 0, 900] },
  { pseudo: 'Inès', points: [700, 700, 700] },
  { pseudo: 'Noah', points: [0, 950, 800] },
  { pseudo: 'Sacha', points: [500, 500, 500] },
  { pseudo: 'Malo', points: [600, 0, 600] },
  { pseudo: 'Jade', points: [400, 600, 0] },
  { pseudo: 'Yanis', points: [300, 300, 300] },
  { pseudo: 'Léa', points: [0, 400, 400] },
  { pseudo: 'Tom', points: [200, 0, 200] },
  { pseudo: 'Zoé', points: [0, 0, 350] },
]

const PARTICIPANTS: Record<string, { sessionId: string; pseudo: string }> = {
  [MOCK_LEADERBOARD.tokens.inTop]: { sessionId: MOCK_LEADERBOARD.sessionId, pseudo: 'Camille' },
  [MOCK_LEADERBOARD.tokens.outOfTop]: { sessionId: MOCK_LEADERBOARD.sessionId, pseudo: 'Zoé' },
  [MOCK_LEADERBOARD.tokens.otherSession]: { sessionId: MOCK_LEADERBOARD.otherSessionId, pseudo: 'Max' },
}

/** Nombre de questions closes, `elapsedMs` après la première consultation. */
export function closedQuestions(elapsedMs: number): number {
  if (elapsedMs < FIRST_CLOSE_MS) return 0
  return Math.min(QUESTION_COUNT, 1 + Math.floor((elapsedMs - FIRST_CLOSE_MS) / QUESTION_MS))
}

/** Classement vu par le porteur de `token`, avec les mêmes contrôles et le même ordre que le back-end. */
export function mockLeaderboard(sessionId: string, token: string, elapsedMs: number): ClassementDto {
  const me = PARTICIPANTS[token]
  if (!me) throw new ApiError(401, 'NON_AUTHENTIFIE')
  if (sessionId !== MOCK_LEADERBOARD.sessionId && sessionId !== MOCK_LEADERBOARD.otherSessionId) {
    throw new ApiError(404, 'SESSION_INTROUVABLE')
  }
  if (me.sessionId !== sessionId) throw new ApiError(403, 'ACCES_REFUSE')

  // La séance 7 n'a aucun joueur simulé : seul son contrôle d'accès compte.
  const closed = sessionId === MOCK_LEADERBOARD.sessionId ? closedQuestions(elapsedMs) : 0
  const etatSession = closed === QUESTION_COUNT ? 'TERMINEE' : 'EN_COURS'
  if (closed === 0) return { idSession: sessionId, etatSession, enAttente: true, top10: [], maLigne: null }

  const scored = PLAYERS.map((player, arrival) => ({
    pseudo: player.pseudo,
    arrival,
    score: player.points.slice(0, closed).reduce((sum, p) => sum + p, 0),
  })).sort((a, b) => b.score - a.score || a.arrival - b.arrival)

  const rows: LigneClassementDto[] = scored.map((player) => ({
    rang: 1 + scored.filter((other) => other.score > player.score).length,
    pseudo: player.pseudo,
    score: player.score,
    estMoi: player.pseudo === me.pseudo,
  }))
  return {
    idSession: sessionId,
    etatSession,
    enAttente: false,
    top10: rows.slice(0, 10),
    maLigne: rows.find((row) => row.estMoi) ?? null,
  }
}
