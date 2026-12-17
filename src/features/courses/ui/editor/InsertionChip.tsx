import { useId } from 'react'
import { Link } from 'react-router'
import { paths } from '@/shared/routing/paths'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { FIRST_POSITION, type Insertion } from '../../domain/CourseStructure'

/**
 * Emplacement d'un quiz ou d'un classement « après la page n ».
 * Déplacement au clavier ou à la souris : flèches (cran par cran) ou choix direct de la page (1..N).
 * Les flèches changent d'abord l'ordre parmi les insertions de la même page (ordre de passage en présentation).
 * Un quiz se prévisualise (CU1.10), se modifie, se duplique (QM-30) ou se retire du cours d'ici : retiré,
 * il n'est pas supprimé et se réinsère depuis « Insérer un quiz existant ».
 */
export function InsertionChip({
  insertion,
  pageCount,
  readOnly,
  canShiftBack,
  canShiftForward,
  onShift,
  onMove,
  onPreview,
  onEdit,
  onDuplicate,
  removing = false,
  onRemove,
}: {
  insertion: Insertion
  pageCount: number
  readOnly: boolean
  canShiftBack: boolean
  canShiftForward: boolean
  onShift: (direction: -1 | 1) => void
  onMove: (afterPage: number) => void
  /** CU1.10 : ouvrir l'aperçu du quiz ; lecture seule, donc proposé même quand le cours est verrouillé. */
  onPreview?: () => void
  /** CU1.7 : ouvrir le quiz pour le modifier (quiz uniquement). */
  onEdit?: () => void
  /** QM-30 : ouvrir la fenêtre de duplication (cours cible et position). */
  onDuplicate?: () => void
  /** Le retrait de ce quiz est en cours d'envoi. */
  removing?: boolean
  /** Retirer le quiz du déroulé du cours, sans le supprimer (quiz uniquement). */
  onRemove?: () => void
}) {
  const selectId = useId()
  const isQuiz = insertion.kind === 'quiz'

  return (
    <li
      className="rounded-sm border-2 border-brand bg-surface-200 p-(--space-3)"
    >
      <div className="flex flex-wrap items-center justify-between gap-(--space-2)">
        <Badge tone={isQuiz ? 'brand' : 'neutral'}>{isQuiz ? 'Quiz' : 'Classement'}</Badge>
        {isQuiz && insertion.quizId && (
          <Link
            to={paths.quizBareme(insertion.quizId)}
            className="typo-body-small font-semibold text-brand underline underline-offset-2 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Barème
          </Link>
        )}
      </div>
      <p className="mt-(--space-2) typo-body font-bold text-ink">{insertion.title}</p>
      {isQuiz && insertion.questionCount !== undefined && (
        <p className="typo-body-small text-ink-muted">
          {insertion.questionCount} question{insertion.questionCount > 1 ? 's' : ''}
        </p>
      )}

      {!readOnly && (
        <div className="mt-(--space-3) flex flex-wrap items-end gap-(--space-2)">
          <div className="min-w-0 flex-1">
            <label htmlFor={selectId} className="typo-label text-ink-muted">
              Après la page
            </label>
            <select
              id={selectId}
              value={insertion.afterPage}
              onChange={(event) => onMove(Number(event.target.value))}
              className="mt-(--space-1) block w-full rounded-sm border border-border bg-surface-300 px-(--space-2) py-(--space-1) typo-body-small text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              {insertion.afterPage < FIRST_POSITION && (
                <option value={insertion.afterPage} disabled>
                  Avant la page 1 (à déplacer)
                </option>
              )}
              {Array.from({ length: pageCount }, (_, i) => i + FIRST_POSITION).map((page) => (
                <option key={page} value={page}>
                  {page}
                </option>
              ))}
            </select>
          </div>
          <ShiftButton label={`Placer « ${insertion.title} » plus tôt`} disabled={!canShiftBack} onClick={() => onShift(-1)}>
            ↑
          </ShiftButton>
          <ShiftButton
            label={`Placer « ${insertion.title} » plus tard`}
            disabled={!canShiftForward}
            onClick={() => onShift(1)}
          >
            ↓
          </ShiftButton>
        </div>
      )}

      {isQuiz && (onPreview || (!readOnly && (onEdit || onDuplicate || onRemove))) && (
        <div className="mt-(--space-3) flex flex-wrap gap-(--space-2)">
          {onPreview && (
            <Button size="sm" variant="secondary" onClick={onPreview} aria-label={`Prévisualiser le quiz « ${insertion.title} »`}>
              Prévisualiser
            </Button>
          )}
          {!readOnly && onEdit && (
            <Button size="sm" variant="secondary" onClick={onEdit} aria-label={`Modifier le quiz « ${insertion.title} »`}>
              Modifier
            </Button>
          )}
          {!readOnly && onDuplicate && (
            <Button size="sm" variant="secondary" onClick={onDuplicate} aria-label={`Dupliquer le quiz « ${insertion.title} »`}>
              Dupliquer
            </Button>
          )}
          {!readOnly && onRemove && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onRemove}
              disabled={removing}
              aria-label={`Retirer le quiz « ${insertion.title} » du cours`}
              title="Le quiz quitte le déroulé du cours, mais il est conservé et peut être réinséré."
            >
              {removing ? 'Retrait…' : 'Retirer'}
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

function ShiftButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="typo-button inline-flex size-9 items-center justify-center rounded-full border border-border bg-surface-200 text-ink hover:bg-surface-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-48"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  )
}
