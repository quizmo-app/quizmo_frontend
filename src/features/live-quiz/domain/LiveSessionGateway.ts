import type { ConnectionStatus, LiveEvent, LiveSession, QuizOutlineQuestion } from './LiveSession'

export interface LiveListener {
  onEvent(event: LiveEvent): void
  onStatus(status: ConnectionStatus): void
}

/** Abonnement au direct ; `close` le coupe définitivement. */
export interface LiveSubscription {
  close(): void
}

export interface StudentConnection extends LiveSubscription {
  /** `reponse:envoyer` : le serveur accuse réception ou refuse (doublon, hors délai). */
  answer(questionId: string, choiceIds: string[]): void
}

/** Port côté enseignant (QM-15 pour ouvrir la séance, QM-19 pour piloter les questions). */
export interface LiveSessionGateway {
  /** Ouvre la salle d'attente du quiz courant de la présentation, ou reprend sa séance active. */
  launch(courseId: string, quiz: { quizId: string; title: string; questionCount: number }): Promise<LiveSession>
  getSession(sessionId: string): Promise<LiveSession>
  /** Questions du quiz dans l'ordre, pour démarrer la suivante. */
  getQuestions(quizId: string): Promise<QuizOutlineQuestion[]>
  /** Quitte la salle d'attente (au moins un étudiant doit l'avoir rejointe). */
  start(sessionId: string): Promise<LiveSession>
  /** QM-15 : annule la séance depuis la salle d'attente (`POST /sessions/{id}/annuler`). */
  cancel(sessionId: string): Promise<LiveSession>
  /** QM-19 : démarre la question (`question:debut`, chrono serveur). */
  startQuestion(sessionId: string, questionId: string): Promise<LiveSession>
  /** QM-19 : « Clore maintenant » (`question:fin`, `classement:maj`). */
  closeQuestion(sessionId: string, questionId: string): Promise<LiveSession>
  /** Après la dernière question : termine la séance (`session:fin`, podium). */
  finish(sessionId: string): Promise<LiveSession>
  /** Clôture le quiz et rend la main à la présentation (résultats conservés). */
  closeQuiz(courseId: string, sessionId: string): Promise<void>
  /** Évènements de la séance pour l'écran enseignant. */
  watch(sessionId: string, listener: LiveListener): LiveSubscription
}

/** Port côté étudiant : rejoindre le direct avec son jeton participant. */
export interface StudentLiveGateway {
  connect(sessionId: string, token: string, listener: LiveListener): StudentConnection
}

/** Jetons participants conservés dans le navigateur, par séance (même stockage que la QM-40). */
export interface ParticipantTokenStore {
  get(sessionId: string): string | null
  set(sessionId: string, token: string): void
  remove(sessionId: string): void
}
