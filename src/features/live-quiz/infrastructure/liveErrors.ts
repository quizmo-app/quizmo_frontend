import { AppError } from '@/shared/domain/AppError'
import { ApiError, toAppError } from '@/shared/infrastructure/http/ApiError'

/**
 * Erreurs des routes de séance (QM-15, QM-19). Un refus 409 / 422 garde le message du serveur,
 * qui dit précisément quoi faire (« Une autre question est en cours : clôturez-la… »).
 */
export function toLiveError(error: unknown): AppError {
  if (error instanceof ApiError) {
    if (error.status === 403) return new AppError('LIVE_FORBIDDEN')
    if (error.status === 404) return new AppError('LIVE_SESSION_NOT_FOUND')
    if (error.status === 409 && error.code === 'AUCUN_PARTICIPANT') return new AppError('LIVE_NO_PARTICIPANT')
    if (error.status === 409 || error.status === 422) {
      const fromServer = error.message && !error.message.startsWith('HTTP ') ? error.message : undefined
      return new AppError('LIVE_ACTION_REFUSED', fromServer)
    }
  }
  return toAppError(error)
}

export async function withLiveErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    throw toLiveError(error)
  }
}
