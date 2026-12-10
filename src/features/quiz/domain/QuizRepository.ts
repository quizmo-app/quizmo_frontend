import type { BaremeUpdate, QuizBareme } from './Bareme'
import type { NewQuiz, Quiz } from './Quiz'

/** Port (interface) : implémenté par l'infrastructure (mock aujourd'hui, HTTP demain). */
export interface QuizRepository {
  /** CU1.3/CU1.4 : crée un quiz et l'insère après la page choisie, en une seule transaction. */
  createQuiz(courseId: string, quiz: NewQuiz): Promise<Quiz>

  /** QM-24 — GET /api/quiz/{id}/bareme : lit le type, le bonus et les points par question. */
  getBareme(quizId: string): Promise<QuizBareme>

  /** QM-24 — PUT /api/quiz/{id}/bareme : enregistre le type, le bonus et les points par question. */
  updateBareme(quizId: string, bareme: BaremeUpdate): Promise<QuizBareme>
}
