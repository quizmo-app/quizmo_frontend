import { describe, expect, it } from 'vitest'
import { ApiError, NETWORK_STATUS } from '@/shared/infrastructure/http/ApiError'
import { toImageError, toQuestionImage } from './QuestionImageDto'

describe('toImageError (QM-26)', () => {
  it('413 : limite de 5 Mo de l’image, pas les 50 Mo du PDF (RIMG-04)', () => {
    expect(toImageError(new ApiError(413, 'FICHIER_TROP_VOLUMINEUX')).code).toBe('IMAGE_TOO_LARGE')
  })

  it('415 : format refusé ou image abîmée (RIMG-05 à RIMG-07)', () => {
    expect(toImageError(new ApiError(415, 'FORMAT_IMAGE_REFUSE')).code).toBe('IMAGE_FORMAT_REFUSED')
    expect(toImageError(new ApiError(415, 'IMAGE_ILLISIBLE')).code).toBe('IMAGE_UNREADABLE')
  })

  it('403, 404, 401, 503 et coupure réseau (RIMG-12 à RIMG-15)', () => {
    expect(toImageError(new ApiError(403, 'ACCES_REFUSE')).code).toBe('QUIZ_FORBIDDEN')
    expect(toImageError(new ApiError(404, 'QUESTION_INTROUVABLE')).code).toBe('QUESTION_NOT_FOUND')
    expect(toImageError(new ApiError(401, 'NON_AUTHENTIFIE')).code).toBe('UNAUTHENTICATED')
    expect(toImageError(new ApiError(503, 'BDD_INDISPONIBLE')).code).toBe('SERVER_UNAVAILABLE')
    expect(toImageError(new ApiError(NETWORK_STATUS, 'RESEAU')).code).toBe('NETWORK')
  })
})

describe('toQuestionImage', () => {
  it('garde l’URL relative du serveur (RIMG-08)', () => {
    expect(toQuestionImage({ idMedia: 3, urlRelative: '/api/medias/abc' })).toEqual({ mediaId: '3', url: '/api/medias/abc' })
  })
})
