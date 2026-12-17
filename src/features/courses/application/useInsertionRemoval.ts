import { useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { CourseRepository } from '../domain/CourseRepository'

export interface InsertionToRemove {
  insertionId: string
  quizId: string
  title: string
}

/**
 * « Retirer » un quiz du cours : il quitte le déroulé de la version courante, sans être supprimé
 * (DELETE /api/cours/{id}/insertions/{idInsertion}). Il reste dans le cours et se réinsère depuis
 * « Insérer un quiz existant » : l'action se fait donc sans confirmation.
 */
export function useInsertionRemoval(repository: CourseRepository, courseId: string) {
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const [removedTitle, setRemovedTitle] = useState<string | null>(null)

  return {
    removingId,
    error,
    removedTitle,
    /** Renvoie le quiz retiré, ou `null` si le serveur a refusé (le message est dans `error`). */
    remove: async (quiz: InsertionToRemove): Promise<InsertionToRemove | null> => {
      if (removingId) return null
      setRemovingId(quiz.insertionId)
      setError(null)
      setRemovedTitle(null)
      try {
        await repository.removeInsertion(courseId, quiz.insertionId)
        setRemovedTitle(quiz.title)
        return quiz
      } catch (caught) {
        setError(AppError.from(caught))
        return null
      } finally {
        setRemovingId(null)
      }
    },
  }
}
