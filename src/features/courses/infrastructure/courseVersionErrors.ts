import { AppError } from '@/shared/domain/AppError'
import { ApiError, toAppError } from '@/shared/infrastructure/http/ApiError'

/**
 * QM-29 : erreurs de POST /api/cours/{id}/versions/{idVersion}/restore.
 * Traite les codes métier et statuts spécifiques (400/422 identifiant mal formé, 404 version/cours,
 * 409 version courante ou cours verrouillé, 500/503 panne serveur) avant la table partagée.
 */
export function toVersionRestoreError(error: unknown): AppError {
  if (error instanceof ApiError) {
    if (error.code === 'VERSION_DEJA_COURANTE') return new AppError('VERSION_ALREADY_CURRENT')
    if (error.code === 'VERSION_INTROUVABLE') return new AppError('VERSION_NOT_FOUND')
    if (error.code === 'COURS_INTROUVABLE') return new AppError('NOT_FOUND')
    if (error.code === 'COURS_VERROUILLE') return new AppError('COURSE_LOCKED')
    if (error.code === 'COURS_ARCHIVE') return new AppError('COURSE_ARCHIVED')
    if (error.status === 400 || error.status === 422) return new AppError('INVALID_VERSION_ID')
    if (error.status === 500 || error.status === 503) return new AppError('SERVER_UNAVAILABLE')
  }
  return toAppError(error)
}

export async function withVersionRestoreErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    throw toVersionRestoreError(error)
  }
}

/**
 * QM-29 : erreurs de GET /api/cours/{id}/versions.
 * Si le back-end n'expose pas encore la route de liste (405 Method Not Allowed sur POST-only),
 * renvoie `VERSION_HISTORY_UNAVAILABLE` pour afficher un message clair sans bloquer l'éditeur.
 */
export function toVersionListError(error: unknown): AppError {
  if (error instanceof ApiError && error.status === 405) {
    return new AppError('VERSION_HISTORY_UNAVAILABLE')
  }
  return toAppError(error)
}

export async function withVersionListErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    throw toVersionListError(error)
  }
}
