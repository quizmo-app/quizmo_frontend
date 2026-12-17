import { AppError } from '@/shared/domain/AppError'
import { managementLock, type Course } from './Course'
import type { CourseRepository } from './CourseRepository'
import {
  findMisplacedInsertions,
  toPlacements,
  type CourseStructure,
  type Insertion,
  type VersionUpdateResult,
} from './CourseStructure'
import type { CourseVersion } from './CourseVersion'
import { validateFile } from './validation'

/** EF-06 : enregistrer la structure cours + quiz. */
export async function saveStructure(
  repository: CourseRepository,
  structure: CourseStructure,
  insertions: Insertion[],
): Promise<void> {
  assertEditable(structure)
  if (findMisplacedInsertions(insertions, structure.pageCount).length > 0) throw new AppError('INVALID_STRUCTURE')
  await repository.saveStructure(structure.courseId, toPlacements(insertions))
}

/** QM-16 : importer une nouvelle version du PDF du cours. */
export async function updateCourseVersion(
  repository: CourseRepository,
  structure: CourseStructure,
  fichier: File | null,
): Promise<VersionUpdateResult> {
  assertEditable(structure)
  const fileError = validateFile(fichier)
  if (fileError || !fichier) throw new AppError(fileError ?? 'INVALID_FORMAT')
  return repository.updateVersion(structure.courseId, fichier)
}

/** QM-29 : restaurer une ancienne version du cours comme nouvelle version courante. */
export async function restoreCourseVersion(
  repository: CourseRepository,
  structure: CourseStructure,
  target: Pick<CourseVersion, 'id' | 'isCurrent'>,
): Promise<CourseStructure> {
  assertEditable(structure)
  if (target.isCurrent) throw new AppError('VERSION_ALREADY_CURRENT')
  return repository.restoreVersion(structure.courseId, target.id)
}

/** EF-07 : supprimer le cours (après confirmation explicite de l'enseignant). */
export async function deleteCourse(repository: CourseRepository, course: Pick<Course, 'id' | 'hasActivePresentation'>) {
  if (course.hasActivePresentation) throw new AppError('COURSE_LOCKED')
  await repository.deleteCourse(course.id)
}

function assertEditable(structure: CourseStructure): void {
  const lock = managementLock({ hasActivePresentation: structure.locked, archived: structure.archived })
  if (lock === 'in-session') throw new AppError('COURSE_LOCKED')
  if (lock === 'archived') throw new AppError('COURSE_ARCHIVED')
}
