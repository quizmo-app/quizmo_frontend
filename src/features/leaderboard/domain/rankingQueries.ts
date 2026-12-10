import { TOP_SIZE, type Leaderboard, type RankingRow } from './Leaderboard'

/** La ligne de l'étudiant est-elle déjà dans le top 10 affiché ? */
export function isMeInTop(leaderboard: Leaderboard): boolean {
  return leaderboard.top.some((row) => row.isMe)
}

/** Situation de l'étudiant par rapport à ceux qui le précèdent (étape 5 du scénario nominal). */
export type Gap =
  | { kind: 'leader' } // premier, seul ou à égalité
  | { kind: 'behind'; points: number } // points d'écart avec le rang juste au-dessus
  | { kind: 'toTop'; points: number } // hors du top 10 : points pour rattraper la 10e ligne

/**
 * Écart avec le rang au-dessus. Hors du top 10, le serveur ne renvoie pas la ligne juste
 * au-dessus : on donne l'écart avec la dernière ligne affichée, la seule connue.
 */
export function gapAbove(leaderboard: Leaderboard): Gap | null {
  const me = leaderboard.me
  if (!me) return null
  if (me.rank === 1) return { kind: 'leader' }

  if (isMeInTop(leaderboard)) {
    const above = leaderboard.top.filter((row) => row.score > me.score)
    if (above.length === 0) return { kind: 'leader' }
    const nearest = Math.min(...above.map((row) => row.score))
    return { kind: 'behind', points: nearest - me.score }
  }

  const last = leaderboard.top.at(-1)
  if (!last) return null
  return { kind: 'toTop', points: Math.max(0, last.score - me.score) }
}

/**
 * Montées et descentes depuis le classement précédent (étape 7) : rang précédent moins
 * rang actuel, par pseudo (unique dans une séance). Positif = l'étudiant est monté.
 * Un pseudo absent du classement précédent n'a pas de mouvement.
 */
export function rankMoves(previous: Leaderboard | null, next: Leaderboard): Map<string, number> {
  const moves = new Map<string, number>()
  if (!previous || previous.waiting) return moves
  const before = new Map<string, number>()
  for (const row of visibleRows(previous)) before.set(row.pseudo, row.rank)
  for (const row of visibleRows(next)) {
    const old = before.get(row.pseudo)
    if (old !== undefined && old !== row.rank) moves.set(row.pseudo, old - row.rank)
  }
  return moves
}

/** Lignes affichées : le top 10, plus la ligne de l'étudiant s'il en est absent. */
export function visibleRows(leaderboard: Leaderboard): RankingRow[] {
  if (!leaderboard.me || isMeInTop(leaderboard)) return leaderboard.top
  return [...leaderboard.top, leaderboard.me]
}

/** Une marche du podium : un rang (1, 2 ou 3) et les joueurs à égalité sur ce rang. */
export interface PodiumStep {
  rank: number
  rows: RankingRow[]
}

/** Podium de fin de séance (RC-06) : les rangs 1 à 3, égalités regroupées sur la même marche. */
export function podium(leaderboard: Leaderboard): PodiumStep[] {
  const steps: PodiumStep[] = []
  for (const row of leaderboard.top.slice(0, TOP_SIZE)) {
    if (row.rank > 3) break
    const step = steps.find((s) => s.rank === row.rank)
    if (step) step.rows.push(row)
    else steps.push({ rank: row.rank, rows: [row] })
  }
  return steps
}
