import type { QuestionImage } from './QuestionImage'

export interface McqOption {
  id: string
  label: string
  correct: boolean
}

export interface McqQuestion {
  id: string
  type: 'MCQ'
  statement: string
  durationSeconds: number
  allowMultiple: boolean
  options: McqOption[]
  /** QM-26 : image d'illustration, présente seulement sur une question enregistrée. */
  image?: QuestionImage | null
  /** Identifiant côté serveur d'une question déjà enregistrée (CU1.7) ; absent pour une nouvelle question. */
  serverId?: string
}

export interface OpenQuestion {
  id: string
  type: 'OPEN'
  statement: string
  durationSeconds: number
  graded: boolean
  acceptedAnswers: string[]
  /** QM-26 : image d'illustration, présente seulement sur une question enregistrée. */
  image?: QuestionImage | null
  /** Identifiant côté serveur d'une question déjà enregistrée (CU1.7) ; absent pour une nouvelle question. */
  serverId?: string
}

export type Question = McqQuestion | OpenQuestion

/**
 * CU1.7 : question enregistrée d'un type que ce front ne sait pas encore éditer (« points à relier »).
 * Elle est affichée en lecture seule et renvoyée telle quelle à l'enregistrement, pour ne jamais la perdre.
 */
export interface PreservedQuestion {
  id: string
  type: 'PRESERVED'
  serverId: string
  /** Nom du type, tel que l'enseignant le voit (« Points à relier »). */
  kindLabel: string
  statement: string
  durationSeconds: number
  /** Contenu reçu du serveur, renvoyé sans modification. */
  payload: unknown
}

/** Question d'un quiz en cours de modification (CU1.7). */
export type EditableQuestion = Question | PreservedQuestion

export interface NewQuiz {
  title: string
  defaultDurationSeconds: number
  afterPage: number
  questions: Question[]
}

export interface Quiz {
  id: string
  courseId: string
  title: string
  afterPage: number
  questions: Question[]
}

/** CU1.7 : un quiz existant, tel qu'il est relu pour être modifié. */
export interface QuizDetail {
  id: string
  courseId: string
  title: string
  defaultDurationSeconds: number
  /** Page après laquelle le quiz est inséré, `null` s'il n'est inséré nulle part. */
  afterPage: number | null
  questions: EditableQuestion[]
}

/**
 * CU1.7 : contenu complet envoyé à l'enregistrement (PUT /api/quiz/{id}). Les questions sont dans
 * leur nouvel ordre ; celles qui ont un `serverId` sont conservées, les autres ajoutées, les absentes supprimées.
 * La position du quiz n'en fait pas partie : elle se change dans l'éditeur de cours.
 */
export interface QuizUpdate {
  title: string
  defaultDurationSeconds: number
  questions: EditableQuestion[]
}
