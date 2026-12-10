export type QuizSessionState = 'EN_ATTENTE' | 'EN_COURS' | 'TERMINEE' | 'ANNULEE'

export interface ActiveQuestion {
  questionId: string
  order: number
  type: string
  statement: string
  durationSeconds: number
  openedAt: string
  state: string
}

export interface SessionRankingRow {
  rank: number
  pseudo: string
  score: number
}

export interface QuizSession {
  sessionId: string
  quizId: string
  code: string
  link: string
  state: QuizSessionState
  participantCount: number
  questionCount: number
  currentQuestion: ActiveQuestion | null
  ranking: SessionRankingRow[]
}

/** Temps restant (en secondes entières) pour la question ouverte (QM-15). */
export function remainingSeconds(question: ActiveQuestion, nowMs: number = Date.now()): number {
  const openedMs = Date.parse(question.openedAt)
  if (!Number.isFinite(openedMs)) return question.durationSeconds
  const elapsed = (nowMs - openedMs) / 1000
  return Math.max(0, Math.ceil(question.durationSeconds - elapsed))
}
