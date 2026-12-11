import type { AppError } from '@/shared/domain/AppError'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import type { CourseVersion } from '../../domain/CourseVersion'
import { plural } from '../format'

type Props = {
  version: CourseVersion | null
  currentVersion: number
  purgedVersion: CourseVersion | null
  hasUnsavedChanges: boolean
  restoring: boolean
  error: AppError | null
  onCancel: () => void
  onConfirm: () => void
}

/**
 * Modale de confirmation avant restauration d'une ancienne version (QM-29) :
 * prévient de la création d'une nouvelle version active et de la purge de la plus ancienne
 * lorsque la limite de 3 versions est atteinte (RR-02), sans appel si annulée (RR-08).
 */
export function RestoreVersionDialog({
  version,
  currentVersion,
  purgedVersion,
  hasUnsavedChanges,
  restoring,
  error,
  onCancel,
  onConfirm,
}: Props) {
  return (
    <Dialog
      open={version !== null}
      role="alertdialog"
      title={version ? `Restaurer la version ${version.versionNumber} ?` : 'Restaurer cette version ?'}
      onClose={onCancel}
      actions={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={restoring}>
            Annuler
          </Button>
          <Button variant={purgedVersion ? 'danger' : 'primary'} onClick={onConfirm} disabled={restoring}>
            {restoring ? 'Restauration…' : 'Confirmer la restauration'}
          </Button>
        </>
      }
    >
      <p>
        Une nouvelle version <strong className="text-ink">Version {currentVersion + 1}</strong> sera créée à partir de
        la <strong className="text-ink">version {version?.versionNumber}</strong> (
        {version ? plural(version.pageCount, 'page') : ''}) avec ses emplacements de quiz, et deviendra la version
        active du cours.
      </p>

      {purgedVersion && (
        <p className="mt-(--space-3) rounded-sm border-2 border-danger bg-surface-300 px-(--space-3) py-(--space-2) typo-body-small text-ink">
          L’historique conserve au maximum 3 versions : la{' '}
          <strong className="text-ink">version {purgedVersion.versionNumber}</strong> (la plus ancienne) sera purgée de
          l’historique. Vos quiz ne seront jamais supprimés.
        </p>
      )}

      {hasUnsavedChanges && (
        <p className="mt-(--space-3) typo-body-small text-ink">
          Attention : vos déplacements de quiz non enregistrés sur la version actuelle seront abandonnés.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-(--space-4) rounded-sm bg-danger px-(--space-3) py-(--space-2) typo-body-small text-danger-ink"
        >
          {error.message}
        </p>
      )}
    </Dialog>
  )
}
