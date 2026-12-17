import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { paths } from '@/shared/routing/paths'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Notice } from '@/shared/ui/Notice'
import { Spinner } from '@/shared/ui/Spinner'
import { TeacherLayout } from '@/shared/ui/TeacherLayout'
import { useQuizBareme } from '../application/useQuizBareme'
import { MAX_POINTS, MIN_POINTS } from '../domain/Bareme'
import type { QuizRepository } from '../domain/QuizRepository'

/**
 * QM-24 — Définir le barème et le type d'un quiz (`Noté` ou `Sondage`, bonus de rapidité, points par question).
 */
export function QuizBaremePage({ repository }: { repository: QuizRepository }) {
  const { quizId = '' } = useParams()
  const navigate = useNavigate()
  const baremeHook = useQuizBareme(repository, quizId)
  const { state, bareme } = baremeHook

  if (state.status === 'loading' || state.status === 'idle') {
    return (
      <TeacherLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Spinner />
        </div>
      </TeacherLayout>
    )
  }

  if (state.status === 'error' || state.status === 'empty' || !bareme) {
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
          <h1 className="typo-h2 text-ink">Barème indisponible</h1>
          <p className="mt-(--space-2) typo-body text-ink-muted">
            {error?.message ?? 'Ce quiz est introuvable.'}
          </p>
          <div className="mt-(--space-4)">
            <Button onClick={() => navigate(paths.dashboard)}>Retour au tableau de bord</Button>
          </div>
        </div>
      </TeacherLayout>
    )
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void baremeHook.submit()
  }

  const saving = baremeHook.save.status === 'saving'
  const isNote = baremeHook.type === 'NOTE'
  const samplePreview = baremeHook.bonusPreview(1000)

  return (
    <TeacherLayout>
      <Link
        to={paths.courseEditor(bareme.courseId)}
        className="typo-body-small text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        ← Retour à l’éditeur du cours
      </Link>

      <div className="mt-(--space-3) flex flex-wrap items-start justify-between gap-(--space-4)">
        <div>
          <p className="typo-label text-ink-muted">BARÈME ET TYPE DU QUIZ</p>
          <h1 className="mt-(--space-1) typo-display-lg text-ink">{bareme.quizTitle}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-(--space-2)">
          <Badge tone="brand">{isNote ? 'Noté' : 'Sondage'}</Badge>
          {isNote && <Badge>Total : {baremeHook.totalPointsMax} pts</Badge>}
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-(--space-5) flex flex-col gap-(--space-5)">
        {baremeHook.save.status === 'saved' && (
          <Notice tone="success">Barème et type du quiz enregistrés.</Notice>
        )}
        {baremeHook.save.status === 'error' && (
          <Notice tone="danger" title="Impossible d’enregistrer le barème">
            {baremeHook.save.error.message}
          </Notice>
        )}

        <fieldset className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card">
          <legend className="typo-h2 px-(--space-1) text-ink">Type de quiz</legend>
          <div className="mt-(--space-3) grid gap-(--space-3) sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-(--space-3) rounded-sm border border-border bg-surface-300 p-(--space-4)">
              <input
                type="radio"
                name="quiz-type"
                value="NOTE"
                checked={isNote}
                onChange={() => baremeHook.setType('NOTE')}
                disabled={saving}
                className="mt-1 size-4 accent-brand"
              />
              <span>
                <span className="block typo-body font-bold text-ink">Quiz noté</span>
                <span className="block typo-body-small text-ink-muted">
                  Chaque bonne réponse rapporte des points et alimente le classement.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-(--space-3) rounded-sm border border-border bg-surface-300 p-(--space-4)">
              <input
                type="radio"
                name="quiz-type"
                value="SONDAGE"
                checked={!isNote}
                onChange={() => baremeHook.setType('SONDAGE')}
                disabled={saving}
                className="mt-1 size-4 accent-brand"
              />
              <span>
                <span className="block typo-body font-bold text-ink">Sondage</span>
                <span className="block typo-body-small text-ink-muted">
                  Aucun point ni classement : idéal pour recueillir l’avis des étudiants.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        {!isNote ? (
          <Notice title="Mode Sondage actif">
            Les points par question et le bonus de rapidité sont masqués. Vos réglages de points restent conservés si
            vous repassez ce quiz en mode Noté.
          </Notice>
        ) : (
          <>
            <section className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-(--space-3)">
                <div>
                  <h2 className="typo-h2 text-ink">Bonus de rapidité</h2>
                  <p className="mt-(--space-1) typo-body-small text-ink-muted">
                    {baremeHook.bonusActive
                      ? `Pour 1000 points sur 20 s : ${samplePreview.fast} pts à 0 s, ${samplePreview.mid} pts à 10 s, ${samplePreview.end} pts à 20 s.`
                      : `Bonus désactivé : toute bonne réponse rapporte ${samplePreview.fast} pts quel que soit le temps.`}
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-(--space-2) rounded-full border border-border bg-surface-300 px-(--space-4) py-(--space-2) typo-button text-ink">
                  <input
                    type="checkbox"
                    checked={baremeHook.bonusActive}
                    onChange={(event) => baremeHook.setBonusActive(event.target.checked)}
                    disabled={saving}
                    className="size-4 accent-brand"
                  />
                  <span>Bonus activé</span>
                </label>
              </div>
            </section>

            <section className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card">
              <div className="flex flex-wrap items-baseline justify-between gap-(--space-2)">
                <h2 className="typo-h2 text-ink">Points par question</h2>
                <p className="typo-body-small text-ink-muted">
                  Entier entre {MIN_POINTS} et {MAX_POINTS} points (0 = question non notée).
                </p>
              </div>

              <ol className="mt-(--space-4) flex flex-col gap-(--space-3)">
                {bareme.questions.map((question, index) => {
                  const inputId = `points-${question.questionId}`
                  const errorId = `points-error-${question.questionId}`
                  const fieldError = baremeHook.fieldErrors[question.questionId]
                  const missingCorrect = baremeHook.missingCorrectIds.includes(question.questionId)
                  const rawPoints = baremeHook.pointsById[question.questionId] ?? String(question.points)
                  const isZero = rawPoints.trim() === '0'

                  return (
                    <li
                      key={question.questionId}
                      className={`flex flex-wrap items-center justify-between gap-(--space-4) rounded-sm border p-(--space-4) ${
                        missingCorrect ? 'border-danger bg-surface-100' : 'border-border bg-surface-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-(--space-2)">
                          <Badge>{question.typeLabel}</Badge>
                          {isZero && <Badge>Non notée</Badge>}
                          {missingCorrect && <Badge tone="danger">Sans bonne réponse</Badge>}
                        </div>
                        <p className="mt-(--space-2) typo-body font-semibold text-ink">
                          {index + 1}. {question.statement}
                        </p>
                        {fieldError && (
                          <p id={errorId} role="alert" className="mt-(--space-1) typo-body-small text-danger">
                            {fieldError}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-(--space-2)">
                        <label htmlFor={inputId} className="typo-label text-ink-muted">
                          Points
                        </label>
                        <input
                          id={inputId}
                          type="number"
                          min={MIN_POINTS}
                          max={MAX_POINTS}
                          step={1}
                          value={rawPoints}
                          onChange={(event) => baremeHook.setQuestionPoints(question.questionId, event.target.value)}
                          disabled={saving}
                          aria-invalid={fieldError ? true : undefined}
                          aria-describedby={fieldError ? errorId : undefined}
                          className="w-28 rounded-sm border border-border bg-surface-200 px-(--space-3) py-(--space-2) text-right typo-body text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        />
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>
          </>
        )}

        <div className="flex justify-end gap-(--space-3)">
          <Button type="submit" disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer le barème'}
          </Button>
        </div>
      </form>
    </TeacherLayout>
  )
}
