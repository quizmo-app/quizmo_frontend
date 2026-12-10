/**
 * Adaptateur HTTP du port `QuestionImageRepository` (QM-26) :
 * POST /api/questions/{idQuestion}/image (multipart, champ `image`) et
 * DELETE /api/questions/{idQuestion}/image (204), authentifiés par le cookie de session enseignant.
 */
import { requestJson, requestVoid } from '@/shared/infrastructure/http/httpClient'
import type { QuestionImage } from '../../domain/QuestionImage'
import type { QuestionImageRepository } from '../../domain/QuestionImageRepository'
import { toQuestionImage, withImageErrors, type ImageQuestionDto } from '../QuestionImageDto'

export class HttpQuestionImageRepository implements QuestionImageRepository {
  attachImage(questionId: string, file: File): Promise<QuestionImage> {
    return withImageErrors(async () => {
      const body = new FormData()
      body.append('image', file, file.name)
      const dto = await requestJson<ImageQuestionDto>(`/questions/${encodeURIComponent(questionId)}/image`, {
        method: 'POST',
        body,
      })
      return toQuestionImage(dto)
    })
  }

  removeImage(questionId: string): Promise<void> {
    return withImageErrors(() =>
      requestVoid(`/questions/${encodeURIComponent(questionId)}/image`, { method: 'DELETE' }),
    )
  }
}
