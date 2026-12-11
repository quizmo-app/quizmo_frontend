import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import { managementLock } from '../domain/Course'
import type { CourseRepository } from '../domain/CourseRepository'
import {
  canShift,
  hasPlacementChanges,
  moveInsertion,
  shiftInsertion,
  withoutQuiz,
  type CourseStructure,
  type Insertion,
  type VersionUpdateAlert,
} from '../domain/CourseStructure'
import { saveStructure, updateCourseVersion } from '../domain/useCases'

type SaveState = { status: 'idle' } | { status: 'saving' } | { status: 'saved' } | { status: 'error'; error: AppError }
type VersionUpdateState =
  | { status: 'idle' }
  | { status: 'uploading' }
  | { status: 'updated'; version: number; pageCount: number; alerts: VersionUpdateAlert[] }
  | { status: 'error'; error: AppError }

/**
 * Orchestration de l'éditeur de cours (EF-03, EF-06) :
 * chargement de la structure, déplacement des quiz, enregistrement.
 */
export function useCourseEditor(repository: CourseRepository, courseId: string) {
  const [state, setState] = useState<AsyncState<CourseStructure>>({ status: 'loading' })
  /** Positions de travail (non enregistrées). */
  const [draft, setDraft] = useState<Insertion[]>([])
  const [save, setSave] = useState<SaveState>({ status: 'idle' })
  const [versionUpdate, setVersionUpdate] = useState<VersionUpdateState>({ status: 'idle' })
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    repository.getStructure(courseId).then(
      (structure) => {
        if (cancelled) return
        setState({ status: 'success', data: structure })
        setDraft(structure.insertions)
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', error: AppError.from(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [repository, courseId, reloadToken])

  const structure = state.status === 'success' ? state.data : null
  const lock = structure ? managementLock({ hasActivePresentation: structure.locked, archived: structure.archived }) : null
  const dirty = structure ? hasPlacementChanges(structure.insertions, draft) : false

  const edit = useCallback(
    (change: (insertions: Insertion[], pageCount: number) => Insertion[]) => {
      if (!structure || lock) return
      setDraft((current) => change(current, structure.pageCount))
      setSave({ status: 'idle' })
    },
    [structure, lock],
  )

  const actions = useMemo(
    () => ({
      moveTo: (id: string, afterPage: number) => edit((list, n) => moveInsertion(list, id, afterPage, n)),
      shift: (id: string, direction: -1 | 1) => edit((list, n) => shiftInsertion(list, id, direction, n)),
      canShift: (id: string, direction: -1 | 1) =>
        Boolean(structure) && !lock && canShift(draft, id, direction, structure!.pageCount),
      discard: () => {
        if (structure) setDraft(structure.insertions)
        setSave({ status: 'idle' })
      },
      reload: () => setReloadToken((t) => t + 1),
      applyStructure: (next: CourseStructure) => {
        setState({ status: 'success', data: next })
        setDraft(next.insertions)
        setSave({ status: 'idle' })
        setVersionUpdate({ status: 'idle' })
      },
      /** CU1.7 : le quiz vient d'être supprimé côté serveur ; les positions non enregistrées des autres sont gardées. */
      forgetQuiz: (quizId: string) => {
        setState((current) =>
          current.status === 'success'
            ? { status: 'success', data: { ...current.data, insertions: withoutQuiz(current.data.insertions, quizId) } }
            : current,
        )
        setDraft((current) => withoutQuiz(current, quizId))
      },
    }),
    [edit, structure, lock, draft],
  )

  /** EF-06 : enregistrer la structure cours + quiz. */
  const saveDraft = useCallback(async () => {
    if (!structure) return
    setSave({ status: 'saving' })
    try {
      await saveStructure(repository, structure, draft)
      setState({ status: 'success', data: { ...structure, insertions: draft } })
      setSave({ status: 'saved' })
    } catch (error) {
      setSave({ status: 'error', error: AppError.from(error) })
    }
  }, [repository, structure, draft])

  /** QM-16 : importer une nouvelle version du PDF et reporter les insertions. */
  const updateVersion = useCallback(
    async (fichier: File | null): Promise<boolean> => {
      if (!structure) return false
      setVersionUpdate({ status: 'uploading' })
      try {
        const result = await updateCourseVersion(repository, structure, fichier)
        setState({ status: 'success', data: result.structure })
        setDraft(result.structure.insertions)
        setSave({ status: 'idle' })
        setVersionUpdate({
          status: 'updated',
          version: result.structure.version,
          pageCount: result.structure.pageCount,
          alerts: result.alerts,
        })
        return true
      } catch (error) {
        setVersionUpdate({ status: 'error', error: AppError.from(error) })
        return false
      }
    },
    [repository, structure],
  )

  const clearVersionUpdateError = useCallback(() => {
    setVersionUpdate((current) => (current.status === 'error' ? { status: 'idle' } : current))
  }, [])

  return {
    state,
    structure,
    draft,
    dirty,
    lock,
    save,
    saveDraft,
    versionUpdate,
    updateVersion,
    clearVersionUpdateError,
    ...actions,
  }
}
