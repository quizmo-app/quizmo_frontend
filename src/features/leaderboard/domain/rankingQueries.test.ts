import { describe, expect, it } from 'vitest'
import type { Leaderboard, RankingRow } from './Leaderboard'
import { gapAbove, podium, rankMoves, visibleRows } from './rankingQueries'

function row(rank: number, pseudo: string, score: number, isMe = false): RankingRow {
  return { rank, pseudo, score, isMe }
}

function board(top: RankingRow[], me: RankingRow | null = null, finished = false): Leaderboard {
  return { sessionId: '1', finished, waiting: false, top, me }
}

// Jeu de données du back-end (QM-40) : scores 3/2/2/1/1/1/1/1/1/0/0.
const scores = [3, 2, 2, 1, 1, 1, 1, 1, 1, 0, 0]
const ranks = [1, 2, 2, 4, 4, 4, 4, 4, 4, 10, 10]
const all = scores.map((score, i) => row(ranks[i], `joueur${i + 1}`, score))

describe('gapAbove', () => {
  it('premier : en tête', () => {
    const me = { ...all[0], isMe: true }
    expect(gapAbove(board([me, ...all.slice(1, 10)], me))).toEqual({ kind: 'leader' })
  })

  it('dans le top 10 : écart avec le score juste au-dessus, égalités ignorées', () => {
    const me = { ...all[4], isMe: true }
    const top = all.slice(0, 10).map((r) => (r.pseudo === me.pseudo ? me : r))
    expect(gapAbove(board(top, me))).toEqual({ kind: 'behind', points: 1 })
  })

  it('hors du top 10 : écart avec la 10e ligne, 0 en cas d’égalité', () => {
    const me = { ...all[10], isMe: true }
    expect(gapAbove(board(all.slice(0, 10), me))).toEqual({ kind: 'toTop', points: 0 })
  })

  it('sans ligne à moi : rien', () => {
    expect(gapAbove(board(all.slice(0, 10)))).toBeNull()
  })
})

describe('visibleRows', () => {
  it('ajoute la ligne de l’étudiant sous le top 10 seulement s’il en est absent (RC-03)', () => {
    const me = { ...all[10], isMe: true }
    expect(visibleRows(board(all.slice(0, 10), me))).toHaveLength(11)
    const inside = { ...all[0], isMe: true }
    expect(visibleRows(board([inside, ...all.slice(1, 10)], inside))).toHaveLength(10)
  })
})

describe('rankMoves', () => {
  it('positif quand on monte, négatif quand on descend, rien pour un rang inchangé', () => {
    const before = board([row(1, 'a', 2), row(2, 'b', 1), row(3, 'c', 0)])
    const after = board([row(1, 'b', 3), row(2, 'a', 2), row(3, 'c', 0)])
    const moves = rankMoves(before, after)
    expect(moves.get('b')).toBe(1)
    expect(moves.get('a')).toBe(-1)
    expect(moves.has('c')).toBe(false)
  })

  it('aucun mouvement au premier affichage ni après une attente', () => {
    const after = board([row(1, 'a', 1)])
    expect(rankMoves(null, after).size).toBe(0)
    expect(rankMoves({ ...after, waiting: true, top: [] }, after).size).toBe(0)
  })
})

describe('podium', () => {
  it('regroupe les égalités sur la même marche (RC-04, RC-06)', () => {
    const steps = podium(board(all.slice(0, 10), null, true))
    expect(steps.map((s) => s.rank)).toEqual([1, 2])
    expect(steps[1].rows.map((r) => r.pseudo)).toEqual(['joueur2', 'joueur3'])
  })

  it('trois marches sans égalité', () => {
    const steps = podium(board([row(1, 'a', 3), row(2, 'b', 2), row(3, 'c', 1), row(4, 'd', 0)], null, true))
    expect(steps.map((s) => s.rank)).toEqual([1, 2, 3])
  })
})
