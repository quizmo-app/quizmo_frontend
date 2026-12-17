import type {
  CourseStructure,
  Insertion,
  InsertionPlacement,
  VersionUpdateResult,
} from '../domain/CourseStructure'
import type { CourseVersion } from '../domain/CourseVersion'
import type {
  InsertionDto,
  NouvelleVersionDto,
  StructureCoursDto,
  StructurePositionsDto,
  VersionCoursDto,
} from './CourseDto'

export function toInsertion(dto: InsertionDto): Insertion {
  return {
    id: dto.id,
    kind: dto.type === 'QUIZ' ? 'quiz' : 'leaderboard',
    title: dto.titre,
    // Le mock identifie l'insertion d'un quiz par l'identifiant du quiz lui-même.
    quizId: dto.type === 'QUIZ' ? dto.id : undefined,
    questionCount: dto.nb_questions,
    afterPage: dto.after_page,
    order: dto.ordre,
  }
}

export function toCourseStructure(dto: StructureCoursDto): CourseStructure {
  return {
    courseId: dto.cours_id,
    title: dto.titre,
    versionId: dto.id_version,
    version: dto.version,
    origin: dto.origine,
    sourceVersionId: dto.id_version_source,
    pageCount: dto.page_count,
    locked: dto.verrouille,
    archived: dto.archive,
    insertions: dto.insertions.map(toInsertion),
  }
}

export function toCourseVersion(dto: VersionCoursDto): CourseVersion {
  return {
    id: dto.id,
    versionNumber: dto.numero,
    pageCount: dto.nb_pages,
    isCurrent: dto.est_courante,
    origin: dto.origine,
    sourceVersionId: dto.id_version_source,
    quizCount: dto.nb_quiz,
    createdAt: dto.date_creation ? new Date(dto.date_creation) : undefined,
  }
}

export function toPositionsDto(placements: InsertionPlacement[]): StructurePositionsDto {
  return { positions: placements.map((p) => ({ id: p.id, after_page: p.afterPage, ordre: p.order })) }
}

export function toVersionUpdateResult(dto: NouvelleVersionDto): VersionUpdateResult {
  return {
    structure: toCourseStructure(dto),
    alerts: dto.alertes.map((a) => ({
      insertionId: a.id_insertion,
      kind: a.type === 'QUIZ' ? 'quiz' : 'leaderboard',
      title: a.titre,
      previousAfterPage: a.apres_page_avant,
      newAfterPage: a.apres_page,
    })),
  }
}
