import { useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { QuizRepository } from '../domain/QuizRepository'

export interface QuizToDelete {
  quizId: string
  title: string
}

/**
 * CU1.7 : suppression d'un quiz en deux temps. « Supprimer » ouvre seulement la confirmation ;
 * annuler n'envoie rien (R17-12), confirmer envoie DELETE /api/quiz/{id} (R17-11).
 */
export function useQuizDeletion(repository: QuizRepository) {
  const [pending, setPending] = useState<QuizToDelete | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<AppError | null>(null)

  return {
    pending,
    deleting,
    error,
    request: (quiz: QuizToDelete) => {
      setPending(quiz)
      setError(null)
    },
    cancel: () => {
      if (deleting) return
      setPending(null)
      setError(null)
    },
    /** Renvoie le quiz supprimé, ou `null` si le serveur a refusé (le message reste dans la confirmation). */
    confirm: async (): Promise<QuizToDelete | null> => {
      if (!pending || deleting) return null
      setDeleting(true)
      setError(null)
      try {
        await repository.deleteQuiz(pending.quizId)
        const deleted = pending
        setPending(null)
        return deleted
      } catch (caught) {
        setError(AppError.from(caught))
        return null
      } finally {
        setDeleting(false)
      }
    },
  }
}
