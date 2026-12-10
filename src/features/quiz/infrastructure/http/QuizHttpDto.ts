/**
 * Contrat réel de POST /api/cours/{idCours}/quiz (app/quizzes/schemas.py) : JSON camelCase,
 * ids numériques, durées en secondes sous `duree` / `dureeDefaut`, options `{ id, libelle, correcte }`.
 * Le DTO historique (`../QuizDto.ts`) reste celui du serveur mock.
 *
 * Valeurs envoyées ou déduites faute d'équivalent dans le domaine :
 *  - `sensibleCasse` (LIBRE) → toujours false (le formulaire ne propose pas l'option)
 *  - `afterPage` du quiz créé → `insertion.apresPage` de la réponse, sinon la page demandée
 *  - question de type RELIER → non éditable par le domaine (MCQ / OPEN uniquement) : à la modification
 *    (CU1.7, PUT /api/quiz/{id}) elle est relue en `PreservedQuestion` et renvoyée telle quelle
 */
import type { EditableQuestion, NewQuiz, Question, Quiz, QuizDetail, QuizUpdate } from '../../domain/Quiz'
import type { DuplicationRequest } from '../../domain/quizDuplication'
import { toQuestionImage, type ImageQuestionDto } from '../QuestionImageDto'

interface QcmConfigurationHttpDto {
  options: { id: string; libelle: string; correcte: boolean }[]
  choixMultiple: boolean
}

interface LibreConfigurationHttpDto {
  reponsesAcceptees: string[]
  sensibleCasse: boolean
  note: boolean
}

type QuestionHttpDto =
  | { type: 'QCM'; enonce: string; duree: number; configuration: QcmConfigurationHttpDto }
  | { type: 'LIBRE'; enonce: string; duree: number; configuration: LibreConfigurationHttpDto }

export interface QuizCreateHttpDto {
  titre: string
  dureeDefaut: number
  apresPage: number
  questions: QuestionHttpDto[]
}

/** Corps de PUT /api/quiz/{id} (CU1.7) : le quiz entier, sans sa position ; `idQuestion` garde une question existante. */
export interface QuizUpdateHttpDto {
  titre: string
  dureeDefaut: number
  questions: ({ idQuestion?: number } & (QuestionHttpDto | { type: string; enonce: string; duree: number; configuration: unknown }))[]
}

/** Réponse 201 de POST /api/cours/{id}/quiz, et 200 de GET et PUT /api/quiz/{id}. */
export interface QuizDetailHttpDto {
  idQuiz: number
  idCours: number
  titre: string
  mode: string
  dureeDefaut: number
  insertion: { idInsertion: number; idVersion: number; apresPage: number } | null
  /** `image` : QM-26, absente ou null pour une question sans image. */
  questions: ({ idQuestion: number; ordre: number; image?: ImageQuestionDto | null } & (
    | { type: 'QCM'; enonce: string; duree: number; configuration: QcmConfigurationHttpDto }
    | { type: 'LIBRE'; enonce: string; duree: number; configuration: LibreConfigurationHttpDto }
    | { type: 'RELIER'; enonce: string; duree: number; configuration: unknown }
  ))[]
}

export function toQuizCreateHttpDto(quiz: NewQuiz): QuizCreateHttpDto {
  return {
    titre: quiz.title.trim(),
    dureeDefaut: quiz.defaultDurationSeconds,
    apresPage: quiz.afterPage,
    questions: quiz.questions.map(toQuestionHttpDto),
  }
}

function toQuestionHttpDto(question: Question): QuestionHttpDto {
  if (question.type === 'MCQ') {
    return {
      type: 'QCM',
      enonce: question.statement.trim(),
      duree: question.durationSeconds,
      configuration: {
        options: question.options.map((o) => ({ id: o.id, libelle: o.label.trim(), correcte: o.correct })),
        choixMultiple: question.allowMultiple,
      },
    }
  }
  return {
    type: 'LIBRE',
    enonce: question.statement.trim(),
    duree: question.durationSeconds,
    configuration: {
      reponsesAcceptees: question.acceptedAnswers.map((a) => a.trim()).filter((a) => a.length > 0),
      sensibleCasse: false,
      note: question.graded,
    },
  }
}

type QuestionDetailHttpDto = QuizDetailHttpDto['questions'][number]

function toEditableQuestion(q: QuestionDetailHttpDto): EditableQuestion {
  const id = String(q.idQuestion)
  if (q.type === 'QCM') {
    return {
      id,
      serverId: id,
      type: 'MCQ',
      statement: q.enonce,
      durationSeconds: q.duree,
      allowMultiple: q.configuration.choixMultiple,
      options: q.configuration.options.map((o) => ({ id: o.id, label: o.libelle, correct: o.correcte })),
      image: q.image ? toQuestionImage(q.image) : null,
    }
  }
  if (q.type === 'LIBRE') {
    return {
      id,
      serverId: id,
      type: 'OPEN',
      statement: q.enonce,
      durationSeconds: q.duree,
      graded: q.configuration.note,
      acceptedAnswers: q.configuration.reponsesAcceptees,
      image: q.image ? toQuestionImage(q.image) : null,
    }
  }
  return {
    id,
    serverId: id,
    type: 'PRESERVED',
    kindLabel: q.type === 'RELIER' ? 'Points à relier' : 'Autre type de question',
    statement: q.enonce,
    durationSeconds: q.duree,
    payload: { type: q.type, enonce: q.enonce, duree: q.duree, configuration: q.configuration },
  }
}

export function toQuiz(dto: QuizDetailHttpDto, requestedAfterPage: number): Quiz {
  const questions = dto.questions.map(toEditableQuestion).filter((q): q is Question => q.type !== 'PRESERVED')
  return {
    id: String(dto.idQuiz),
    courseId: String(dto.idCours),
    title: dto.titre,
    afterPage: dto.insertion?.apresPage ?? requestedAfterPage,
    questions,
  }
}

/** CU1.7 : GET / PUT /api/quiz/{id} → quiz à modifier (questions dans l'ordre `ordre`). */
export function toQuizDetail(dto: QuizDetailHttpDto): QuizDetail {
  return {
    id: String(dto.idQuiz),
    courseId: String(dto.idCours),
    title: dto.titre,
    defaultDurationSeconds: dto.dureeDefaut,
    afterPage: dto.insertion?.apresPage ?? null,
    questions: [...dto.questions].sort((a, b) => a.ordre - b.ordre).map(toEditableQuestion),
  }
}

/** Corps de POST /api/quiz/{id}/dupliquer (QM-30) : champs absents = choix par défaut du serveur. */
export interface QuizDuplicateHttpDto {
  idCoursCible?: number
  positionApresPage?: number
}

export function toQuizDuplicateHttpDto(request: DuplicationRequest): QuizDuplicateHttpDto {
  // Le serveur refuse tout champ inconnu ou mal typé : on n'envoie que des entiers.
  const body: QuizDuplicateHttpDto = { idCoursCible: Number(request.targetCourseId) }
  if (request.afterPage !== null) body.positionApresPage = request.afterPage
  return body
}

export function toQuizUpdateHttpDto(update: QuizUpdate): QuizUpdateHttpDto {
  return {
    titre: update.title.trim(),
    dureeDefaut: update.defaultDurationSeconds,
    questions: update.questions.map((question) => {
      const idQuestion = question.serverId !== undefined ? Number(question.serverId) : undefined
      const body = question.type === 'PRESERVED' ? (question.payload as QuestionHttpDto) : toQuestionHttpDto(question)
      return idQuestion !== undefined ? { idQuestion, ...body } : body
    }),
  }
}
