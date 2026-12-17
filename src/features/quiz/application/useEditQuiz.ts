import { useCallback, useEffect, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import { newMcqQuestion, newOpenQuestion } from '../domain/questionFactory'
import type { EditableQuestion, QuizDetail, QuizUpdate } from '../domain/Quiz'
import type { QuestionImageRepository } from '../domain/QuestionImageRepository'
import type { QuizRepository } from '../domain/QuizRepository'
import { hasQuizChanges, saveQuiz } from '../domain/quizEditing'
import {
  applyImages,
  chooseImage as withChosenImage,
  forgetImageChange,
  planImageOperations,
  removeImage as withRemovedImage,
  savedImageOf,
  type AppliedImage,
  type ImageChange,
  type ImageChanges,
} from '../domain/quizImageEditing'
import type { QuizFormErrors } from '../domain/validation'

const NO_ERRORS: QuizFormErrors = { title: null, position: null, defaultDuration: null, quiz: null, byQuestion: {} }

type SaveState =
  | { status: 'idle' }
  | { status: 'saving'; step: 'quiz' | 'images' }
  | { status: 'error'; error: AppError }

/**
 * CU1.7 : modifier un quiz existant (titre, durée par défaut, ajout, édition, suppression et
 * réordonnancement des questions), puis l'enregistrer d'un bloc (PUT /api/quiz/{id}).
 * QM-26 : les images choisies, remplacées ou retirées restent des brouillons jusqu'à l'enregistrement,
 * puis sont envoyées une à une aux questions enregistrées (rien ne part si l'enseignant quitte sans enregistrer).
 */
export function useEditQuiz(repository: QuizRepository, imageRepository: QuestionImageRepository, quizId: string) {
  const [state, setState] = useState<AsyncState<QuizDetail>>({ status: 'loading' })
  const [reloadToken, setReloadToken] = useState(0)
  const [title, setTitle] = useState('')
  const [defaultDurationSeconds, setDefaultDurationSeconds] = useState(30)
  const [questions, setQuestions] = useState<EditableQuestion[]>([])
  const [errors, setErrors] = useState<QuizFormErrors>(NO_ERRORS)
  const [save, setSave] = useState<SaveState>({ status: 'idle' })
  /** QM-26 : changements d'image en attente, par question du formulaire. */
  const [imageChanges, setImageChanges] = useState<ImageChanges>({})
  /** QM-26 : refus du serveur pour l'image d'une question, au dernier enregistrement. */
  const [imageErrors, setImageErrors] = useState<Record<string, AppError>>({})
  /** QM-26 : images qui n'ont pu être rattachées à aucune question enregistrée (à choisir de nouveau). */
  const [lostImageCount, setLostImageCount] = useState(0)

  const fill = useCallback((quiz: QuizDetail) => {
    setTitle(quiz.title)
    setDefaultDurationSeconds(quiz.defaultDurationSeconds)
    setQuestions(quiz.questions)
    setErrors(NO_ERRORS)
    setImageChanges({})
    setImageErrors({})
    setLostImageCount(0)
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
  const contentDirty = saved !== null && hasQuizChanges(saved, current)
  const dirty = contentDirty || Object.keys(imageChanges).length > 0

  function clearSaveError() {
    if (save.status === 'error') setSave({ status: 'idle' })
  }

  function changeQuestions(change: (previous: EditableQuestion[]) => EditableQuestion[]) {
    setQuestions(change)
    clearSaveError()
  }

  function changeImage(questionId: string, change: (previous: ImageChanges) => ImageChanges) {
    setImageChanges(change)
    setImageErrors((previous) => {
      if (!(questionId in previous)) return previous
      const next = { ...previous }
      delete next[questionId]
      return next
    })
    clearSaveError()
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

  /**
   * Envoie les changements d'image une fois le quiz enregistré. Renvoie le quiz relu, complété des
   * images acceptées, et les erreurs par question ; s'arrête à la première 401 (session expirée).
   */
  async function sendImages(sent: EditableQuestion[], quiz: QuizDetail, changes: ImageChanges) {
    const plan = planImageOperations(sent, quiz.questions, changes)
    if (plan.operations.length > 0) setSave({ status: 'saving', step: 'images' })
    const applied: AppliedImage[] = []
    const failed: Record<string, AppError> = {}
    const remaining: Record<string, ImageChange> = {}
    let unauthenticated: AppError | null = null

    for (const operation of plan.operations) {
      if (unauthenticated) {
        remaining[operation.savedId] = operation.change
        continue
      }
      try {
        if (operation.change.kind === 'replace') {
          const image = await imageRepository.attachImage(operation.serverId, operation.change.file)
          applied.push({ savedId: operation.savedId, image })
        } else {
          await imageRepository.removeImage(operation.serverId)
          applied.push({ savedId: operation.savedId, image: null })
        }
      } catch (error) {
        // L'image d'avant reste en place sur le serveur ; le brouillon est gardé pour réessayer.
        const appError = AppError.from(error)
        if (appError.code === 'UNAUTHENTICATED') unauthenticated = appError
        else failed[operation.savedId] = appError
        remaining[operation.savedId] = operation.change
      }
    }
    return {
      quiz: { ...quiz, questions: applyImages(quiz.questions, applied) },
      failed,
      remaining,
      lost: plan.unmatched.length,
      unauthenticated,
    }
  }

  /**
   * Enregistre ; renvoie le quiz à jour, ou `null` s'il reste quelque chose à corriger : erreurs du
   * formulaire (rien n'est alors modifié), ou images refusées (le quiz, lui, est enregistré).
   */
  async function submit(): Promise<QuizDetail | null> {
    if (save.status === 'saving' || !saved) return null
    const sent = questions
    const changes = imageChanges
    setSave({ status: 'saving', step: 'quiz' })

    let quiz = saved
    if (contentDirty) {
      try {
        const result = await saveQuiz(repository, quizId, current)
        if (!result.ok) {
          setErrors(result.errors)
          setSave({ status: 'idle' })
          return null
        }
        // Les nouvelles questions reçoivent ici leur identifiant serveur : un second envoi ne les dupliquerait pas (R17-04).
        quiz = result.quiz
      } catch (error) {
        setSave({ status: 'error', error: AppError.from(error) })
        return null
      }
    }

    const outcome = await sendImages(sent, quiz, changes)
    setState({ status: 'success', data: outcome.quiz })
    fill(outcome.quiz)
    setImageChanges(outcome.remaining)
    setImageErrors(outcome.failed)
    setLostImageCount(outcome.lost)
    if (outcome.unauthenticated) {
      setSave({ status: 'error', error: outcome.unauthenticated })
      return null
    }
    setSave({ status: 'idle' })
    return Object.keys(outcome.failed).length > 0 || outcome.lost > 0 ? null : outcome.quiz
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
    removeQuestion: (id: string) => {
      changeQuestions((previous) => previous.filter((q) => q.id !== id))
      changeImage(id, (previous) => forgetImageChange(previous, id))
    },
    moveQuestion,
    imageChanges,
    imageErrors,
    lostImageCount,
    /** Ajouter ou remplacer l'image (fichier déjà pré-contrôlé par le champ). */
    chooseImage: (questionId: string, file: File) =>
      changeImage(questionId, (previous) => withChosenImage(previous, questionId, file)),
    /** « Retirer l'image » : l'image enregistrée sera retirée, un brouillon est oublié. */
    removeImage: (questionId: string) => {
      const hasSavedImage = savedImageOf(questions.find((q) => q.id === questionId)) !== null
      changeImage(questionId, (previous) => withRemovedImage(previous, questionId, hasSavedImage))
    },
    /** « Garder l'image actuelle ». */
    keepSavedImage: (questionId: string) => changeImage(questionId, (previous) => forgetImageChange(previous, questionId)),
    /** Revient au quiz enregistré (images comprises). */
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
