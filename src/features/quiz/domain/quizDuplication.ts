import type { AppErrorCode } from '@/shared/domain/AppError'

/** QM-30 : un cours de l'enseignant pouvant recevoir la copie d'un quiz. */
export interface DuplicationTarget {
  courseId: string
  title: string
  pageCount: number
}

/**
 * QM-30 : où placer la copie. `afterPage: null` laisse le serveur choisir :
 * juste après le quiz d'origine dans le même cours (A1), en fin de support dans un autre cours (A2).
 */
export interface DuplicationRequest {
  targetCourseId: string
  afterPage: number | null
}

/** La page choisie doit exister dans le cours cible (1..N), sinon le serveur refuse (400, RDUP-13). */
export function validateDuplication(request: DuplicationRequest, target: DuplicationTarget | undefined): AppErrorCode | null {
  if (!target) return 'TARGET_COURSE_NOT_FOUND'
  if (request.afterPage === null) return null
  if (!Number.isInteger(request.afterPage) || request.afterPage < 1 || request.afterPage > target.pageCount) {
    return 'POSITION_INVALID'
  }
  return null
}
