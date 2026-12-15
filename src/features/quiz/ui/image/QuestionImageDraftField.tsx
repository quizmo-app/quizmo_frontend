import { useState } from 'react'
import type { AppErrorCode } from '@/shared/domain/AppError'
import { defaultMessages } from '@/shared/domain/AppError'
import { Button } from '@/shared/ui/Button'
import { checkImageFile, formatFileSize, type QuestionImage } from '../../domain/QuestionImage'
import { ImagePicker } from './ImagePicker'
import { useObjectUrl } from './useObjectUrl'

/**
 * Image d'une question dans un formulaire de quiz (QM-26) : l'image est seulement choisie et
 * pré-contrôlée (format, 5 Mo) ; elle part à l'enregistrement du quiz.
 * - Création : la question n'existe pas encore sur le serveur.
 * - Modification (CU1.7) : `savedImage` est l'image actuelle de la question, qu'un nouveau choix
 *   remplacera et que « Retirer l'image » retirera, toujours à l'enregistrement seulement.
 */
export function QuestionImageDraftField({
  file,
  onChange,
  disabled,
  savedImage = null,
  savedImageRemoved = false,
  onKeepSavedImage,
  serverError,
}: {
  /** Image choisie, pas encore envoyée. */
  file: File | null
  /** Nouveau fichier choisi, ou `null` pour « Retirer l'image ». */
  onChange: (file: File | null) => void
  disabled?: boolean
  /** CU1.7 : image enregistrée de la question. */
  savedImage?: QuestionImage | null
  /** CU1.7 : l'image enregistrée sera retirée à l'enregistrement. */
  savedImageRemoved?: boolean
  /** CU1.7 : annule le retrait ou le remplacement de l'image enregistrée. */
  onKeepSavedImage?: () => void
  /** Refus du serveur au dernier enregistrement (déjà traduit). */
  serverError?: string | null
}) {
  const [refused, setRefused] = useState<AppErrorCode | null>(null)
  const url = useObjectUrl(file)
  const showsSaved = file === null && savedImage !== null && !savedImageRemoved

  function choose(next: File) {
    const error = checkImageFile(next)
    setRefused(error)
    if (!error) onChange(next)
  }

  const keepSaved = savedImage && onKeepSavedImage && (file !== null || savedImageRemoved) && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      onClick={() => {
        setRefused(null)
        onKeepSavedImage()
      }}
    >
      Garder l’image actuelle
    </Button>
  )

  return (
    <div className="flex flex-col gap-(--space-2)">
      <span className="typo-label text-ink-muted">Image (facultative)</span>
      <ImagePicker
        hasImage={file !== null || showsSaved}
        disabled={disabled}
        onFile={choose}
        actions={
          <>
            {(file || showsSaved) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setRefused(null)
                  onChange(null)
                }}
              >
                Retirer l’image
              </Button>
            )}
            {keepSaved}
          </>
        }
      >
        {file && url && (
          <div className="flex items-center gap-(--space-3)">
            {/* Un SVG affiché par <img> n'exécute jamais ses scripts (RIMG-16). */}
            <img src={url} alt="" className="size-20 rounded-sm bg-stage-card object-contain" />
            <div className="min-w-0">
              <p className="truncate typo-body text-ink">{file.name}</p>
              <p className="typo-body-small text-ink-muted">
                {formatFileSize(file.size)} ·{' '}
                {savedImage ? 'remplacera l’image actuelle à l’enregistrement du quiz' : 'envoyée à l’enregistrement du quiz'}
              </p>
            </div>
          </div>
        )}
        {showsSaved && savedImage && (
          <div className="flex items-center gap-(--space-3)">
            <img src={savedImage.url} alt="" className="size-20 rounded-sm bg-stage-card object-contain" />
            <p className="typo-body-small text-ink-muted">Image actuelle de la question</p>
          </div>
        )}
        {file === null && savedImage && savedImageRemoved && (
          <p className="typo-body-small text-ink">L’image actuelle sera retirée à l’enregistrement du quiz.</p>
        )}
      </ImagePicker>
      {(refused || serverError) && (
        <p role="alert" className="typo-body-small text-danger">
          {refused ? defaultMessages[refused] : serverError}
        </p>
      )}
    </div>
  )
}
