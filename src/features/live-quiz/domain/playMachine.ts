import { deadlineFrom } from './countdown'
import type { ConnectionStatus, LiveEvent, LiveQuestion, RankingLine } from './LiveSession'

export interface MyResult {
  questionId: string
  /** Sondage (RB-14) : afficher « Réponse enregistrée », sans points ni bonne réponse. */
  poll: boolean
  correctChoiceIds: string[]
  answered: boolean
  correct: boolean
  points: number
}

/**
 * Écran de l'étudiant (smartphone) pendant la séance. Réducteur pur.
 *
 *   waiting ─question:debut─▶ question ─question:fin─▶ result ─question:debut─▶ question … ─session:fin─▶ ended
 */
export interface PlayState {
  connection: ConnectionStatus
  phase: 'waiting' | 'question' | 'result' | 'ended'
  question: LiveQuestion | null
  deadline: number
  /** Choix cochés (choix multiple) ou envoyé (choix unique). */
  selection: string[]
  sending: 'idle' | 'sending' | 'accepted' | 'refused'
  refusal: string | null
  /** Questions déjà répondues : gardé à la reconnexion, pour ne pas reproposer les choix (RP-03, RP-12). */
  answered: string[]
  result: MyResult | null
  totalScore: number
  ranking: RankingLine[]
  /** Le quiz est un sondage : connu dès le premier résultat, garde l'écran de fin sans podium. */
  poll: boolean
}

export type PlayEvent =
  | { type: 'STATUS'; status: ConnectionStatus }
  | { type: 'LIVE_EVENT'; event: LiveEvent; now: number }
  | { type: 'TOGGLE'; choiceId: string }
  | { type: 'SUBMIT'; choiceIds: string[] }

export const initialPlayState: PlayState = {
  connection: { status: 'connecting' },
  phase: 'waiting',
  question: null,
  deadline: 0,
  selection: [],
  sending: 'idle',
  refusal: null,
  answered: [],
  result: null,
  totalScore: 0,
  ranking: [],
  poll: false,
}

/** Vrai si l'étudiant peut encore choisir et envoyer une réponse à la question affichée. */
export function canAnswer(state: PlayState, nowMs: number): boolean {
  return (
    state.phase === 'question' &&
    state.question !== null &&
    state.question.type === 'QCM' &&
    state.sending !== 'sending' &&
    state.sending !== 'accepted' &&
    !state.answered.includes(state.question.questionId) &&
    nowMs < state.deadline
  )
}

export function playReducer(state: PlayState, event: PlayEvent): PlayState {
  switch (event.type) {
    case 'STATUS':
      return { ...state, connection: event.status }
    case 'TOGGLE': {
      if (state.phase !== 'question' || state.sending === 'sending' || state.sending === 'accepted') return state
      const selection = state.selection.includes(event.choiceId)
        ? state.selection.filter((id) => id !== event.choiceId)
        : [...state.selection, event.choiceId]
      return { ...state, selection, refusal: null }
    }
    case 'SUBMIT':
      return state.phase === 'question' ? { ...state, selection: event.choiceIds, sending: 'sending', refusal: null } : state
    case 'LIVE_EVENT':
      return onLiveEvent(state, event.event, event.now)
  }
}

function onLiveEvent(state: PlayState, event: LiveEvent, now: number): PlayState {
  switch (event.type) {
    case 'question-started': {
      const deadline = deadlineFrom(event.question.remainingSeconds, now)
      if (state.phase === 'question' && state.question?.questionId === event.question.questionId) {
        return { ...state, question: event.question, deadline }
      }
      const already = state.answered.includes(event.question.questionId)
      return {
        ...state,
        phase: 'question',
        question: event.question,
        deadline,
        selection: [],
        sending: already ? 'accepted' : 'idle',
        refusal: null,
        result: null,
      }
    }
    case 'answer-accepted':
      return state.question?.questionId === event.questionId
        ? { ...state, sending: 'accepted', answered: [...new Set([...state.answered, event.questionId])] }
        : state
    case 'answer-refused':
      if (event.questionId !== null && state.question?.questionId !== event.questionId) return state
      return { ...state, sending: 'refused', refusal: event.reason }
    case 'my-result':
      return {
        ...state,
        phase: 'result',
        poll: event.poll,
        result: {
          questionId: event.questionId,
          poll: event.poll,
          correctChoiceIds: event.correctChoiceIds,
          answered: event.answered,
          correct: event.correct,
          points: event.points,
        },
        totalScore: event.totalScore,
      }
    case 'ranking':
      return { ...state, ranking: event.ranking }
    case 'session-ended':
      return { ...state, phase: 'ended', ranking: event.ranking }
    default:
      return state
  }
}
