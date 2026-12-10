import type { MockServer } from '@/mocks/server/MockServer'
import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import type { QuestionResults } from '../../domain/QuestionResults'
import type { QuestionResultsRepository } from '../../domain/QuestionResultsRepository'

/** Implémentation mock du port `QuestionResultsRepository` (QM-21). */
export class MockQuestionResultsRepository implements QuestionResultsRepository {
  private readonly server: MockServer

  constructor(server: MockServer) {
    this.server = server
  }

  getQuestionResults(sessionId: string, questionId: string): Promise<QuestionResults> {
    return withAppErrors(() => this.server.getQuestionResults(sessionId, questionId))
  }
}
