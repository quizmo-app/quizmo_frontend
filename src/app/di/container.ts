import type { SessionGateway } from '@/features/auth/domain/SessionGateway'
import { HttpSessionGateway } from '@/features/auth/infrastructure/http/HttpSessionGateway'
import { MockSessionGateway } from '@/features/auth/infrastructure/mock/MockSessionGateway'
import type { PresentationRepository } from '@/features/course-presentation/domain/PresentationRepository'
import { HttpPresentationRepository } from '@/features/course-presentation/infrastructure/http/HttpPresentationRepository'
import { MockPresentationRepository } from '@/features/course-presentation/infrastructure/mock/MockPresentationRepository'
import type { CourseRepository, PageThumbnailRenderer } from '@/features/courses/domain/CourseRepository'
import { HttpCourseRepository } from '@/features/courses/infrastructure/http/HttpCourseRepository'
import { HttpPageThumbnailRenderer } from '@/features/courses/infrastructure/http/HttpPageThumbnailRenderer'
import {
  MockCourseRepository,
  MockPageThumbnailRenderer,
} from '@/features/courses/infrastructure/mock/MockCourseRepository'
import type { InsertionRepository } from '@/features/insertion/domain/InsertionRepository'
import { HttpInsertionRepository } from '@/features/insertion/infrastructure/http/HttpInsertionRepository'
import { MockInsertionRepository } from '@/features/insertion/infrastructure/mock/MockInsertionRepository'
import type { QuestionResultsRepository } from '@/features/question-results/domain/QuestionResultsRepository'
import { HttpQuestionResultsRepository } from '@/features/question-results/infrastructure/http/HttpQuestionResultsRepository'
import { MockQuestionResultsRepository } from '@/features/question-results/infrastructure/mock/MockQuestionResultsRepository'
import type { QuestionImageRepository } from '@/features/quiz/domain/QuestionImageRepository'
import type { LeaderboardRepository, ParticipantTokenStore } from '@/features/leaderboard/domain/LeaderboardRepository'
import { HttpLeaderboardRepository } from '@/features/leaderboard/infrastructure/http/HttpLeaderboardRepository'
import { LocalParticipantTokenStore } from '@/features/leaderboard/infrastructure/LocalParticipantTokenStore'
import { MockLeaderboardRepository } from '@/features/leaderboard/infrastructure/mock/MockLeaderboardRepository'
import type { LiveSessionGateway, StudentLiveGateway } from '@/features/live-quiz/domain/LiveSessionGateway'
import { HttpLiveSessionGateway, HttpStudentLiveGateway } from '@/features/live-quiz/infrastructure/http/HttpLiveSessionGateway'
import { MockLiveSessionGateway, MockStudentLiveGateway } from '@/features/live-quiz/infrastructure/mock/MockLiveSessionGateway'
import type { QuizRepository } from '@/features/quiz/domain/QuizRepository'
import { HttpQuestionImageRepository } from '@/features/quiz/infrastructure/http/HttpQuestionImageRepository'
import { HttpQuizRepository } from '@/features/quiz/infrastructure/http/HttpQuizRepository'
import { MockQuestionImageRepository } from '@/features/quiz/infrastructure/mock/MockQuestionImageRepository'
import { MockQuizRepository } from '@/features/quiz/infrastructure/mock/MockQuizRepository'
import { SCENARIO_IDS } from '@/mocks/server/fixtures'
import { LiveQuizSimulation } from '@/mocks/server/liveQuizSimulation'
import { MOCK_LEADERBOARD } from '@/mocks/server/leaderboardSession'
import { MockServer } from '@/mocks/server/MockServer'

/** Ensemble des ports injectés dans l'application (composition root). */
export interface Dependencies {
  courseRepository: CourseRepository
  pageThumbnailRenderer: PageThumbnailRenderer
  presentationRepository: PresentationRepository
  quizRepository: QuizRepository
  questionImageRepository: QuestionImageRepository
  insertionRepository: InsertionRepository
  questionResultsRepository: QuestionResultsRepository
  sessionGateway: SessionGateway
  /** QM-19 : séance en direct, côté enseignant et côté étudiant. */
  liveSessionGateway: LiveSessionGateway
  studentLiveGateway: StudentLiveGateway
  /** Jetons lus par l'écran de jeu (QM-19) : le vrai stockage en HTTP, un jeton de démo en mock. */
  liveParticipantTokens: ParticipantTokenStore
  leaderboardRepository: LeaderboardRepository
  participantTokens: ParticipantTokenStore
  /** Outils de démonstration, présents uniquement en mode mock. */
  devTools?: DevTools
}

