import type { QuestionImage } from './QuestionImage'

/** Port (interface) QM-26 : image d'une question déjà enregistrée (mock ou HTTP). */
export interface QuestionImageRepository {
  /**
   * Ajoute ou remplace l'image de la question. Erreurs : IMAGE_TOO_LARGE (413),
   * IMAGE_FORMAT_REFUSED / IMAGE_UNREADABLE (415), QUIZ_FORBIDDEN (403), QUESTION_NOT_FOUND (404),
   * UNAUTHENTICATED (401), SERVER_UNAVAILABLE (503), NETWORK.
   */
  attachImage(questionId: string, file: File): Promise<QuestionImage>
  /** Retire l'image de la question (sans effet si elle n'en a pas). */
  removeImage(questionId: string): Promise<void>
}
