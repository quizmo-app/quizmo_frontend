import { defaultMessages } from '@/shared/domain/AppError'
import { Button } from '@/shared/ui/Button'
import { useInsertQuiz } from '../application/useInsertQuiz'
import type { Insertion } from '../domain/Insertion'
import type { InsertionRepository } from '../domain/InsertionRepository'

/** Insère un quiz déjà créé après une page du cours (CU1.4) : le quiz se choisit par son titre, parmi ceux du cours pas encore placés. */
export function InsertQuizForm({
  repository,
  courseId,
  pageCount,
  initialAfterPage,
  onInserted,
}: {
  repository: InsertionRepository
  courseId: string
  pageCount: number
  /** Page présélectionnée (ex. miniature choisie sur la page du cours). */
  initialAfterPage?: number
  onInserted: (insertion: Insertion) => void
}) {
  const { quizzes, reloadQuizzes, quizId, setQuizId, afterPage, setAfterPage, quizIdError, positionError, state, insertedTitle, submit } =
    useInsertQuiz(repository, courseId, pageCount, onInserted, initialAfterPage)
  const pending = state.status === 'loading'
  const fieldClass = 'rounded-sm border border-border bg-surface-300 px-(--space-3) py-(--space-2) typo-body text-ink'

  return (
    <form onSubmit={submit} className="flex flex-col gap-(--space-3) rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card">
      <h3 className="typo-h2 text-ink">Insérer un quiz existant</h3>

      <label htmlFor="insert-quiz-id" className="typo-label text-ink-muted">
        Quiz
      </label>
      {quizzes.status === 'loading' || quizzes.status === 'idle' ? (
        <p className="typo-body-small text-ink-muted">Chargement des quiz du cours…</p>
      ) : quizzes.status === 'error' ? (
        <div className="flex flex-wrap items-center gap-(--space-3)">
          <p role="alert" className="typo-body-small text-danger">
            {quizzes.error.message}
          </p>
          <Button type="button" size="sm" variant="secondary" onClick={reloadQuizzes}>
            Réessayer
          </Button>
        </div>
      ) : quizzes.status === 'empty' ? (
        <p className="typo-body-small text-ink-muted">
          Tous les quiz de ce cours sont déjà placés. Créez-en un avec « Insérer un quiz », ou dupliquez un quiz d’un autre cours
          depuis son éditeur.
        </p>
      ) : (
        <select
          id="insert-quiz-id"
          value={quizId}
          onChange={(event) => setQuizId(event.target.value)}
          disabled={pending}
          aria-invalid={quizIdError !== null}
          className={fieldClass}
        >
          <option value="">Choisissez un quiz…</option>
          {quizzes.data.map((quiz) => (
            <option key={quiz.id} value={quiz.id} disabled={!quiz.selectable}>
              {quiz.title} — {quiz.selectable ? `${quiz.questionCount} question${quiz.questionCount > 1 ? 's' : ''}` : 'aucune question, à compléter avant de l’insérer'}
            </option>
          ))}
        </select>
      )}
      {quizIdError && (
        <p role="alert" className="typo-body-small text-danger">
          Choisissez le quiz à insérer.
        </p>
      )}

      <label htmlFor="insert-after-page" className="typo-label text-ink-muted">
        Après la page
      </label>
      <input
        id="insert-after-page"
        type="number"
        min={0}
        max={pageCount}
        value={afterPage}
        onChange={(event) => setAfterPage(Number(event.target.value))}
        disabled={pending}
        className={`w-32 ${fieldClass}`}
      />
      {positionError && <p role="alert" className="typo-body-small text-danger">{defaultMessages[positionError]}</p>}

      {state.status === 'error' && (
        <p role="alert" className="rounded-sm bg-danger px-(--space-3) py-(--space-2) typo-body-small text-danger-ink">
          {state.error.message}
        </p>
      )}
      {state.status === 'success' && (
        <p className="typo-body-small text-success">
          {insertedTitle ? `« ${insertedTitle} »` : 'Quiz'} inséré après la page {state.data.afterPage} (ordre {state.data.order}).
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={pending || quizzes.status !== 'success'}>
          {pending ? 'Insertion…' : 'Insérer'}
        </Button>
      </div>
    </form>
  )
}
