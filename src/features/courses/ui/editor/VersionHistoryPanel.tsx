import type { AsyncState } from '@/shared/domain/AsyncState'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Notice } from '@/shared/ui/Notice'
import { canRestoreVersion, sourceVersionNumberOf, type CourseVersion } from '../../domain/CourseVersion'
import { plural } from '../format'

type Props = {
  state: AsyncState<CourseVersion[]>
  versions: CourseVersion[]
  canRestoreAny: boolean
  purgedVersion: CourseVersion | null
  readOnly: boolean
  onRequestRestore: (version: CourseVersion) => void
  onReload: () => void
  onClose: () => void
}

/**
 * Panneau d'historique des versions d'un cours (QM-29) : affiche jusqu'à 3 versions conservées
 * et permet de restaurer une version précédente sans jamais supprimer les quiz.
 */
export function VersionHistoryPanel({
  state,
  versions,
  canRestoreAny,
  purgedVersion,
  readOnly,
  onRequestRestore,
  onReload,
  onClose,
}: Props) {
  return (
    <section
      id="historique-versions"
      aria-labelledby="historique-versions-titre"
      className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-(--space-3)">
        <div>
          <h2 id="historique-versions-titre" className="typo-h2 text-ink">
            Historique des versions
          </h2>
          <p className="mt-(--space-1) typo-body-small text-ink-muted">
            Revenez à une version précédente de votre PDF et aux emplacements de quiz associés (jusqu’à 3 versions
            conservées).
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Fermer
        </Button>
      </div>

      {state.status === 'loading' && (
        <div aria-busy="true" aria-label="Chargement de l’historique des versions" className="mt-(--space-4) flex flex-col gap-(--space-2)">
          <div className="h-14 rounded-sm bg-surface-300" />
          <div className="h-14 rounded-sm bg-surface-300" />
        </div>
      )}

      {state.status === 'error' && (
        <div className="mt-(--space-4)">
          {state.error.code === 'VERSION_HISTORY_UNAVAILABLE' ? (
            <Notice tone="info" title="Historique indisponible">
              {state.error.message}
            </Notice>
          ) : (
            <Notice
              tone="danger"
              title="Impossible de charger l’historique"
              action={
                <Button size="sm" variant="secondary" onClick={onReload}>
                  Réessayer
                </Button>
              }
            >
              {state.error.message}
            </Notice>
          )}
        </div>
      )}

      {state.status === 'empty' && (
        <p className="mt-(--space-4) typo-body-small text-ink-muted">Aucune version enregistrée pour ce cours.</p>
      )}

      {state.status === 'success' && (
        <>
          <ol className="mt-(--space-4) flex flex-col gap-(--space-2)">
            {versions.map((version) => {
              const sourceNum = sourceVersionNumberOf(version, versions)
              const originLabel =
                version.origin === 'RESTAURATION'
                  ? sourceNum
                    ? `Restaurée depuis v${sourceNum}`
                    : 'Restaurée'
                  : 'Importée'
              const restorable = canRestoreVersion(version, versions, readOnly, false)

              return (
                <li
                  key={version.id}
                  className={`flex flex-wrap items-center justify-between gap-(--space-3) rounded-sm border px-(--space-4) py-(--space-3) ${
                    version.isCurrent ? 'border-brand bg-surface-200' : 'border-border bg-surface-300'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-(--space-2)">
                      <span className="typo-button text-ink">Version {version.versionNumber}</span>
                      {version.isCurrent && <Badge tone="brand">Active</Badge>}
                      <Badge>{originLabel}</Badge>
                    </div>
                    <p className="mt-(--space-1) typo-body-small text-ink-muted">
                      {plural(version.pageCount, 'page')}
                      {version.quizCount !== undefined ? ` · ${plural(version.quizCount, 'quiz', 'quiz')}` : ''}
                    </p>
                  </div>

                  {!version.isCurrent && canRestoreAny && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!restorable}
                      title={readOnly ? 'Ce cours est en lecture seule.' : undefined}
                      onClick={() => onRequestRestore(version)}
                    >
                      Restaurer
                    </Button>
                  )}
                </li>
              )
            })}
          </ol>

          {!canRestoreAny && (
            <p className="mt-(--space-3) typo-body-small text-ink-muted">
              Ce cours ne comporte qu’une seule version : l’action « Restaurer » sera disponible dès qu’une nouvelle
              version aura été importée.
            </p>
          )}

          {canRestoreAny && purgedVersion && !readOnly && (
            <p className="mt-(--space-3) typo-body-small text-ink-muted">
              Limite de 3 versions atteinte : restaurer une version supprimera la version {purgedVersion.versionNumber}{' '}
              de l’historique, sans toucher à vos quiz.
            </p>
          )}
        </>
      )}
    </section>
  )
}
