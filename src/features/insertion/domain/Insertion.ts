export interface Insertion {
  id: string
  quizId: string
  afterPage: number
  order: number
}

export interface NewInsertion {
  quizId: string
  afterPage: number
}

/** Un quiz du cours (GET /api/cours/{id}/quiz), placé ou non dans la version courante. */
export interface CourseQuiz {
  id: string
  title: string
  questionCount: number
  /** Page après laquelle il est placé dans la version courante ; `null` s'il n'y est pas placé. */
  afterPage: number | null
}

/**
 * Quiz proposés dans « Insérer un quiz existant » : ceux du cours qui ne sont pas encore placés
 * dans la version courante (le serveur refuserait les autres, 409 QUIZ_DEJA_INSERE), par titre.
 * Un quiz sans question reste listé, mais ne peut pas être choisi (422 QUIZ_INVALIDE).
 */
export function insertableQuizzes(quizzes: CourseQuiz[]): (CourseQuiz & { selectable: boolean })[] {
  return quizzes
    .filter((quiz) => quiz.afterPage === null)
    .map((quiz) => ({ ...quiz, selectable: quiz.questionCount >= 1 }))
    .sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }))
}
