import { useCallback, useEffect, useRef, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { Question } from '../domain/Quiz'
import { checkImageFile, type QuestionImage } from '../domain/QuestionImage'
import type { QuestionImageRepository } from '../domain/QuestionImageRepository'

/** Image choisie dans le formulaire, à envoyer une fois la question enregistrée. */
export interface PendingImage {
  questionId: string
  file: File
}

export interface ImageSlot {
  image: QuestionImage | null
  busy: 'upload' | 'remove' | null
  error: AppError | null
}

/**
 * QM-26 : images des questions d'un quiz enregistré. Chaque action part tout de suite au serveur
 * (une image par question : un nouvel envoi remplace l'ancienne, A1 ; « Retirer l'image », A2).
 * Les images choisies pendant la création (`pending`) sont envoyées une à une au premier affichage.
 */
export function useQuestionImages(repository: QuestionImageRepository, questions: Question[], pending: PendingImage[]) {
  const [slots, setSlots] = useState<Record<string, ImageSlot>>(() =>
    Object.fromEntries(
      questions.map((q) => [
        q.id,
        { image: q.image ?? null, busy: pending.some((p) => p.questionId === q.id) ? 'upload' : null, error: null },
      ]),
    ),
  )

  const patch = useCallback((questionId: string, fields: Partial<ImageSlot>) => {
    setSlots((previous) => ({ ...previous, [questionId]: { ...previous[questionId], ...fields } }))
  }, [])

  const upload = useCallback(
    async (questionId: string, file: File) => {
      const refused = checkImageFile(file)
      if (refused) {
        patch(questionId, { error: new AppError(refused) })
        return
      }
      patch(questionId, { busy: 'upload', error: null })
      try {
        const image = await repository.attachImage(questionId, file)
        patch(questionId, { image, busy: null })
      } catch (error) {
        // L'ancienne image reste en place : le serveur n'a rien changé.
        patch(questionId, { busy: null, error: AppError.from(error) })
      }
    },
    [repository, patch],
  )

  const remove = useCallback(
    async (questionId: string) => {
      patch(questionId, { busy: 'remove', error: null })
      try {
        await repository.removeImage(questionId)
        patch(questionId, { image: null, busy: null })
      } catch (error) {
        patch(questionId, { busy: null, error: AppError.from(error) })
      }
    },
    [repository, patch],
  )

  // Envoi des images choisies pendant la création, une seule fois (StrictMode monte deux fois en dev).
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      for (const { questionId, file } of pending) await upload(questionId, file)
    })()
  }, [pending, upload])

  const busy = Object.values(slots).some((slot) => slot.busy !== null)
  return { slots, upload, remove, busy }
}