export interface DevTools {
  resetMockData(): void
  expireSession(): Promise<void>
  /** Scénarios inaccessibles depuis la liste des cours (cours d'un autre enseignant, cours inexistant). */
  scenarios: { label: string; description: string; courseId: string }[]
  /** CU3.4 : séance simulée et jetons participants de démonstration. */
  leaderboard: {
    restart(): void
    /** Dépose (ou efface) le jeton du scénario, comme le ferait « Rejoindre la séance » (CU2.3). */
    apply(scenario: LeaderboardScenario): void
    scenarios: LeaderboardScenario[]
  }
}

export interface LeaderboardScenario {
  label: string
  description: string
  sessionId: string
  token: string | null
}

export function createDependencies(): Dependencies {
  const mode = import.meta.env.VITE_API_MODE ?? 'mock'

  if (mode === 'mock') {
    const server = new MockServer({ latencyMs: Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? 400) })
    const simulation = new LiveQuizSimulation()
    const participantTokens = new LocalParticipantTokenStore()
    return {
      courseRepository: new MockCourseRepository(server),
      pageThumbnailRenderer: new MockPageThumbnailRenderer(server),
      presentationRepository: new MockPresentationRepository(server),
      quizRepository: new MockQuizRepository(server),
      questionImageRepository: new MockQuestionImageRepository(server),
      insertionRepository: new MockInsertionRepository(server),
      questionResultsRepository: new MockQuestionResultsRepository(server),
      sessionGateway: new MockSessionGateway(server),
      liveSessionGateway: new MockLiveSessionGateway(simulation),
      studentLiveGateway: new MockStudentLiveGateway(simulation),
      // Démo : /seance/<n'importe quel id>/jouer ouvre une séance simulée, sans jeton à déposer.
      liveParticipantTokens: { get: () => 'jeton-demo', set: () => undefined, remove: () => undefined },
      leaderboardRepository: new MockLeaderboardRepository(server),
      participantTokens,
      devTools: {
        leaderboard: {
          restart: () => server.restartLeaderboard(),
          apply: ({ sessionId, token }) =>
            token ? participantTokens.set(sessionId, token) : participantTokens.remove(sessionId),
          scenarios: [
            {
              label: 'Camille · dans le top 10',
              description: 'Monte jusqu’à la 1re place au fil des questions',
              sessionId: MOCK_LEADERBOARD.sessionId,
              token: MOCK_LEADERBOARD.tokens.inTop,
            },
            {
              label: 'Zoé · hors du top 10',
              description: 'Sa ligne apparaît sous le top 10',
              sessionId: MOCK_LEADERBOARD.sessionId,
              token: MOCK_LEADERBOARD.tokens.outOfTop,
            },
            {
              label: '401 · Sans jeton',
              description: 'Navigateur qui n’a pas rejoint la séance',
              sessionId: MOCK_LEADERBOARD.sessionId,
              token: null,
            },
            {
              label: '403 · Autre séance',
              description: 'Jeton d’un participant d’une autre séance',
              sessionId: MOCK_LEADERBOARD.sessionId,
              token: MOCK_LEADERBOARD.tokens.otherSession,
            },
            {
              label: '404 · Séance inconnue',
              description: 'Identifiant de séance inexistant',
              sessionId: MOCK_LEADERBOARD.unknownSessionId,
              token: MOCK_LEADERBOARD.tokens.inTop,
            },
          ],
        },
        resetMockData: () => server.reset(),
        expireSession: () => server.expireSession(),
        scenarios: [
          { label: '403 · Autre propriétaire', description: "Cours d'un autre enseignant", courseId: SCENARIO_IDS.otherOwner },
          { label: '404 · Cours introuvable', description: "Identifiant inconnu", courseId: SCENARIO_IDS.unknown },
        ],
      },
    }
  }

  if (mode === 'http') {
    // Même clé `localStorage` (`quizmo.participants`) pour le jeu (QM-19) et le classement (QM-40).
    const participantTokens = new LocalParticipantTokenStore()
    // Back-end FastAPI réel, via le proxy Vite `/api` → http://localhost:8000 (pas d'outils de démo).
    return {
      courseRepository: new HttpCourseRepository(),
      pageThumbnailRenderer: new HttpPageThumbnailRenderer(),
      presentationRepository: new HttpPresentationRepository(),
      quizRepository: new HttpQuizRepository(),
      questionImageRepository: new HttpQuestionImageRepository(),
      insertionRepository: new HttpInsertionRepository(),
      questionResultsRepository: new HttpQuestionResultsRepository(),
      sessionGateway: new HttpSessionGateway(),
      liveSessionGateway: new HttpLiveSessionGateway(),
      studentLiveGateway: new HttpStudentLiveGateway(),
      liveParticipantTokens: participantTokens,
      leaderboardRepository: new HttpLeaderboardRepository(),
      participantTokens,
    }
  }

  throw new Error(`VITE_API_MODE="${mode}" inconnu : utilisez "mock" ou "http".`)
}
