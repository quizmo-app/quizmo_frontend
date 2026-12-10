import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { API_BASE_URL, requestJson } from '@/shared/infrastructure/http/httpClient'
import type { LiveSession, QuizOutlineQuestion } from '../../domain/LiveSession'
import type {
  LiveListener,
  LiveSessionGateway,
  LiveSubscription,
  StudentConnection,
  StudentLiveGateway,
} from '../../domain/LiveSessionGateway'
import { withLiveErrors } from '../liveErrors'
import {
  toAnswerMessage,
  toLiveEvent,
  toLiveSession,
  toOutline,
  type LancerQuizHttpDto,
  type QuizQuestionsHttpDto,
  type SessionQuizHttpDto,
} from './LiveSessionHttpDto'
import { liveSocketUrl, openLiveSocket, refusalOf, type Refusal } from './liveSocket'

/**
 * Adaptateur HTTP + WebSocket côté enseignant :
 *  - launch / closeQuiz : POST /api/cours/{id}/presentation/quiz/lancer et …/cloturer (QM-15)
 *  - start, startQuestion, closeQuestion, finish : POST /api/sessions/{id}/demarrer,
 *    …/questions/{q}/demarrer, …/questions/{q}/clore, …/question-suivante (après la dernière)
 *  - watch : WebSocket /api/sessions/{id}/ws (cookie de session de l'enseignant)
 */
export class HttpLiveSessionGateway implements LiveSessionGateway {
  launch(courseId: string): Promise<LiveSession> {
    return withLiveErrors(async () => {
      const dto = await requestJson<LancerQuizHttpDto>(`/cours/${courseId}/presentation/quiz/lancer`, { method: 'POST' })
      if (!dto.session) throw new Error('Séance absente de la réponse de lancement')
      return toLiveSession(dto.session)
    })
  }

  getSession(sessionId: string): Promise<LiveSession> {
    return withLiveErrors(async () => toLiveSession(await requestJson<SessionQuizHttpDto>(`/sessions/${sessionId}`)))
  }

  getQuestions(quizId: string): Promise<QuizOutlineQuestion[]> {
    return withLiveErrors(async () => toOutline(await requestJson<QuizQuestionsHttpDto>(`/quiz/${quizId}`)))
  }

  start(sessionId: string): Promise<LiveSession> {
    return this.post(`/sessions/${sessionId}/demarrer`)
  }

  cancel(sessionId: string): Promise<LiveSession> {
    return this.post(`/sessions/${sessionId}/annuler`)
  }

  startQuestion(sessionId: string, questionId: string): Promise<LiveSession> {
    return this.post(`/sessions/${sessionId}/questions/${questionId}/demarrer`)
  }

  closeQuestion(sessionId: string, questionId: string): Promise<LiveSession> {
    return this.post(`/sessions/${sessionId}/questions/${questionId}/clore`)
  }

  finish(sessionId: string): Promise<LiveSession> {
    return this.post(`/sessions/${sessionId}/question-suivante`)
  }

  closeQuiz(courseId: string): Promise<void> {
    return withLiveErrors(async () => {
      await requestJson(`/cours/${courseId}/presentation/quiz/cloturer`, { method: 'POST' })
    })
  }

  watch(sessionId: string, listener: LiveListener): LiveSubscription {
    // Refus ou coupure ? L'état de la séance, relu en REST, le dit (401, 403, 404).
    const probe = async (): Promise<Refusal | null> => {
      try {
        await requestJson(`/sessions/${sessionId}`)
        return null
      } catch (error) {
        return error instanceof ApiError ? refusalOf(error.status) : null
      }
    }
    return subscribe(liveSocketUrl(sessionId), listener, probe)
  }

  private post(path: string): Promise<LiveSession> {
    return withLiveErrors(async () => toLiveSession(await requestJson<SessionQuizHttpDto>(path, { method: 'POST' })))
  }
}

/** Côté étudiant : même WebSocket, identifié par le jeton participant (`?jeton=`). */
export class HttpStudentLiveGateway implements StudentLiveGateway {
  connect(sessionId: string, token: string, listener: LiveListener): StudentConnection {
    // Refus ou coupure ? Le classement de la séance, demandé avec le jeton, le dit (401, 403, 404).
    const probe = async (): Promise<Refusal | null> => {
      try {
        const response = await fetch(`${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/classement`, {
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        })
        return response.ok ? null : refusalOf(response.status)
      } catch {
        return null
      }
    }
    const socket = openLiveSocket(
      liveSocketUrl(sessionId, token),
      {
        onMessage: (message) => {
          const event = toLiveEvent(message)
          if (event) listener.onEvent(event)
        },
        onStatus: (status) => listener.onStatus(status),
      },
      probe,
    )
    return {
      answer: (questionId, choiceIds) => socket.send(toAnswerMessage(questionId, choiceIds)),
      close: () => socket.close(),
    }
  }
}

function subscribe(url: string, listener: LiveListener, probe: () => Promise<Refusal | null>): LiveSubscription {
  const socket = openLiveSocket(
    url,
    {
      onMessage: (message) => {
        const event = toLiveEvent(message)
        if (event) listener.onEvent(event)
      },
      onStatus: (status) => listener.onStatus(status),
    },
    probe,
  )
  return { close: () => socket.close() }
}
