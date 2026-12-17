import { useState, type FormEvent } from 'react'
import type { AppError } from '@/shared/domain/AppError'
import { Button } from '@/shared/ui/Button'

/** Formulaire de mise à jour de la version PDF d'un cours (QM-16). */
export function UpdateCourseVersionForm({
  currentVersion,
  uploading,
  error,
  onSubmit,
  onCancel,
}: {
  currentVersion: number
  uploading: boolean
  error: AppError | null
  onSubmit: (fichier: File | null) => Promise<boolean>
  onCancel: () => void
}) {
  const [fichier, setFichier] = useState<File | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await onSubmit(fichier)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-(--space-3) rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card"
    >
      <div>
        <h2 className="typo-h2 text-ink">Mettre à jour le PDF</h2>
        <p className="mt-(--space-1) typo-body-small text-ink-muted">
          Importez une nouvelle version (actuellement version {currentVersion}). Les quiz existants sont conservés
          automatiquement.
        </p>
      </div>

      <label htmlFor="nouvelle-version-pdf" className="typo-label text-ink-muted">
        Nouveau support de cours (PDF, 50 Mo maximum)
      </label>
      <input
        id="nouvelle-version-pdf"
        type="file"
        accept="application/pdf,.pdf"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'nouvelle-version-pdf-erreur' : undefined}
        onChange={(event) => setFichier(event.target.files?.[0] ?? null)}
        disabled={uploading}
        className="typo-body text-ink file:mr-(--space-3) file:rounded-full file:border-0 file:bg-brand file:px-(--space-4) file:py-(--space-2) file:typo-button file:text-brand-ink file:cursor-pointer hover:file:brightness-110 disabled:file:cursor-not-allowed disabled:file:opacity-48"
      />

      {error && (
        <p
          id="nouvelle-version-pdf-erreur"
          role="alert"
          className="rounded-sm bg-danger px-(--space-3) py-(--space-2) typo-body-small text-danger-ink"
        >
          {error.message}
        </p>
      )}

      <div className="flex justify-end gap-(--space-3)">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={uploading}>
          Annuler
        </Button>
        <Button type="submit" disabled={uploading}>
          {uploading ? 'Mise à jour en cours…' : 'Mettre à jour'}
        </Button>
      </div>
    </form>
  )
}
