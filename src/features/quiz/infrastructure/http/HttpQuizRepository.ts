import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import { requestJson, requestVoid } from '@/shared/infrastructure/http/httpClient'
import type { NewQuiz, Quiz, QuizDetail, QuizUpdate } from '../../domain/Quiz'
import type { QuizRepository } from '../../domain/QuizRepository'
import type { DuplicationRequest } from '../../domain/quizDuplication'
import { toDuplicationError, withQuizErrors } from '../quizErrors'
import {
  toQuiz,
  toQuizCreateHttpDto,
  toQuizDetail,
  toQuizDuplicateHttpDto,
  toQuizUpdateHttpDto,
  type QuizDetailHttpDto,
} from './QuizHttpDto'

/**
 * Adaptateur HTTP du port `QuizRepository`.
 * - QM-12 : POST /api/cours/{id}/quiz crée le quiz, ses questions et son insertion en une transaction.
 *   Les erreurs 400 `VALIDATION` sont ramenées au code de leur premier détail (httpClient), comme le mock.
 * - CU1.7 : GET, PUT et DELETE /api/quiz/{id}, avec des erreurs traduites pour le quiz (`toQuizError`).
 * - QM-30 : POST /api/quiz/{id}/dupliquer → 201 et la copie (`toDuplicationError`).
 */
export class HttpQuizRepository implements QuizRepository {
  createQuiz(courseId: string, quiz: NewQuiz): Promise<Quiz> {
    return withAppErrors(async () => {
      const dto = await requestJson<QuizDetailHttpDto>(`/cours/${courseId}/quiz`, {
        method: 'POST',
        json: toQuizCreateHttpDto(quiz),
      })
      return toQuiz(dto, quiz.afterPage)
    })
  }

  getQuiz(quizId: string): Promise<QuizDetail> {
    return withQuizErrors(async () => toQuizDetail(await requestJson<QuizDetailHttpDto>(`/quiz/${encodeURIComponent(quizId)}`)))
  }

  updateQuiz(quizId: string, update: QuizUpdate): Promise<QuizDetail> {
    return withQuizErrors(async () =>
      toQuizDetail(
        await requestJson<QuizDetailHttpDto>(`/quiz/${encodeURIComponent(quizId)}`, {
          method: 'PUT',
          json: toQuizUpdateHttpDto(update),
        }),
      ),
    )
  }

  deleteQuiz(quizId: string): Promise<void> {
    return withQuizErrors(() => requestVoid(`/quiz/${encodeURIComponent(quizId)}`, { method: 'DELETE' }))
  }

  async duplicateQuiz(quizId: string, request: DuplicationRequest): Promise<QuizDetail> {
    try {
      const dto = await requestJson<QuizDetailHttpDto>(`/quiz/${encodeURIComponent(quizId)}/dupliquer`, {
        method: 'POST',
        json: toQuizDuplicateHttpDto(request),
      })
      return toQuizDetail(dto)
    } catch (error) {
      throw toDuplicationError(error)
    }
  }
}
