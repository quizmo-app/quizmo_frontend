import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { paths } from '@/shared/routing/paths'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Notice } from '@/shared/ui/Notice'
import { usePreviewSession, useQuizPreview } from '../../application/useQuizPreview'
import type { EditableQuestion, QuizDetail } from '../../domain/Quiz'
import type { QuizRepository } from '../../domain/QuizRepository'

/** Couleur et lettre de chaque choix, comme sur l'écran de l'étudiant (la lettre suffit sans la couleur). */
const CHOICE_STYLES = ['bg-brand text-brand-ink', 'bg-accent text-accent-ink', 'bg-success text-success-ink', 'bg-danger text-danger-ink']
const letter = (index: number) => String.fromCharCode(65 + index)

/**
 * CU1.10 (QM-27) : aperçu d'un quiz tel que le verra l'étudiant, question par question, avec son minuteur.
 * Route `/cours/:courseId/quiz/:quizId/apercu`. Rien n'est envoyé ni enregistré (aucun participant ni résultat).
 */
export function QuizPreviewPage({ repository }: { repository: QuizRepository }) {
  const { courseId = '', quizId = '' } = useParams()
  const navigate = useNavigate()
  const state = useQuizPreview(repository, quizId)
  const close = () => navigate(paths.courseEditor(courseId))

  // R110-09 : sans session valide, redirection vers la connexion, qui ramène ici.
  const unauthenticated = state.status === 'error' && state.error.code === 'UNAUTHENTICATED'
  useEffect(() => {
    if (unauthenticated) navigate(paths.login(paths.previewQuiz(courseId, quizId)), { replace: true })
  }, [unauthenticated, navigate, courseId, quizId])

  return (
    // Thème « Session live », comme l'écran de l'étudiant.
    <div data-theme="live" className="flex min-h-dvh flex-col bg-surface-100 text-ink">
      <header className="flex flex-wrap items-center justify-between gap-(--space-3) border-b border-border px-(--space-5) py-(--space-3)">
        <div className="flex min-w-0 flex-wrap items-center gap-(--space-2)">
          <Badge tone="brand">Aperçu</Badge>
          <span className="truncate typo-label text-ink-muted">
            {state.status === 'success' ? state.data.title : 'Chargement du quiz'}
          </span>
        </div>
        <Button size="sm" variant="secondary" onClick={close}>
          Fermer l’aperçu
        </Button>
      </header>

      <main className="flex flex-1 justify-center px-(--space-4) py-(--space-5)">
        {state.status === 'success' ? (
          state.data.questions.length === 0 ? (
            <p className="typo-h2 text-ink-muted">Ce quiz n’a aucune question à prévisualiser.</p>
          ) : (
            <PreviewSession key={state.data.id} quiz={state.data} />
          )
        ) : state.status === 'error' && !unauthenticated ? (
          <div className="w-full max-w-md">
            <Notice
              tone="danger"
              title="Ce quiz ne peut pas être prévisualisé"
              action={
                <Button size="sm" variant="secondary" onClick={close}>
                  Retour au cours
                </Button>
              }
            >
              {state.error.message}
            </Notice>
          </div>
        ) : (
          <p aria-busy="true" className="typo-h2 text-ink-muted">
            Chargement de l’aperçu…
          </p>
        )}
      </main>
    </div>
  )
}

function PreviewSession({ quiz }: { quiz: QuizDetail }) {
  const session = usePreviewSession(quiz.questions)
  const { preview, question, now, timeUp } = session
  const total = quiz.questions.length
  const seconds = Math.max(0, Math.ceil((preview.deadline - now) / 1000))
  const ratio = question && question.durationSeconds > 0 ? Math.min(1, Math.max(0, seconds / question.durationSeconds)) : 0
  const locked = preview.outcome !== null || timeUp
  const reveal = locked

  return (
    <div className="flex w-full max-w-md flex-col gap-(--space-4)">
      <p className="text-center typo-body-small text-ink-muted">
        Mode aperçu : vos réponses ne sont pas enregistrées et ne comptent dans aucun classement.
      </p>

      <div className="flex items-center justify-between gap-(--space-3)">
        <span className="typo-label text-accent">
          Question {preview.index + 1} sur {total}
        </span>
        <span className="typo-label text-ink-muted">{question.durationSeconds} s</span>
      </div>

      <div className="flex flex-col items-center gap-(--space-2)">
        <span
          role="timer"
          aria-label={`${seconds} seconde${seconds > 1 ? 's' : ''} restante${seconds > 1 ? 's' : ''}`}
          className={`typo-display-lg tabular-nums ${seconds <= 5 && !preview.outcome ? 'text-accent' : 'text-ink'}`}
        >
          {preview.outcome ? '–' : seconds}
        </span>
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-300" aria-hidden="true">
          <div className="h-full rounded-full bg-brand transition-[width] duration-200 ease-linear" style={{ width: `${ratio * 100}%` }} />
        </div>
      </div>

      <h1 className="typo-h2 text-ink">{question.statement}</h1>
      {question.type !== 'PRESERVED' && question.image && (
        <img src={question.image.url} alt="" className="max-h-56 self-center rounded-md object-contain" />
      )}

      <Answers question={question} session={session} locked={locked} reveal={reveal} />

      <Verdict question={question} outcome={preview.outcome} timeUp={timeUp} onRestart={session.restart} />

      <nav className="mt-(--space-2) flex items-center justify-between gap-(--space-3)" aria-label="Questions du quiz">
        <Button variant="secondary" disabled={preview.index === 0} onClick={() => session.go(preview.index - 1)}>
          Question précédente
        </Button>
        <Button variant="secondary" disabled={preview.index === total - 1} onClick={() => session.go(preview.index + 1)}>
          Question suivante
        </Button>
      </nav>
    </div>
  )
}

