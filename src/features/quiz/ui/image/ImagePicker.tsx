import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/shared/ui/Button'
import { ACCEPTED_IMAGE_LABEL, IMAGE_ACCEPT } from '../../domain/QuestionImage'

/**
 * Choix d'une image : bouton (explorateur de fichiers) ou glisser-déposer sur la zone (étape 1).
 * Sans image, la zone pointillée invite au dépôt ; avec une image, `children` l'affiche et le
 * bouton devient « Remplacer ».
 */
export function ImagePicker({
  hasImage,
  disabled,
  onFile,
  children,
  actions,
}: {
  hasImage: boolean
  disabled?: boolean
  onFile: (file: File) => void
  children?: ReactNode
  /** Actions supplémentaires à côté du bouton (ex. « Retirer l'image »). */
  actions?: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)

  // Sans ce garde-fou, un fichier lâché à côté de la zone serait ouvert par le navigateur.
  useEffect(() => {
    const prevent = (event: DragEvent) => event.preventDefault()
    window.addEventListener('dragover', prevent)
    window.addEventListener('drop', prevent)
    return () => {
      window.removeEventListener('dragover', prevent)
      window.removeEventListener('drop', prevent)
    }
  }, [])

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragOver(false)
        const file = event.dataTransfer.files[0]
        if (file && !disabled) onFile(file)
      }}
      className={`flex flex-col gap-(--space-3) rounded-md border-2 border-dashed p-(--space-3) ${
        dragOver ? 'border-brand bg-surface-300' : 'border-border'
      }`}
    >
      {children}
      <div className="flex flex-wrap items-center gap-(--space-2)">
        <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
          {hasImage ? 'Remplacer l’image' : 'Ajouter une image'}
        </Button>
        {actions}
        {!hasImage && (
          <span className="typo-body-small text-ink-muted">ou glissez-la ici · {ACCEPTED_IMAGE_LABEL}</span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Vider le champ permet de rechoisir le même fichier après un refus.
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </div>
  )
}
