import { toQuestionImage, type ImageQuestionDto } from './QuestionImageDto'
import type { EditableQuestion, McqOption, NewQuiz, Question, Quiz, QuizDetail, QuizUpdate } from '../domain/Quiz'
import type { DuplicationRequest } from '../domain/quizDuplication'

interface McqConfigurationDto {
  options: McqOption[]
  choixMultiple: boolean
}

interface OpenConfigurationDto {
  reponsesAcceptees: string[]
  sensibleCasse: boolean
  note: boolean
}

export interface QuestionDto {
  type: 'QCM' | 'LIBRE'
  enonce: string
  dureeSecondes: number
  configuration: McqConfigurationDto | OpenConfigurationDto
}

/** Contrat attendu de POST /cours/{idCours}/quiz (dossier de conception §4.3, hypothèse). */
export interface NewQuizDto {
  titre: string
  dureeDefautSecondes: number
  apresPage: number
  questions: QuestionDto[]
}

export function toNewQuizDto(quiz: NewQuiz): NewQuizDto {
  return {
    titre: quiz.title.trim(),
    dureeDefautSecondes: quiz.defaultDurationSeconds,
    apresPage: quiz.afterPage,
    questions: quiz.questions.map(toQuestionDto),
  }
}

function toQuestionDto(question: Question): QuestionDto {
  if (question.type === 'MCQ') {
    return {
      type: 'QCM',
      enonce: question.statement.trim(),
      dureeSecondes: question.durationSeconds,
      configuration: {
        options: question.options.map((option) => ({ id: option.id, label: option.label.trim(), correct: option.correct })),
        choixMultiple: question.allowMultiple,
      },
    }
  }
  return {
    type: 'LIBRE',
    enonce: question.statement.trim(),
    dureeSecondes: question.durationSeconds,
    configuration: {
      reponsesAcceptees: question.acceptedAnswers.map((answer) => answer.trim()).filter((answer) => answer.length > 0),
      sensibleCasse: false,
      note: question.graded,
    },
  }
}

export interface QuizResponseDto {
  id: string
  idCours: string
  titre: string
  apresPage: number
  /** Le serveur mock numérote les questions (QM-26 : l'image s'attache à une question enregistrée). */
  questions: (QuestionDto & { idQuestion?: string; image?: ImageQuestionDto | null })[]
}

export function toQuiz(dto: QuizResponseDto): Quiz {
  return {
    id: dto.id,
    courseId: dto.idCours,
    title: dto.titre,
    afterPage: dto.apresPage,
    questions: dto.questions.map(toQuestion),
  }
}

function toQuestion(dto: QuizResponseDto['questions'][number]): Question {
  const id = dto.idQuestion ?? crypto.randomUUID()
  const image = dto.image ? toQuestionImage(dto.image) : null
  if (dto.type === 'QCM') {
    const configuration = dto.configuration as McqConfigurationDto
    return {
      id,
      type: 'MCQ',
      statement: dto.enonce,
      durationSeconds: dto.dureeSecondes,
      allowMultiple: configuration.choixMultiple,
      options: configuration.options,
      image,
    }
  }
  const configuration = dto.configuration as OpenConfigurationDto
  return {
    id,
    type: 'OPEN',
    statement: dto.enonce,
    durationSeconds: dto.dureeSecondes,
    graded: configuration.note,
    acceptedAnswers: configuration.reponsesAcceptees,
    image,
  }
}

// ───────────────────────────── CU1.7 : GET / PUT / DELETE /quiz/{id} (serveur mock) ─────────────────────────────

/** Question enregistrée : `idQuestion` l'identifie pour la garder lors d'une modification. */
export interface QuestionDetailDto extends QuestionDto {
  idQuestion: string
  /** QM-26 : image de la question, `null` sans image (absente du contenu stocké par le mock). */
  image?: ImageQuestionDto | null
}

export interface QuizDetailDto {
  id: string
  idCours: string
  titre: string
  dureeDefautSecondes: number
  apresPage: number | null
  questions: QuestionDetailDto[]
}

/** Corps de la modification : le quiz entier, sans position ; une question sans `idQuestion` est ajoutée. */
export interface QuizUpdateDto {
  titre: string
  dureeDefautSecondes: number
  questions: (QuestionDto & { idQuestion?: string })[]
}

/** QM-30 (mock) : même corps que le back-end, identifiants en chaîne. */
export interface QuizDuplicateDto {
  idCoursCible?: string
  positionApresPage?: number
}

export function toQuizDuplicateDto(request: DuplicationRequest): QuizDuplicateDto {
  return request.afterPage === null
    ? { idCoursCible: request.targetCourseId }
    : { idCoursCible: request.targetCourseId, positionApresPage: request.afterPage }
}

export function toQuizDetail(dto: QuizDetailDto): QuizDetail {
  return {
    id: dto.id,
    courseId: dto.idCours,
    title: dto.titre,
    defaultDurationSeconds: dto.dureeDefautSecondes,
    afterPage: dto.apresPage,
    questions: dto.questions.map((question) => ({ ...toQuestion(question), id: question.idQuestion, serverId: question.idQuestion })),
  }
}

export function toQuizUpdateDto(update: QuizUpdate): QuizUpdateDto {
  return {
    titre: update.title.trim(),
    dureeDefautSecondes: update.defaultDurationSeconds,
    questions: update.questions.map((question: EditableQuestion) => {
      // Le mock ne connaît que QCM et LIBRE : une question conservée y est renvoyée telle quelle.
      const body = question.type === 'PRESERVED' ? (question.payload as QuestionDto) : toQuestionDto(question)
      return question.serverId !== undefined ? { ...body, idQuestion: question.serverId } : body
    }),
  }
}
