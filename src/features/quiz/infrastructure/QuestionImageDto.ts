/**
 * Contrat de l'image d'une question (back-end QM-26, app/medias) : `{ idMedia, urlRelative }`,
 * présent sous `image` dans chaque question d'un quiz. (La branche QM-26 y ajoute ses erreurs.)
 */
import type { QuestionImage } from '../domain/QuestionImage'

export interface ImageQuestionDto {
  idMedia: number | string
  urlRelative: string
}

export function toQuestionImage(dto: ImageQuestionDto): QuestionImage {
  return { mediaId: String(dto.idMedia), url: dto.urlRelative }
}
