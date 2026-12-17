import type { Course } from './Course'
import type { CourseStructure, InsertionPlacement, VersionUpdateResult } from './CourseStructure'
import type { CourseVersion } from './CourseVersion'

/** Port (interface) : implémenté par l'infrastructure (mock aujourd'hui, HTTP demain). */
export interface CourseRepository {
  /** EF-01 — GET /api/v1/courses : cours dont l'enseignant authentifié est propriétaire. */
  listMyCourses(): Promise<Course[]>
  /** Un cours par son identifiant (404/403 si introuvable ou propriété d'un autre enseignant). */
  getCourse(courseId: string): Promise<Course>
  /** CU1.2 : importe un nouveau support de cours PDF, créé en version 1. */
  importCourse(titre: string, fichier: File): Promise<Course>

  /** EF-03 — structure du cours (version active, pages, emplacements des quiz) pour l'éditeur. */
  getStructure(courseId: string): Promise<CourseStructure>

  /** EF-06 — PUT /api/v1/courses/{id}/structure : enregistre les positions des quiz. */
  saveStructure(courseId: string, placements: InsertionPlacement[]): Promise<void>

  /**
   * DELETE /api/cours/{id}/insertions/{idInsertion} : retire un quiz du déroulé de la version
   * courante sans le supprimer ; il reste dans le cours et peut être réinséré.
   */
  removeInsertion(courseId: string, insertionId: string): Promise<void>

  /** QM-16 — POST /api/cours/{id}/versions : importe une nouvelle version du PDF. */
  updateVersion(courseId: string, fichier: File): Promise<VersionUpdateResult>

  /** QM-29 — GET /api/cours/{id}/versions : historique des versions conservées du cours. */
  listVersions(courseId: string): Promise<CourseVersion[]>

  /** QM-29 — POST /api/cours/{id}/versions/{idVersion}/restore : restaure une ancienne version. */
  restoreVersion(courseId: string, versionId: string): Promise<CourseStructure>

  /** EF-07 — DELETE /api/v1/courses/{id} : supprime cours, PDF et résultats associés (RGPD). */
  deleteCourse(courseId: string): Promise<void>
}

/** Aperçu d'une page : URL affichable et son type de média (image, ou PDF d'une seule page). */
export interface PageImage {
  src: string
  mediaType: string
}

/**
 * Port : rendu des miniatures de pages (EF-03).
 * Mock : image SVG générée par le faux PdfService ; HTTP : PDF d'une page servi par
 * GET /api/cours/{id}/versions/{n}/pages/{p}, affiché par le lecteur PDF du navigateur.
 */
export interface PageThumbnailRenderer {
  render(courseId: string, version: number, page: number): Promise<PageImage>
}
