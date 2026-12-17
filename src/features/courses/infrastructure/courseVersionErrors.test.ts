import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { toVersionListError, toVersionRestoreError } from './courseVersionErrors'

describe('QM-29 — traduction des erreurs de restauration et d’historique', () => {
  it('RR-07 / RR-10 / RR-11 : traduit chaque code et statut HTTP de restauration', () => {
    expect(toVersionRestoreError(new ApiError(409, 'VERSION_DEJA_COURANTE')).code).toBe('VERSION_ALREADY_CURRENT')
    expect(toVersionRestoreError(new ApiError(404, 'VERSION_INTROUVABLE')).code).toBe('VERSION_NOT_FOUND')
    expect(toVersionRestoreError(new ApiError(404, 'COURS_INTROUVABLE')).code).toBe('NOT_FOUND')
    expect(toVersionRestoreError(new ApiError(409, 'COURS_VERROUILLE')).code).toBe('COURSE_LOCKED')
    expect(toVersionRestoreError(new ApiError(409, 'COURS_ARCHIVE')).code).toBe('COURSE_ARCHIVED')
    expect(toVersionRestoreError(new ApiError(400, 'VALIDATION')).code).toBe('INVALID_VERSION_ID')
    expect(toVersionRestoreError(new ApiError(422, 'HTTP_422')).code).toBe('INVALID_VERSION_ID')
    expect(toVersionRestoreError(new ApiError(403, 'ACCES_REFUSE')).code).toBe('FORBIDDEN')
    expect(toVersionRestoreError(new ApiError(401, 'NON_AUTHENTIFIE')).code).toBe('UNAUTHENTICATED')
    expect(toVersionRestoreError(new ApiError(500, 'ERREUR_INTERNE')).code).toBe('SERVER_UNAVAILABLE')
    expect(toVersionRestoreError(new ApiError(503, 'BDD_INDISPONIBLE')).code).toBe('SERVER_UNAVAILABLE')
  })

  it('traduit un 405 sur GET /api/cours/{id}/versions en historique indisponible', () => {
    expect(toVersionListError(new ApiError(405, 'HTTP_405')).code).toBe('VERSION_HISTORY_UNAVAILABLE')
    expect(toVersionListError(new ApiError(403, 'ACCES_REFUSE')).code).toBe('FORBIDDEN')
  })
})
