/** Chemins de navigation partagés entre fonctionnalités. */
export const paths = {
  dashboard: '/tableau-de-bord',
  course: (courseId: string) => `/cours/${encodeURIComponent(courseId)}`,
  presentation: (courseId: string) => `/cours/${encodeURIComponent(courseId)}/presenter`,
  courseEditor: (courseId: string) => `/cours/${encodeURIComponent(courseId)}/editer`,
  questionResults: (sessionId: string, questionId: string) =>
    `/seances/${encodeURIComponent(sessionId)}/questions/${encodeURIComponent(questionId)}/resultats`,
  quizBareme: (quizId: string) => `/quiz/${encodeURIComponent(quizId)}/bareme`,
  /** QM-19 : écran de l'étudiant pendant la séance (smartphone). */
  play: (sessionId: string) => `/seance/${encodeURIComponent(sessionId)}/jouer`,
  /** Écran étudiant (CU3.4) : classement d'une séance de quiz. */
  sessionLeaderboard: (sessionId: string) => `/seance/${encodeURIComponent(sessionId)}/classement`,
  /** CU1.10 (QM-27) : prévisualiser un quiz comme l'étudiant le verra. */
  previewQuiz: (courseId: string, quizId: string) =>
    `/cours/${encodeURIComponent(courseId)}/quiz/${encodeURIComponent(quizId)}/apercu`,
  /** CU1.7 : modifier un quiz du cours. */
  editQuiz: (courseId: string, quizId: string) =>
    `/cours/${encodeURIComponent(courseId)}/quiz/${encodeURIComponent(quizId)}/modifier`,
  login: (redirectTo?: string) =>
    redirectTo ? `/connexion?redirection=${encodeURIComponent(redirectTo)}` : '/connexion',
}

/** N'accepte que des chemins internes (protection contre les redirections ouvertes). */
export function safeRedirect(target: string | null | undefined, fallback: string = paths.dashboard): string {
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return fallback
  return target
}

/** Message flash transmis via l'état de navigation (ex. « Présentation terminée »). */
export interface FlashState {
  flash?: { tone: 'success' | 'info'; message: string }
}
