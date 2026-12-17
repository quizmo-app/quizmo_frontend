import { useId } from 'react'
import { defaultMessages } from '@/shared/domain/AppError'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import type { useQuizDuplication } from '../application/useQuizDuplication'

const selectClass =
  'mt-(--space-1) block w-full rounded-sm border border-border bg-surface-300 px-(--space-2) py-(--space-2) typo-body text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'

/**
 * QM-30 : choisir où copier le quiz. Par défaut : le cours actuel, juste après le quiz d'origine (A1) ;
 * dans un autre cours, en fin de support (A2), sauf page choisie.
 */
export function DuplicateQuizDialog({
  duplication,
  onConfirm,
}: {
  duplication: ReturnType<typeof useQuizDuplication>
  onConfirm: () => void
}) {
  const courseId = useId()
  const pageId = useId()
  const { pending, targets, targetsState, targetCourseId, afterPage, isSameCourse, positionError, duplicating, error } =
    duplication
  const target = targets.find((t) => t.courseId === targetCourseId)
  const pageCount = target?.pageCount ?? 0

  return (
    <Dialog
      open={pending !== null}
      title="Dupliquer ce quiz ?"
      onClose={duplication.cancel}
      actions={
        <>
          <Button variant="ghost" onClick={duplication.cancel} disabled={duplicating}>
            Annuler
          </Button>
          <Button onClick={onConfirm} disabled={duplicating || !target}>
            {duplicating ? 'Duplication…' : 'Dupliquer'}
          </Button>
        </>
      }
    >
      <p>
        Une copie de <strong className="text-ink">« {pending?.title} »</strong> sera créée sous le titre «{' '}
        {pending?.title} (Copie) », avec les mêmes questions, réponses, durées et images, sans les résultats des séances.
      </p>

      <div className="mt-(--space-4) flex flex-col gap-(--space-3)">
        <div>
          <label htmlFor={courseId} className="typo-label text-ink-muted">
            Cours cible
          </label>
          <select
            id={courseId}
            value={targetCourseId}
            disabled={duplicating}
            onChange={(event) => duplication.chooseTarget(event.target.value)}
            className={selectClass}
          >
            {targets.map((t) => (
              <option key={t.courseId} value={t.courseId}>
                {t.title}
                {t.courseId === pending?.course.courseId ? ' (ce cours)' : ''}
              </option>
            ))}
          </select>
          {targetsState.status === 'loading' && (
            <p className="mt-(--space-1) typo-body-small text-ink-muted">Chargement de vos autres cours…</p>
          )}
          {targetsState.status === 'error' && (
            <p className="mt-(--space-1) typo-body-small text-ink-muted">
              Vos autres cours ne se chargent pas : seule une copie dans ce cours est possible pour l’instant.
            </p>
          )}
        </div>

        <div>
          <label htmlFor={pageId} className="typo-label text-ink-muted">
            Position
          </label>
          <select
            id={pageId}
            value={afterPage ?? ''}
            disabled={duplicating}
            aria-invalid={positionError ? true : undefined}
            onChange={(event) => duplication.chooseAfterPage(event.target.value === '' ? null : Number(event.target.value))}
            className={`${selectClass} ${positionError ? 'border-danger' : ''}`}
          >
            <option value="">
              {isSameCourse ? 'Juste après le quiz d’origine' : `En fin de support (après la page ${pageCount})`}
            </option>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((page) => (
              <option key={page} value={page}>
                Après la page {page}
              </option>
            ))}
          </select>
          {positionError && (
            <p role="alert" className="mt-(--space-1) typo-body-small text-danger">
              {positionError === 'POSITION_INVALID'
                ? `Position invalide : choisissez une page entre 1 et ${pageCount}.`
                : defaultMessages[positionError]}
            </p>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-(--space-4) rounded-sm bg-danger px-(--space-3) py-(--space-2) typo-body-small text-danger-ink">
          {error.message}
        </p>
      )}
    </Dialog>
  )
}
