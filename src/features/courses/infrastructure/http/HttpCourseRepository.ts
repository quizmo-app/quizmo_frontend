import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import { requestJson, requestVoid } from '@/shared/infrastructure/http/httpClient'
import type { Course } from '../../domain/Course'
import type { CourseRepository } from '../../domain/CourseRepository'
import type { CourseStructure, InsertionPlacement, VersionUpdateResult } from '../../domain/CourseStructure'
import { sortVersionsDescending, type CourseVersion } from '../../domain/CourseVersion'
import { withVersionListErrors, withVersionRestoreErrors } from '../courseVersionErrors'
import {
  courseFromDetail,
  courseFromImport,
  courseFromSummary,
  toCourseStructure,
  toCourseVersion,
  toPositionsHttpDto,
  toVersionUpdateResult,
  type CoursDetailHttpDto,
  type CoursImporteHttpDto,
  type CoursResumeHttpDto,
  type NouvelleVersionHttpDto,
  type QuizResumeHttpDto,
  type VersionCoursHttpDto,
} from './CourseHttpDto'

/** Adaptateur HTTP du port `CourseRepository` (QM-11, QM-17) contre le back-end FastAPI. */
export class HttpCourseRepository implements CourseRepository {
  listMyCourses(): Promise<Course[]> {
    return withAppErrors(async () => {
      const readAt = new Date()
      const dtos = await requestJson<CoursResumeHttpDto[]>('/cours')
      return dtos.map((dto) => courseFromSummary(dto, readAt))
    })
  }

  getCourse(courseId: string): Promise<Course> {
    return withAppErrors(async () => courseFromDetail(await requestJson<CoursDetailHttpDto>(`/cours/${courseId}`)))
  }

  importCourse(titre: string, fichier: File): Promise<Course> {
    return withAppErrors(async () => {
      const form = new FormData()
      form.append('titre', titre)
      form.append('fichier', fichier)
      const dto = await requestJson<CoursImporteHttpDto>('/cours', { method: 'POST', body: form })
      return courseFromImport(dto, titre)
    })
  }

  getStructure(courseId: string): Promise<CourseStructure> {
    return withAppErrors(async () => {
      const [detail, quizzes] = await Promise.all([
        requestJson<CoursDetailHttpDto>(`/cours/${courseId}`),
        // Seulement pour afficher le nombre de questions : un échec ne bloque pas l'éditeur.
        requestJson<QuizResumeHttpDto[]>(`/cours/${courseId}/quiz`).catch(() => []),
      ])
      return toCourseStructure(detail, quizzes)
    })
  }

  saveStructure(courseId: string, placements: InsertionPlacement[]): Promise<void> {
    return withAppErrors(() =>
      requestVoid(`/cours/${courseId}/structure`, { method: 'PUT', json: toPositionsHttpDto(placements) }),
    )
  }

  removeInsertion(courseId: string, insertionId: string): Promise<void> {
    return withAppErrors(() => requestVoid(`/cours/${courseId}/insertions/${insertionId}`, { method: 'DELETE' }))
  }

  updateVersion(courseId: string, fichier: File): Promise<VersionUpdateResult> {
    return withAppErrors(async () => {
      const form = new FormData()
      form.append('fichier', fichier)
      const [dto, quizzes] = await Promise.all([
        requestJson<NouvelleVersionHttpDto>(`/cours/${courseId}/versions`, { method: 'POST', body: form }),
        requestJson<QuizResumeHttpDto[]>(`/cours/${courseId}/quiz`).catch(() => []),
      ])
      return toVersionUpdateResult(dto, quizzes)
    })
  }

  listVersions(courseId: string): Promise<CourseVersion[]> {
    return withVersionListErrors(async () => {
      const dtos = await requestJson<VersionCoursHttpDto[]>(`/cours/${courseId}/versions`)
      return sortVersionsDescending(dtos.map(toCourseVersion))
    })
  }

  restoreVersion(courseId: string, versionId: string): Promise<CourseStructure> {
    return withVersionRestoreErrors(async () => {
      const detail = await requestJson<CoursDetailHttpDto>(`/cours/${courseId}/versions/${versionId}/restore`, {
        method: 'POST',
      })
      const quizzes = await requestJson<QuizResumeHttpDto[]>(`/cours/${courseId}/quiz`).catch(() => [])
      return toCourseStructure(detail, quizzes)
    })
  }

  deleteCourse(courseId: string): Promise<void> {
    return withAppErrors(() => requestVoid(`/cours/${courseId}`, { method: 'DELETE' }))
  }
}
