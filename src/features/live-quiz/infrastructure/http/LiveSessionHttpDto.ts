/**
 * Contrat réel des séances (app/sessions/schemas.py, app/sessions/direct.py) : JSON camelCase.
 * Messages WebSocket `{ "type": "<évènement>", "donnees": {...} }`.
 */
import type {
  LiveEvent,
  LiveSession,
  QuizOutlineQuestion,
  RankingLine,
  SessionState,
} from '../../domain/LiveSession'

/** GET /api/sessions/{id}, et réponse des actions de l'enseignant. */
export interface SessionQuizHttpDto {
  idSession: number
  idQuiz: number
  code: string
  lien: string
  etat: 'SALLE_ATTENTE' | 'EN_COURS' | 'TERMINEE' | 'ANNULEE'
  nbParticipants: number
  nbQuestions: number
  questionCourante: {
    idQuestion: number
    ordre: number
    type: string
    enonce: string
    duree: number
    ouverteLe: string
    etat: 'EN_COURS' | 'CLOSE'
  } | null
  classement: LigneClassementHttpDto[]
}

interface LigneClassementHttpDto {
  rang: number
  pseudo: string
  score: number
}

/** POST /api/cours/{id}/presentation/quiz/lancer : le plan, avec la séance ouverte ou reprise. */
export interface LancerQuizHttpDto {
  session: SessionQuizHttpDto | null
}

/** GET /api/quiz/{id} : seules les questions servent ici. */
export interface QuizQuestionsHttpDto {
  questions: { idQuestion: number; ordre: number; type: string; enonce: string }[]
}

export interface MessageDirectHttpDto {
  type: string
  donnees: Record<string, unknown>
}

const ETATS: Record<SessionQuizHttpDto['etat'], SessionState> = {
  SALLE_ATTENTE: 'WAITING',
  EN_COURS: 'RUNNING',
  TERMINEE: 'FINISHED',
  ANNULEE: 'CANCELLED',
}

export function toLiveSession(dto: SessionQuizHttpDto): LiveSession {
  const current = dto.questionCourante
  return {
    sessionId: String(dto.idSession),
    quizId: String(dto.idQuiz),
    code: dto.code,
    joinPath: dto.lien,
    state: ETATS[dto.etat] ?? 'RUNNING',
    participantCount: dto.nbParticipants,
    questionCount: dto.nbQuestions,
    currentQuestion: current
      ? {
          questionId: String(current.idQuestion),
          order: current.ordre,
          type: current.type,
          statement: current.enonce,
          durationSeconds: current.duree,
          state: current.etat === 'CLOSE' ? 'CLOSED' : 'RUNNING',
        }
      : null,
    ranking: toRanking(dto.classement ?? []),
  }
}

export function toOutline(dto: QuizQuestionsHttpDto): QuizOutlineQuestion[] {
  return [...dto.questions]
    .sort((a, b) => a.ordre - b.ordre)
    .map((q) => ({ questionId: String(q.idQuestion), order: q.ordre, type: q.type, statement: q.enonce }))
}

function toRanking(lines: LigneClassementHttpDto[]): RankingLine[] {
  return lines.map((l) => ({ rank: l.rang, pseudo: l.pseudo, score: l.score }))
}

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
const num = (value: unknown): number => (typeof value === 'number' ? value : Number(value) || 0)
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

/** Message WebSocket → évènement du domaine ; `null` pour un message inconnu (ignoré). */
export function toLiveEvent(message: MessageDirectHttpDto): LiveEvent | null {
  const d = record(message.donnees)
  switch (message.type) {
    case 'question:debut': {
      const image = d.image ? record(d.image) : null
      return {
        type: 'question-started',
        question: {
          questionId: str(d.idQuestion),
          order: num(d.ordre),
          type: str(d.type),
          statement: str(d.enonce),
          choices: list(d.choix).map((c) => ({ id: str(record(c).id), label: str(record(c).libelle) })),
          multiple: d.choixMultiple === true,
          imageUrl: image ? str(image.urlRelative) || null : null,
          durationSeconds: num(d.duree),
          remainingSeconds: num(d.tempsRestant),
        },
      }
    }
    case 'compteur:maj':
      return { type: 'answer-count', questionId: str(d.idQuestion), answers: num(d.nbReponses), participants: num(d.nbParticipants) }
    case 'question:fin':
      // Même évènement, deux contenus : la répartition pour l'enseignant, le résultat pour un étudiant.
      if (Array.isArray(d.repartition)) {
        return {
          type: 'question-ended',
          questionId: str(d.idQuestion),
          poll: d.sondage === true,
          correctChoiceIds: list(d.bonneReponse).map(str),
          distribution: d.repartition.map((r) => {
            const row = record(r)
            return { id: str(row.id), label: str(row.libelle), correct: row.correcte === true, count: num(row.nbReponses) }
          }),
          answers: num(d.nbReponses),
          participants: num(d.nbParticipants),
        }
      }
      return {
        type: 'my-result',
        questionId: str(d.idQuestion),
        poll: d.sondage === true,
        correctChoiceIds: list(d.bonneReponse).map(str),
        answered: d.aRepondu === true,
        correct: d.estCorrecte === true,
        points: num(d.pointsGagnes),
        totalScore: num(d.scoreTotal),
      }
    case 'classement:maj':
      return { type: 'ranking', ranking: toRanking(list(d.classement) as LigneClassementHttpDto[]) }
    case 'session:fin':
      return { type: 'session-ended', ranking: toRanking(list(d.classement) as LigneClassementHttpDto[]) }
    case 'reponse:accuseReception':
      return { type: 'answer-accepted', questionId: str(d.idQuestion) }
    case 'reponse:refusee':
      return {
        type: 'answer-refused',
        questionId: d.idQuestion === null || d.idQuestion === undefined ? null : str(d.idQuestion),
        reason: str(d.message) || 'Votre réponse n’a pas été prise en compte.',
      }
    default:
      return null
  }
}

/** `reponse:envoyer` : l'heure du téléphone n'est jamais envoyée (RP-05). */
export function toAnswerMessage(questionId: string, choiceIds: string[]): MessageDirectHttpDto {
  return { type: 'reponse:envoyer', donnees: { idQuestion: Number(questionId), choix: choiceIds } }
}
