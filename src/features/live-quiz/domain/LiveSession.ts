/**
 * QM-19 (dossier « Piloter une question », QM-7) : séance de quiz en direct.
 * Le serveur fait foi pour l'état des questions et le chronomètre ; le front ne fait qu'afficher.
 */
export type SessionState = 'WAITING' | 'RUNNING' | 'FINISHED' | 'CANCELLED'

export interface RankingLine {
  rank: number
  pseudo: string
  score: number
}

/** Question courante telle que l'état de la séance la décrit (sans les choix). */
export interface CurrentQuestion {
  questionId: string
  order: number
  type: string
  statement: string
  durationSeconds: number
  state: 'RUNNING' | 'CLOSED'
}

export interface LiveSession {
  sessionId: string
  quizId: string
  /** Code à saisir par les étudiants pour rejoindre la séance. */
  code: string
  joinPath: string
  state: SessionState
  participantCount: number
  questionCount: number
  currentQuestion: CurrentQuestion | null
  /** Classement final, une fois la séance terminée. */
  ranking: RankingLine[]
}

/** Une question du quiz, pour savoir laquelle démarrer ensuite et l'annoncer. */
export interface QuizOutlineQuestion {
  questionId: string
  order: number
  type: string
  statement: string
}

export interface LiveChoice {
  id: string
  label: string
}

/** `question:debut` : question ouverte, diffusée à l'enseignant et aux étudiants. */
export interface LiveQuestion {
  questionId: string
  order: number
  type: string
  statement: string
  choices: LiveChoice[]
  multiple: boolean
  imageUrl: string | null
  durationSeconds: number
  /** Secondes restantes au moment de l'envoi, mesurées par l'horloge du serveur (RP-05). */
  remainingSeconds: number
}

export interface ChoiceTally {
  id: string
  label: string
  correct: boolean
  count: number
}

/** Évènements reçus en direct (WebSocket), traduits dans le vocabulaire du domaine. */
export type LiveEvent =
  | { type: 'question-started'; question: LiveQuestion }
  | { type: 'answer-count'; questionId: string; answers: number; participants: number }
  /** `question:fin` côté enseignant : bonne réponse et répartition. */
  | {
      type: 'question-ended'
      questionId: string
      /** Quiz en mode Sondage (QM-24 RB-14) : pas de bonne réponse ni de classement. */
      poll: boolean
      correctChoiceIds: string[]
      distribution: ChoiceTally[]
      answers: number
      participants: number
    }
  /** `question:fin` côté étudiant : son résultat. */
  | {
      type: 'my-result'
      questionId: string
      /** Quiz en mode Sondage : la réponse est enregistrée, ni juste ni fausse. */
      poll: boolean
      correctChoiceIds: string[]
      answered: boolean
      correct: boolean
      points: number
      totalScore: number
    }
  | { type: 'ranking'; ranking: RankingLine[] }
  | { type: 'session-ended'; ranking: RankingLine[] }
  | { type: 'answer-accepted'; questionId: string }
  | { type: 'answer-refused'; questionId: string | null; reason: string }

/** État de la connexion en direct. `closed` avec `reason` : accès refusé, plus de reconnexion. */
export type ConnectionStatus =
  | { status: 'connecting' }
  | { status: 'open' }
  | { status: 'reconnecting' }
  | { status: 'closed'; reason: 'unauthenticated' | 'forbidden' | 'not-found' | 'ended' }
