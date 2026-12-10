import type { MockServer } from '@/mocks/server/MockServer'
import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import type { NewQuiz, Quiz, QuizDetail, QuizUpdate } from '../../domain/Quiz'
import type { QuizRepository } from '../../domain/QuizRepository'
import { toNewQuizDto, toQuiz, toQuizDetail, toQuizUpdateDto } from '../QuizDto'
import { withQuizErrors } from '../quizErrors'

/** Implémentation mock : interroge le faux back-end en mémoire, puis mappe DTO → domaine. */
export class MockQuizRepository implements QuizRepository {
  private readonly server: MockServer

  constructor(server: MockServer) {
    this.server = server
  }

  createQuiz(courseId: string, quiz: NewQuiz): Promise<Quiz> {
    return withAppErrors(async () => toQuiz(await this.server.createQuiz(courseId, toNewQuizDto(quiz))))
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
}
