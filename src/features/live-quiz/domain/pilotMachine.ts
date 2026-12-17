import type { AppError } from '@/shared/domain/AppError'
import { deadlineFrom } from './countdown'
import type { ChoiceTally, LiveEvent, LiveQuestion, LiveSession, RankingLine } from './LiveSession'

/** Résultats d'une question close, affichés à l'enseignant (RP-06). */
export interface QuestionResults {
  questionId: string
  /** Sondage (QM-24 RB-14) : répartition seule, sans bonne réponse ni classement. */
  poll: boolean
  correctChoiceIds: string[]
  distribution: ChoiceTally[]
  answers: number
  participants: number
}

export interface ClosedQuestion {
  questionId: string
  order: number
  statement: string
}

/**
 * Écran de pilotage de l'enseignant (QM-19). Réducteur pur : l'état de la séance relu par REST
 * (`SESSION_SYNCED`) et les évènements en direct (`LIVE_EVENT`) peuvent arriver dans n'importe quel ordre.
 *
 *   loading ─▶ waiting (salle d'attente) ─▶ ready (question n à démarrer, résultats de la précédente)
 *   ready ─démarrer─▶ running ─fin du chrono ou « Clore »─▶ ready … ─dernière question─▶ finished (podium)
 */
export type PilotState =
  | { phase: 'loading' }
  | { phase: 'failed'; error: AppError }
  | { phase: 'waiting'; session: LiveSession }
  | {
      phase: 'ready'
      session: LiveSession
      /** Numéro (1..N) de la prochaine question à démarrer ; N + 1 : toutes ont été jouées. */
      nextOrder: number
      closed: ClosedQuestion | null
      results: QuestionResults | null
      ranking: RankingLine[]
    }
  /** Une question tourne côté serveur mais son contenu n'est pas encore reçu (rechargement, reconnexion). */
  | { phase: 'resuming'; session: LiveSession; order: number; ranking: RankingLine[] }
  | {
      phase: 'running'
      session: LiveSession
      question: LiveQuestion
      /** Échéance sur l'horloge monotone locale (`performance.now`). */
      deadline: number
      answers: number
      participants: number
      ranking: RankingLine[]
    }
  | { phase: 'finished'; session: LiveSession; ranking: RankingLine[] }
  | { phase: 'cancelled' }

export type PilotEvent =
  | { type: 'SESSION_SYNCED'; session: LiveSession }
  | { type: 'LIVE_EVENT'; event: LiveEvent; now: number }
  | { type: 'LOAD_FAILED'; error: AppError }

export const initialPilotState: PilotState = { phase: 'loading' }

function rankingOf(state: PilotState): RankingLine[] {
  return 'ranking' in state ? state.ranking : []
}

export function pilotReducer(state: PilotState, event: PilotEvent): PilotState {
  switch (event.type) {
    case 'LOAD_FAILED':
      return state.phase === 'loading' ? { phase: 'failed', error: event.error } : state
    case 'SESSION_SYNCED':
      return sync(state, event.session)
    case 'LIVE_EVENT':
      return onLiveEvent(state, event.event, event.now)
  }
}

/** Réconcilie l'écran avec l'état faisant foi, relu sur le serveur. */
function sync(state: PilotState, session: LiveSession): PilotState {
  const ranking = rankingOf(state)
  switch (session.state) {
    case 'CANCELLED':
      return { phase: 'cancelled' }
    case 'FINISHED':
      return { phase: 'finished', session, ranking: session.ranking.length > 0 ? session.ranking : ranking }
    case 'WAITING':
      return { phase: 'waiting', session }
    case 'RUNNING':
      break
  }

  const current = session.currentQuestion
  if (!current) {
    return state.phase === 'ready' && state.nextOrder === 1
      ? { ...state, session }
      : { phase: 'ready', session, nextOrder: 1, closed: null, results: null, ranking }
  }

  if (current.state === 'RUNNING') {
    if (state.phase === 'running' && state.question.questionId === current.questionId) return { ...state, session }
    if (state.phase === 'resuming' && state.order === current.order) return { ...state, session }
    return { phase: 'resuming', session, order: current.order, ranking }
  }

  // Question close : on garde les résultats déjà reçus pour elle (question:fin a pu arriver avant).
  if (state.phase === 'ready' && state.closed?.questionId === current.questionId) return { ...state, session }
  return {
    phase: 'ready',
    session,
    nextOrder: current.order + 1,
    closed: { questionId: current.questionId, order: current.order, statement: current.statement },
    results: null,
    ranking,
  }
}

function onLiveEvent(state: PilotState, event: LiveEvent, now: number): PilotState {
  if (state.phase === 'loading' || state.phase === 'failed' || state.phase === 'cancelled') return state

  switch (event.type) {
    case 'question-started': {
      if (state.phase === 'finished') return state
      const deadline = deadlineFrom(event.question.remainingSeconds, now)
      // Reconnexion : la même question est renvoyée avec le temps restant (RP-12), le compteur est gardé.
      if (state.phase === 'running' && state.question.questionId === event.question.questionId) {
        return { ...state, question: event.question, deadline }
      }
      return {
        phase: 'running',
        session: state.session,
        question: event.question,
        deadline,
        answers: 0,
        participants: state.session.participantCount,
        ranking: rankingOf(state),
      }
    }
    case 'answer-count':
      return state.phase === 'running' && state.question.questionId === event.questionId
        ? { ...state, answers: event.answers, participants: event.participants }
        : state
    case 'question-ended': {
      const results: QuestionResults = {
        questionId: event.questionId,
        poll: event.poll,
        correctChoiceIds: event.correctChoiceIds,
        distribution: event.distribution,
        answers: event.answers,
        participants: event.participants,
      }
      if (state.phase === 'running' && state.question.questionId === event.questionId) {
        const { question } = state
        return {
          phase: 'ready',
          session: state.session,
          nextOrder: question.order + 1,
          closed: { questionId: question.questionId, order: question.order, statement: question.statement },
          results,
          ranking: state.ranking,
        }
      }
      if (state.phase === 'ready' && state.closed?.questionId === event.questionId) return { ...state, results }
      return state
    }
    case 'ranking':
      return state.phase === 'ready' || state.phase === 'running' || state.phase === 'resuming'
        ? { ...state, ranking: event.ranking }
        : state
    case 'session-ended':
      return { phase: 'finished', session: { ...state.session, state: 'FINISHED' }, ranking: event.ranking }
    default:
      return state
  }
}
