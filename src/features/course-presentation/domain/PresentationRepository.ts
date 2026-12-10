import type { CoursePageContent, PresentationPlan } from './PresentationPlan'
import type { QuizSession } from './QuizSession'

/**
 * Port de la fonctionnalité CU2.1 + CU2.2 (QM-15).
 * Toutes les méthodes rejettent avec une `AppError`.
 */
export interface PresentationRepository {
  /** Crée la présentation (fige la version courante) ou reprend celle déjà active, et renvoie le plan ordonné. */
  open(courseId: string): Promise<PresentationPlan>
  getCoursePage(params: { courseId: string; version: number; pdfPage: number }): Promise<CoursePageContent>
  /** Enregistre la position courante dans le plan (reprise ultérieure). */
  savePosition(params: { presentationId: string; index: number }): Promise<void>
  /** Clôture la présentation et libère la version figée. */
  close(presentationId: string): Promise<void>

  /** QM-15 — Lance (ou reprend) la séance du quiz courant. */
  launchQuizSession(courseId: string): Promise<QuizSession>
  /** QM-15 — Clôture le quiz et revient au plan de présentation. */
  closeQuizSession(courseId: string): Promise<void>
  /** QM-15 — Lit l'état courant d'une séance de quiz. */
  getQuizSession(sessionId: string): Promise<QuizSession>
  /** QM-15 — Démarre le quiz (ouvre la 1re question). */
  startQuizSession(sessionId: string): Promise<QuizSession>
  /** QM-15 — Annule la séance depuis la salle d'attente. */
  cancelQuizSession(sessionId: string): Promise<QuizSession>
  /** QM-15 — Passe à la question suivante ou termine le quiz. */
  nextQuizQuestion(sessionId: string): Promise<QuizSession>
}
