import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import { insertableQuizzes, type CourseQuiz, type Insertion, type NewInsertion } from '../domain/Insertion'
import type { InsertionRepository } from '../domain/InsertionRepository'
import { validatePosition, validateQuizId } from '../domain/validation'

/**
 * Orchestration du formulaire d'insertion d'un quiz existant (CU1.4) : charge les quiz du cours
 * pas encore placés, pour les choisir par leur titre, puis insère celui choisi.
 */
export function useInsertQuiz(
  repository: InsertionRepository,
  courseId: string,
  pageCount: number,
  onInserted: (insertion: Insertion) => void,
  initialAfterPage = 0,
) {
  const [quizzes, setQuizzes] = useState<AsyncState<ReturnType<typeof insertableQuizzes>>>({ status: 'loading' })
  const [quizId, setQuizId] = useState('')
  const [afterPage, setAfterPage] = useState(initialAfterPage)
  const [quizIdError, setQuizIdError] = useState<ReturnType<typeof validateQuizId>>(null)
  const [positionError, setPositionError] = useState<ReturnType<typeof validatePosition>>(null)
  const [state, setState] = useState<AsyncState<Insertion>>({ status: 'idle' })
  /** Titre du dernier quiz inséré, pour le message de confirmation. */
  const [insertedTitle, setInsertedTitle] = useState<string | null>(null)

  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setQuizzes({ status: 'loading' })
    repository.listCourseQuizzes(courseId).then(
      (list: CourseQuiz[]) => {
        if (cancelled) return
        const choices = insertableQuizzes(list)
        setQuizzes(choices.length === 0 ? { status: 'empty' } : { status: 'success', data: choices })
      },
      (error: unknown) => {
        if (!cancelled) setQuizzes({ status: 'error', error: AppError.from(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [repository, courseId, reloadToken])

  const loadQuizzes = useCallback(() => setReloadToken((token) => token + 1), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const quizIdValidationError = validateQuizId(quizId)
    const positionValidationError = validatePosition(afterPage, pageCount)
    setQuizIdError(quizIdValidationError)
    setPositionError(positionValidationError)
    if (quizIdValidationError || positionValidationError) return

    const newInsertion: NewInsertion = { quizId: quizId.trim(), afterPage }
    const title = quizzes.status === 'success' ? (quizzes.data.find((quiz) => quiz.id === quizId)?.title ?? null) : null
    setState({ status: 'loading' })
    try {
      const insertion = await repository.insertQuiz(courseId, newInsertion)
      setInsertedTitle(title)
      setState({ status: 'success', data: insertion })
      // Le quiz inséré n'est plus proposé.
      setQuizId('')
      loadQuizzes()
      onInserted(insertion)
    } catch (error) {
      setState({ status: 'error', error: AppError.from(error) })
    }
  }

  return {
    quizzes,
    reloadQuizzes: loadQuizzes,
    quizId,
    setQuizId: (id: string) => {
      setQuizId(id)
      setQuizIdError(null)
    },
    afterPage,
    setAfterPage,
    quizIdError,
    positionError,
    state,
    insertedTitle,
    submit,
  }
}
