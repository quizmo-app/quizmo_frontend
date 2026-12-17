import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import { requestJson } from '@/shared/infrastructure/http/httpClient'
import type { QuestionResults } from '../../domain/QuestionResults'
import type { QuestionResultsRepository } from '../../domain/QuestionResultsRepository'
import { toQuestionResults, type QuestionResultatsHttpDto } from './QuestionResultsHttpDto'

/** Adaptateur HTTP du port `QuestionResultsRepository` (QM-21) contre le back-end FastAPI. */
export class HttpQuestionResultsRepository implements QuestionResultsRepository {
  getQuestionResults(sessionId: string, questionId: string): Promise<QuestionResults> {
    return withAppErrors(async () =>
      toQuestionResults(
        await requestJson<QuestionResultatsHttpDto>(`/sessions/${sessionId}/questions/${questionId}/resultats`),
      ),
    )
  }
}
