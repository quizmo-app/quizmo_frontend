import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import { requestJson } from '@/shared/infrastructure/http/httpClient'
import type { BaremeUpdate, QuizBareme } from '../../domain/Bareme'
import type { NewQuiz, Quiz } from '../../domain/Quiz'
import type { QuizRepository } from '../../domain/QuizRepository'
import {
  toBaremeUpdateHttpDto,
  toQuiz,
  toQuizBareme,
  toQuizCreateHttpDto,
  type BaremeHttpDto,
  type QuizDetailHttpDto,
} from './QuizHttpDto'

/**
 * Adaptateur HTTP du port `QuizRepository` (QM-12, QM-24).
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

  getBareme(quizId: string): Promise<QuizBareme> {
    return withAppErrors(async () => {
      const [detail, bareme] = await Promise.all([
        requestJson<QuizDetailHttpDto>(`/quiz/${quizId}`),
        requestJson<BaremeHttpDto>(`/quiz/${quizId}/bareme`),
      ])
      return toQuizBareme(detail, bareme)
    })
  }

  updateBareme(quizId: string, bareme: BaremeUpdate): Promise<QuizBareme> {
    return withAppErrors(async () => {
      const [detail, updated] = await Promise.all([
        requestJson<QuizDetailHttpDto>(`/quiz/${quizId}`),
        requestJson<BaremeHttpDto>(`/quiz/${quizId}/bareme`, {
          method: 'PUT',
          json: toBaremeUpdateHttpDto(bareme),
        }),
      ])
      return toQuizBareme(detail, updated)
    })
  }
}
