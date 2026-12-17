import type { LiveQuizSimulation } from '@/mocks/server/liveQuizSimulation'
import type { LiveSession, QuizOutlineQuestion } from '../../domain/LiveSession'
import type {
  LiveListener,
  LiveSessionGateway,
  LiveSubscription,
  StudentConnection,
  StudentLiveGateway,
} from '../../domain/LiveSessionGateway'
import { toLiveEvent, toLiveSession, toOutline, type MessageDirectHttpDto } from '../http/LiveSessionHttpDto'
import { withLiveErrors } from '../liveErrors'

/** Implémentation mock : la simulation parle le même contrat que le back-end, mêmes traductions. */
export class MockLiveSessionGateway implements LiveSessionGateway {
  private readonly simulation: LiveQuizSimulation

  constructor(simulation: LiveQuizSimulation) {
    this.simulation = simulation
  }

  launch(courseId: string, quiz: { quizId: string; title: string; questionCount: number }): Promise<LiveSession> {
    return this.call(() => this.simulation.launch(courseId, quiz))
  }

  getSession(sessionId: string): Promise<LiveSession> {
    return this.call(() => this.simulation.getSession(sessionId))
  }

  getQuestions(quizId: string): Promise<QuizOutlineQuestion[]> {
    return withLiveErrors(async () => toOutline(this.simulation.outline(quizId)))
  }

  start(sessionId: string): Promise<LiveSession> {
    return this.call(() => this.simulation.start(sessionId))
  }

  cancel(sessionId: string): Promise<LiveSession> {
    return this.call(() => this.simulation.cancel(sessionId))
  }

  startQuestion(sessionId: string, questionId: string): Promise<LiveSession> {
    return this.call(() => this.simulation.startQuestion(sessionId, questionId))
  }

  closeQuestion(sessionId: string, questionId: string): Promise<LiveSession> {
    return this.call(() => this.simulation.closeQuestion(sessionId, questionId))
  }

  finish(sessionId: string): Promise<LiveSession> {
    return this.call(() => this.simulation.finish(sessionId))
  }

  closeQuiz(_courseId: string, sessionId: string): Promise<void> {
    return withLiveErrors(async () => this.simulation.closeQuiz(sessionId))
  }

  watch(sessionId: string, listener: LiveListener): LiveSubscription {
    listener.onStatus({ status: 'connecting' })
    let stop: (() => void) | null = null
    // Comme un WebSocket : l'ouverture et les messages arrivent après l'appel.
    queueMicrotask(() => {
      try {
        listener.onStatus({ status: 'open' })
        stop = this.simulation.watch(sessionId, (message) => deliver(message, listener))
      } catch {
        listener.onStatus({ status: 'closed', reason: 'not-found' })
      }
    })
    return { close: () => stop?.() }
  }

  private call(action: () => Parameters<typeof toLiveSession>[0]): Promise<LiveSession> {
    return withLiveErrors(async () => toLiveSession(action()))
  }
}

/** Démo de l'écran étudiant : une séance autonome, l'enseignant y est simulé. */
export class MockStudentLiveGateway implements StudentLiveGateway {
  private readonly simulation: LiveQuizSimulation

  constructor(simulation: LiveQuizSimulation) {
    this.simulation = simulation
  }

  connect(sessionId: string, _token: string, listener: LiveListener): StudentConnection {
    listener.onStatus({ status: 'connecting' })
    let connection: { participant: number; stop: () => void } | null = null
    queueMicrotask(() => {
      listener.onStatus({ status: 'open' })
      connection = this.simulation.connectStudent(sessionId, (message) => deliver(message, listener))
    })
    return {
      answer: (questionId, choiceIds) => {
        if (!connection) return
        const reply = this.simulation.answer(sessionId, connection.participant, questionId, choiceIds)
        setTimeout(() => deliver(reply, listener), 150)
      },
      close: () => connection?.stop(),
    }
  }
}

function deliver(message: MessageDirectHttpDto, listener: LiveListener): void {
  const event = toLiveEvent(message)
  if (event) listener.onEvent(event)
}
