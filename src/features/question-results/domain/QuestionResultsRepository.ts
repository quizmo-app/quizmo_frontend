import type { QuestionResults } from './QuestionResults'

/** Port (interface) : résultats d'une question close (QM-21). */
export interface QuestionResultsRepository {
  /** GET /api/sessions/{idSession}/questions/{idQuestion}/resultats */
  getQuestionResults(sessionId: string, questionId: string): Promise<QuestionResults>
}
