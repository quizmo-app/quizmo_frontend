import type { ConnectionStatus } from '../../domain/LiveSession'
import type { MessageDirectHttpDto } from './LiveSessionHttpDto'

/** Codes de fermeture du back-end : 4000 + statut HTTP du refus (app/sessions/router.py). */
const REFUSALS: Record<number, Extract<ConnectionStatus, { status: 'closed' }>['reason']> = {
  4401: 'unauthenticated',
  4403: 'forbidden',
  4404: 'not-found',
}

const BACKOFF_MS = [500, 1000, 2000, 4000]

export type Refusal = Extract<ConnectionStatus, { status: 'closed' }>['reason']

/** Statut HTTP d'un refus → raison de fermeture définitive ; `null` pour tout le reste (on retente). */
export function refusalOf(status: number): Refusal | null {
  if (status === 401) return 'unauthenticated'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not-found'
  return null
}

export interface LiveSocket {
  send(message: MessageDirectHttpDto): void
  close(): void
}

/** URL du WebSocket d'une séance, sur l'hôte de la page (le proxy Vite relaie /api, `ws: true`). */
export function liveSocketUrl(sessionId: string, token?: string): string {
  const scheme = globalThis.location?.protocol === 'https:' ? 'wss' : 'ws'
  const host = globalThis.location?.host ?? 'localhost'
  const query = token ? `?jeton=${encodeURIComponent(token)}` : ''
  return `${scheme}://${host}/api/sessions/${encodeURIComponent(sessionId)}/ws${query}`
}

/**
 * WebSocket qui se reconnecte seul après une coupure (A3, RP-12), sauf si le serveur refuse l'accès.
 * À chaque (re)connexion, le serveur renvoie la question en cours avec son temps restant.
 *
 * Le back-end refuse un accès en fermant avant d'accepter : derrière un proxy (Vite, Nginx), le
 * navigateur ne voit alors qu'une fermeture 1006, comme une coupure. Quand une connexion échoue sans
 * s'être ouverte, `probe` demande donc à l'API REST s'il s'agit d'un refus (401, 403, 404).
 */
export function openLiveSocket(
  url: string,
  handlers: { onMessage(message: MessageDirectHttpDto): void; onStatus(status: ConnectionStatus): void },
  probe?: () => Promise<Refusal | null>,
): LiveSocket {
  let socket: WebSocket | null = null
  let attempt = 0
  let stopped = false
  let retry: ReturnType<typeof setTimeout> | null = null
  const pending: string[] = []

  const connect = () => {
    handlers.onStatus(attempt === 0 ? { status: 'connecting' } : { status: 'reconnecting' })
    let opened = false
    socket = new WebSocket(url)
    socket.onopen = () => {
      opened = true
      attempt = 0
      handlers.onStatus({ status: 'open' })
      while (pending.length > 0 && socket?.readyState === WebSocket.OPEN) socket.send(pending.shift()!)
    }
    socket.onmessage = (message) => {
      try {
        handlers.onMessage(JSON.parse(String(message.data)) as MessageDirectHttpDto)
      } catch {
        // Message illisible : ignoré.
      }
    }
    socket.onclose = (close) => {
      socket = null
      if (stopped) return
      const refuse = (reason: Refusal) => {
        stopped = true
        handlers.onStatus({ status: 'closed', reason })
      }
      const refusal = REFUSALS[close.code]
      if (refusal) return refuse(refusal)
      handlers.onStatus({ status: 'reconnecting' })
      const scheduleRetry = () => {
        if (stopped) return
        retry = setTimeout(connect, BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)])
        attempt += 1
      }
      if (!opened && probe) {
        probe().then(
          (reason) => (reason ? refuse(reason) : scheduleRetry()),
          () => scheduleRetry(),
        )
      } else {
        scheduleRetry()
      }
    }
  }

  // Le navigateur signale le retour du réseau : on retente tout de suite.
  const onOnline = () => {
    if (stopped || socket) return
    if (retry) clearTimeout(retry)
    connect()
  }
  globalThis.addEventListener?.('online', onOnline)
  connect()

  return {
    send(message) {
      const raw = JSON.stringify(message)
      if (socket?.readyState === WebSocket.OPEN) socket.send(raw)
      else pending.push(raw)
    },
    close() {
      stopped = true
      if (retry) clearTimeout(retry)
      globalThis.removeEventListener?.('online', onOnline)
      socket?.close()
      socket = null
    },
  }
}
