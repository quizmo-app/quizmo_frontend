import { Link, useNavigate, useParams } from 'react-router'
import { paths } from '@/shared/routing/paths'
import { Button } from '@/shared/ui/Button'
import { Spinner } from '@/shared/ui/Spinner'
import { TeacherLayout } from '@/shared/ui/TeacherLayout'
import { useQuestionResults } from '../application/useQuestionResults'
import type { QuestionResultsRepository } from '../domain/QuestionResultsRepository'
import { QuestionResultsView } from './QuestionResultsView'

/**
 * QM-21 — Page de consultation des résultats d'une question close (en direct ou depuis l'historique).
 */
export function QuestionResultsPage({ repository }: { repository: QuestionResultsRepository }) {
  const { sessionId = '', questionId = '' } = useParams()
  const navigate = useNavigate()
  const { state, reload } = useQuestionResults(repository, sessionId, questionId)

  if (state.status === 'loading' || state.status === 'idle') {
    return (
      <TeacherLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Spinner />
        </div>
      </TeacherLayout>
    )
  }

  if (state.status === 'error' || state.status === 'empty') {
    const error = state.status === 'error' ? state.error : null
    return (
      <TeacherLayout>
        <Link
          to={paths.dashboard}
          className="typo-body-small text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          ← Tableau de bord
        </Link>
        <div className="mt-(--space-5) rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card">
          <h1 className="typo-h2 text-ink">Résultats indisponibles</h1>
          <p role="alert" className="mt-(--space-2) typo-body text-ink-muted">
            {error?.message ?? 'Ces résultats sont introuvables.'}
          </p>
          <div className="mt-(--space-4) flex flex-wrap gap-(--space-3)">
            <Button variant="secondary" onClick={reload}>
              Réessayer
            </Button>
            <Button onClick={() => navigate(paths.dashboard)}>Retour au tableau de bord</Button>
          </div>
        </div>
      </TeacherLayout>
    )
  }

  return (
    <TeacherLayout>
      <Link
        to={paths.dashboard}
        className="typo-body-small text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        ← Tableau de bord
      </Link>
      <div className="mt-(--space-4)">
        <QuestionResultsView results={state.data} />
      </div>
    </TeacherLayout>
  )
}
