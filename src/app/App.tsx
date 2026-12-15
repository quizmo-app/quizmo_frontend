import { useMemo } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import { LoginPage } from '@/features/auth/ui/LoginPage'
import { PresentationPage } from '@/features/course-presentation/ui/PresentationPage'
import { CourseDetailPage } from '@/features/courses/ui/CourseDetailPage'
import { DashboardPage } from '@/features/courses/ui/DashboardPage'
import { CourseEditorPage } from '@/features/courses/ui/editor/CourseEditorPage'
import { QuestionResultsPage } from '@/features/question-results/ui/QuestionResultsPage'
import { QuizBaremePage } from '@/features/quiz/ui/QuizBaremePage'
import { PlayPage } from '@/features/live-quiz/ui/play/PlayPage'
import { LeaderboardPage } from '@/features/leaderboard/ui/LeaderboardPage'
import { EditQuizPage } from '@/features/quiz/ui/edit/EditQuizPage'
import { QuizPreviewPage } from '@/features/quiz/ui/preview/QuizPreviewPage'
import { paths } from '@/shared/routing/paths'
import { createDependencies, type Dependencies } from './di/container'
import { LeaderboardDevPanel } from './LeaderboardDevPanel'
import { MockDevPanel } from './MockDevPanel'

/**
 * Composition root : instancie les adaptateurs (mock ou HTTP) et les injecte
 * dans les pages des fonctionnalités, qui ne connaissent que les ports du domaine.
 */
export function App() {
  const dependencies = useMemo(createDependencies, [])
  const router = useMemo(() => createAppRouter(dependencies), [dependencies])
  return <RouterProvider router={router} />
}

function createAppRouter({
  courseRepository,
  pageThumbnailRenderer,
  presentationRepository,
  quizRepository,
  questionImageRepository,
  insertionRepository,
  questionResultsRepository,
  sessionGateway,
  liveSessionGateway,
  studentLiveGateway,
  liveParticipantTokens,
  leaderboardRepository,
  participantTokens,
  devTools,
}: Dependencies) {
  return createBrowserRouter([
    { path: '/', element: <Navigate to={paths.dashboard} replace /> },
    {
      path: paths.dashboard,
      element: (
        <DashboardPage
          repository={courseRepository}
          footer={devTools ? (reload) => <MockDevPanel devTools={devTools} onDataChanged={reload} /> : undefined}
        />
      ),
    },
    {
      // Motif de route littéral : paths.course() encoderait le ":" de ":courseId".
      path: '/cours/:courseId',
      element: (
        <CourseDetailPage
          courseRepository={courseRepository}
          quizRepository={quizRepository}
          questionImageRepository={questionImageRepository}
          insertionRepository={insertionRepository}
          thumbnails={pageThumbnailRenderer}
        />
      ),
    },
    {
      path: '/cours/:courseId/editer',
      element: (
        <CourseEditorPage
          repository={courseRepository}
          quizRepository={quizRepository}
          thumbnails={pageThumbnailRenderer}
        />
      ),
    },
    {
      path: '/cours/:courseId/presenter',
      element: <PresentationPage repository={presentationRepository} liveGateway={liveSessionGateway} />,
    },
    {
      // Écran étudiant pendant la séance (QM-19), hors de l'espace enseignant.
      path: '/seance/:sessionId/jouer',
      element: <PlayPage gateway={studentLiveGateway} tokens={liveParticipantTokens} />,
    },
    { path: '/cours/:courseId/quiz/:quizId/modifier', element: <EditQuizPage repository={quizRepository} imageRepository={questionImageRepository} /> },
    { path: '/cours/:courseId/quiz/:quizId/apercu', element: <QuizPreviewPage repository={quizRepository} /> },
    {
      // Écran étudiant CU3.4 (QM-40), hors du tableau de bord enseignant.
      path: '/seance/:sessionId/classement',
      element: (
        <LeaderboardPage
          repository={leaderboardRepository}
          tokens={participantTokens}
          footer={devTools ? (reload) => <LeaderboardDevPanel devTools={devTools} onChanged={reload} /> : undefined}
        />
      ),
    },
    {
      path: '/seances/:sessionId/questions/:questionId/resultats',
      element: <QuestionResultsPage repository={questionResultsRepository} />,
    },
    { path: '/quiz/:quizId/bareme', element: <QuizBaremePage repository={quizRepository} /> },
    { path: '/connexion', element: <LoginPage gateway={sessionGateway} /> },
    { path: '*', element: <Navigate to={paths.dashboard} replace /> },
  ])
}
