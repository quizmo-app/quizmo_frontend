/**
 * Contrat de POST /api/questions/{idQuestion}/image (back-end QM-26, app/medias) :
 * réponse 200 `{ idMedia, urlRelative }`, aussi présente sous `image` dans chaque question d'un quiz.
 */
import { AppError } from '@/shared/domain/AppError'
import { ApiError, toAppError } from '@/shared/infrastructure/http/ApiError'
import type { QuestionImage } from '../domain/QuestionImage'

export interface ImageQuestionDto {
  idMedia: number | string
  urlRelative: string
}

export function toQuestionImage(dto: ImageQuestionDto): QuestionImage {
  return { mediaId: String(dto.idMedia), url: dto.urlRelative }
}

/**
 * Erreurs propres à l'image. `FICHIER_TROP_VOLUMINEUX` (413) sert aussi à l'import de PDF : la table
 * partagée de `ApiError.ts` le traduit en « 50 Mo », d'où cette traduction par fonctionnalité.
 */
export function toImageError(error: unknown): AppError {
  if (error instanceof ApiError) {
    if (error.status === 413) return new AppError('IMAGE_TOO_LARGE')
    if (error.code === 'IMAGE_ILLISIBLE') return new AppError('IMAGE_UNREADABLE')
    if (error.status === 415 || error.code === 'FICHIER_MANQUANT') return new AppError('IMAGE_FORMAT_REFUSED')
    if (error.status === 403) return new AppError('QUIZ_FORBIDDEN')
    if (error.status === 404) return new AppError('QUESTION_NOT_FOUND')
  }
  return toAppError(error)
}

export async function withImageErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    throw toImageError(error)
  }
}
