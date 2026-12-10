import type { AppError } from '@/shared/domain/AppError'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'

/** CU1.7 : confirmation explicite avant de supprimer un quiz (questions et insertion supprimées avec lui). */
export function DeleteQuizDialog({
  quiz,
  deleting,
  error,
  onCancel,
  onConfirm,
}: {
  quiz: { title: string } | null
  deleting: boolean
  error: AppError | null
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={quiz !== null}
      role="alertdialog"
      title="Supprimer ce quiz ?"
      onClose={onCancel}
      actions={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={deleting}>
            Conserver le quiz
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={deleting}>
            {deleting ? 'Suppression…' : 'Supprimer le quiz'}
          </Button>
        </>
      }
    >
      <p>
        <strong className="text-ink">« {quiz?.title} »</strong> sera retiré du cours avec toutes ses questions.
      </p>
      <p className="mt-(--space-2)">Cette suppression est définitive : le quiz ne pourra pas être restauré.</p>
      {error && (
        <p role="alert" className="mt-(--space-4) rounded-sm bg-danger px-(--space-3) py-(--space-2) typo-body-small text-danger-ink">
          {error.message}
        </p>
      )}
    </Dialog>
  )
}
