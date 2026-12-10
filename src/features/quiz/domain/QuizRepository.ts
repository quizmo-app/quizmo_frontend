import type { NewQuiz, Quiz, QuizDetail, QuizUpdate } from './Quiz'
import type { DuplicationRequest } from './quizDuplication'

/** Port (interface) : implémenté par l'infrastructure (mock ou HTTP). */
export interface QuizRepository {
  /** CU1.3/CU1.4 : crée un quiz et l'insère après la page choisie, en une seule transaction. */
  createQuiz(courseId: string, quiz: NewQuiz): Promise<Quiz>
  /** CU1.7 : relit un quiz complet (bonnes réponses comprises) pour le modifier. */
  getQuiz(quizId: string): Promise<QuizDetail>
  /** CU1.7 : remplace le titre, la durée par défaut et les questions du quiz, en une transaction. */
  updateQuiz(quizId: string, update: QuizUpdate): Promise<QuizDetail>
  /** CU1.7 : supprime le quiz, ses questions et ses insertions (après confirmation de l'enseignant). */
  deleteQuiz(quizId: string): Promise<void>
  /**
   * QM-30 : copie le quiz (titre suffixé de « (Copie) », questions, choix, durées, images) dans un cours
   * de l'enseignant, sans séance ni résultat. Renvoie la copie, avec son nouvel identifiant.
   */
  duplicateQuiz(quizId: string, request: DuplicationRequest): Promise<QuizDetail>
}
