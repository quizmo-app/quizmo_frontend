import { Button } from '@/shared/ui/Button'
import type { PreservedQuestion } from '../../domain/Quiz'

/** Question d'un type pas encore éditable ici : visible, déplaçable et retirable, enregistrée sans changement. */
export function PreservedQuestionCard({
  question,
  index,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  question: PreservedQuestion
  index: number
  onRemove: () => void
  onMoveUp: () => void
  onMoveDown: () => void
}) {
  return (
    <fieldset className="flex flex-col gap-(--space-2) rounded-md border border-dashed border-border p-(--space-4)">
      <div className="flex flex-wrap items-center justify-between gap-(--space-2)">
        <legend className="typo-h2 text-ink">
          Question {index + 1} · {question.kindLabel}
        </legend>
        <div className="flex gap-(--space-2)">
          <Button type="button" variant="secondary" size="sm" onClick={onMoveUp}>
            ↑
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onMoveDown}>
            ↓
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onRemove}>
            Retirer la question
          </Button>
        </div>
      </div>
      <p className="typo-body text-ink">{question.statement}</p>
      <p className="typo-body-small text-ink-muted">
        {question.durationSeconds} s. Ce type de question ne se modifie pas encore ici : elle sera enregistrée telle quelle.
      </p>
    </fieldset>
  )
}