function Answers({
  question,
  session,
  locked,
  reveal,
}: {
  question: EditableQuestion
  session: ReturnType<typeof usePreviewSession>
  locked: boolean
  reveal: boolean
}) {
  const { preview } = session

  if (question.type === 'PRESERVED') {
    return (
      <p className="typo-body text-ink-muted">
        Ce type de question ({question.kindLabel}) ne se prévisualise pas encore.
      </p>
    )
  }

  if (question.type === 'OPEN') {
    return (
      <form
        className="flex flex-col gap-(--space-3)"
        onSubmit={(event) => {
          event.preventDefault()
          session.submit()
        }}
      >
        <label htmlFor="preview-answer" className="typo-label text-ink-muted">
          Votre réponse
        </label>
        <input
          id="preview-answer"
          value={preview.text}
          disabled={locked}
          onChange={(event) => session.type(event.target.value)}
          className="rounded-sm border border-border bg-surface-300 px-(--space-3) py-(--space-2) typo-body text-ink"
        />
        <Button type="submit" size="lg" disabled={locked || preview.text.trim().length === 0}>
          Valider ma réponse
        </Button>
      </form>
    )
  }

  return (
    <div className="flex flex-col gap-(--space-3)">
      {question.allowMultiple && !locked && <p className="typo-body-small text-ink-muted">Plusieurs réponses possibles.</p>}
      {question.options.map((option, index) => {
        const selected = preview.selection.includes(option.id)
        return (
          <button
            key={option.id}
            type="button"
            disabled={locked}
            aria-pressed={selected}
            onClick={() => session.toggle(option.id, question.allowMultiple)}
            className={`flex min-h-14 items-center gap-(--space-3) rounded-md px-(--space-4) py-(--space-3) text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-default ${CHOICE_STYLES[index % CHOICE_STYLES.length]} ${
              selected ? 'ring-4 ring-ink' : ''
            } ${reveal && !option.correct && !selected ? 'opacity-48' : ''}`}
          >
            <span className="typo-h2">{letter(index)}</span>
            <span className="flex-1 typo-body font-bold">{option.label}</span>
            {reveal && option.correct && <span className="typo-label">✓ Bonne réponse</span>}
            {reveal && !option.correct && selected && <span className="typo-label">Votre réponse</span>}
          </button>
        )
      })}
      <Button size="lg" disabled={locked || preview.selection.length === 0} onClick={session.submit}>
        Valider ma réponse
      </Button>
    </div>
  )
}

function Verdict({
  question,
  outcome,
  timeUp,
  onRestart,
}: {
  question: EditableQuestion
  outcome: ReturnType<typeof usePreviewSession>['preview']['outcome']
  timeUp: boolean
  onRestart: () => void
}) {
  const accepted = question.type === 'OPEN' && outcome && outcome.expected.length > 0 ? outcome.expected.join(', ') : null
  if (outcome) {
    return (
      <div role="status" className="flex flex-col gap-(--space-2) rounded-md border border-border bg-surface-200 p-(--space-4)">
        <p className={`typo-h2 ${outcome.correct === false ? 'text-accent' : 'text-success'}`}>
          {outcome.correct === null ? 'Question non notée : toute réponse est acceptée' : outcome.correct ? 'Réponse correcte' : 'Réponse incorrecte'}
        </p>
        {accepted && <p className="typo-body-small text-ink-muted">Réponses acceptées : {accepted}</p>}
        <Button size="sm" variant="ghost" className="self-start" onClick={onRestart}>
          Rejouer la question
        </Button>
      </div>
    )
  }
  if (timeUp) {
    const expected =
      question.type === 'OPEN' ? question.acceptedAnswers.filter((a) => a.trim()).join(', ') : null
    return (
      <div role="status" className="flex flex-col gap-(--space-2) rounded-md border border-border bg-surface-200 p-(--space-4)">
        <p className="typo-h2 text-ink">Temps écoulé</p>
        <p className="typo-body-small text-ink-muted">
          L’étudiant ne peut plus répondre.{expected ? ` Réponses acceptées : ${expected}.` : ''}
        </p>
        <Button size="sm" variant="ghost" className="self-start" onClick={onRestart}>
          Relancer le minuteur
        </Button>
      </div>
    )
  }
  return null
}
