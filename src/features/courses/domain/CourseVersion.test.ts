import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/shared/domain/AppError'
import type { CourseRepository } from './CourseRepository'
import type { CourseStructure } from './CourseStructure'
import {
  canRestoreVersion,
  hasRestorableVersions,
  MAX_KEPT_VERSIONS,
  sortVersionsDescending,
  sourceVersionNumberOf,
  versionPurgedOnRestore,
  type CourseVersion,
} from './CourseVersion'
import { restoreCourseVersion } from './useCases'

function makeVersion(overrides: Partial<CourseVersion> = {}): CourseVersion {
  return {
    id: 'v-1',
    versionNumber: 1,
    pageCount: 4,
    isCurrent: false,
    origin: 'IMPORT',
    sourceVersionId: null,
    ...overrides,
  }
}

function makeStructure(overrides: Partial<CourseStructure> = {}): CourseStructure {
  return {
    courseId: 'c-1',
    title: 'Cours test',
    versionId: 'v-2',
    version: 2,
    pageCount: 6,
    insertions: [],
    locked: false,
    archived: false,
    ...overrides,
  }
}

describe('QM-29 — règles pures des versions de cours', () => {
  it('trie les versions de la plus récente à la plus ancienne sans muter l’entrée', () => {
    const input = [
      makeVersion({ id: 'v1', versionNumber: 1 }),
      makeVersion({ id: 'v3', versionNumber: 3, isCurrent: true }),
      makeVersion({ id: 'v2', versionNumber: 2 }),
    ]
    const sorted = sortVersionsDescending(input)
    expect(sorted.map((v) => v.versionNumber)).toEqual([3, 2, 1])
    expect(input.map((v) => v.versionNumber)).toEqual([1, 3, 2])
  })

  it('RR-09 : aucune restauration possible quand le cours n’a qu’une seule version', () => {
    const single = [makeVersion({ id: 'v1', versionNumber: 1, isCurrent: true })]
    expect(hasRestorableVersions(single)).toBe(false)
    expect(canRestoreVersion(single[0], single, false, false)).toBe(false)
  })

  it('RR-07 : la version courante n’est pas restaurable, ni un cours verrouillé ou archivé', () => {
    const versions = [
      makeVersion({ id: 'v1', versionNumber: 1, isCurrent: false }),
      makeVersion({ id: 'v2', versionNumber: 2, isCurrent: true }),
    ]
    expect(hasRestorableVersions(versions)).toBe(true)
    expect(canRestoreVersion(versions[0], versions, false, false)).toBe(true)
    expect(canRestoreVersion(versions[1], versions, false, false)).toBe(false)
    expect(canRestoreVersion(versions[0], versions, true, false)).toBe(false)
    expect(canRestoreVersion(versions[0], versions, false, true)).toBe(false)
  })

  it('RR-02 : annonce la purge de la version la plus ancienne dès que 3 versions sont conservées', () => {
    const two = [
      makeVersion({ id: 'v1', versionNumber: 1 }),
      makeVersion({ id: 'v2', versionNumber: 2, isCurrent: true }),
    ]
    expect(versionPurgedOnRestore(two)).toBeNull()

    const three = [
      makeVersion({ id: 'v3', versionNumber: 3 }),
      makeVersion({ id: 'v2', versionNumber: 2 }),
      makeVersion({ id: 'v4', versionNumber: 4, isCurrent: true }),
    ]
    expect(MAX_KEPT_VERSIONS).toBe(3)
    expect(versionPurgedOnRestore(three)?.versionNumber).toBe(2)
  })

  it('retrouve le numéro de version source quand elle existe encore dans l’historique', () => {
    const versions = [
      makeVersion({ id: 'v2', versionNumber: 2 }),
      makeVersion({ id: 'v4', versionNumber: 4, isCurrent: true, origin: 'RESTAURATION', sourceVersionId: 'v2' }),
      makeVersion({ id: 'v5', versionNumber: 5, origin: 'RESTAURATION', sourceVersionId: 'v1-purgee' }),
    ]
    expect(sourceVersionNumberOf(versions[1], versions)).toBe(2)
    expect(sourceVersionNumberOf(versions[2], versions)).toBeNull()
    expect(sourceVersionNumberOf(versions[0], versions)).toBeNull()
  })

  it('restoreCourseVersion bloque côté client la version courante, un cours verrouillé ou archivé', async () => {
    const restoreSpy = vi.fn()
    const repo = { restoreVersion: restoreSpy } as unknown as CourseRepository

    await expect(
      restoreCourseVersion(repo, makeStructure(), { id: 'v2', isCurrent: true }),
    ).rejects.toSatisfy((e) => e instanceof AppError && e.code === 'VERSION_ALREADY_CURRENT')

    await expect(
      restoreCourseVersion(repo, makeStructure({ locked: true }), { id: 'v1', isCurrent: false }),
    ).rejects.toSatisfy((e) => e instanceof AppError && e.code === 'COURSE_LOCKED')

    await expect(
      restoreCourseVersion(repo, makeStructure({ archived: true }), { id: 'v1', isCurrent: false }),
    ).rejects.toSatisfy((e) => e instanceof AppError && e.code === 'COURSE_ARCHIVED')

    expect(restoreSpy).not.toHaveBeenCalled()
  })
})
