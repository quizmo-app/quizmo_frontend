import type { MockServer } from '@/mocks/server/MockServer'
import type { QuestionImage } from '../../domain/QuestionImage'
import type { QuestionImageRepository } from '../../domain/QuestionImageRepository'
import { toQuestionImage, withImageErrors } from '../QuestionImageDto'

/** Implémentation mock (QM-26) : le faux back-end vérifie la signature et garde l'image en mémoire. */
export class MockQuestionImageRepository implements QuestionImageRepository {
  private readonly server: MockServer

  constructor(server: MockServer) {
    this.server = server
  }

  attachImage(questionId: string, file: File): Promise<QuestionImage> {
    return withImageErrors(async () => toQuestionImage(await this.server.attachQuestionImage(questionId, file)))
  }

  removeImage(questionId: string): Promise<void> {
    return withImageErrors(() => this.server.removeQuestionImage(questionId))
  }
}
