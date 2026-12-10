import { useState } from 'react'
import type { AppErrorCode } from '@/shared/domain/AppError'
import { defaultMessages } from '@/shared/domain/AppError'
import { Button } from '@/shared/ui/Button'
import { checkImageFile, formatFileSize } from '../../domain/QuestionImage'
import { ImagePicker } from './ImagePicker'
import { useObjectUrl } from './useObjectUrl'

/**
 * Image d'une question pendant la création du quiz (QM-26) : la question n'existe pas encore sur le
 * serveur, l'image est seulement choisie et pré-contrôlée (format, 5 Mo). Elle part à l'enregistrement.
 */
export function QuestionImageDraftField({
  file,
  onChange,
  disabled,
}: {
  file: File | null
  onChange: (file: File | null) => void
  disabled?: boolean
}) {
  const [refused, setRefused] = useState<AppErrorCode | null>(null)
  const url = useObjectUrl(file)

  function choose(next: File) {
    const error = checkImageFile(next)
    setRefused(error)
    if (!error) onChange(next)
  }

  return (
    <div className="flex flex-col gap-(--space-2)">
      <span className="typo-label text-ink-muted">Image (facultative)</span>
      <ImagePicker
        hasImage={file !== null}
        disabled={disabled}
        onFile={choose}
        actions={
          file && (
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
          )
        }
      >
        {file && url && (
          <div className="flex items-center gap-(--space-3)">
            {/* Un SVG affiché par <img> n'exécute jamais ses scripts (RIMG-16). */}
            <img src={url} alt="" className="size-20 rounded-sm bg-stage-card object-contain" />
            <div className="min-w-0">
              <p className="truncate typo-body text-ink">{file.name}</p>
              <p className="typo-body-small text-ink-muted">
                {formatFileSize(file.size)} · envoyée à l’enregistrement du quiz
              </p>
            </div>
          </div>
        )}
      </ImagePicker>
      {refused && (
        <p role="alert" className="typo-body-small text-danger">
          {defaultMessages[refused]}
        </p>
      )}
    </div>
  )
}
