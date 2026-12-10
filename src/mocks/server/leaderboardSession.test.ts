import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { FIRST_CLOSE_MS, MOCK_LEADERBOARD, mockLeaderboard, QUESTION_MS } from './leaderboardSession'

const { sessionId, otherSessionId, unknownSessionId, tokens } = MOCK_LEADERBOARD
const afterQuestion = (n: number) => FIRST_CLOSE_MS + (n - 1) * QUESTION_MS

function statusOf(call: () => unknown): number | undefined {
  try {
    call()
  } catch (error) {
    return error instanceof ApiError ? error.status : undefined
  }
  return undefined
}

describe('mockLeaderboard', () => {
  it('droits dans le même ordre que le back-end : 401, puis 404, puis 403 (RC-10)', () => {
    expect(statusOf(() => mockLeaderboard(sessionId, 'inconnu', 0))).toBe(401)
    expect(statusOf(() => mockLeaderboard(unknownSessionId, 'inconnu', 0))).toBe(401)
    expect(statusOf(() => mockLeaderboard(unknownSessionId, tokens.inTop, 0))).toBe(404)
    expect(statusOf(() => mockLeaderboard(otherSessionId, tokens.inTop, 0))).toBe(403)
    expect(statusOf(() => mockLeaderboard(sessionId, tokens.otherSession, 0))).toBe(403)
  })

  it('en attente tant qu’aucune question n’est close (RC-02)', () => {
    const dto = mockLeaderboard(sessionId, tokens.inTop, 0)
    expect(dto.enAttente).toBe(true)
    expect(dto.top10).toEqual([])
  })

  it('après la question 1 : top 10, égalités au même rang, ligne hors du top 10 (RC-01, RC-03, RC-04)', () => {
    const dto = mockLeaderboard(sessionId, tokens.outOfTop, afterQuestion(1))
    expect(dto.etatSession).toBe('EN_COURS')
    expect(dto.top10).toHaveLength(10)
    expect(dto.top10.filter((row) => row.rang === 4).map((row) => row.pseudo)).toEqual(['Camille', 'Malo'])
    expect(dto.top10.some((row) => row.estMoi)).toBe(false)
    expect(dto.maLigne).toMatchObject({ pseudo: 'Zoé', estMoi: true, rang: 10 })
  })

  it('fin du quiz : séance terminée et classement final (RC-06, RC-07)', () => {
    const dto = mockLeaderboard(sessionId, tokens.inTop, afterQuestion(3) + 60_000)
    expect(dto.etatSession).toBe('TERMINEE')
    expect(dto.top10[0]).toMatchObject({ rang: 1, pseudo: 'Camille', estMoi: true })
    expect(dto.maLigne?.rang).toBe(1)
  })
})
