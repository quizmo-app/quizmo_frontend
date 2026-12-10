import type { MockServer } from '@/mocks/server/MockServer'
import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import type { BaremeUpdate, QuizBareme } from '../../domain/Bareme'
import type { NewQuiz, Quiz, QuizDetail, QuizUpdate } from '../../domain/Quiz'
import type { QuizRepository } from '../../domain/QuizRepository'
import type { DuplicationRequest } from '../../domain/quizDuplication'
import { toNewQuizDto, toQuiz, toQuizDetail, toQuizDuplicateDto, toQuizUpdateDto } from '../QuizDto'
import { toDuplicationError, withQuizErrors } from '../quizErrors'

/** Implémentation mock : interroge le faux back-end en mémoire, puis mappe DTO → domaine. */
export class MockQuizRepository implements QuizRepository {
  private readonly server: MockServer

  constructor(server: MockServer) {
    this.server = server
  }

  createQuiz(courseId: string, quiz: NewQuiz): Promise<Quiz> {
    return withAppErrors(async () => toQuiz(await this.server.createQuiz(courseId, toNewQuizDto(quiz))))
  }

  getBareme(quizId: string): Promise<QuizBareme> {
    return withAppErrors(() => this.server.getBareme(quizId))
  }

  updateBareme(quizId: string, bareme: BaremeUpdate): Promise<QuizBareme> {
    return withAppErrors(() => this.server.updateBareme(quizId, bareme))
  }

  getQuiz(quizId: string): Promise<QuizDetail> {
    return withQuizErrors(async () => toQuizDetail(await this.server.getQuiz(quizId)))
  }

  updateQuiz(quizId: string, update: QuizUpdate): Promise<QuizDetail> {
    return withQuizErrors(async () => toQuizDetail(await this.server.updateQuiz(quizId, toQuizUpdateDto(update))))
  }

  deleteQuiz(quizId: string): Promise<void> {
    return withQuizErrors(() => this.server.deleteQuiz(quizId))
  }

  async duplicateQuiz(quizId: string, request: DuplicationRequest): Promise<QuizDetail> {
    try {
      return toQuizDetail(await this.server.duplicateQuiz(quizId, toQuizDuplicateDto(request)))
    } catch (error) {
      throw toDuplicationError(error)
    }
  }
}
