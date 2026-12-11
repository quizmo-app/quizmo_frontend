import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppError } from '@/shared/domain/AppError'
import type { AsyncState } from '@/shared/domain/AsyncState'
import type { CourseRepository } from '../domain/CourseRepository'
import type { CourseStructure } from '../domain/CourseStructure'
import {
  hasRestorableVersions,
  sortVersionsDescending,
  versionPurgedOnRestore,
  type CourseVersion,
} from '../domain/CourseVersion'
import { restoreCourseVersion } from '../domain/useCases'

export interface RestoredVersionSummary {
  version: number
  fromVersion: number
  pageCount: number
  purgedVersion: number | null
}

/**
 * Orchestration de la restauration d'une ancienne version de cours (QM-29) :
 * chargement de l'historique, demande avec avertissement de purge éventuelle (RR-02),
 * confirmation ou annulation sans appel réseau (RR-08).
 */
export function useCourseVersionRestore(repository: CourseRepository, courseId: string, refreshKey: number) {
  const [state, setState] = useState<AsyncState<CourseVersion[]>>({ status: 'loading' })
  const [pending, setPending] = useState<CourseVersion | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [restoreError, setRestoreError] = useState<AppError | null>(null)
  const [lastRestored, setLastRestored] = useState<RestoredVersionSummary | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    repository.listVersions(courseId).then(
      (versions) => {
        if (cancelled) return
        setState(versions.length === 0 ? { status: 'empty' } : { status: 'success', data: versions })
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', error: AppError.from(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [repository, courseId, refreshKey, reloadToken])

  const versions = useMemo(
    () => (state.status === 'success' ? sortVersionsDescending(state.data) : []),
    [state],
  )
  const canRestoreAny = hasRestorableVersions(versions)
  const purgedVersion = versionPurgedOnRestore(versions)

  const request = useCallback((version: CourseVersion) => {
    setRestoreError(null)
    setPending(version)
  }, [])

  const cancel = useCallback(() => {
    if (restoring) return
    setPending(null)
    setRestoreError(null)
  }, [restoring])

  const confirm = useCallback(
    async (structure: CourseStructure): Promise<CourseStructure | null> => {
      if (!pending) return null
      const target = pending
      const willPurge = versionPurgedOnRestore(versions)?.versionNumber ?? null
      setRestoring(true)
      setRestoreError(null)
      try {
        const restored = await restoreCourseVersion(repository, structure, target)
        setPending(null)
        setLastRestored({
          version: restored.version,
          fromVersion: target.versionNumber,
          pageCount: restored.pageCount,
          purgedVersion: willPurge,
        })
        setReloadToken((t) => t + 1)
        return restored
      } catch (error) {
        setRestoreError(AppError.from(error))
        return null
      } finally {
        setRestoring(false)
      }
    },
    [repository, pending, versions],
  )

  const reload = useCallback(() => setReloadToken((t) => t + 1), [])
  const clearSuccess = useCallback(() => setLastRestored(null), [])

  return {
    state,
    versions,
    canRestoreAny,
    purgedVersion,
    pending,
    restoring,
    restoreError,
    lastRestored,
    request,
    cancel,
    confirm,
    reload,
    clearSuccess,
  }
}
