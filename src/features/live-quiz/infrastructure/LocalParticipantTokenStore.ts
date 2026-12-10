import type { ParticipantTokenStore } from '../domain/LiveSessionGateway'

const STORAGE_KEY = 'quizmo.participants'

/**
 * Jetons participants conservés dans le navigateur, par séance (`{ "<idSession>": "<jeton>" }`) :
 * même clé et même format que le classement étudiant (QM-40). Le futur écran « Rejoindre la séance »
 * (CU2.3, sans route côté back-end pour l'instant) appellera `set` avec le jeton reçu.
 */
export class LocalParticipantTokenStore implements ParticipantTokenStore {
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null

  constructor(storage: Pick<Storage, 'getItem' | 'setItem'> | null = globalThis.localStorage ?? null) {
    this.storage = storage
  }

  get(sessionId: string): string | null {
    return this.readAll()[sessionId] ?? null
  }

  set(sessionId: string, token: string): void {
    this.writeAll({ ...this.readAll(), [sessionId]: token })
  }

  remove(sessionId: string): void {
    const tokens = this.readAll()
    delete tokens[sessionId]
    this.writeAll(tokens)
  }

  private writeAll(tokens: Record<string, string>): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(tokens))
    } catch {
      // Stockage indisponible (navigation privée, quota) : le jeton ne survivra pas au rechargement.
    }
  }

  private readAll(): Record<string, string> {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY)
      const parsed: unknown = raw ? JSON.parse(raw) : null
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
    } catch {
      return {}
    }
  }
}
