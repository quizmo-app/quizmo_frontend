import type { MockServer } from '@/mocks/server/MockServer'
import type { Leaderboard } from '../../domain/Leaderboard'
import type { LeaderboardRepository } from '../../domain/LeaderboardRepository'
import { toLeaderboard, withLeaderboardErrors } from '../LeaderboardDto'

/** Implémentation mock : interroge le faux back-end en mémoire, puis mappe DTO vers domaine. */
export class MockLeaderboardRepository implements LeaderboardRepository {
  private readonly server: MockServer

  constructor(server: MockServer) {
    this.server = server
  }

  getLeaderboard(sessionId: string, participantToken: string): Promise<Leaderboard> {
    return withLeaderboardErrors(async () => toLeaderboard(await this.server.getLeaderboard(sessionId, participantToken)))
  }
}
