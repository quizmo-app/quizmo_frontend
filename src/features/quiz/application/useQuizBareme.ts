import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import {
  computePointsMax,
  previewBonusPoints,
  validateBareme,
  type BaremeUpdate,
  type QuizBareme,
  type QuizScoringType,
} from '../domain/Bareme'
import type { QuizRepository } from '../domain/QuizRepository'

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved' }
  | { status: 'error'; error: AppError }

/** Orchestration de l'écran « Barème et type du quiz » (QM-24). */
export function useQuizBareme(repository: QuizRepository, quizId: string) {
  const [state, setState] = useState<AsyncState<QuizBareme>>({ status: 'loading' })
  const [type, setType] = useState<QuizScoringType>('NOTE')
  const [bonusActive, setBonusActive] = useState(true)
  const [pointsById, setPointsById] = useState<Record<string, string>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [missingCorrectIds, setMissingCorrectIds] = useState<string[]>([])
  const [save, setSave] = useState<SaveState>({ status: 'idle' })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    repository.getBareme(quizId).then(
      (bareme) => {
        if (cancelled) return
        setState({ status: 'success', data: bareme })
        setType(bareme.type)
        setBonusActive(bareme.bonusActive)
        setPointsById(Object.fromEntries(bareme.questions.map((q) => [q.questionId, String(q.points)])))
        setFieldErrors({})
        setMissingCorrectIds([])
        setSave({ status: 'idle' })
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', error: AppError.from(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [repository, quizId])

  const bareme = state.status === 'success' ? state.data : null

  const numericQuestions = useMemo(() => {
    if (!bareme) return []
    return bareme.questions.map((q) => {
      const raw = pointsById[q.questionId] ?? String(q.points)
      const parsed = raw.trim() === '' ? Number.NaN : Number(raw)
      return { questionId: q.questionId, points: parsed }
    })
  }, [bareme, pointsById])

  const totalPointsMax = useMemo(
    () =>
      computePointsMax(
        numericQuestions.map((q) => ({ points: Number.isInteger(q.points) && q.points >= 0 ? q.points : 0 })),
      ),
    [numericQuestions],
  )

  const setQuestionPoints = useCallback((questionId: string, value: string) => {
    setPointsById((current) => ({ ...current, [questionId]: value }))
    setFieldErrors((current) => {
      if (!(questionId in current)) return current
      const next = { ...current }
      delete next[questionId]
      return next
    })
    setSave({ status: 'idle' })
  }, [])

  const submit = useCallback(async () => {
    if (!bareme) return
    const payload: BaremeUpdate = {
      type,
      bonusActive,
      questions: numericQuestions,
    }
    const validation = validateBareme(payload, bareme.questions)
    setFieldErrors(validation.fieldErrors)
    setMissingCorrectIds(validation.missingCorrectIds)
    if (validation.errorCode) {
      setSave({ status: 'error', error: new AppError(validation.errorCode) })
      return
    }

    setSave({ status: 'saving' })
    try {
      const updated = await repository.updateBareme(quizId, payload)
      setState({ status: 'success', data: updated })
      setType(updated.type)
      setBonusActive(updated.bonusActive)
      setPointsById(Object.fromEntries(updated.questions.map((q) => [q.questionId, String(q.points)])))
      setSave({ status: 'saved' })
    } catch (error) {
      const appError = AppError.from(error)
      if (appError.code === 'QUESTIONS_WITHOUT_CORRECT_ANSWER') {
        setMissingCorrectIds(bareme.questions.filter((q) => !q.hasCorrectAnswer).map((q) => q.questionId))
      }
      setSave({ status: 'error', error: appError })
    }
  }, [bareme, type, bonusActive, numericQuestions, repository, quizId])

  return {
    state,
    bareme,
    type,
    setType: (next: QuizScoringType) => {
      setType(next)
      setSave({ status: 'idle' })
    },
    bonusActive,
    setBonusActive: (next: boolean) => {
      setBonusActive(next)
      setSave({ status: 'idle' })
    },
    pointsById,
    setQuestionPoints,
    totalPointsMax,
    fieldErrors,
    missingCorrectIds,
    save,
    submit,
    bonusPreview: (points: number) => ({
      fast: previewBonusPoints(points, bonusActive, 0, 20),
      mid: previewBonusPoints(points, bonusActive, 10, 20),
      end: previewBonusPoints(points, bonusActive, 20, 20),
    }),
  }
}
