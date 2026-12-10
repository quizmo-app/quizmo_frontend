import { useCallback, useEffect, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import { newMcqQuestion, newOpenQuestion } from '../domain/questionFactory'
import type { EditableQuestion, QuizDetail, QuizUpdate } from '../domain/Quiz'
import type { QuizRepository } from '../domain/QuizRepository'
import { hasQuizChanges, saveQuiz } from '../domain/quizEditing'
import type { QuizFormErrors } from '../domain/validation'

const NO_ERRORS: QuizFormErrors = { title: null, position: null, defaultDuration: null, quiz: null, byQuestion: {} }

type SaveState = { status: 'idle' } | { status: 'saving' } | { status: 'error'; error: AppError }

/**
 * CU1.7 : modifier un quiz existant (titre, durée par défaut, ajout, édition, suppression et
 * réordonnancement des questions), puis l'enregistrer d'un bloc (PUT /api/quiz/{id}).
 */
export function useEditQuiz(repository: QuizRepository, quizId: string) {
  const [state, setState] = useState<AsyncState<QuizDetail>>({ status: 'loading' })
  const [reloadToken, setReloadToken] = useState(0)
  const [title, setTitle] = useState('')
  const [defaultDurationSeconds, setDefaultDurationSeconds] = useState(30)
  const [questions, setQuestions] = useState<EditableQuestion[]>([])
  const [errors, setErrors] = useState<QuizFormErrors>(NO_ERRORS)
  const [save, setSave] = useState<SaveState>({ status: 'idle' })

  const fill = useCallback((quiz: QuizDetail) => {
    setTitle(quiz.title)
    setDefaultDurationSeconds(quiz.defaultDurationSeconds)
    setQuestions(quiz.questions)
    setErrors(NO_ERRORS)
  }, [])

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    repository.getQuiz(quizId).then(
      (quiz) => {
        if (cancelled) return
        setState({ status: 'success', data: quiz })
        fill(quiz)
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', error: AppError.from(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [repository, quizId, reloadToken, fill])

  const saved = state.status === 'success' ? state.data : null
  const current: QuizUpdate = { title, defaultDurationSeconds, questions }
  const dirty = saved !== null && hasQuizChanges(saved, current)

  function changeQuestions(change: (previous: EditableQuestion[]) => EditableQuestion[]) {
    setQuestions(change)
    if (save.status === 'error') setSave({ status: 'idle' })
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    changeQuestions((previous) => {
      const target = index + direction
      if (target < 0 || target >= previous.length) return previous
      const copy = [...previous]
      const [item] = copy.splice(index, 1)
      copy.splice(target, 0, item)
      return copy
    })
  }

  /** Enregistre ; renvoie le quiz à jour, ou `null` si des erreurs sont à corriger (rien n'est alors modifié). */
  async function submit(): Promise<QuizDetail | null> {
    if (save.status === 'saving') return null
    setSave({ status: 'saving' })
    try {
      const result = await saveQuiz(repository, quizId, current)
      if (!result.ok) {
        setErrors(result.errors)
        setSave({ status: 'idle' })
        return null
      }
      // Les nouvelles questions reçoivent ici leur identifiant serveur : un second envoi ne les dupliquerait pas (R17-04).
      setState({ status: 'success', data: result.quiz })
      fill(result.quiz)
      setSave({ status: 'idle' })
      return result.quiz
    } catch (error) {
      setSave({ status: 'error', error: AppError.from(error) })
      return null
    }
  }

  return {
    state,
    saved,
    title,
    setTitle,
    defaultDurationSeconds,
    setDefaultDurationSeconds,
    questions,
    addMcqQuestion: () => changeQuestions((previous) => [...previous, newMcqQuestion(defaultDurationSeconds)]),
    addOpenQuestion: () => changeQuestions((previous) => [...previous, newOpenQuestion(defaultDurationSeconds)]),
    updateQuestion: (id: string, question: EditableQuestion) =>
      changeQuestions((previous) => previous.map((q) => (q.id === id ? question : q))),
    removeQuestion: (id: string) => changeQuestions((previous) => previous.filter((q) => q.id !== id)),
    moveQuestion,
    /** Revient au quiz enregistré. */
    discard: () => {
      if (saved) fill(saved)
      setSave({ status: 'idle' })
    },
    reload: () => setReloadToken((token) => token + 1),
    errors,
    dirty,
    save,
    submit,
  }
}
